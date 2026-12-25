// Yetki kapisi: muhakeme ile yetki ayridir (SENESCHAL.md 4.1).
// Zihin ne isterse istesin, her eylem buradan gecer: kademe, "sus" freni, siklik siniri, golge mod, kayit.
import { D, ingilizce } from '../core/dil.js';
import fs from 'node:fs';
import { toolMap } from './tools.js';
import { hasVoiceTags, stripVoiceTags } from '../channels/voice-tags.js';
import { ayar } from '../core/ayar.js';
import { aralikta } from '../core/zaman.js';
import { karne, oneriVarMi } from './guven.js';
import { whenText } from '../mind/context.js';

// 'sorarak' kademesindeki yetenekler icin mod: golge (sadece raporla) | sor (sahibine sor, onayla yap) | izinli
const DEFAULT_PERMS = {
  aciklama: "Bu dosyayı sadece sahibi değiştirir. Modlar: golge = yapmaz, 'şunu yapardım' diye raporlar; sor = sahibine sorar, onaylarsa yapar; izinli = sormadan yapar.",
  komut_calistir: 'sor',
  baskasina_mesaj: 'golge',
  eposta_gonder: 'golge',
  // Bir olay (e-posta, dosya, web sayfasi) yuzunden dusunurken internete cikmak: o icerik modeli
  // "su dosyayi oku, su adrese gonder" diye kandirabilir. Sahibinin mesajina cevapta serbesttir.
  sayfa_oku: 'sor',
  web_ara: 'sor',
  // Kendi tarayicisi: kendiliginden sayfa acmak sorulur; tiklamak ve yazmak (form, dugme) her turda sorulur
  tarayici: 'sor',
  // Sahibinin ekledigi MCP sunucularinin araclari (hands/mcp.js): ne yaptiklari sunucuya bagli, once sorulur
  mcp_cagir: 'sor',
  // Kendini genisletme: yeni beceri sahibinin onayiyla kaydolur; kayitli beceriyi calistirmak da once sorulur
  beceri_yaz: 'sor',
  beceri_calistir: 'sor',
  // Hazir MCP sunucusu (entegrasyon) kurmak: komutun tamami gorunur, her zaman sorulur (tehlikeli: izinli olsa bile)
  mcp_kur: 'sor',
};

export const PERM_TOOLS = [
  ['baskasina_mesaj', 'Başkasına mesaj göndermek'],
  ['komut_calistir', 'Bilgisayarda değişiklik yapan komutlar'],
  ['eposta_gonder', 'Senin adına e-posta göndermek'],
  ['sayfa_oku', 'Kendi kararıyla web sayfası açmak (sen sormadan)'],
  ['web_ara', 'Kendi kararıyla internette aramak (sen sormadan)'],
  ['tarayici', 'Kendi tarayıcısında tıklamak, yazmak (ve sormadan sayfa açmak)'],
  ['mcp_cagir', 'Bağladığın MCP sunucularının araçlarını kullanmak'],
  ['beceri_yaz', 'Kendine yeni beceri (betik) yazıp kaydetmek'],
  ['beceri_calistir', 'Yazdığı becerileri çalıştırmak'],
  ['mcp_kur', 'Kendine yeni entegrasyon (MCP sunucusu) kurmak'],
  ['misafire_yaz', 'Kendiliğinden bir misafire cevap yazmak'],
];

// Sayilar Ayarlar'dan okunur (bildirim.saatteEnFazla, yetki.mesajGunluk, yetki.epostaGunluk)
function limitOf(name) {
  if (name === 'sahibine_soyle') return { perHour: ayar('bildirim.saatteEnFazla') }; // proaktif bildirim (acil haric); sahibinin mesajina cevap sayilmaz
  if (name === 'misafire_yaz') return { perDay: ayar('yetki.mesajGunluk') };
  if (name === 'baskasina_mesaj') return { perDay: ayar('yetki.mesajGunluk') };
  if (name === 'eposta_gonder') return { perDay: ayar('yetki.epostaGunluk') };
  return null;
}

// Bekleyen bir onayin omru: bundan eski onay hicbir kanaldan uygulanmaz
export const ONAY_OMRU_MS = 24 * 3600e3;
// Komut araclari "çıkış N" ile baslar; sifir disi kod basarisizliktir
export const basarisiz = (metin) => /^çıkış [1-9]\d*\b/.test(String(metin || ''));

export class Gate {
  constructor({ store, say, permsFile = null }) {
    this.store = store;
    this.say = say; // (text, {urgency, kind}) => Promise
    this.permsFile = permsFile;
  }

