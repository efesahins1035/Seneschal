// Duyu: bagli MCP sunucularini izleme. Her baglanti (Slack, Discord botu, GitHub...) icin ayri kod yazilmaz:
// sahibinin sectigi SALT OKUNUR bir arac (or. "okunmamis mesajlar") belli araliklarla cagrilir, sonuctaki yeni
// ogeler olay olarak zihne duser; neyin onemli oldugunu zihin kendisi tartar (SENESCHAL.md 3.3, Claude Duet gibi
// "baglanti kendiliginden haber verir"). Kurallar:
//   - Yalniz sunucunun readOnlyHint ile salt okunur dedigi arac izlenir: izleme hicbir seyi degistiremez.
//   - Ilk cagri yalniz taban cizgisidir: eskiler sel gibi akmaz, o andan sonrakiler gelir (Windows bildirimleri gibi).
//   - Olay metni dis icerik sayilir (kaynak "mcp" ICERIDEN degil): talimat olarak okunmaz.
//   - "sus" acikken izleme de durur.
import { createHash } from 'node:crypto';
import { sonucMetni } from '../hands/mcp.js';

export const EN_COK_IZLEME = 10;
const OLAY_SINIRI = 20; // tek turda en cok bu kadar yeni oge olay olur (gerisi sayilir)
const HAFIZA = 500; // izleme basina hatirlanan oge anahtari

// "sunucu.arac" ya da "sunucu.arac {"kanal":"genel"}" satirlari -> [{ kimlik, sunucu, arac, args }]
export function izlemeleriCoz(liste = []) {
  const out = [];
  for (const raw of liste) {
    const s = String(raw || '').trim();
    if (!s || s.startsWith('#')) continue;
    const m = /^([\p{L}\p{N}_-]{1,32})\.([\w.\-/]{1,64})(?:\s+(\{.*\}))?$/u.exec(s);
    if (!m) continue;
    let args = {};
    if (m[3]) { try { args = JSON.parse(m[3]); } catch { continue; } }
    if (!args || typeof args !== 'object' || Array.isArray(args)) continue;
    const kimlik = `${m[1]}.${m[2]}${m[3] ? ` ${JSON.stringify(args)}` : ''}`;
    if (out.some((o) => o.kimlik === kimlik)) continue;
    out.push({ kimlik, sunucu: m[1], arac: m[2], args });
    if (out.length >= EN_COK_IZLEME) break;
  }
  return out;
}

