// Mahremiyet kapisi: sahibinin "bunu okuma" dedigi kisilerin icerigi Seneschal'a HIC girmez.
// "Okuyup gormezden gelmek" degil: kapi olay akisinin girisindedir (bus.publish). Atilan olay veritabanina
// yazilmaz, zihne, modele, arayuze gitmez. Geriye sadece kaynak basina bir SAYI kalir (kimden, ne yazdigi yok):
// sahibi "kapi calisiyor mu?" diye bakabilsin.
//
// Kural kaynaktan bagimsizdir: WhatsApp, Windows bildirimi (her uygulama), e-posta, disaridan gelen olay.
// Kisi; ad ya da numarayla eslesir. Sadece "kimden / hangi sohbet" alanlarina bakilir, metnin icine degil:
// baskasinin mesajinda adinin gecmesi o mesaji engellemez.

export const norm = (s) => String(s || '').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\s+/g, ' ').trim();
const digits = (s) => String(s || '').replace(/\D/g, '');

// Liste girdisinden eslesme anahtarlari: ad (en az 2 harf) ve numara (en az 7 hane; WhatsApp kimligindeki)
function keys(list) {
  const names = [];
  const nums = [];
  for (const c of list || []) {
    const n = norm(c?.name);
    if (n.length >= 2) names.push(n);
    const d = /@(c\.us|s\.whatsapp\.net)$/.test(String(c?.id || '')) ? digits(String(c.id).split('@')[0]) : '';
    if (d.length >= 7) nums.push(d);
  }
  return { names, nums };
}

// Bir "kimden" degeri listedeki biriyle eslesiyor mu? Tam ad, "Ad <adres>", "Ad (3 mesaj)", "Ad: ..." gibi
// bicimler sayilir; "Ali" listedeyse "Alişan" ya da "Ali Veli Market" sayilmaz (ad + sadece sayi/ek bilgi).
export function kisiEslesir(list, deger) {
  if (deger == null || deger === '') return false;
  const { names, nums } = keys(list);
  if (!names.length && !nums.length) return false;
  const raw = String(deger);
  const d = digits(raw);
  if (d.length >= 7 && nums.some((x) => d.endsWith(x.slice(-10)) || x.endsWith(d.slice(-10)))) return true;
  // E-posta: "Ad Soyad <a@b.c>" -> ad kismi ayrica
  const ad = norm(raw.replace(/<[^>]*>/g, ' ').replace(/\([^)]*\)/g, ' ').replace(/[•·:|-]\s*\d+.*$/, ' '));
  return names.some((n) => ad === n);
}

// Konu kapisi: sahibinin kendi kullanimindan dogan izlerde (indirilen dosya adi, tarayici/uygulama bildirimi,
// ondeki uygulama, disaridan olay) hassas konular hic girmez. Kisilerden gelen mesajlara (WhatsApp, e-posta,
// Telegram) uygulanmaz: onlar icin kisi engeli var, bir sakadaki kelime yuzunden onemli mesaj kacmasin.
// Varsayilan liste yalniz acik yetiskin siteleri ve terimleri (genis anlamli "xxx" gibi kelimeler yok);
// sahibi kendi kelimelerini ekler (Ayarlar > Algi).
export const YETISKIN = ['porn', 'porno', 'pornhub', 'xvideos', 'xnxx', 'xhamster', 'redtube', 'youporn', 'onlyfans', 'chaturbate', 'stripchat', 'brazzers', 'spankbang', 'eporner', 'hentai', 'rule34', 'nsfw', 'fansly', 'camsoda', 'bongacams', 'livejasmin', 'xvideo', 'pornografi'];
export const KONU_KAYNAKLARI = new Set(['dosya', 'bildirim', 'odak', 'dis', 'telefon', 'ekran']);

// Metinde listedeki bir terim kelime olarak geciyor mu (pornhub.com -> "pornhub com": "pornhub" kelimesi)
export function konuEslesir(terimler, metin) {
  if (!terimler?.length || metin == null || metin === '') return false;
  const m = ` ${norm(metin)} `;
  return terimler.some((t) => { const n = norm(t); return n.length >= 3 && m.includes(` ${n} `); });
}