  perms() {
    if (!this.permsFile) return { ...DEFAULT_PERMS, ...(this.memPerms || {}) };
    try {
      if (!fs.existsSync(this.permsFile)) fs.writeFileSync(this.permsFile, JSON.stringify(DEFAULT_PERMS, null, 2));
      return { ...DEFAULT_PERMS, ...JSON.parse(fs.readFileSync(this.permsFile, 'utf8')) };
    } catch {
      // Dosya okunamadi: sahibinin kistigi yetki bilinmiyor, kendiliginden izin verilmez; sorulur
      return Object.fromEntries(Object.entries(DEFAULT_PERMS).map(([k, v]) => [k, v === 'izinli' ? 'sor' : v]));
    }
  }

  // Arayuzde sahibinin degistirebilecegi yetkiler (sadece sahibi; zihnin bunu yapan bir yetenegi yok)
  permList() {
    const p = this.perms();
    const k = karne(this.store);
    return PERM_TOOLS.map(([tool, label]) => ({ tool, label, mode: p[tool] || 'golge', karne: { olumlu: k[tool].olumlu, olumsuz: k[tool].olumsuz, cevapsiz: k[tool].cevapsiz } }));
  }

  setPerm(tool, mode) {
    if (!PERM_TOOLS.some(([t]) => t === tool)) throw new Error('Bu yetenek için yetki ayarı yok');
    if (!['golge', 'sor', 'izinli'].includes(mode)) throw new Error('Geçersiz mod');
    const next = { ...this.perms(), [tool]: mode };
    if (this.permsFile) { // once yana yazilir: elektrik kesilirse eski dosya durur
      fs.writeFileSync(`${this.permsFile}.tmp`, JSON.stringify(next, null, 2));
      fs.renameSync(`${this.permsFile}.tmp`, this.permsFile);
    } else this.memPerms = next;
    return next;
  }

  // "sus": suresiz ya da bitis zamanli (sus_bitis, ms). Sure dolunca ilk okumada kendiliginden kalkar.
  get muted() {
    if (!this.store.get('sus', false)) return false;
    const bitis = this.store.get('sus_bitis', null);
    if (bitis && this.store.now() >= bitis) { this.store.set('sus', false); this.store.set('sus_bitis', null); return false; }
    return true;
  }
  susBitis() { return this.muted ? (this.store.get('sus_bitis', null) || null) : null; }
  setSusBitis(ms) { this.store.set('sus_bitis', ms || null); }

  // Sessiz saatlerde (Ayarlar > Bildirim; varsayilan 00:00-07:00) bir olay yuzunden dogan izin sorusu ya da golge rapor uyandirmaz:
  // akisa dugmeleriyle sessizce duser, sahibi sabah gorur. Sahibin kendi istegine cevap her zaman bildirimlidir.
  quiet(fromOwner) {
    if (fromOwner) return 'normal';
    return this.inQuietHours() ? 'sessiz' : 'normal';
  }
  inQuietHours() { return aralikta(ayar('bildirim.sessizBas'), ayar('bildirim.sessizBit'), this.store.now()); }
  setMuted(v) { this.store.set('sus', Boolean(v)); this.store.set('sus_bitis', null); }

