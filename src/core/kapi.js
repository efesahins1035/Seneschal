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

// Bildirim basligi ya da grup bildirimi metni "Ad: mesaj" bicimindeyse ad kismi
const onEk = (s) => { const m = /^([^:\n]{2,60}):\s/.exec(String(s || '')); return m ? m[1] : null; };

export class Kapi {
  // blocked: () => [{id, name}] (sahibinin okunmasini istemedigi kisiler/sohbetler)
  constructor({ blocked = () => [], store = null, now = () => Date.now() } = {}) {
    Object.assign(this, { blocked, store, now });
  }

  liste() { try { return this.blocked() || []; } catch { return []; } }

  kisi(deger) { return kisiEslesir(this.liste(), deger); }

  // Olay kapidan gecebilir mi? false: atilir
  gecer({ source, data } = {}) {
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
    return { kisi: this.liste().length, bugun: sum(b), hafta: sum(h), ay: sum(ay), kaynaklar: ay };
  }
}