// Olayin metni ve veri alanlarindaki duz yazilar (en fazla 4000 karakter)
const yazilar = (ev) => {
  const out = [String(ev?.text || '')];
  const d = ev?.data;
  if (d && typeof d === 'object') for (const v of Object.values(d)) if (typeof v === 'string') out.push(v);
  return out.join(' ').slice(0, 4000);
};

// Bildirim basligi ya da grup bildirimi metni "Ad: mesaj" bicimindeyse ad kismi
const onEk = (s) => { const m = /^([^:\n]{2,60}):\s/.exec(String(s || '')); return m ? m[1] : null; };

export class Kapi {
  // blocked: () => [{id, name}] (sahibinin okunmasini istemedigi kisiler/sohbetler)
  // konular: () => [terim] (yetiskin listesi + sahibinin ekledikleri; bos = konu kapisi kapali)
  constructor({ blocked = () => [], konular = () => [], store = null, now = () => Date.now() } = {}) {
    Object.assign(this, { blocked, konular, store, now });
  }

  liste() { try { return this.blocked() || []; } catch { return []; } }
  terimler() { try { return this.konular() || []; } catch { return []; } }
  // Kendi kullanim izi (uygulama adi, dosya adi...) hassas mi
  konu(metin) { return konuEslesir(this.terimler(), metin); }

  kisi(deger) { return kisiEslesir(this.liste(), deger); }

  // Olay kapidan gecebilir mi? false: atilir
  gecer({ source, data, text } = {}) {
    const src0 = String(source || '');
    const kisiKaynagi = ['whatsapp', 'eposta', 'telegram', 'sahip', 'web'].includes(src0);
    if (!kisiKaynagi && (KONU_KAYNAKLARI.has(src0) || !['saat', 'ritim', 'kendim', 'beklenti', 'takvim', 'gorunum'].includes(src0)) && this.konu(yazilar({ text, data }))) return false;
    const list = this.liste();
    if (!list.length || !data || typeof data !== 'object') return true;
    const k = (v) => kisiEslesir(list, v);
    const src = String(source || '');
    if (src === 'whatsapp') return !(k(data.kimden) || k(data.sohbet));
    if (src === 'bildirim') return !(k(data.baslik) || k(onEk(data.metin)) || k(onEk(data.baslik)));
    if (src === 'eposta') return !k(data.kimden);
    // Disaridan gelen (telefon iletisi, betik) olaylarda yaygin alan adlari
    return ![data.kimden, data.from, data.gonderen, data.sohbet, data.baslik].some(k);
  }

  // Atilan olay: sadece gun + kaynak basina sayi (icerik, kisi yok). 30 gunden eskisi silinir.
  say(source) {
    if (!this.store) return;
    const gun = new Date(this.now()).toISOString().slice(0, 10);
    const s = this.store.get('kapi.sayac', {}) || {};
    const g = (s[gun] ||= {});
    const kaynak = String(source || '?').slice(0, 40);
    g[kaynak] = (g[kaynak] || 0) + 1;
    const sinir = new Date(this.now() - 30 * 864e5).toISOString().slice(0, 10);
    for (const k of Object.keys(s)) if (k < sinir) delete s[k];
    this.store.set('kapi.sayac', s);
  }

  // Sahibine rapor: kac kisi kapali, bugun / son 7 gun / 30 gunde kac olay kapida atildi (kaynak basina)
  rapor() {
    const s = this.store?.get('kapi.sayac', {}) || {};
    const bugun = new Date(this.now()).toISOString().slice(0, 10);
    const hafta = new Date(this.now() - 6 * 864e5).toISOString().slice(0, 10);
    const topla = (from) => {
      const out = {};
      for (const [gun, g] of Object.entries(s)) if (gun >= from) for (const [k, n] of Object.entries(g)) out[k] = (out[k] || 0) + n;
      return out;
    };
    const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
    const b = topla(bugun);
    const h = topla(hafta);
    const ay = topla('0000');
    return { kisi: this.liste().length, konu: this.terimler().length, bugun: sum(b), hafta: sum(h), ay: sum(ay), kaynaklar: ay };
  }
}