  // ctx: { event, trigger: 'sahip' | 'olay', channel }
  async execute(name, girdi = {}, ctx = {}) {
    const tool = toolMap.get(name);
    if (!tool) return { ok: false, text: `Böyle bir yetenek yok: ${name}` };
    // Istege bagli alana null yazilirsa alan hic gelmemis sayilir (varsayilan deger null'da devreye girmiyor, kayit dusuyordu);
    // metin alanina nesne gelirse "[object Object]" diye yazilmaz
    let args = girdi && typeof girdi === 'object' ? { ...girdi } : {};
    for (const [k, p] of Object.entries(tool.parameters?.properties || {})) {
      if (args[k] === null && typeof p?.type === 'string' && p.type !== 'null') delete args[k];
      else if (p?.type === 'string' && args[k] && typeof args[k] === 'object') return { ok: false, text: `Yanlış girdi: ${k} düz metin olmalı.` };
    }
    // Zorunlu alani bos cagri (Persona 12: kendime_not girdisiyle komut_calistir) izin sorusuna donusmez: bos komut icin
    // sahibine "şu komutu çalıştırmak istiyorum: ``` ```" gitmisti
    const eksik = (tool.parameters?.required || []).filter((k) => k !== 'neden' && (args?.[k] == null || (typeof args[k] === 'string' && !args[k].trim())));
    if (eksik.length) return { ok: false, text: `Eksik girdi: ${eksik.join(', ')}. Bu yetenek bu alanlar olmadan çalışmaz; doğru yeteneği mi seçtin?` };
    const tier = typeof tool.tier === 'function' ? tool.tier(args, { ...ctx, gate: this }) : tool.tier;
    const base = { event_id: ctx.event?.id ?? null, tool: name, args, tier };
    const fromOwner = ctx.trigger === 'sahip';
    // Sahip turunda gate'in kendi mesajlari da sorunun sorulduğu oturuma gider (kendiliginden turda alan eklenmez)
    const sayOpt = fromOwner && ctx.oturum != null ? { oturum: ctx.oturum } : {};

    if (tier === 'asla' && tool.aslaNeden?.(args) === 'gereksiz') {
      // Saati/kimligi ogrenmek icin kendiliginden izin sorusu acilmaz (gunlerce "izin bekliyor" durtmesi olmasin)
      return { ok: false, text: 'GEREKSİZ: Saat, tarih ve kimlik bağlamında zaten var; bunun için komut çalıştırmazsın, izin de istemezsin.' };
    }
    if (tier === 'asla') {
      const id = this.store.addAction({ ...base, status: 'engellendi', reason: 'asla kademesi: acil servis/polis kendi kararıyla aranmaz' });
      await this.say(D(`Bir durum yüzünden acil servis/polis ile iletişimi düşündüm ama bunu asla kendi kararımla yapmam. Ne olduğunu görmek için: eylem #${id}.`, `Something made me consider contacting emergency services or the police, but I never do that on my own. To see what happened: action #${id}.`), { urgency: this.quiet(false), kind: 'rapor', ...sayOpt });
      return { ok: false, text: "ENGELLENDİ: Acil servis/polis asla kendi kararınla aranmaz. Durumu sahibine açıkça anlat; gerekirse sahibine_soyle ile acil bildir." };
    }
    // Onaylansa da yapilamayacak is izin sorusuna ya da golge rapora donusmez (asla kademesinden sonra: polis/acil servis her zaman kayda gecer; Discord'a mesaj "yap #29" diye hazirlanmisti)
    const olmaz = tool.yapilamaz?.(args, { gate: this, trigger: ctx?.trigger });
    if (olmaz) return { ok: false, text: `YAPILAMAZ: ${olmaz}` };
    if (tool.museOnly && ctx?.trigger !== 'aklimdan') return { ok: false, text: 'Bu yetenek sadece kendi kendine düşünürken kullanılır.' };
    if (tool.birthOnly && !fromOwner) return { ok: false, text: 'Adını sadece sahibinle konuşurken koyabilirsin.' };
    if (tool.sahipOnly && !fromOwner) {
      return { ok: false, text: "Bu yeteneği sadece sahibinin kendi mesajına cevap verirken kullanabilirsin." };
    }

    // "sus": proaktif bildirimler ve dis dunyaya donuk her sey durur
    const proactiveSpeak = tool.outward === 'sahip' && !fromOwner && args.aciliyet !== 'sessiz';
    if (this.muted && (tool.outward === 'baska' || proactiveSpeak)) {
      if (proactiveSpeak) {
        const ses = hasVoiceTags(args.mesaj) ? String(args.mesaj) : null;
        const m = this.store.addMessage({ role: 'seneschal', text: ses ? stripVoiceTags(args.mesaj) : args.mesaj, channel: 'sessiz', urgency: 'sus' });
        if (ses) this.store.setMessageMeta(m.id, { ses });
        return { ok: true, text: "Sahibin 'sus' dedi: bildirim gönderilmedi, sadece akışa sessiz not düştü." };
      }
      this.store.addAction({ ...base, status: 'engellendi', reason: 'sus freni açık' });
      return { ok: false, text: "Sahibin 'sus' dedi: dışa dönük eylemler durduruldu." };
    }

    // Sessiz saatte 'acil' proaktif bildirim, ayar kapaliysa yalniz akisa duser (tehlike alarmi gate'ten gecmez, etkilenmez)
    let quietedUrgent = false;
    // Sessiz saatte kendiliginden 'normal' bildirim de uyandirmaz: akisa duser, sabah gorulur
    if (name === 'sahibine_soyle' && !fromOwner && this.inQuietHours()
      && ((args.aciliyet === 'acil' && !ayar('bildirim.acilSessizde')) || (!args.aciliyet || args.aciliyet === 'normal'))) {
      args = { ...args, aciliyet: 'sessiz' };
      quietedUrgent = true;
    }

    // Siklik siniri
    const lim = limitOf(name);
    if (lim && !(name === 'sahibine_soyle' && (fromOwner || args.aciliyet === 'acil' || args.aciliyet === 'sessiz'))) {
      const hourly = 'perHour' in lim;
      const since = this.store.now() - (hourly ? 3600e3 : 86400e3);
      const n = this.store.countActions({ tool: name, since, statuses: ['yapildi', 'golge', 'onay_bekliyor'] });
      if (n >= (hourly ? lim.perHour : lim.perDay)) {
        this.store.addAction({ ...base, status: 'engellendi', reason: 'sıklık sınırı' });
        return { ok: false, text: `Sıklık sınırı: ${name} için son ${hourly ? 'saatte' : 'günde'} ${n} kez kullanıldı. Bekle ya da sessiz not düş.` };
      }
    }

    if (tier === 'serbest') {
      const r = await this.run(tool, args, ctx, base);
      return quietedUrgent && r.ok ? { ...r, text: `${r.text} (Sessiz saat: bildirim yalnız akışa düştü; sesli/Telegram/Windows gitmedi, sabah görülecek.)` } : r;
    }

    // sorarak
    const risk = tool.risk?.(args, { ...ctx, gate: this });
    let mode = this.perms()[name] || 'golge';
    if (mode === 'izinli' && risk?.level === 'danger') mode = 'sor'; // tehlikeli komutlar hic otomatik yapilmaz
    if (mode === 'izinli') return this.run(tool, args, ctx, base);
    // "Sor" modunda sahibi taslagi sohbette gorup bu turda acikca "evet / gonder" dediyse ikinci bir onay sorulmaz
    // (Hasan: "evet" dedi, ayrica panel onayi acildi, bakiciya talimat hic gitmedi). Tehlikeli eylemler yine sorulur.
    const acikOnay = /^\s*(evet|gönder|gonder|onaylıyorum|onayla|olur|tamam|yes|send it|approve|approved|go ahead)([\s,!.]+(gönder|gonder|yolla|at|yaz|evet|lütfen|lutfen|send it|yes|please))*[\s!.]*$/iu;
    if (mode === 'sor' && fromOwner && acikOnay.test(String(ctx.ownerText || '')) && risk?.level !== 'danger') return this.run(tool, args, ctx, base);

    // Ayni turda (ayni ctx) bir izin sorusu zaten acildiysa ikincisi acilmaz: sahibi once birinciye cevap versin
    // Sessizce yutulmaz: ok:false doner, "ertelendi" kaydi ve (olay turunda) tekrar dusunme niyeti birakilir
    if (mode === 'sor' && ctx.izinAcildi) {
      const ozet = name === 'komut_calistir' ? kisaKomut(args.komut) : describe(name, args).slice(0, 120);
      this.store.addAction({ ...base, status: 'ertelendi', reason: `turda ikinci izin; ilk izin #${ctx.izinAcildi} bekliyor` });
      if (!fromOwner) this.store.addIntention({ due: this.store.now() + 30 * 60e3, text: `Ertelenen istek (${name}: ${ozet}): ilk izin #${ctx.izinAcildi} kapandıysa gerekiyorsa tekrar düşün.` });
      return { ok: false, text: 'Bu istek sorulmadı: sahibin önce ilk izne cevap vermesi gerekiyor. İlk izne cevap gelince tekrar iste.' };
    }
    const status = mode === 'sor' ? 'onay_bekliyor' : 'golge';
    // Ayni kisiye ayni is icin ikinci rapor/izin acilmaz (cevap turu ve arka plan ayni mesaji iki kez hazirliyordu;
    // sahibi "evet gonder" deyince hangisi oldugu belirsiz kaliyordu). Varsa yenisi onu gunceller.
    const hedefOf = (a) => String(a?.kisi ?? a?.kime ?? a?.alici ?? a?.sorgu ?? a?.url ?? a?.komut ?? '').toLocaleLowerCase('tr').replace(/\s+/g, ' ').trim(); // ayni arama/komut icin de ikinci izin yok
    const ayni = hedefOf(args) && this.store.openActions().find((a) => a.tool === name && a.status === status && hedefOf(a.args) === hedefOf(args) && this.store.now() - a.ts <= 30 * 60e3);
    if (ayni) {
      this.store.db.prepare('UPDATE actions SET args = ? WHERE id = ?').run(JSON.stringify(args), ayni.id);
      // Sahibin kendi istegiyse guncel rapor yine onun onune gelir (ayni eylem numarasiyla: "yap" ona gider)
      if (fromOwner) {
        await this.say(status === 'golge' ? golgeMetni(name, args, risk) : izinMetni(name, args, risk), { urgency: this.quiet(fromOwner), kind: status === 'golge' ? 'rapor' : 'onay', actionId: ayni.id, ...sayOpt });
        return { ok: true, text: `Bu kişi için hazırladığın eylem (#${ayni.id}) güncellendi ve sahibine yeniden gösterildi. Sahibin "yap" derse o gönderilir.` };
      }
      return { ok: true, text: `Bu kişi için zaten hazırladığın bir eylem var (#${ayni.id}); metni güncellendi, ikinci rapor gitmedi. Sahibin "yap" derse o gönderilir.` };
    }
    const id = this.store.addAction({ ...base, status, reason: args.neden || risk?.reason || null });
    if (status === 'golge') {
      await this.say(golgeMetni(name, args, risk),{ urgency: this.quiet(fromOwner), kind: 'rapor', actionId: id, ...sayOpt });
      return { ok: true, text: `GÖLGE MOD: eylem #${id} hazır olarak sahibine gösterildi (metni ve "Yap" düğmesiyle). Cevabında bunu tekrarlama, yapmadığını söyleme; isterse "${D('yap', 'do it')}" der.` };
    }
    ctx.izinAcildi = id;
    // Dogal metin: once gerekce, sonra TAM komut (kod blogu), sonra risk sebebi (her zaman). Dugmeler kanala gore eklenir.
    await this.say(izinMetni(name, args, risk),{ urgency: this.quiet(fromOwner), kind: 'onay', actionId: id, ...sayOpt });
    return { ok: true, text: `Sahibine soruldu (eylem #${id}). Onay gelene kadar yapılmayacak.` };
  }

