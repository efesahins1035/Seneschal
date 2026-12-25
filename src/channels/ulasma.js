// Kademeli ulasma (SENESCHAL.md 4.1/3): acil bir sey sahibine ulasmadiysa sicramadan, sirayla bir sonraki yola gecilir.
//   0. acil mesaj (akis + sesli Windows bildirimi + Telegram)       -> createSay
//   1. telegramDk sonra: Telegram'a yeniden ("hala gormedin")          -> sahibine donuk, serbest
//   2. sesDk sonra: bilgisayardan sesli "telefonuna bak" (icerik soylenmez: yanindaki duymasin)
//   2b. aramaDk sonra (Twilio kuruluysa): sahibinin telefonu aranir; varsayilan icerik soylenmez (channels/arama.js)
//   3. kisiDk sonra: sahibinin SECTIGI kisiye "sana ulasamiyor" (yalniz sahibi kurduysa; yetki kapisindan gecer:
//      golge modda yalniz raporlanir, 'sor'da sorulur, 'izinli'de gonderilir; mesaj icerigi o kisiye gitmez)
// Sahibinden herhangi bir isaret (her kanaldan mesaj, "Gordum" dugmesi) zinciri kapatir. "sus" zinciri durdurur
// (tehlike alarmi haric). Acil servis/polis bu zincirde yoktur ve olamaz (baskasina_mesaj 'asla' kademesi).
import { D } from '../core/dil.js';
import { log } from '../core/log.js';
import { ayar } from '../core/ayar.js';
import { identity } from '../core/identity.js';
import { politika, ortamMetni } from '../senses/gorunmezlik.js';
import { hazirMi as aramaHazir } from './arama.js';

const ANAHTAR = 'ulasma';
const EN_FAZLA_ACIK = 3; // ayni anda acik zincir
const SAKLA = 20; // kapanan zincir kaydi
const UYKU_MS = 5 * 60e3; // iki tur arasi bundan uzunsa bilgisayar uyuyordu
const YAKIN_MS = 2 * 60e3; // sahibi son 2 dk icinde yazdiysa zaten burada: zincir baslamaz

// Turkce ilgi eki: Efe'nin, Can'ın, Ayşe'nin, Umut'un
export function ilgi(ad) {
  const s = String(ad);
  const u = (s.toLocaleLowerCase('tr').match(/[aeıioöuü]/g) || ['e']).pop();
  const ek = { a: 'ın', ı: 'ın', e: 'in', i: 'in', o: 'un', u: 'un', ö: 'ün', ü: 'ün' }[u];
  return `${s}'${/[aeıioöuü]$/i.test(s) ? 'n' : ''}${ek}`;
}

