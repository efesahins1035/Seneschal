// Zihin dongusu: olaylari dikkatten gecirir, onemlileri dusunur, kendine biraktigi notlari zamaninda geri getirir.
// sahibinin mesajlari sira beklemez; dogrudan konusma moduna gider.
import { TZ } from '../core/zaman.js';
import { D } from '../core/dil.js';
import { triage } from './attention.js';
import { think } from './think.js';
import { isBorn } from '../core/identity.js';
import { reflect, shouldReflect } from './reflect.js';
import { muse } from './muse.js';
import { closedUnsummarized, summarize, ozetsizKapat } from './sessions.js';
import { kesintiMi, icerikHatasi } from './kesinti.js';
import { isCoding } from './coding.js';
import { ayar } from '../core/ayar.js';
import { isHazard } from './hazard.js';
import { imageData } from '../channels/attachments.js';
import { log } from '../core/log.js';
import { isPas, whenText } from './context.js';
import { sonrakiTekrar } from '../core/zaman.js';
import { insanCumlesi, icIs } from '../hands/tools.js';
import { olayGeldi, denetle, gunlukOgren } from './beklenti.js';
import { yillikDenetle } from './yillik.js';
import { pencereOf } from './pencere.js';
import { projeSec } from './proje-sec.js';
import { gecenKisiler, tekilYakinlar } from './gecen-kisi.js';

// Kalp atisi bu sure gelmezse Senecharm biter (gizli sekmede zamanlayicilar dakikada bire iner)
const SENECHARM_ZAMAN_ASIMI = 3 * 60e3;

const CMD = {
  // Ingilizce karsiliklar da tanınır (stop / resume / yes #12 ...): kurulum dili ne olursa olsun
  sus: /^\s*(?:(?:bi|bir|lütfen|lutfen|please)\s+)?(sus|sessiz ol|kes sesini|dur|stop|stop talking|shut up|pause|be quiet|quiet|hush)(?:\s+(?:artık|artik|lütfen|lutfen|ya|please|now))?\s*[.!]*\s*$/iu,
  // Yalniz susturulmusken komuttur; yoksa "devam" anlatmayi surdur demektir ve zihne gider
  devam: /^\s*(devam|devam et|konuşabilirsin|konusabilirsin|sesini aç|sesini ac|resume|unpause|you can talk)(?:\s+(?:artık|artik|now))?\s*[.!]*\s*$/iu,
  // Kelime sonu Turkce harfleri de tanimali: \b "yapılmasın"i "yap" + "ılmasın" diye boler
  karar: /^\s*(evet|onay(la)?|olur|yap|gönder|gonder|hayır|hayir|yapma|iptal|yes|ok|okay|approve|don'?t|do|send|no|cancel|decline)(?![\p{L}\p{N}'])[\s,:]*#\s*(\d+)(?!\d)/iu,
  // Numarasiz kisa cevap ("evet", "hayir kalsin"): yalniz tam 1 bekleyen izin varsa ona uygulanir
  // "unut bunu", "soylemedim say": onceki mesaj sohbet gecmisinden de silinir (store.unutMesaj)
  unut: /(^|[^\p{L}])(unut (bunu|onu|şunu|sunu|bunları|bunlari|söylediğimi|soyledigimi|dediğimi|dedigimi)|(bunu|onu) unut|söylemedim say|soylemedim say|duymamış ol|duymamis ol|forget (that|this|what i said))(?![\p{L}])/iu,
  yalinEvet: /^\s*(evet|olur|onayla|onay|yap|gönder|gonder|yes|yeah|yep|sure|send|approve|do it|send it|go ahead)([\s,]+(yap|et|gönder|gonder|lütfen|lutfen|please|do it|send it))?[\s.!]*$/iu,
  yalinHayir: /^\s*(hayır|hayir|yapma|iptal|vazgeç|vazgec|no|nope|cancel|don'?t|never ?mind)([\s,]+(kalsın|kalsin|yapma|lütfen|lutfen|et|thanks|thank you|do it|send it))?[\s.!]*$/iu,
};

const INGILIZCE_KOMUT = /^\s*(?:please\s+)?(stop|shut up|pause|be quiet|quiet|hush|resume|unpause|you can talk)\b/i;

// Onayla gercekten yapilan eylemi model "yapilmadi / gonderilmedi / yap de" diye inkar ederse cevap yapilanla degisir.
// Persona 15 #7: e-posta gitti, sistem notu acikti; model yine "henuz gonderilmedi, yap demen gerekiyor" dedi.
const INKAR = /(?<![\p{L}])(gönderilmedi|yapılmadı|gitmedi|gönderemedim|yapamadım|doğrulayamıyorum)(?![\p{L}])|\b((was|has|have|is) ?n['’]?o?t (been )?(sent|done|executed|run|deleted)|(could|did) ?n['’]?o?t (send|do|run|delete) it|not (sent|done) yet)\b|["“]yap["”]\s+(demen|dersen|de(?![\p{L}]))/iu;
export function inkarDuzelt(metin, yapilan) {
  if (!yapilan || !INKAR.test(String(metin))) return metin;
  const sonuc = String(yapilan).replace(/^.*?onayıyla yapıldı:\s*/s, '').replace(/\s+/g, ' ').trim().slice(0, 200);
  return sonuc ? `${D('Tamam, yapıldı', 'Done')}: ${sonuc}` : D('Tamam, yapıldı.', 'Done.');
}

// Karar kelimesi -> gate.decide karari. yap: gercekten yap | evet: izin sorusunda yap | digerleri: yapma
function kararOf(word) {
  const w = word.toLocaleLowerCase('tr');
  return /^(yap|gönder|gonder|do|do it|send|send it)$/.test(w) ? 'yap' : /^(evet|onay|onayla|olur|yes|yeah|yep|sure|ok|okay|approve|go ahead)$/.test(w) ? 'evet' : 'hayir';
}

// Adimin kisa ozeti: yetenegin en anlamli argumani (kisi, konu, sorgu...), uzun metinler kirpilir
function argSummary(args = {}) {
  const v = args.kisi ?? args.sorgu ?? args.baslik ?? args.bilgi ?? args.yol ?? args.url ?? args.komut ?? args.mesaj ?? args.dusunce ?? args.konu ?? Object.values(args).find((x) => typeof x === 'string');
  return v == null ? '' : String(v).replace(/\s+/g, ' ').slice(0, 80);
}