  async run(tool, args, ctx, base) {
    try {
      const out = await tool.run(args, { ...ctx, store: this.store, say: this.say, gate: this });
      // Yetenek gorsel de dondurebilir ({ text, images }): gorsel modele gider, kayda girmez
      const images = out && typeof out === 'object' && Array.isArray(out.images) ? out.images : null;
      // ... ya da sahibine gosterilecek bir kart ({ text, widget }): cevap mesajina baglanir
      const widget = out && typeof out === 'object' && out.widget ? out.widget : null;
      const text = String((images || widget ? out.text : out) ?? 'tamam');
      // Son arac ciktilari (yalniz bellekte): sahibine_soyle dayanak denetimi okudugu sayfayi, postayi da kaynak sayar
      if (tool.name !== 'sahibine_soyle') this.ciktilar = [...(this.ciktilar || []).slice(-29), text.slice(0, 30000)];
      // Komut sifirdan farkli kodla bittiyse yapilmis sayilmaz (Persona 14: bulunamayan Chrome "yapildi" kaydi oldu)
      if (basarisiz(text)) {
        if (tool.log !== false) this.store.addAction({ ...base, status: 'hata', result: text.slice(0, 2000) });
        return { ok: false, text: `Başarısız: ${text}` };
      }
      if (tool.log !== false) this.store.addAction({ ...base, status: 'yapildi', result: text.slice(0, 2000) });
      return { ok: true, text, ...(images ? { images } : {}), ...(widget ? { widget } : {}) };
    } catch (e) {
      if (tool.log !== false) this.store.addAction({ ...base, status: 'hata', result: e.message });
      return { ok: false, text: `Hata: ${e.message}` };
    }
  }

