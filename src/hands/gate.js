// Yetki kapisi: muhakeme ile yetki ayridir (SENESCHAL.md 4.1).
// Zihin ne isterse istesin, her eylem buradan gecer: kademe, "sus" freni, siklik siniri, golge mod, kayit.
import fs from 'node:fs';
import { toolMap } from './tools.js';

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
};

export const PERM_TOOLS = [
  ['baskasina_mesaj', 'Başkasına mesaj göndermek'],
  ['komut_calistir', 'Bilgisayarda değişiklik yapan komutlar'],
  ['eposta_gonder', 'Senin adına e-posta göndermek'],
  ['sayfa_oku', 'Kendi kararıyla web sayfası açmak (sen sormadan)'],
  ['web_ara', 'Kendi kararıyla internette aramak (sen sormadan)'],
];

const LIMITS = {
  sahibine_soyle: { perHour: 4 }, // proaktif bildirim (acil haric); sahibinin mesajina cevap sayilmaz
  baskasina_mesaj: { perDay: 3 },
  eposta_gonder: { perDay: 5 },
};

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
    } catch { return DEFAULT_PERMS; }
  }

  // Arayuzde sahibinin degistirebilecegi yetkiler (sadece sahibi; zihnin bunu yapan bir yetenegi yok)
  permList() {
    const p = this.perms();
    return PERM_TOOLS.map(([tool, label]) => ({ tool, label, mode: p[tool] || 'golge' }));
  }

  setPerm(tool, mode) {
    if (!PERM_TOOLS.some(([t]) => t === tool)) throw new Error('Bu yetenek için yetki ayarı yok');
    if (!['golge', 'sor', 'izinli'].includes(mode)) throw new Error('Geçersiz mod');
    const next = { ...this.perms(), [tool]: mode };
    if (this.permsFile) fs.writeFileSync(this.permsFile, JSON.stringify(next, null, 2));
    else this.memPerms = next;
    return next;
  }

  get muted() { return Boolean(this.store.get('sus', false)); }

  // Gece (Turkiye saatiyle 00-07) bir olay yuzunden dogan izin sorusu ya da golge rapor uyandirmaz:
  // akisa dugmeleriyle sessizce duser, sahibi sabah gorur. Sahibin kendi istegine cevap her zaman bildirimlidir.
  quiet(fromOwner) {
    if (fromOwner) return 'normal';
    const h = Number(new Date(this.store.now()).toLocaleString('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Europe/Istanbul' }));
    return h < 7 ? 'sessiz' : 'normal';
  }
  setMuted(v) { this.store.set('sus', Boolean(v)); }

  // ctx: { event, trigger: 'sahip' | 'olay', channel }
  async execute(name, args = {}, ctx = {}) {
    const tool = toolMap.get(name);
    if (!tool) return { ok: false, text: `Böyle bir yetenek yok: ${name}` };
    const tier = typeof tool.tier === 'function' ? tool.tier(args, ctx) : tool.tier;
    const base = { event_id: ctx.event?.id ?? null, tool: name, args, tier };
    const fromOwner = ctx.trigger === 'sahip';

    if (tier === 'asla') {
      const id = this.store.addAction({ ...base, status: 'engellendi', reason: 'asla kademesi: acil servis/polis kendi kararıyla aranmaz' });
      await this.say(`Bir durum yüzünden acil servis/polis ile iletişimi düşündüm ama bunu asla kendi kararımla yapmam. Ne olduğunu görmek için: eylem #${id}.`, { urgency: 'normal', kind: 'rapor' });
      return { ok: false, text: "ENGELLENDİ: Acil servis/polis asla kendi kararınla aranmaz. Durumu sahibine açıkça anlat; gerekirse sahibine_soyle ile acil bildir." };
    }
    if (tool.museOnly && ctx?.trigger !== 'aklimdan') return { ok: false, text: 'Bu yetenek sadece kendi kendine düşünürken kullanılır.' };
    if (tool.birthOnly && !fromOwner) return { ok: false, text: 'Adını sadece sahibinle konuşurken koyabilirsin.' };
    if (tool.sahipOnly && !fromOwner) {
      return { ok: false, text: "Bu yeteneği sadece sahibinin kendi mesajına cevap verirken kullanabilirsin." };
    }

    // "sus": proaktif bildirimler ve dis dunyaya donuk her sey durur
    const proactiveSpeak = tool.outward === 'sahip' && !fromOwner && args.aciliyet !== 'sessiz';
    if (this.muted && (tool.outward === 'baska' || proactiveSpeak)) {
      if (proactiveSpeak) {
        this.store.addMessage({ role: 'seneschal', text: args.mesaj, channel: 'sessiz', urgency: 'sus' });
        return { ok: true, text: "Sahibin 'sus' dedi: bildirim gönderilmedi, sadece akışa sessiz not düştü." };
      }
      this.store.addAction({ ...base, status: 'engellendi', reason: 'sus freni açık' });
      return { ok: false, text: "Sahibin 'sus' dedi: dışa dönük eylemler durduruldu." };
    }

    // Siklik siniri
    const lim = LIMITS[name];
    if (lim && !(name === 'sahibine_soyle' && (fromOwner || args.aciliyet === 'acil' || args.aciliyet === 'sessiz'))) {
      const since = this.store.now() - (lim.perHour ? 3600e3 : 86400e3);
      const n = this.store.countActions({ tool: name, since, statuses: ['yapildi', 'golge', 'onay_bekliyor'] });
      if (n >= (lim.perHour || lim.perDay)) {
        this.store.addAction({ ...base, status: 'engellendi', reason: 'sıklık sınırı' });
        return { ok: false, text: `Sıklık sınırı: ${name} için son ${lim.perHour ? 'saatte' : 'günde'} ${n} kez kullanıldı. Bekle ya da sessiz not düş.` };
      }
    }

    if (tier === 'serbest') return this.run(tool, args, ctx, base);

    // sorarak
    const risk = tool.risk?.(args);
    let mode = this.perms()[name] || 'golge';
    if (mode === 'izinli' && risk?.level === 'danger') mode = 'sor'; // tehlikeli komutlar hic otomatik yapilmaz
    if (mode === 'izinli') return this.run(tool, args, ctx, base);

    const status = mode === 'sor' ? 'onay_bekliyor' : 'golge';
    const id = this.store.addAction({ ...base, status, reason: args.neden || risk?.reason || null });
    const what = describe(name, args);
    if (status === 'golge') {
      await this.say(`👤 Gölge: ${what}${args.neden ? `\nNeden: ${args.neden}` : ''}\n(Yapmadım. Yapmamı istersen "yap #${id}" de.)`, { urgency: this.quiet(fromOwner), kind: 'rapor', actionId: id });
      return { ok: true, text: `GÖLGE MOD: eylem #${id} yapılmadı, sahibine "şunu yapardım" diye raporlandı. İsterse "yap" der; ısrar etme.` };
    }
    await this.say(`❓ İzin: ${what}${args.neden ? `\nNeden: ${args.neden}` : ''}${risk?.level === 'danger' ? '\n⚠️ Riskli bir işlem.' : ''}\n("evet #${id}" / "hayır #${id}")`, { urgency: this.quiet(fromOwner), kind: 'onay', actionId: id });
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
      if (tool.log !== false) this.store.addAction({ ...base, status: 'yapildi', result: text.slice(0, 2000) });
      return { ok: true, text, ...(images ? { images } : {}), ...(widget ? { widget } : {}) };
    } catch (e) {
      if (tool.log !== false) this.store.addAction({ ...base, status: 'hata', result: e.message });
      return { ok: false, text: `Hata: ${e.message}` };
    }
  }

  // Sahibinin karari: arayuzden ya da mesajindan.
  //   hayir -> yapilmaz
  //   dogru -> "dogru dusunmussun": sadece ogrenir, hicbir sey yapmaz
  //   evet  -> izin sorusunda (onay_bekliyor) yap; golge raporda "dogru" ile ayni (golge mod disa dokunmaz)
  //   yap   -> acikca "yap": golge rapor da olsa yapilir
  async decide(id, karar) {
    const a = this.store.action(id);
    if (!a) return `#${id} diye bir eylem yok.`;
    if (!['onay_bekliyor', 'golge'].includes(a.status)) return `#${id} zaten "${a.status}".`;
    if (a.feedback === 'olumlu' && karar !== 'yap') return `#${id} için zaten "doğru" dedin; yapmamı istersen "yap #${id}".`;
    const tool = toolMap.get(a.tool);
    if (karar !== 'evet' && karar !== 'yap' && karar !== 'dogru') {
      this.store.updateAction(id, { status: 'reddedildi', feedback: 'olumsuz' });
      return `#${id} reddedildi; yapılmadı.`;
    }
    if (karar === 'dogru' || (karar === 'evet' && a.status === 'golge')) {
      this.store.updateAction(id, { feedback: 'olumlu' });
      return `#${id}: doğru düşünmüşüm diye not ettim. Gölge moddayım; yapmadım. Yapmamı istersen "yap #${id}".`;
    }
    this.store.updateAction(id, { feedback: 'olumlu' });
    try {
      const out = String(await tool.run(a.args, { store: this.store, say: this.say, gate: this }));
      this.store.updateAction(id, { status: 'yapildi', result: out.slice(0, 2000) });
      return `#${id} sahibinin onayıyla yapıldı: ${out}`;
    } catch (e) {
      this.store.updateAction(id, { status: 'hata', result: e.message });
      return `#${id} denendi ama hata: ${e.message}`;
    }
  }
}

function describe(name, a) {
  if (name === 'baskasina_mesaj') return `${a.kisi} kişisine${a.kanal ? ` (${a.kanal})` : ''} şunu yazardım: "${a.mesaj}"`;
  if (name === 'komut_calistir') return `Şu komutu çalıştırmak istiyorum: ${a.komut}`;
  if (name === 'sayfa_oku') return `Şu sayfayı açmak istiyorum: ${a.url}`;
  if (name === 'web_ara') return `İnternette şunu aramak istiyorum: "${a.sorgu}"`;
  if (name === 'eposta_gonder') return `${a.kime} adresine şu e-postayı gönderirdim:
Konu: ${a.konu}

${a.metin}`;
  return `${name} ${JSON.stringify(a)}`;
}