export class Mind {
  // projeSecici: sahip turundan sonra sohbeti projeye ceken arka plan cagrisi (app.js acar; sahte modelli testler acmaz)
  constructor({ store, bus, llm, gate, say, tickMs = 20000, settleMs = 3000, projeSecici = false }) {
    this.projeSecici = projeSecici;
    Object.assign(this, { store, bus, llm, gate, say, tickMs, settleMs });
    // Iki sira: sahibiyle konusma hicbir arka plan isini (olay suzme, ic ses, yansitma) beklemez.
    // Eskiden tek siraydi; takilan tek bir arka plan model cagrisi sahibinin mesajlarini dakikalarca bekletti.
    this.queue = Promise.resolve();
    this.bgQueue = Promise.resolve();
    this.inbox = []; // cevaplanmayi bekleyen sahip mesajlari (art arda yazilanlar birlikte cevaplanir)
    this.backoff = 0;
    this.busy = false;
  }

  start() {
    this.timer = setInterval(() => this.tick(), this.tickMs);
    this.timer.unref?.();
    // Beklenti zihni: gelen olay bekleneni karsiliyorsa model cagrilmadan kapanir (zihnin olayi dusunmesinden once)
    this.bus.on('event', (ev) => { try { olayGeldi(this.store, ev); } catch (e) { log.warn('Beklenti:', e.message); } });
    // Acil olay hemen; digerleri kisa bir bekleyisten sonra (ayni anda inen dosyalar birlikte dusunulsun).
    // Duzenli tik sadece yedek ve zamani gelen notlar icin.
    this.bus.on('event', (ev, { urgent }) => {
      if (urgent) return this.tick();
      clearTimeout(this.soon);
      this.soon = setTimeout(() => this.tick(), this.settleMs);
      this.soon.unref?.();
    });
    this.first = setTimeout(() => this.tick(), 1500);
    this.first.unref?.();
  }
  stop() { this.stopped = true; clearInterval(this.timer); clearTimeout(this.first); clearTimeout(this.soon); }

  // Senecharm: sahibi tam ekran arayuzdeyken arka plan bekler. Gelen olaylar kayitli kalir ('yeni'), ic ses ve
  // yansitma durur; tehlike beklemez. Arayuz kalp atisi gonderir; gelmezse (sekme kapandi) kendiliginden biter.
  // Bitince biriken olaylar hemen islenir.
  senecharmAcik(now = Date.now()) { return Boolean(this.senecharmSon && now - this.senecharmSon < SENECHARM_ZAMAN_ASIMI); }
  senecharm(acik) {
    const once = this.senecharmAcik();
    this.senecharmSon = acik ? Date.now() : 0;
    const simdi = this.senecharmAcik();
    if (once !== simdi) {
      log.info(simdi ? 'Senecharm açıldı: arka plan bekliyor.' : 'Senecharm kapandı: biriken olaylar işleniyor.');
      this.bus.ui({ type: 'senecharm', acik: simdi });
      if (!simdi && !this.stopped) Promise.resolve().then(() => this.tick()).catch(() => {});
    }
    return simdi;
  }

  // Sahibiyle konusma sirasi: bir seferde tek cevap
  serial(fn) {
    const p = this.queue.then(fn, fn);
    this.queue = p.catch(() => {});
    return p;
  }
  // Arka plan sirasi: olaylar, ic ses, yansitma (birbirini bekler, sahibini beklemez)
  bg(fn) {
    const p = this.bgQueue.then(fn, fn);
    this.bgQueue = p.catch(() => {});
    return p;
  }

  // ---------- Sahip konusuyor ----------
  // ekler: sohbete eklenen gorseller (data/gelen/sohbet altina goreli yollar)
  // sesli: sahibi bunu bilgisayarda sesli soyledi (pet/panel mikrofonu); cevap hoparlorden okunur
  // olcum: sesli turun zamanlari ({ t0, yaziBitti }; core/olcum.js), cevaba kadar tasinir
  // oturum: mesaj aktif panel sohbeti yerine bu sohbete yazilir (or. Senecharm'in kendi sohbeti); cevap da oraya gider
  hear(text, channel = 'web', { ekler = [], sesli = false, olcum = null, oturum = null } = {}) {
    const msg = this.store.addMessage({ role: 'sahip', text, channel, oturum });
    if (ekler.length) this.store.setMessageMeta(msg.id, { ekler });
    if (sesli) this.store.setMessageMeta(msg.id, { sesli: true });
    this.bus.ui({ type: 'message', role: 'sahip', text, channel, ekler, oturum: msg.oturum ?? null, ...(sesli ? { sesli: true } : {}) });
    // "sus" sira beklemez: o anda susar (cevabi sonra gelir)
    if (CMD.sus.test(text)) { this.gate.setMuted(true); this.bus.ui({ type: 'state', sus: true }); }
    if (CMD.unut.test(text) && this.store.unutMesaj(msg.id)) { this.gate?.services?.unutuldu?.(); this.bus.ui({ type: 'refresh' }); }
    this.inbox.push({ text, channel, id: msg.id, ekler, oturum: msg.oturum, sesli: Boolean(sesli), olcum });
    // Araya girme: cevap yazilirken yeni mesaj gelirse yarim cevap kesilir; hepsi birlikte okunup bastan cevaplanir
    // (insan gibi: "dur, sunu da soyleyeyim" denince eski cevabi bitirmekte israr etmez)
    if (this.current && !this.current.ac.signal.aborted) this.current.ac.abort(new Error('Sahibin yeni mesaj yazdı'));
    return this.serial(() => this.drain());
  }

  // Arayuzdeki "Durdur": suren sahip turunu iptal eder (araya girmeden farki: mesajlar yeniden cevaplanmaz). Durdurulacak tur varsa true.
  durdur() {
    const c = this.current;
    if (!c || c.ac.signal.aborted) return false;
    c.ac.abort(Object.assign(new Error('Sahibi durdurdu'), { durdur: true }));
    return true;
  }

  // Her hear() kendi drain'ini siraya koyar; sirasi gelen drain o ana kadar biriken mesajlari alir.
  // Bekleyen mesajlar: insan gibi hepsini okuyup tek cevap verir ("whatsappta" / "whatsapp taki notepad" /
  // "whatsapp notepadde" icin uc ayri cevap yigmaz). Komutlar (sus, devam, "yap #12") tek tek islenir.
  async drain() {
    if (!this.inbox.length) return null; // onceki bir topluca cevapta cevaplandi
    const bekliyor = this.pendingAsks().length > 0 || this.sonGolgeler().length > 0;
    const isCmd = (m) => CMD.sus.test(m.text) || CMD.devam.test(m.text) || CMD.karar.test(m.text) || (bekliyor && this.yalinKarar(m.text) && this.yalinHedef(m.id));
    if (isCmd(this.inbox[0])) {
      const m = this.inbox.shift();
      const r = await this.respond(m.text, m.channel, m.id, { oturum: m.oturum });
      return r;
    }
    const n = this.inbox.findIndex(isCmd);
    return this.answerBatch(this.inbox.splice(0, n < 0 ? this.inbox.length : n));
  }