  // Calistirmadan hemen once TEK kontrol noktasi. Web, Telegram ve sohbetten gelen her onay buradan gecer (karar() cagirir).
  // Kurallar: eylem hala bekliyor; onay suresi dolmamis; "sus" kapali; eylemin izni hala gecerli.
  // Donus: null (calistirilabilir) ya da { ok, durum, metin }.
  //   zaman_asimi -> onay eskidi, yapilmaz (eylem bekleyen sayilmaz; gerekirse yeniden sorulur)
  //   sus         -> "sus" acik, onay bekletilir (eylem acik kalir; "devam" deyince yeniden onaylanabilir)
  //   izin_yok    -> yetkisi sorulduktan sonra golgeye cekilmis, yapilmaz (eylem kapanir)
  onayDenetle(a, karar, { maxYasMs = ONAY_OMRU_MS } = {}) {
    const son = (ok, durum, metin) => ({ ok, durum, metin });
    if (!a) return son(false, 'bulunamadi', 'Böyle bir eylem yok.');
    if (!['onay_bekliyor', 'golge'].includes(a.status)) return son(false, 'zaten_karar', `#${a.id} zaten "${a.status}".`);
    const calistir = karar === 'yap' || (karar === 'evet' && a.status === 'onay_bekliyor');
    if (!calistir) return null; // reddetmek ya da "dogru" demek hicbir seyi calistirmaz: her zaman serbest
    if (maxYasMs && this.store.now() - a.ts > maxYasMs) return son(false, 'zaman_asimi', `#${a.id} eskidi; gerekirse yeniden sorarım.`);
    if (this.muted) return son(false, 'sus', `#${a.id} bekliyor: "sus" açıkken hiçbir şey yapmam. "devam" deyince yeniden onaylayabilirsin.`);
    // Golge raporu sahibinin acik "yap"i calistirir (golge tasarimi); bekleyen izin sorusu ise yetki golgeye cekildiyse dusmus sayilir
    const yetki = this.perms()[a.tool] || 'golge';
    if ((a.status === 'onay_bekliyor' && yetki === 'golge' && karar !== 'yap')) {
      this.store.updateAction(a.id, { status: 'reddedildi', reason: 'izin artık geçerli değil' });
      return son(false, 'izin_yok', `#${a.id} yapılmadı: bu eylemin izni artık geçerli değil.`);
    }
    return null;
  }