const kisa = (t, n = 160) => { const s = String(t ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };

// Ayarlardan adimlar: [{ ad, dk }] (sirali; 0 dk = kapali adim)
export function adimlar() {
  const out = [];
  const tg = Number(ayar('ulasma.telegramDk')) || 0;
  const ses = Number(ayar('ulasma.sesDk')) || 0;
  const kisi = String(ayar('ulasma.kisi') || '').trim();
  const arama = Number(ayar('ulasma.aramaDk')) || 0;
  if (tg) out.push({ ad: 'telegram', dk: tg });
  if (ses) out.push({ ad: 'ses', dk: ses });
  if (arama && aramaHazir()) out.push({ ad: 'arama', dk: arama });
  if (kisi) out.push({ ad: 'kisi', dk: Number(ayar('ulasma.kisiDk')) || 45 });
  return out.sort((a, b) => a.dk - b.dk);
}

export class Ulasma {
  // ref.store her cagrida guncel depo (sifirlamadan sonra yenisi)
  // telegram(): { send(text, { buttons }) } | null (sahip bagli degilse null)
  constructor({ ref, gate, speak = async () => {}, telegram = () => null, ortam = () => 'normal', arama = null }) {
    Object.assign(this, { ref, gate, speak, telegram, ortam, arama });
  }

  get store() { return this.ref.store; }
  hepsi() { return this.store.get(ANAHTAR, []); }
  #yaz(list) {
    const acik = list.filter((z) => z.durum === 'acik');
    const kapali = list.filter((z) => z.durum !== 'acik').slice(-SAKLA);
    this.store.set(ANAHTAR, [...kapali, ...acik].sort((a, b) => a.id - b.id));
  }
  acik() { return this.hepsi().filter((z) => z.durum === 'acik'); }

  // Sahibinin son mesaji (her kanal)
  #sonSahip() { return this.store.db.prepare("SELECT ts AS t FROM messages WHERE role = 'sahip' ORDER BY ts DESC LIMIT 1").get()?.t || 0; }

  // Acil mesaj gonderilirken cagrilir. Zincir kimligi doner (Telegram "Gordum" dugmesi icin) ya da null.
  baslat({ mesajId = null, metin, zorunlu = false }) {
    if (ayar('ulasma.acik') === false || !adimlar().length) return null;
    const now = this.store.now();
    if (now - this.#sonSahip() < YAKIN_MS) return null; // konusmanin icinde: sahibi zaten burada
    const list = this.hepsi();
    const acik = list.filter((z) => z.durum === 'acik');
    // Ayni metin icin ikinci zincir yok; cok sayida acil ayni anda: en eskisi birakilir (sahibine ayni yollardan zaten gidiyor)
    const ayni = acik.find((z) => z.metin === kisa(metin));
    if (ayni) return ayni.id;
    if (acik.length >= EN_FAZLA_ACIK) { const e = acik[0]; e.durum = 'birakildi'; e.kapanis = now; }
    const id = (list.reduce((m, z) => Math.max(m, z.id), 0) || 0) + 1;
    list.push({ id, mesajId, metin: kisa(metin), at: now, adim: 0, durum: 'acik', zorunlu: Boolean(zorunlu), gecmis: [] });
    this.#yaz(list);
    return id;
  }

  // Sahibinden bir isaret (dugme, tepki): "haber yok" sayacini sifirlar
  isaret() { this.store.set('son_isaret', this.store.now()); }

  // Zamanlayici her turda cagirir. Bilgisayar uyuduysa ya da kapaliydiysa o sure sayilmaz: yoksa uyanir uyanmaz butun
  // adimlar "vakti gecmis" sayilip art arda atilir, sahibin yakinina "13 saattir ulasamiyorum" diye yazilirdi.
  canli() {
    const now = this.store.now();
    const once = this.store.get('ulasma_tik', 0);
    this.store.set('ulasma_tik', now);
    const bosluk = once ? now - once : 0;
    if (bosluk <= UYKU_MS) return 0;
    const list = this.hepsi();
    const acik = list.filter((z) => z.durum === 'acik');
    for (const z of acik) z.uyku = (z.uyku || 0) + Math.min(bosluk, now - z.at);
    if (acik.length) this.#yaz(list);
    this.isaret(); // "haber yok" sayaci da calisilan sureyi sayar
    return bosluk;
  }

  // "Haber yok" (SENESCHAL.md 4.1/3): sahibi ulasma.habersizSaat boyunca HICBIR yoldan isaret vermezse
  // (mesaj, dugme, bilgisayarda klavye/fare) bir kez acil "iyi misin?" doner; gerisini zincir yapar.
  // Varsayilan kapali (0). Sayac Seneschal'in calistigi sureyi sayar: acilis (baslangic) da bir isarettir,
  // yoksa bilgisayar gunlerce kapali kaldiktan sonra acilir acilmaz alarm verirdi. Bir sessizlik icin bir kez.
  habersiz({ baslangic = 0 } = {}) {
    const saat = Number(ayar('ulasma.habersizSaat')) || 0;
    if (!saat || ayar('ulasma.acik') === false) return null;
    const now = this.store.now();
    const son = Math.max(baslangic, this.#sonSahip(), this.store.get('son_etkinlik', 0), this.store.get('son_isaret', 0));
    if (now - son < saat * 3600e3) return null;
    if (this.store.get('habersiz_tetik', 0) > son) return null; // bu sessizlik icin zaten soruldu
    this.store.set('habersiz_tetik', now);
    const h = Math.floor((now - son) / 3600e3);
    return D(`${h} saattir senden haber yok. İyi misin?`, `I haven't heard from you for ${h} hours. Are you okay?`);
  }

  // Sahibi gordu: id verilmezse acik zincirlerin hepsi
  gordum(id = null, kaynak = 'dugme') {
    const now = this.store.now();
    this.isaret();
    let n = 0;
    const list = this.hepsi();
    for (const z of list) {
      if (z.durum !== 'acik' || (id != null && z.id !== Number(id))) continue;
      z.durum = 'goruldu'; z.kapanis = now; z.kaynak = kaynak; n++;
    }
    if (n) this.#yaz(list);
    return n;
  }

  // Zamanlayicidan (30 sn'de bir): sahibi isaret verdiyse kapat, vakti gelen tek adimi at
  // Ust uste binmez: bir tik (Telegram, yetki kapisi) uzun surerse sonraki atlanir; ayni adim iki kez atilmaz
  async tick() {
    if (this.calisiyor) return [];
    this.calisiyor = true;
    try { return await this.#tick(); } finally { this.calisiyor = false; }
  }

  async #tick() {
    const list = this.hepsi();
    if (!list.some((z) => z.durum === 'acik')) return [];
    const now = this.store.now();
    const son = this.#sonSahip();
    const plan = adimlar();
    const yapilan = [];
    for (const z of list) {
      if (z.durum !== 'acik') continue;
      if (son > z.at) { z.durum = 'goruldu'; z.kapanis = now; z.kaynak = 'mesaj'; continue; }
      // "sus": dis yollar durur (tehlike alarmi haric); zincir bekler, sus kalkinca kaldigi yerden
      if (this.gate?.muted && !z.zorunlu) continue;
      const adim = plan[z.adim];
      if (!adim) { z.durum = 'ulasilamadi'; z.kapanis = now; continue; }
      if (now - z.at - (z.uyku || 0) < adim.dk * 60e3) continue;
      z.adim++;
      let sonuc;
      try { sonuc = await this.#at(adim.ad, z, now); } catch (e) { sonuc = `hata: ${e.message}`; }
      z.gecmis.push({ ad: adim.ad, ts: now, sonuc: kisa(sonuc, 200) });
      yapilan.push({ id: z.id, ad: adim.ad, sonuc });
      log.info(`Ulaşma #${z.id}: ${adim.ad} → ${sonuc}`);
      if (!plan[z.adim]) { z.durum = 'ulasilamadi'; z.kapanis = now; }
    }
    // Adimlar beklenirken sahibi "Gordum" demis ya da yeni zincir acilmis olabilir: guncel depoyla birlestir
    const guncel = new Map(this.hepsi().map((z) => [z.id, z]));
    const birlesik = list.map((z) => { const g = guncel.get(z.id); return g && g.durum !== 'acik' && z.durum === 'acik' ? { ...z, durum: g.durum, kapanis: g.kapanis, kaynak: g.kaynak } : z; });
    for (const g of guncel.values()) if (!list.some((z) => z.id === g.id)) birlesik.push(g);
    this.#yaz(birlesik);
    return yapilan;
  }

  async #at(ad, z, now) {
    const dk = Math.max(1, Math.round((now - z.at) / 60e3));
    const sahip = identity(this.store).sahip?.ad || null;
    if (ad === 'telegram') {
      const tg = this.telegram();
      if (!tg) return 'atlandı: Telegram bağlı değil';
      await tg.send(`${D(`🚨 ${dk} dakika önce yazdım, hâlâ görmedin:`, `🚨 I wrote ${dk} minutes ago and you haven't seen it:`)}\n${z.metin}`, { buttons: [[{ text: D('Gördüm', 'Seen'), callback_data: `u:gordum:${z.id}` }]] });
      return 'Telegram\'a yeniden yazıldı';
    }
    if (ad === 'ses') {
      // Gorunmezlik: sunum/toplanti/yayinda yuksek sesle seslenilmez (yanindakiler duyar)
      if (politika(this.ortam?.() || 'normal').sesYok && !z.zorunlu) return `atlandı: ${ortamMetni(this.ortam())}`;
      // Icerik soylenmez: odada baskasi olabilir (gorunmezlik). Sadece "telefonuna bak".
      const ad0 = sahip ? `${sahip}, ` : '';
      await this.speak(D(`${ad0}sana acil bir şey yazdım. Telefonuna ya da ekrana bak.`, `${ad0}I sent you something urgent. Check your phone or the screen.`));
      return 'bilgisayardan sesli söylendi';
    }
    if (ad === 'arama') {
      // Sahibinin kendi telefonu (Twilio). Icerik varsayilan soylenmez.
      if (!this.arama) return 'atlandı: arama kanalı yok';
      const r = await this.arama.ara(z.metin);
      return r.ok ? 'telefonla arandı' : `aranamadı: ${r.hata}`;
    }
    if (ad === 'kisi') {
      const kisi = String(ayar('ulasma.kisi') || '').trim();
      if (!kisi || !this.gate) return 'atlandı: kişi yok';
      const kanal = String(ayar('ulasma.kisiKanal') || '').trim() || undefined;
      // Icerik o kisiye gitmez: yalniz "ulasamiyorum, bakar misin"
      const benAd = identity(this.store).ad;
      const mesaj = D(`Merhaba, ben ${identity(this.store).ad ? `${identity(this.store).ad}, ` : ''}${sahip ? ilgi(sahip) : 'sahibimin'} asistanı. Ona acil bir şey iletmeye çalışıyorum ama ${dk} dakikadır ulaşamıyorum. Müsaitsen ona bir bakabilir ya da arayabilir misin?`,
        `Hello, this is ${benAd ? `${benAd}, ` : ''}${sahip ? `${sahip}'s` : "my owner's"} assistant. I'm trying to reach them about something urgent but haven't been able to for ${dk} minutes. If you can, could you check on them or call them?`);
      const r = await this.gate.execute('baskasina_mesaj', { kisi, kanal, mesaj, neden: `Acil mesaja ${dk} dakikadır dönüş yok; ulaşma zincirinin son adımı (sahibim kurdu).` }, { trigger: 'ulasma' });
      return kisa(r.text, 200);
    }
    return 'bilinmeyen adım';
  }
}