  // Bir ya da birkac (art arda yazilmis ya da araya girilmis) mesaja tek cevap
  answerBatch(batch) {
    const last = batch.at(-1);
    const text = batch.map((m) => m.text).join('\n');
    const kesik = this.kesik;
    this.kesik = null;
    const notes = [];
    if (kesik) notes.push(`Sen cevap yazarken sahibin yeni mesaj yazdı; yarım kalan cevabını bıraktın.${kesik.adimlar.length ? ` O yarım cevapta zaten şunları yaptın, tekrar yapma: ${kesik.adimlar.map((a) => `${a.ad}${a.ozet ? ` (${a.ozet})` : ''}`).join(', ')}.` : ''}`);
    if (batch.length > 1) notes.push(`Sahibin bu ${batch.length} mesajı art arda yazdı. Hepsini birlikte oku; sondakiler öncekileri düzeltiyor ya da tamamlıyor olabilir. Tek ve tutarlı bir cevap ver; her birine ayrı cevap verme.`);
    const ekler = batch.flatMap((m) => m.ekler || []);
    if (ekler.length) notes.push(`Sahibin ${ekler.length} görsel gönderdi; görsel(ler) bu mesajda. Ne gördüğünü kısaca söyle ve sorusuna ona göre cevap ver; okuyamadığın ya da emin olmadığın yeri uydurma.`);
    // Son mesaj sesliyse cevap hoparlorden okunur: konusur gibi kisa
    const sesli = Boolean(last.sesli);
    if (sesli) notes.push('Sahibin bunu bilgisayarda sesli söyledi (yazıya çevrildi, birkaç kelime yanlış duyulmuş olabilir). Cevabın yüksek sesle okunacak. Kesin sınır: en fazla 2 cümle ve 35 kelime, konuşur gibi; liste, başlık, bağlantı, kod yok, "Kısaca:" gibi giriş yok. Konu uzunsa özünü söyle ve ayrıntıyı isteyip istemediğini sor.');
    return this.answer(text, last.channel, batch[0].id, notes.length ? `\n\n[Sistem: ${notes.join(' ')}]` : '', { metaId: last.id, oturum: last.oturum, batch, kesikAdimlar: kesik?.adimlar || [], ekler, sesli, olcum: sesli ? last.olcum : null });
  }

  // retry: model kesintisinde cevapsiz kalan bir mesaji, model donunce yeniden cevapliyor
  async respond(text, channel, messageId = null, { retry = false, oturum = null, asil = null } = {}) {
    oturum ??= this.oturumOf(messageId);
    const reply = async (t) => { await this.say(t, { urgency: 'cevap', channel, oturum }); return t; };
    if (retry) return this.answer(text, channel, messageId, '\n\n[Sistem: Bu mesaja model bağlantısı kesik olduğu için zamanında cevap veremedin; şimdi cevapla. Mesajda bir onay kararı varsa o zaten uygulandı.]', { retry, oturum, asil, ekler: asil?.ekler || [] });
    if (CMD.sus.test(text)) {
      this.gate.setMuted(true);
      this.bus.ui({ type: 'state', sus: true });
      if (INGILIZCE_KOMUT.test(text)) return reply("Okay, I'm quiet. No notifications and no outward actions; I'm only taking quiet notes. Say 'resume' and I'm back.");
      return reply("Tamam, sustum. Bildirim ve dışa dönük eylem yok; sadece sessizce not alıyorum. 'devam' dersen açılırım.");
    }
    if (CMD.devam.test(text) && this.gate.muted) {
      this.gate.setMuted(false);
      this.bus.ui({ type: 'state', sus: false });
      return reply(INGILIZCE_KOMUT.test(text) ? "I'm here." : 'Buradayım.');
    }
    let note = '';
    let yapilan = null;
    const yalin = this.yalinKarar(text);
    // Yalin "evet/hayir" yalniz hemen onceki Seneschal mesaji o iznin sorusuysa izne uygulanir; yoksa normal sohbettir
    const hedef = yalin ? this.yalinHedef(messageId) : null;
    const k = text.match(CMD.karar) || (hedef ? [text, yalin, null, String(hedef.id)] : null);
    if (k) {
      // Kelimenin tamami: "yapma" da "yap" ile baslar ama hayir demektir.
      // yap: gercekten yap | evet: izin sorusunda yap (golge raporda sadece "not ettim") | digerleri: yapma
      // Golge raporun hemen ardindan yalin "evet / gonder": sahibi gercekten yapilmasini istiyor ("yap #id" gibi)
      const karar = hedef?.status === 'golge' && /^(evet|olur|onay|onayla|yap|gönder|gonder|yes|yeah|yep|sure|send|approve|do it|send it|go ahead)$/i.test(String(yalin)) ? 'yap' : kararOf(k[1]);
      const out = await this.gate.decide(Number(k[3]), karar);
      // Persona 15: e-posta onayla gercekten gitti ("Gönderildi"), model adres tuhaf diye "dogrulayamiyorum" dedi ve 4 kez hatirlatti
      const yapildi = /onayıyla yapıldı/.test(String(out)) ? ' Bu eylem gerçekten yapıldı; sonucu olduğu gibi söyle, "yapılmadı" ya da "doğrulayamıyorum" deme. Bir kuşkun varsa yapıldığını söyledikten sonra ekle.' : '';
      note = `\n\n[Sistem: Sahibinin kararı uygulandı → ${out}.${yapildi} Bu tepkiden genel bir ders çıkıyorsa tepki_kaydet ile yaz; sonra kısaca cevap ver.]`;
      if (yapildi) yapilan = String(out);
    }
    return this.answer(text, channel, messageId, note, { oturum, yapilan });
  }

  // Cevap bekleyen izin sorulari (golge raporlar degil: yalin "evet" onlara uygulanmaz)
  pendingAsks() { return this.store.openActions().filter((a) => a.status === 'onay_bekliyor'); }