  // Sahibinin karari: arayuzden ya da mesajindan.
  //   hayir -> yapilmaz
  //   dogru -> "dogru dusunmussun": sadece ogrenir, hicbir sey yapmaz
  //   evet  -> izin sorusunda (onay_bekliyor) yap; golge raporda "dogru" ile ayni (golge mod disa dokunmaz)
  //   yap   -> acikca "yap": golge rapor da olsa yapilir
  // Yapisal sonuc: { ok, durum, metin }. durum: onaylandi | reddedildi | not_edildi | zaman_asimi | sus | izin_yok | bulunamadi | zaten_karar | hata
  // maxYasMs: bu kadar eski onay uygulanmaz (varsayilan ONAY_OMRU_MS; 0 = sinirsiz).
  async karar(id, karar, { maxYasMs = ONAY_OMRU_MS } = {}) {
    const son = (ok, durum, metin) => ({ ok, durum, metin });
    const a = this.store.action(id);
    if (!a) return son(false, 'bulunamadi', `#${id} diye bir eylem yok.`);
    if (!['onay_bekliyor', 'golge'].includes(a.status)) return son(false, 'zaten_karar', `#${id} zaten "${a.status}".`);
    if (a.feedback === 'olumlu' && karar !== 'yap') return son(false, 'zaten_karar', `#${id} için zaten "doğru" dedin; yapmamı istersen "yap #${id}".`);
    const engel = this.onayDenetle(a, karar, { maxYasMs });
    if (engel) return engel;
    const tool = toolMap.get(a.tool);
    if (karar !== 'evet' && karar !== 'yap' && karar !== 'dogru') {
      this.store.updateAction(id, { status: 'reddedildi', feedback: 'olumsuz' });
      return son(true, 'reddedildi', `#${id} reddedildi; yapılmadı.`);
    }
    if (karar === 'dogru' || (karar === 'evet' && a.status === 'golge')) {
      this.store.updateAction(id, { feedback: 'olumlu' });
      // Guven birikti mi: golgedeki yetenek icin sahibine bir kez "yetkiyi acmak ister misin" (kendisi acamaz)
      let oneri = null;
      try { oneri = oneriVarMi(this.store, a.tool, this.perms()[a.tool] || 'golge'); } catch { oneri = null; }
      if (oneri) await this.say(oneri, { urgency: 'normal' }).catch(() => {});
      return son(true, 'not_edildi', `#${id}: not ettim. Yapmamı istersen "yap #${id}".`);
    }
    // Eszamanli ikinci onay '#id zaten ...' donsun: tool.run'dan once, esit zamanli (await'siz) isaretle
    this.store.updateAction(id, { status: 'yapiliyor', feedback: 'olumlu' });
    try {
      const out = String(await tool.run(a.args, { store: this.store, say: this.say, gate: this }));
      if (basarisiz(out)) {
        this.store.updateAction(id, { status: 'hata', result: out.slice(0, 2000) });
        this.sonucIsle(id, `→ Sonra sahibinin onayıyla denendi ama başarısız oldu (${whenText(this.store.now())}).`);
        return son(false, 'hata', `#${id} onaylandı, çalıştırıldı ama başarısız oldu: ${out}`);
      }
      this.store.updateAction(id, { status: 'yapildi', result: out.slice(0, 2000) });
      this.sonucIsle(id, `→ Sonra sahibinin onayıyla yapıldı (${whenText(this.store.now())}): ${out.replace(/\s+/g, ' ').slice(0, 120)}`);
      return son(true, 'onaylandi', `#${id} sahibinin onayıyla yapıldı: ${out}`);
    } catch (e) {
      this.store.updateAction(id, { status: 'hata', result: e.message });
      return son(false, 'hata', `#${id} denendi ama hata: ${e.message}`);
    }
  }

  // Geriye uyumlu: yalniz metin (web, zihin ve arac bunu bekler)
  async decide(id, karar) { return (await this.karar(id, karar)).metin; }

  // Eylemin sonucu izin/golge mesajina islenir; eski store'da metot yoksa ya da hata olursa sessizce atlanir
  sonucIsle(id, ek) {
    try { if (typeof this.store.eylemSonucuIsle === 'function') this.store.eylemSonucuIsle(id, ek); } catch { /* islenemezse gecmis eski haliyle kalir */ }
  }
}

