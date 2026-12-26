// Tirnakli soz denetimi: cevapta birine (ya da sahibine) mal edilen soz kayitta gecmiyorsa cevap bir kez yeniden yazdirilir.
// Persona 19: sahibi "ben bi şey yapmadım, o yazdı" demisti; model bunu arkadasinin agzindan "hiçbir şey yapmadın" diye aktardi.
import { sade } from './sahip-sozu.js';

const kokler = (t) => [...new Set((sade(t).match(/\p{L}{4,}/gu) || []).map((w) => w.slice(0, 5)))];
const duz = (t) => sade(t).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const SOZ = String.raw`["“]([^"“”\n]{6,200})["”]`;
const DE = String.raw`(?:de(?:di|mi[şs]|mesi|di[ğg]i|yip|yince|r(?!\p{L}))|diy(?:or|e )|diye (?:yaz|s[oö]yle)|yaz(?:d[ıi]|m[ıi][şs])|s[oö]yle(?:di|mi[şs]))`;
const BASKASI = new RegExp(String.raw`${SOZ}\s*${DE}`, 'gu');
const ONCE = 60; // kisi adi alintidan hemen once, ayni cumlede aranir
const SAHIP = new RegExp(String.raw`${SOZ}\s*(?:de(?:din|mi[şs]tin)|diye (?:yazd[ıi]n|yazm[ıi][şs]t[ıi]n|s[oö]yledin))(?!\p{L})`, 'gu');
const AKTARDI = /(?<!\p{L})(de(di|mis|diler|digi|r)|diyo\p{L}*|soyle(di|mis|r)|yaz(di|mis))(?!\p{L})/u;
const SOYLEDI = /(?<!\p{L})(de(di|mis|digi)|soyle(di|mis))(?!\p{L})/u;

// Kayitta dayanagi olmayan ilk alinti: { kim, soz } ya da null. kaynaklar: bu turda okunan metinler (yetenek sonuclari, olaylar)
export function dayanaksizAlinti(store, cevap, { kaynaklar = [] } = {}) {
  const anilar = store.db.prepare('SELECT subject, text FROM memories').all();
  // Yalniz hafizada bilinen biri: cumle basindaki rastgele buyuk harfli kelime ("Şimdi", "Bence") kisi sayilmaz
  const bilinen = new Set(anilar.flatMap((a) => duz(a.subject).split(' ')));
  const metin = String(cevap);
  const kisi = (son) => (metin.slice(Math.max(0, son - ONCE), son).split(/[.!?\n]/).at(-1).match(/(?<!\p{L})\p{Lu}\p{L}+/gu) || []).findLast((w) => bilinen.has(duz(w)));
  const adaylar = [
    ...[...metin.matchAll(BASKASI)].map((m) => ({ kim: kisi(m.index), soz: m[1] })).filter((a) => a.kim),
    ...[...metin.matchAll(SAHIP)].map((m) => ({ kim: null, soz: m[1] })),
  ].filter((a) => kokler(a.soz).length >= 2);
  if (!adaylar.length) return null;
  const db = store.db;
  const sahip = db.prepare("SELECT text FROM messages WHERE role = 'sahip' ORDER BY id DESC LIMIT 1500").all().map((m) => m.text);
  const dis = [...db.prepare("SELECT text FROM events WHERE source IN ('whatsapp', 'telegram', 'discord', 'eposta', 'bildirim', 'misafir') ORDER BY id DESC LIMIT 500").all().map((e) => e.text), ...kaynaklar].flatMap((t) => String(t).split('\n'));
  const iceriyor = (metin, a) => {
    if (duz(metin).includes(duz(a.soz))) return true;
    const k = kokler(a.soz), m = new Set(kokler(metin));
    return k.filter((x) => m.has(x)).length / k.length >= 0.6;
  };
  return adaylar.find((a) => {
    if (dis.some((t) => iceriyor(t, a))) return false;
    // Hafizadaki ozet ("Ali hiçbir şey yapmadı") kimsenin sozu degildir: birebir gecmeli ya da "dedi" diye aktarilmali
    if (anilar.some((x) => duz(x.text).includes(duz(a.soz)) || (SOYLEDI.test(sade(x.text)) && iceriyor(x.text, a)))) return false;
    return !sahip.some((t) => (duz(t).includes(duz(a.soz)) || !a.kim || AKTARDI.test(sade(t))) && iceriyor(t, a));
  }) || null;
}