  // Yalin cevabin hedefi: sahibin mesajindan onceki SON Seneschal mesaji bekleyen bir iznin sorusuysa (meta.actionId),
  // araya baska Seneschal mesaji girmemisse ve soru en fazla 30 dk onceyse o izin; degilse null.
  yalinHedef(messageId) {
    const son = this.store.db.prepare(`SELECT ts, meta FROM messages WHERE role = 'seneschal' ${messageId != null ? 'AND id < ?' : ''} ORDER BY id DESC LIMIT 1`).get(...(messageId != null ? [messageId] : []));
    if (!son) return null;
    let meta = null;
    try { meta = son.meta ? JSON.parse(son.meta) : null; } catch { /* bozuk meta: hedef yok */ }
    if (meta?.actionId != null) {
      if (this.store.now() - son.ts > 30 * 60e3) return null;
      return this.pendingAsks().find((a) => a.id === Number(meta.actionId)) || this.sonGolgeler().find((a) => a.id === Number(meta.actionId)) || null;
    }
    return this.golgeArdindan(messageId);
  }
  // Golge rapor, sahibinin istegine verilen cevaptan ONCE gider ("👤 Golge: ... yazardim" + "Mesaj hazir, gonder dersen yollarim").
  // Son mesaj cevap oldugu icin rapor gozden kacmasin: sahibinin bir onceki mesajindan bu yana gelen Seneschal
  // mesajlarinda tek bir golge rapor varsa yalin "evet / gonder" ona gider.
  golgeArdindan(messageId) {
    const q = messageId != null ? 'AND id < ?' : '';
    const a = messageId != null ? [messageId] : [];
    const onceki = this.store.db.prepare(`SELECT id FROM messages WHERE role = 'sahip' ${q} ORDER BY id DESC LIMIT 1`).get(...a);
    const arada = this.store.db.prepare(`SELECT meta FROM messages WHERE role = 'seneschal' AND id > ? ${q} ORDER BY id`).all(onceki?.id ?? 0, ...a);
    const idler = arada.map((m) => { try { return JSON.parse(m.meta || 'null')?.actionId; } catch { return null; } }).filter((x) => x != null).map(Number);
    const golgeler = this.sonGolgeler().filter((g) => idler.includes(g.id));
    return golgeler.length === 1 ? golgeler[0] : null;
  }
  // Son 30 dk'daki golge raporlar: sahibi hemen ardindan "evet gonder" derse "yap" demektir
  sonGolgeler() { return this.store.openActions().filter((a) => a.status === 'golge' && this.store.now() - a.ts <= 30 * 60e3); }

  // Mesajin tamami yalin bir karar kelimesiyse o kelime, degilse null
  yalinKarar(text) {
    const m = String(text).match(CMD.yalinEvet) || String(text).match(CMD.yalinHayir);
    return m ? m[1] : null;
  }

  // Mesajin yazildigi oturum (cevap oraya gider); mesaj ya da oturum yoksa null (aktif oturuma duser)
  oturumOf(messageId) {
    if (messageId == null) return null;
    return this.store.db.prepare('SELECT oturum FROM messages WHERE id = ?').get(messageId)?.oturum ?? null;
  }