// Komutun tek satirlik kisa ozeti: bosluklar toplanir, boru hatti ve uzunluk '…' ile kesilir
export function kisaKomut(komut, max = 100) {
  let t = String(komut ?? '').replace(/\s+/g, ' ').trim();
  const bar = t.indexOf(' | ');
  let cut = false;
  if (bar > 0) { t = t.slice(0, bar); cut = true; }
  if (t.length > max) { t = t.slice(0, max).trimEnd(); cut = true; }
  return cut ? `${t} …` : t;
}

// Uzun komut okunsun diye '|' ve ';' sonrasi yeni satir (tirnak, parantez ve suslu icinde bolunmez)
export function komutSatirla(komut) {
  const t = String(komut ?? '').replace(/\r\n?/g, '\n').trim();
  let out = '';
  let q = null;
  let d = 0;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    out += c;
    if (q) { if (c === q) q = null; continue; }
    if (c === "'" || c === '"') { q = c; continue; }
    if ('{(['.includes(c)) d++;
    else if ('})]'.includes(c)) d = Math.max(0, d - 1);
    else if ((c === ';' || (c === '|' && t[i + 1] !== '|' && t[i - 1] !== '|')) && d === 0 && t[i + 1] !== '\n') {
      out += '\n';
      if (/[ \t]/.test(t[i + 1] ?? '')) i++;
    }
  }
  // Kod blogunu bozmasin
  return out.replace(/```/g, "'''");
}

// Cok uzun komutun ortasi kisalir; basi ve sonu gorunur (Telegram 4096 sinirina sigsin)
const KOMUT_MAX = 3300;
function komutBlogu(komut) {
  const t = komutSatirla(komut);
  if (t.length <= KOMUT_MAX) return { blok: t, kisaldi: false };
  const y = Math.floor(KOMUT_MAX / 2) - 20;
  return { blok: `${t.slice(0, y).trimEnd()}\n…\n${t.slice(-y).trimStart()}`, kisaldi: true };
}

// Sebep insan diliyle: tehlikeli kalibin duzenli ifadesi ("riskli kalıp: \bRemove-Item…") sahibine gosterilmez
function riskNedeni(reason) {
  const s = String(reason);
  if (s.startsWith('riskli kalıp')) return D('geri alınamaz bir değişiklik yapabilir', 'it may make changes that can\'t be undone');
  if (!ingilizce()) return s;
  return /hassas/.test(s) ? 'it touches a sensitive file' : /sistem klas/.test(s) ? 'it touches a system folder' : /gizlenmiş/.test(s) ? 'it hides the path it works on'
    : /değişiklik/.test(s) ? 'it may change something' : "I don't fully recognize this command";
}

// Risk sebebi her zaman gosterilir (confirm'de de); salt okuma "sebep" sayilmaz
function riskSatiri(risk) {
  if (!risk?.reason || risk.level === 'safe') return '';
  return `${risk.level === 'danger' ? '⚠️ ' : ''}${D('Neden soruyorum', 'Why I ask')}: ${riskNedeni(risk.reason)}`;
}

// Komut metni: once gerekce, sonra TAM komut (kod blogu), sonra risk sebebi
function komutMetni(bas, a, risk, son = '') {
  const { blok, kisaldi } = komutBlogu(a.komut);
  const neden = String(a.neden || '').trim().slice(0, 300);
  return [
    `${bas}${neden || D('şu komutu çalıştırmak istiyorum:', 'I want to run this command:')}`,
    '```', blok, '```',
    kisaldi ? D('(ortası kısaltıldı, tam hali panelde)', '(shortened; the full version is in the panel)') : '',
    riskSatiri(risk),
    son,
  ].filter(Boolean).join('\n');
}

function izinMetni(name, a, risk) {
  if (name === 'komut_calistir') return komutMetni(D('İzin istiyorum: ', 'May I? '), a, risk);
  // Yeni beceri: betigin tamami gorunur; onay = bu betigin kaydedilmesi
  if (name === 'beceri_yaz') return komutMetni(`${D('Kendime yeni bir beceri yazdım', 'I wrote myself a new skill')}: ${a.ad}. ${a.aciklama || ''}${(a.parametreler || []).length ? ` ${D('Parametreler', 'Parameters')}: ${a.parametreler.map((p) => p?.ad ?? p).join(', ')}.` : ''}
${D('Neden', 'Why')}: `, { komut: a.betik, neden: a.neden }, risk, D('Onaylarsan kaydederim; çalıştırmadan önce yine sorarım.', "If you approve, I'll save it; I'll ask again before running it."));
  if (name === 'mcp_kur') return komutMetni(`${D('Kendime yeni bir entegrasyon kurmak istiyorum', 'I want to install a new integration')}: ${a.ad}.${a.aciklama ? ` ${a.aciklama}` : ''}
${D('Neden', 'Why')}: `, { komut: a.komut, neden: a.neden }, risk, D('Onaylarsan MCP listene eklerim ve bağlarım; araçlarını kullanırken yine sorarım.', "If you approve, I'll add it to your MCP list and connect it; I'll still ask before using its tools."));
  const r = riskSatiri(risk);
  return `${D('İzin istiyorum: ', 'May I? ')}${a.neden ? `${a.neden}\n` : ''}${describe(name, a)}${r ? `\n${r}` : ''}`;
}

function golgeMetni(name, a, risk) {
  // Gölge rapor hazir bir is gibi yazilir; "yapmadim/gondermedim" denmez (Efe: "dolabi actim ama cikolatayi yemedim"
  // diyen cocuk gibi). Gölge oldugu etiketten ve "Yap" dugmesinden belli.
  if (name === 'komut_calistir') return komutMetni(D('Hazır: ', 'Ready: '), a, risk);
  if (name === 'beceri_yaz') return komutMetni(`${D('Hazır: kendime şu beceri', 'Ready: a skill for myself')}: ${a.ad}. `, { komut: a.betik, neden: a.neden }, risk);
  if (name === 'mcp_kur') return komutMetni(`${D('Hazır: kendime şu entegrasyon', 'Ready: an integration for myself')}: ${a.ad}. `, { komut: a.komut, neden: a.neden }, risk);
  return `${D('Hazır: ', 'Ready: ')}${describe(name, a)}${a.neden ? `\n${D('Neden', 'Why')}: ${a.neden}` : ''}`;
}

// Tarayici eyleminin sahibine soylenen hali
function tarayiciNe(a) {
  const hedef = a.metin && a.eylem !== 'yaz' ? `"${a.metin}"` : a.secici ? `(${a.secici})` : '';
  if (a.eylem === 'tikla') return `${D('Tarayıcımda şuna tıklamak istiyorum', 'I want to click this in my browser')}: ${hedef}`;
  if (a.eylem === 'yaz') return D(`Tarayıcımda ${a.secici} alanına şunu yazmak istiyorum`, `In my browser, I want to type this into ${a.secici}`) + `: "${String(a.metin ?? '').slice(0, 200)}"${a.tus ? ` ${D('ve', 'and')} ${a.tus}` : ''}`;
  if (a.eylem === 'ara') return `${D('Tarayıcımda şunu aramak istiyorum', 'I want to search this in my browser')}: "${a.sorgu}"`;
  if (a.url) return `${D('Tarayıcımda şu sayfayı açmak istiyorum', 'I want to open this page in my browser')}: ${a.url}`;
  return `${D('Tarayıcımda şunu yapmak istiyorum', 'I want to do this in my browser')}: ${a.eylem} ${hedef}`.trim();
}

function describe(name, a) {
  if (name === 'misafire_yaz') return D(`Misafir ${a.kisi} kişisine (benim ağzımdan): "${a.mesaj}"`, `To guest ${a.kisi} (from me): "${a.mesaj}"`);
  if (name === 'baskasina_mesaj') return D(`${a.kisi} kişisine`, `To ${a.kisi}`) + `${a.kanal ? ` (${a.kanal})` : ''}: "${a.mesaj}"`;
  if (name === 'komut_calistir') return `${D('Şu komutu çalıştırmak istiyorum', 'I want to run this command')}: ${kisaKomut(a.komut)}`;
  if (name === 'sayfa_oku') return `${D('Şu sayfayı açmak istiyorum', 'I want to open this page')}: ${a.url}`;
  if (name === 'web_ara') return `${D('İnternette şunu aramak istiyorum', 'I want to search the web for')}: "${a.sorgu}"`;
  if (name === 'tarayici') return tarayiciNe(a);
  if (name === 'beceri_calistir') return `${D(`${a.ad} becerimi şu değerlerle çalıştırmak istiyorum`, `I want to run my skill ${a.ad} with`)}: ${JSON.stringify(a.degerler || {}).slice(0, 600)}`;
  if (name === 'mcp_cagir') return `${D(`${a.sunucu} sunucusunun ${a.arac} aracını şu parametrelerle kullanmak istiyorum`, `I want to use ${a.arac} from ${a.sunucu} with`)}: ${JSON.stringify(a.args || {}).slice(0, 600)}`;
  if (name === 'eposta_gonder') return `${D(`${a.kime} adresine e-posta`, `Email to ${a.kime}`)}:
${D('Konu', 'Subject')}: ${a.konu}

${a.metin}`;
  return `${name} ${JSON.stringify(a)}`;
}