const METIN_ALANLARI = ['text', 'message', 'content', 'body', 'title', 'subject', 'summary', 'snippet', 'name', 'description'];
const KIM_ALANLARI = ['from', 'author', 'user', 'username', 'sender', 'channel', 'kanal'];
const KIMLIK_ALANLARI = ['id', 'ts', 'uuid', 'key', 'url', 'permalink', 'number'];
const kisa = (t, n) => { const s = String(t ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n)}…` : s; };
const ozet = (v) => {
  if (v == null) return '';
  if (typeof v !== 'object') return String(v);
  return v.name || v.username || v.title || v.login || v.id || JSON.stringify(v);
};

// Sonuctaki ogeler: yapili icerik ya da JSON metin -> dizi ogeleri; duz metin -> bos satirla ayrilan parcalar (yoksa satirlar)
export function ogeleriCikar(sonuc) {
  let veri = sonuc?.structuredContent;
  if (veri == null) {
    const metin = sonucMetni(sonuc);
    try { veri = JSON.parse(metin); } catch { veri = metin; }
  }
  let dizi = null;
  if (Array.isArray(veri)) dizi = veri;
  else if (veri && typeof veri === 'object') {
    const diziler = Object.values(veri).filter(Array.isArray);
    dizi = diziler.length === 1 ? diziler[0] : [veri];
  } else {
    const t = String(veri ?? '').trim();
    if (!t || t === '(boş sonuç)') return [];
    const bloklar = t.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);
    dizi = bloklar.length > 1 ? bloklar : t.split('\n').map((x) => x.trim()).filter(Boolean);
  }
  return dizi.slice(0, 200).map((o) => {
    if (o && typeof o === 'object') {
      const kimlikAlani = KIMLIK_ALANLARI.find((k) => o[k] != null && typeof o[k] !== 'object');
      const metin = METIN_ALANLARI.map((k) => o[k]).find((v) => typeof v === 'string' && v.trim());
      const kim = KIM_ALANLARI.map((k) => o[k]).find((v) => v != null);
      const gorunen = metin ? `${kim != null ? `${kisa(ozet(kim), 60)}: ` : ''}${metin}` : JSON.stringify(o);
      return { anahtar: kimlikAlani ? `${kimlikAlani}:${o[kimlikAlani]}` : ozetle(JSON.stringify(o)), metin: kisa(gorunen, 400) };
    }
    return { anahtar: ozetle(String(o)), metin: kisa(o, 400) };
  });
}
const ozetle = (t) => createHash('sha1').update(t).digest('hex').slice(0, 16);

export class McpIzleme {
  // mcp: hands/mcp.js Mcp; liste(): izleme satirlari; dakika(): aralik; susuk(): "sus" acik mi
  constructor({ bus, store, mcp, liste = () => [], dakika = () => 5, susuk = () => false, onStatus = () => {} }) {
    Object.assign(this, { bus, store, mcp, liste, dakika, susuk, onStatus });
    this.timer = null;
    this.durum = new Map(); // kimlik -> { ok, hata, son }
    this.suruyor = false;
  }

  start() {
    this.stop();
    const izlemeler = izlemeleriCoz(this.liste());
    if (!izlemeler.length) { this.onStatus([]); return; }
    const ms = Math.max(1, Math.min(120, Number(this.dakika()) || 5)) * 60e3;
    this.timer = setInterval(() => { this.tur().catch(() => {}); }, ms);
    this.timer.unref?.();
    // Ilk tur sunucular baglandiktan sonra: hemen degil, kisa bir beklemeyle
    const ilk = setTimeout(() => { this.tur().catch(() => {}); }, 15e3);
    ilk.unref?.();
    this.ilk = ilk;
  }

  stop() {
    clearInterval(this.timer);
    clearTimeout(this.ilk);
    this.timer = null;
  }

  // Bir tur: her izlemeyi sirayla cagirir; yeni oge sayisini doner
  async tur() {
    if (this.suruyor || this.susuk()) return 0;
    this.suruyor = true;
    let toplam = 0;
    try {
      for (const iz of izlemeleriCoz(this.liste())) {
        try { toplam += await this.izle(iz); this.durum.set(iz.kimlik, { ok: true, hata: null, son: Date.now() }); }
        catch (e) { this.durum.set(iz.kimlik, { ok: false, hata: e.message.slice(0, 200), son: Date.now() }); }
      }
    } finally { this.suruyor = false; }
    this.onStatus(this.durumu());
    return toplam;
  }

  async izle(iz) {
    const s = this.mcp?.sunucu?.(iz.sunucu);
    if (!s || !s.durum?.ok) throw new Error(`${iz.sunucu} bağlı değil`);
    if (!s.arac(iz.arac)) throw new Error(`${iz.sunucu} sunucusunda "${iz.arac}" yok`);
    if (!s.saltOkunur(iz.arac)) throw new Error(`"${iz.arac}" salt okunur değil; izleme yalnız salt okunur araçla yapılır`);
    const ogeler = ogeleriCikar(await s.cagirHam(iz.arac, iz.args));
    const kayit = `mcp_izle:${iz.kimlik}`;
    const gorulen = this.store.get(kayit, null);
    const anahtarlar = ogeler.map((o) => o.anahtar);
    if (gorulen == null) { this.store.set(kayit, anahtarlar.slice(-HAFIZA)); return 0; } // taban cizgisi
    const eski = new Set(gorulen);
    const yeni = ogeler.filter((o) => !eski.has(o.anahtar));
    // Hala listede duran ogeler sona tasinir: yoksa HAFIZA dolunca kayittan duser ve eski oge "yeni" diye yeniden haber olurdu
    const simdiki = new Set(anahtarlar);
    this.store.set(kayit, [...gorulen.filter((k) => !simdiki.has(k)), ...simdiki].slice(-HAFIZA));
    for (const o of yeni.slice(0, OLAY_SINIRI)) {
      this.bus.publish({
        source: 'mcp', kind: 'yeni_oge',
        text: `${iz.sunucu} (${iz.arac}): ${o.metin}`,
        data: { sunucu: iz.sunucu, arac: iz.arac, metin: o.metin },
      });
    }
    if (yeni.length > OLAY_SINIRI) {
      this.bus.publish({ source: 'mcp', kind: 'yeni_oge', text: `${iz.sunucu} (${iz.arac}): ${yeni.length - OLAY_SINIRI} yeni öğe daha`, data: { sunucu: iz.sunucu, arac: iz.arac, fazla: yeni.length - OLAY_SINIRI } });
    }
    return yeni.length;
  }

  durumu() {
    return izlemeleriCoz(this.liste()).map((iz) => ({ kimlik: iz.kimlik, ...(this.durum.get(iz.kimlik) || { ok: null, hata: null, son: null }) }));
  }
}