  // batch verilirse cevap araya girmeyle kesilebilir (bkz. hear)
  async answer(text, channel, messageId, note, { retry = false, metaId = null, oturum = null, batch = null, kesikAdimlar = [], ekler = [], sesli = false, olcum = null, yapilan = null, asil = null } = {}) {
    oturum ??= this.oturumOf(messageId);
    const ac = batch ? new AbortController() : null;
    if (ac) this.current = { ac };
    const reply = async (t, widgets = []) => { await this.say(t, { urgency: 'cevap', channel, widgets, oturum, ...(sesli ? { sesli: true, olcum } : {}) }); return t; };
    const ev = retry
      ? { id: null, source: channel, kind: 'sahip_mesaji', text: text.slice(0, 500) }
      : this.bus.publish({ source: channel, kind: 'sahip_mesaji', text: text.slice(0, 500) });
    const t0 = Date.now();
    const turnStart = this.store.now(); // onayla yetkisi: bu turda acilan eylemler onaylanamaz (eylem ts'iyle ayni birim)
    this.bus.ui({ type: 'thinking', on: true, mode: 'cevap' });
    if (ev.id) this.store.markEvent(ev.id, { status: 'dusunuldu', salience: 10, why: 'Sahibin konuştu' });
    // Dusunce ve adimlar: canli olarak arayuze akar, sonra sahibinin mesajina baglanip saklanir ("Dusundu" kutusu)
    let dusunce = '';
    const adimlar = [];
    // Kodlama modu: mesajdan ve ondeki uygulamadan anlasilir; kod modeli kullanilir
    const coding = ayar('model.kodaGec') !== false && isCoding(text, this.presence?.()?.app);
    // Gorselli mesaj gorme modeline gider (gorsel kodlamaya ustundur)
    const images = this.dataDir ? ekler.map((r) => imageData(this.dataDir, r)).filter(Boolean) : [];
    const mod = images.length ? 'gorsel' : coding ? 'kodlama' : null;
    const model = this.llm.modelFor?.(images.length ? 'gorsel' : coding ? 'kod' : 'sohbet') || null;
    const keepMeta = () => {
      if ((metaId || messageId) && (dusunce.trim() || adimlar.length || mod)) this.store.setMessageMeta(metaId || messageId, { dusunce: dusunce.trim().slice(0, 20000), adimlar, ...(mod ? { mod, model } : {}) });
    };
    try {
      const r = await think({
        llm: this.llm, store: this.store, gate: this.gate, events: [ev], trigger: 'sahip', userText: text + note, ownerText: text, turnStart, channel, messageId, oturum, signal: ac?.signal, coding, images,
        // Cevap yazilirken arayuze parca parca akar; yetenek kullanilan her adimda bastan baslar
        onText: (d) => this.bus.ui({ type: 'partial', delta: d }),
        onStep: (i) => { if (i > 0 && dusunce) dusunce += '\n\n'; this.bus.ui({ type: 'partial', reset: true }); },
        onThink: (d) => { dusunce += d; this.bus.ui({ type: 'think', delta: d }); },
        onTool: (t) => {
          // insan: arayuzde gorunen cumle (arac adi gorunmez); ic: hafiza/not gibi ic isler varsayilan gizli
          let insan = '';
          try { insan = insanCumlesi(t.name, t.args); } catch { /* */ }
          const step = { ad: t.name, ok: t.ok, ozet: argSummary(t.args), insan, ic: icIs(t.name) };
          adimlar.push(step);
          // Arayuze giden adimda gorulebilir icerik de olur (pencere); kayitli adimlara (meta) girmez
          let pencere = null;
          try { pencere = t.ok !== false ? pencereOf(t.name, t.args, t.text) : null; } catch { /* */ }
          this.bus.ui({ type: 'step', ...step, ...(pencere ? { pencere } : {}) });
        },
      });
      if (ac?.signal.aborted) throw ac.signal.reason; // cevap tam biterken yeni mesaj geldi
      if (ac) this.current = null; // artik gonderiliyor: bundan sonra gelen mesaj yeni cevap alir
      keepMeta();
      // Sahibin soyledigi sey guclenir (modelin okumasi degil); eski store'da metot yoksa sessizce atlanir
      try { if (typeof this.store.reinforceFromText === 'function') this.store.reinforceFromText(text, { now: this.store.now(), kaynak: 'sahip_sohbet', limit: 3 }); } catch (e) { log.warn(`Anı güçlendirme: ${e.message}`); }
      const sn = Math.round((Date.now() - t0) / 1000);
      if (sn >= 60) log.info(`Cevap ${sn} sn sürdü (${adimlar.length} adım).`);
      // Sohbet projeye cekilir / proje yeniden adlandirilir: arka planda, sahibini beklemez
      { const sid = oturum ?? this.oturumOf(messageId); if (sid != null && this.projeSecici) this.bg(() => projeSec({ store: this.store, llm: this.llm, oturum: sid, log }).then((x) => { if (x?.proje || x?.yeniden || x?.baslik) this.bus.ui({ type: 'refresh' }); }).catch(() => {})); }
      // Lafin arasinda gecen ama modelin kaydetmedigi yakinlar (mind/gecen-kisi.js)
      if (!coding) {
        const araclar = adimlar.filter((a) => a.ok !== false).map((a) => a.ad);
        const bitti = (l) => { if (l.length) { log.info(`Geçen kişi: ${l.length} kayıt`); this.bus.ui({ type: 'refresh' }); } };
        if (this.projeSecici) this.bg(() => gecenKisiler({ store: this.store, llm: this.llm, metin: text, araclar, log }).then(bitti).catch((e) => log.warn('Geçen kişi:', e.message)));
        else try { bitti(tekilYakinlar(this.store, text)); } catch (e) { log.warn('Geçen kişi:', e.message); }
      }
      return await reply(inkarDuzelt(r.text || '👍', yapilan), r.widgets || []);
    } catch (e) {
      if (ac?.signal.aborted && ac.signal.reason?.durdur) {
        // Sahibi "Durdur" dedi: yarim cevap atilir, mesajlar yeniden cevaplanmaz
        this.bus.ui({ type: 'partial', reset: true });
        log.info(`Cevap durduruldu (${Math.round((Date.now() - t0) / 1000)} sn): sahibi durdurdu.`);
        return null;
      }
      if (ac?.signal.aborted) {
        // Araya girildi: mesajlar siranin basina doner, yeni mesajla birlikte bastan cevaplanir
        this.inbox.unshift(...batch);
        this.kesik = { adimlar: [...kesikAdimlar, ...adimlar] };
        this.bus.ui({ type: 'partial', reset: true });
        log.info(`Cevap kesildi (${Math.round((Date.now() - t0) / 1000)} sn): sahibin yeni mesaj yazdı.`);
        return null;
      }
      keepMeta();
      log.warn(`Cevap verilemedi (${Math.round((Date.now() - t0) / 1000)} sn, ${adimlar.length} adım): ${e.message}`);
      // Mesaj kaybolmasin: model donunce cevaplanir (bkz. resume)
      const list = this.store.get('cevapsiz', []).filter((m) => m.messageId !== messageId);
      // Yeniden denemede ilk hali korunur: saat tazelenirse "ne zaman yazdigi" ve 12 saat siniri uzun kesintide hic islemez
      const kayit = asil || { text, channel, messageId, ts: this.store.now(), ...(ekler.length ? { ekler } : {}) };
      this.store.set('cevapsiz', [...list, kayit].slice(-5));
      if (retry) return null;
      const why = /fetch failed|ECONNREFUSED|ulaşılamıyor/i.test(e.message) ? D('modele ulaşamıyorum', "I can't reach the model") : /overloaded|aşırı yük|529|503/i.test(e.message) ? D('model şu an aşırı yüklü', 'the model is overloaded') : e.message.slice(0, 120);
      // Cevapsiz mesaj icin yeniden deneme kurulur (eskiden yalniz baska bir kesinti duzelince ele aliniyordu: 19 saat, 8 gun)
      this.yenidenDeneKur();
      // Bu durum mesaji hicbir zaman sesli okunmaz (sahibi sesli sorduysa da): yalniz yazili gider
      const durum = D(`Şu an düşünemiyorum (${why}). Mesajını aldım; bağlantı gelince cevaplayacağım.`, `I can't think right now (${why}). I got your message and will answer when the connection is back.`);
      // Art arda yazan sahibe ayni durum mesaji her mesajda yinelenmez (Persona 18: uc mesaja uc kez "Su an dusunemiyorum");
      // mesaj yine cevapsizlar listesinde, model donunce cevaplanir
      const son = this.store.db.prepare("SELECT text, ts FROM messages WHERE role = 'seneschal' ORDER BY id DESC LIMIT 1").get();
      if (/^(Şu an düşünemiyorum|I can't think right now)/.test(son?.text || '') && this.store.now() - son.ts < 10 * 60e3) return null;
      await this.say(durum, { urgency: 'cevap', channel, oturum, sessizOku: true });
      return durum;
    } finally {
      if (ac && this.current?.ac === ac) this.current = null;
      this.bus.ui({ type: 'thinking', on: false, mode: 'cevap' });
    }
  }

  // Cevapsiz mesaj kaldiysa artan aralikla yeniden dene: 1, 2, 5, 10 dk, sonra 10 dk'da bir (12 saat sonra mesaj zaten dusulur)
  yenidenDeneKur() {
    if (this.stopped || this.yenidenDeneZaman) return;
    const adimlar = [60e3, 120e3, 300e3, 600e3];
    const ms = adimlar[Math.min(this.yenidenDeneSayac || 0, adimlar.length - 1)];
    this.yenidenDeneSayac = (this.yenidenDeneSayac || 0) + 1;
    this.yenidenDeneZaman = setTimeout(async () => {
      this.yenidenDeneZaman = null;
      if (this.stopped || !this.store.get('cevapsiz', []).length) { this.yenidenDeneSayac = 0; return; }
      await this.resume().catch(() => {});
      if (this.store.get('cevapsiz', []).length) this.yenidenDeneKur(); else this.yenidenDeneSayac = 0;
    }, ms);
    this.yenidenDeneZaman.unref?.();
  }

  // Model yeniden ulasilabilir oldu: beklemeyi birak, cevapsiz mesajlari cevapla, bekleyen olaylara bak
  async resume() {
    if (this.resuming || this.stopped) return;
    this.resuming = true;
    try {
      this.backoff = 0;
      this.backoffMs = 0;
      const list = this.store.get('cevapsiz', []);
      if (list.length) {
        this.store.set('cevapsiz', []);
        // 12 saatten eski cevapsiz mesaj cevaplanmaz (sahibi coktan baska yere gecti; Burak'a 8 gun sonra cevap gitmisti);
        // 30 dakikadan eskisi, ne zaman yazildigi soylenerek cevaplanir
        const now = this.store.now();
        // "Baglanti gelince cevaplayacagim" sozu sessizce dusmesin: eskiler tek satirla soylenir (model cagrilmaz)
        const eski = list.filter((x) => x.ts && now - x.ts > 12 * 3600e3);
        if (eski.length) {
          const kisa = (s) => { const x = String(s).replace(/\s+/g, ' ').trim(); return `"${x.length > 80 ? `${x.slice(0, 79)}…` : x}"`; };
          const l = eski.map((m) => kisa(m.text)).join(', ');
          await this.say(D(`Modele ulaşamadığım sırada yazdıklarını cevaplayamadım: ${l}. Hâlâ gerekiyorsa yeniden yaz.`, `I couldn't answer what you wrote while the model was unreachable: ${l}. If you still need it, write again.`), { urgency: 'normal' }).catch(() => {});
        }
        for (const m of list.filter((x) => !x.ts || now - x.ts <= 12 * 3600e3)) {
          const gec = m.ts && now - m.ts > 30 * 60e3 ? `[Sahibin bunu ${whenText(m.ts)} yazmıştı; o sırada modele ulaşılamadığı için şimdi cevaplıyorsun. Gecikmeyi tek cümleyle kabul et, hâlâ geçerliyse kısa cevap ver.]\n` : '';
          await this.serial(() => this.respond(`${gec}${m.text}`, m.channel, m.messageId, { retry: true, asil: m }));
        }
      }
      await this.tick();
    } finally { this.resuming = false; }
  }

  // ---------- kendi kendine ----------
  async tick() {
    // Sahibin istedigi hatirlatma model beklemeden, mesgulken ya da model ulasilamazken de tam saatinde gider
    if (!this.stopped) await this.hatirlaticilar().catch((e) => log.warn('Hatırlatma:', e.message));
    // Dogmadan (adini koymadan) kendi kendine dusunmez; duyulardan gelenler bekler
    if (this.stopped || this.busy || Date.now() < this.backoff) return;
    if (!isBorn(this.store)) {
      // Dogmamisken de tehlike sessiz kalmaz: model cagrilmaz, olay 'yeni' kalir, acil bildirim gider
      // En yeniden basla, makul ust sinir (binlerce biriken dosya olayi sorguyu sismirmesin); sirasi eskiden yeniye
      const hazards = this.store.db.prepare("SELECT id, ts, source, kind, text FROM events WHERE status = 'yeni' ORDER BY id DESC LIMIT 2000").all().filter(isHazard).reverse();
      if (hazards.length) { this.busy = true; try { await this.ensureAlarm(hazards); } finally { this.busy = false; } }
      return;
    }
    this.busy = true;
    try {
      for (const it of this.store.dueIntentions()) {
        this.store.finishIntention(it.id);
        this.bus.publish({ source: 'kendim', kind: 'not_zamani', text: `Kendine bıraktığın notun zamanı geldi (#${it.id}): ${it.text}` });
      }
      // Olmayani fark etmek: zamani gecen beklentiler olay olur; gunde bir olay gecmisinden duzen ogrenilir
      try { gunlukOgren(this.store); denetle(this.store, this.bus); } catch (e) { log.warn('Beklenti:', e.message); }
      try { yillikDenetle(this.store, this.bus); } catch (e) { log.warn('Yıllık günler:', e.message); }
      // Senecharm acikken arka plan bekler; bekleyenlerde tehlike varsa beklemez
      // Kod isinin sonucu da beklemez (sahibi onu bekliyor)
      if (this.senecharmAcik() && !this.store.db.prepare("SELECT id, ts, source, kind, text FROM events WHERE status = 'yeni' ORDER BY id DESC LIMIT 2000").all().some((e) => isHazard(e) || e.source === 'kod')) return;
      // Sus bittiyse (devam ya da suresi doldu) sus sirasinda bekletilen olaylar dusunulmeye doner
      if (!this.gate.muted) {
        const bekleyen = this.store.db.prepare("SELECT id FROM events WHERE status = 'sus_bekliyor'").all().map((r) => r.id);
        if (bekleyen.length) {
          this.store.db.prepare("UPDATE events SET status = 'yeni' WHERE status = 'sus_bekliyor'").run();
          this.store.set('sus_sonrasi', [...new Set([...(this.store.get('sus_sonrasi', []) || []), ...bekleyen])].slice(-200));
        }
      }
      const pending = this.store.pendingEvents(25);
      if (!pending.length) {
        // Biten konusma once ozetlenir (her turda bir tane): sonraki konusmalara ozet olarak tasinir
        const seg = closedUnsummarized(this.store)[0];
        if (seg) await this.bg(() => this.ozetle(seg));
        else if (shouldReflect(this.store)) await this.reflectNow();
        else if (this.museDue()) await this.museNow();
        return;
      }
      await this.bg(() => this.process(pending));
      this.backoff = 0;
      this.backoffMs = 0;
    } catch (e) {
      // Model yoksa olaylar kaybolmaz: 'yeni' kalir, sonra tekrar denenir
      this.backoffMs = Math.min((this.backoffMs || 30000) * 2, 15 * 60e3);
      this.backoff = Date.now() + this.backoffMs;
      log.warn(`Zihin (arka plan): ${e.message}; ${Math.round(this.backoffMs / 1000)} sn sonra yeniden denenecek.`);
      this.bus.ui({ type: 'error', text: `Zihin hatası: ${e.message}` });
    } finally {
      this.busy = false;
    }
  }

  // Hep hata veren tek bir konusma sonrakilerin ozetini ve hafiza duzenlemeyi sonsuza dek durdurmasin: 3 denemede ozetsiz kapanir
  async ozetle(seg) {
    try { return await summarize({ llm: this.llm, store: this.store, seg }); } catch (e) {
      if (!icerikHatasi(e)) throw e;
      const son = seg.at(-1).ts;
      const d = this.store.get('ozet_deneme', null);
      const n = d?.son === son ? d.n + 1 : 1;
      this.store.set('ozet_deneme', { son, n });
      if (n < 3) throw e;
      log.warn(`Konuşma özetlenemedi, atlandı: ${e.message}`);
      return ozetsizKapat(this.store, seg);
    }
  }

  // Dikkat adimi: bir olay modelin suzgecine takilirsa otekiler onunla birlikte beklemez; tek tek bakilir, takilan dusunmeye
  // gider (orada da olmazsa 3 denemede kapanir)
  async dikkat(events) {
    try { return await triage({ llm: this.llm, store: this.store, events }); } catch (e) {
      if (!icerikHatasi(e)) throw e;
      log.warn(`Dikkat: ${e.message}; olaylara tek tek bakılıyor.`);
      const out = [];
      for (const ev of events) {
        try { if (events.length === 1) throw e; out.push(...await triage({ llm: this.llm, store: this.store, events: [ev] })); } catch (h) {
          if (!icerikHatasi(h)) throw h;
          out.push({ event: ev, salience: 5, think: true, why: 'dikkat katmanı değerlendiremedi' });
        }
      }
      return out;
    }
  }

  // Aklindan gecen: sahibi basindayken (son 10 dk icinde dokunduysa) her museMinutes dakikada bir.
  // Basinda degilse dusunmez: degisen bir sey yokken ayni seyi tekrarlar, bosuna model harcar.
  museDue(now = Date.now()) {
    const every = this.museMinutes?.() ?? 0;
    const p = this.presence?.();
    if (!every || p?.idle == null || p.idle > ayar('algi.basindaSn')) return false;
    if (now - this.store.get('muse_at', 0) < every * 60e3) return false;
    // Durum degismediyse (ayni uygulama, yeni olay/mesaj/gundem yok) dusunmeye deger bir sey yok: model cagrilmaz.
    // En gec 2 saatte bir yine de bakar.
    const fp = this.museFingerprint(p);
    const last = this.store.get('muse_fp', null);
    if (last && last.fp === fp && now - last.at < 2 * 3600e3) { this.store.set('muse_at', now); return false; }
    return true;
  }

  // Yalniz dusunulmus olaylar sayilir: onemsiz/not edilen olay (gecici dosya...) ic sesi uyandirmaz
  museFingerprint(p) {
    const q = (sql) => this.store.db.prepare(sql).get()?.n ?? 0;
    return [p?.app || '', q("SELECT MAX(id) AS n FROM events WHERE status = 'dusunuldu'"), q('SELECT MAX(id) AS n FROM messages'), q('SELECT MAX(updated) AS n FROM agenda'), q('SELECT MAX(id) AS n FROM intentions')].join('|');
  }

  museNow() {
    this.store.set('muse_at', Date.now());
    this.store.set('muse_fp', { fp: this.museFingerprint(this.presence?.()), at: Date.now() });
    return this.bg(async () => {
      this.bus.ui({ type: 'thinking', on: true, mode: 'ic' });
      try {
        const r = await muse({ llm: this.llm, store: this.store, gate: this.gate });
        if (r.text) this.bus.ui({ type: 'muse', text: r.text, used: r.used });
        return r;
      } finally { this.bus.ui({ type: 'thinking', on: false, mode: 'ic' }); }
    });
  }

  // Kendi kendine dusunme (hafizayi duzenleme + ozet); arayuzden elle de tetiklenebilir
  reflectNow() {
    return this.bg(async () => {
      this.bus.ui({ type: 'thinking', on: true, mode: 'olay' });
      try {
        const r = await reflect({ llm: this.llm, store: this.store, gate: this.gate });
        this.bus.ui({ type: 'refresh' });
        return r;
      } finally { this.bus.ui({ type: 'thinking', on: false, mode: 'olay' }); }
    });
  }

  // Tehlike olayi icin acil bildirim gitmediyse (model sessiz/normal dediyse ya da dusunemediyse) kendisi gonderir.
  // "sus" ve gece kurallari bunu engellemez: say yetki kapisindan gecmez.
  async ensureAlarm(hazards) {
    for (const e of hazards) {
      const sent = this.store.db.prepare("SELECT COUNT(*) AS n FROM messages WHERE role = 'seneschal' AND urgency = 'acil' AND ts >= ?").get(e.ts).n;
      if (sent) continue;
      log.warn(`Tehlike olayı #${e.id}: acil bildirim zorunlu gönderiliyor.`);
      await this.say(`🚨 ${e.text}\n${D('(Tehlike işareti gördüm; gece ya da "sus" olsa da acil haber veriyorum. Polisi/acil servisi ben aramam; gerekiyorsa sen ara.)', "(This looks dangerous, so I'm telling you even at night or when muted. I don't call the police or emergency services; call them yourself if needed.)")}`, { urgency: 'acil', zorunlu: true }).catch(() => {});
    }
  }

  // Vakti gelen sahibine hatirlatmalari: metin oldugu gibi gider (tekrar engeli, mola, odak, model kesintisi etkilemez);
  // tekrar edenin bir sonraki zamani kurulur. Uzun aradan sonra (uygulama kapaliydi) kacirilan bir kez, gec kaldigi soylenerek gider.
  async hatirlaticilar() {
    const now = this.store.now();
    for (const it of this.store.dueReminders(now)) {
      // Tekrar eden hatirlatma ayni numarada kalir (yalniz zamani ilerler): model eski numarayi "kopya" sanip silmesin
      // (Zeynep: her giriste yeni numara acildi, model yenileri silip antibiyotigi durdurdu). Bitis gectiyse kapanir.
      let sonraki = null;
      if (it.tekrar) {
        // Duvar saatiyle (yaz saatinde kaymaz; Persona 10: 08:00 hatirlatma 28 Mart'ta 09:00'a kaymisti); aylik da desteklenir
        sonraki = sonrakiTekrar(it.due, it.tekrar);
        while (sonraki && sonraki <= now) sonraki = sonrakiTekrar(sonraki, it.tekrar);
        if (it.bitis && sonraki > it.bitis) sonraki = null;
      }
      if (sonraki) this.store.db.prepare('UPDATE intentions SET due = ? WHERE id = ?').run(sonraki, it.id);
      else this.store.finishIntention(it.id);
      const gec = now - it.due > 30 * 60e3 ? D(` (${whenText(it.due)} için kurmuştum; geç kaldım)`, ` (this was set for ${new Date(it.due).toLocaleString('en-GB', { timeZone: TZ(), weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}; I'm late)`) : '';
      const once = this.store.lastMessageId();
      try { await this.say(`${it.sahibine}${gec}`, { urgency: 'normal' }); } catch (e) {
        // Mesaj hic yazilamadiysa hatirlatma kaybolmaz, sonraki turda yeniden denenir; yazildiysa ikinci kez gitmez
        if (this.store.lastMessageId() === once) this.store.db.prepare('UPDATE intentions SET due = ?, done = 0 WHERE id = ?').run(it.due, it.id);
        log.warn('Hatırlatma:', e.message);
      }
    }
  }

  async process(events) {
    // Kendine biraktigi notlar dikkatten gecmez: zaten onemli oldugunu kendisi soylemis
    // Kendine biraktigi notlar ve gunun ritmi (gune baslama, donus, aksam) dikkatten gecmez: zaten 'simdi dusun' demekler
    // Tehlike olaylari da (duman, yangin, gaz...) dikkatten gecmez: her zaman dusunulur
    // Gelmeyen bir soz ve cevapsiz kalan hatirlatma kendi bekledigi seydir: dogrudan dusunulur. Kendi fark ettigi duzenin bozulmasi dikkatten gecer.
    // Sus sirasinda dikkatten gecip bekletilenler sus bitince yeniden dikkatten gecmez: dogrudan dusunulur
    const susSonrasi = new Set(this.store.get('sus_sonrasi', []) || []);
    const direct = (e) => ['kendim', 'ritim', 'gorunum'].includes(e.source) || (e.source === 'beklenti' && ['gelmedi', 'cevapsiz'].includes(e.kind)) || isHazard(e) || susSonrasi.has(e.id);
    const own = events.filter(direct);
    const rest = events.filter((e) => !direct(e));
    if (susSonrasi.size) this.store.set('sus_sonrasi', [...susSonrasi].filter((id) => !own.some((e) => e.id === id)));
    const judged = rest.length ? await this.dikkat(rest) : [];
    for (const j of judged) if (!j.think) this.store.markEvent(j.event.id, { status: 'not_edildi', salience: j.salience, why: j.why });
    // Persona 16: sus acikken "dusun" denen olay (Kaan: "markete ugrar misin") PAS ile kapandi, sus bitince hic soylenmedi.
    // Sus surerken boyle olaylar dusunulmez, bekler (tehlike haric: o hep dusunulur); sus bitince ilk turda dusunulur.
    if (this.gate.muted) {
      for (const j of judged.filter((x) => x.think)) this.store.markEvent(j.event.id, { status: 'sus_bekliyor', salience: j.salience, why: j.why });
      judged.splice(0, judged.length, ...judged.filter((x) => !x.think));
    }
    const hot = [...own, ...judged.filter((j) => j.think).map((j) => j.event)];
    for (const j of judged.filter((x) => x.think)) this.store.markEvent(j.event.id, { status: 'yeni', salience: j.salience, why: j.why });
    const onem = new Map(judged.map((j) => [j.event.id, Number(j.salience) || 0]));
    if (!hot.length) return;
    // Iliskili olaylar birlikte dusunulur (ayni anda inen bir grup dosya gibi); en fazla 8
    for (let i = 0; i < hot.length; i += 8) {
      const group = hot.slice(i, i + 8);
      this.bus.ui({ type: 'thinking', on: true, mode: 'olay' });
      // Tehlike: model ne derse desin (ya da hata verse bile) sahibine acil bildirim gitmis olmali
      const hazards = group.filter(isHazard);
      let r;
      try {
        r = await think({ llm: this.llm, store: this.store, gate: this.gate, events: group, trigger: 'olay' })
          .finally(() => { this.bus.ui({ type: 'thinking', on: false, mode: 'olay' }); return this.ensureAlarm(hazards); });
      } catch (e) {
        // Hep hata veren olay kuyrugu tikamasin: 3 denemede kapanir; gecici hata kaybolmaz
        // Model/ağ kesintisi sayılmaz: olay model dönünce düşünülür
        if (kesintiMi(e)) throw e;
        const tries = { ...this.store.get('olay_deneme', {}) };
        for (const ev of group) {
          tries[ev.id] = (tries[ev.id] || 0) + 1;
          if (tries[ev.id] >= 3) { this.store.markEvent(ev.id, { status: 'hata', why: `3 denemede düşünülemedi: ${e.message}`.slice(0, 400) }); delete tries[ev.id]; }
        }
        this.store.set('olay_deneme', tries);
        throw e;
      }
      for (const e of group) this.store.markEvent(e.id, { status: 'dusunuldu', why: isPas(r.text) ? '' : (r.text || '').slice(0, 400) });
      const tries = this.store.get('olay_deneme', {});
      if (group.some((e) => e.id in tries)) { const t = { ...tries }; for (const e of group) delete t[e.id]; this.store.set('olay_deneme', t); }
      // Kritik olay (dikkat 9-10) dusunuldu ama sahibine hicbir sey gitmediyse ("annenin mesaji acil; simdi onu ara"
      // diye karar yazip sahibine_soyle'yi cagirmamak): karar metni sahibine acil olarak gider. Sessiz gece kurali ayni.
      const kritik = group.filter((e) => (onem.get(e.id) ?? 0) >= 9);
      const soyledi = (r.used || []).some((u) => ['sahibine_soyle', 'baskasina_mesaj'].includes(u.name) && u.ok !== false);
      // Model olayi kayitla isledi ve bilerek sustuysa (gundeme ekledi, gundemi kapatti, not kurdu) karar metni "acil"
      // diye gonderilmez: "YKS'yi gundemine ekledim", "depozito takibini kapattim" 🚨 ile gitmisti (Persona 11-13)
      const isledi = (r.used || []).some((u) => ['gundem_ekle', 'gundem_guncelle', 'kendime_not', 'hatirla', 'hafizayi_guncelle'].includes(u.name) && u.ok !== false);
      if (kritik.length && !soyledi && !isledi && !isPas(r.text) && String(r.text || '').trim()) {
        const ozet = kritik.map((e) => e.text).join(' · ').slice(0, 400);
        await this.gate.execute('sahibine_soyle', { mesaj: `${String(r.text).trim().slice(0, 500)} (${ozet})`, aciliyet: 'acil' }, { trigger: 'olay', event: kritik[0] }).catch(() => {});
      }
      // Cevapsiz kalan isi kendisi yaptiysa (taslak) ama "hazirladim" demeyi metne yazip sahibine_soyle'yi cagirmadiysa:
      // yapilan is sahibinden saklanmaz, karar metni normal bildirimle gider
      const cevapsiz = group.find((e) => e.source === 'beklenti' && e.kind === 'cevapsiz');
      const yapti = (r.used || []).some((u) => u.name === 'taslak_yaz' && u.ok !== false);
      if (cevapsiz && yapti && !soyledi && !isPas(r.text) && String(r.text || '').trim()) {
        await this.gate.execute('sahibine_soyle', { mesaj: String(r.text).trim().slice(0, 600) }, { trigger: 'olay', event: cevapsiz }).catch(() => {});
      }
      // Model PAS dediyse ve bir sey yapmadiysa dusunce yayinlanmaz (kayda yine de yazildi)
      const bos = !r.used?.length && isPas(r.text);
      if (!bos) this.bus.ui({ type: 'thought', events: group.map((e) => e.id), text: r.text, used: r.used });
    }
  }
}
