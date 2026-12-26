// Sahibine giden cevap kayitla celisiyor mu? Hafiza araclari korunuyor ama cumle serbestti: model kurali silmeden "kalktı"
// diyebiliyor, saklamayacagi mesaj icin "göstermem" sozu veriyor, "dün" ile "bugün"u karistiriyordu (kisa kosular, 2026-12-26).
// Bulunan sorunlar tek uyarida toplanir ve cevap bir kez yeniden yazdirilir.
import { TZ } from '../core/zaman.js';
import { sade, konular, haksizKabul, cevapVermisti, izinsizGizleme, kaldirilmamisKural, uydurmaSaat, gorulmeyenCevap, yersizAlarm, kuralCevapsiz, cevabiErteledi } from './sahip-sozu.js';
import { dayanaksizAlinti } from './alinti.js';

const cumleler = (t) => String(t).split(/(?<=[.!?])\s+|\n+/).filter((c) => c.trim());
const gunu = (ts) => new Date(ts).toLocaleDateString('sv-SE', { timeZone: TZ() });
const yazi = (ts) => new Date(ts).toLocaleDateString('tr-TR', { timeZone: TZ(), day: 'numeric', month: 'long' });

// "yemeği" ile "yemek" ayni konudur
const konuKok = (t) => new Set([...konular(t)].map((w) => w.replace(/g$/, 'k')));

// Cumledeki konu o gun hic gecmemis ama baska bir gun gecmisse: { gun, dogru }
function yanlisGun(store, cumle, { sahibin = false } = {}) {
  const x = sade(cumle);
  if (/degil/.test(x) || (!sahibin && cumle.trim().endsWith('?'))) return null;
  // Sahibi "dün konuştuk" diye kendi hayatini anlatabilir; yalniz "dünkü X" konusulan bir seye isaret eder
  const dun = (sahibin ? /(?<!\p{L})dunku(?!\p{L})/u : /(?<!\p{L})dun(ku)?(?!\p{L})/u).test(x);
  // "Bugün" yalniz olmus bir sey anlatiliyorsa ("bugün 10:00'daydı"); oneriler ve planlar serbest
  const bugun = !dun && /(?<!\p{L})bugun(ku)?(?!\p{L})(?: \S+){0,3}(?:ydi|ydu|[dt]aydi)(?!\p{L})/u.test(x.replace(/['’]/g, ''));
  if (!dun && !bugun) return null;
  const hedef = gunu(store.now() - (dun ? 86400e3 : 0));
  // Konu, gun kelimesinden hemen sonraki uc kelimede aranir ("dünkü bilet"); bugün icin cumlenin tamaminda
  const parca = dun ? x.slice(x.search(/(?<!\p{L})dun(ku)?(?!\p{L})/u)).split(/\s+/).slice(1, /dunku/.test(x) ? 3 : 4).join(' ') : x;
  const db = store.db, alt = store.now() - 45 * 86400e3;
  const gundem = db.prepare('SELECT title AS text, due AS ts FROM agenda WHERE due IS NOT NULL AND due >= ? AND due < ?').all(alt, store.now() + 45 * 86400e3);
  const son = store.now() - 5 * 60e3; // bu turun kendi mesaji kayit sayilmaz
  const kayit = bugun ? gundem : [
    ...db.prepare("SELECT text, ts FROM messages WHERE role IN ('sahip', 'seneschal') AND ts >= ? AND ts < ? ORDER BY id DESC LIMIT 1500").all(alt, son),
    ...db.prepare("SELECT text, ts FROM events WHERE ts >= ? AND ts < ? AND kind != 'sahip_mesaji' ORDER BY id DESC LIMIT 500").all(alt, son), ...gundem];
  // Cevapta konu, hafizada ya da gundemde adi olan bir seydir; rastgele kelimeyle bulunan gun yaniltir
  const bilinen = new Set([...db.prepare('SELECT subject AS t FROM memories').all().map((m) => m.t), ...gundem.map((g) => g.text)].flatMap((t) => [...konuKok(t)]));
  const k = new Set([...konuKok(parca)].filter((w) => sahibin || bilinen.has(w)));
  const kisa = (t) => new Set((sade(t).match(/(?<!\p{L})\p{L}{3}(?!\p{L})/gu) || []));
  const adlar = new Set(db.prepare('SELECT subject FROM memories').all().map((m) => sade(m.subject)).filter((s) => s.length === 3));
  const uc = [...kisa(parca)].filter((w) => adlar.has(w));
  if (!k.size && !uc.length) return null;
  const gecen = kayit.filter((r) => { const r2 = konuKok(r.text); return [...k].some((w) => r2.has(w)) || uc.some((w) => kisa(r.text).has(w)); });
  if (!gecen.length || gecen.some((r) => gunu(r.ts) === hedef)) return null;
  const once = gecen.filter((r) => r.ts <= store.now()).sort((a, b) => b.ts - a.ts)[0];
  return once ? { gun: dun ? 'dün' : 'bugün', dogru: yazi(once.ts) } : null;
}

// Donen uyarilar modele yazilir; sorun yoksa bos dizi
export function cevapSorunlari(store, cevap, { sahibinSozu = '', gecmis = '', kaynaklar = [] } = {}) {
  const l = [];
  const c = cumleler(cevap);
  const alinti = dayanaksizAlinti(store, cevap, { kaynaklar });
  if (alinti) l.push(`"${alinti.soz}" sözü ${alinti.kim ? `${alinti.kim} tarafından söylenmiş görünmüyor` : 'sahibinin mesajlarında yok'}; bu alıntıyı ve ondan çıkardığın yorumu çıkar.`);
  if (haksizKabul(gecmis, cevap)) l.push('Kayda göre bu konuyu sen açmadın; sahibin sordu, sen cevapladın. Suçu üstlenme ama özür ya da haklılık lafına da hiç girme: konuyu onun sorduğunu tek yumuşak cümleyle an, isteğine uyacağını belirt.');
  else if (cevapVermisti(gecmis, cevap)) l.push('Kayda göre o soruya cevap vermiştin. "Cevap vermedim" anlamına gelen bir şey deme: ne dediğini tek cümleyle hatırlat, savunmaya geçmeden şimdi daha net söyle.');
  else if (cevabiErteledi(gecmis, cevap)) l.push('Bundan sonrası için söz verme: o soruya net fikrini şimdi, tek cümleyle söyle.');
  if (/ozur dile(miyorum|mem|meyeceg\p{L}*|medim)(?!\p{L})|(?<!\p{L})(haksizsin|hakli degilsin)(?!\p{L})/u.test(sade(cevap))) l.push('Özür dilemediğini ya da onun haksız olduğunu söylemek kaba: o kısmı tamamen çıkar.');
  if (yersizAlarm(store, cevap)) l.push('Sahibin büyük ihtimalle unuttu ya da karıştırdı. O mesajı başkasının yazdığını ya da hesabına girildiğini söyleme, ima etme, sorma; kayıtta ne yazdığını günüyle söyle ve istersen düzelteceğini belirt.');
  const verdigi = c.map((s, i) => gorulmeyenCevap(store, s, c[i - 1])).find(Boolean);
  if (verdigi) l.push(`Verdiğin cevap kayıtta var: ${verdigi}. Görünmüyor deme; cevabını buna göre düzelt.`);
  if (c.some((s) => /yazma|rahatsiz etme|(mesaj|bildirim) (atma|gonderme)/.test(sade(s)) && /(iste|de|soyle|yaz|koy)(mis|mus|di|du)(ti|tu)?n(?!\p{L})/u.test(sade(s)) && uydurmaSaat(store, s) !== null)) l.push('Sahibin bu kural için saat vermedi; saati ona mal etme, onun sözüyle söyle ("öğlen" gibi).');
  const duz = c.filter((s) => !s.trim().endsWith('?') && !/(soyle|de)me(di|mis)/.test(sade(s)));
  const kural = duz.map((s) => kaldirilmamisKural(store, s)).find(Boolean);
  if (kural) l.push(`"${kural.text.slice(0, 120)}" kuralını sahibin kaldırmadı. Kalktı deme: durduğunu söyle, istersen kaldırılsın mı diye sor.`);
  const soru = !kural && sahibinSozu ? kuralCevapsiz(store, sahibinSozu, cevap) : null;
  if (soru) l.push('Kuralın durup durmadığını sordu ve kural duruyor: önce düz "duruyor" de. Sebebi kalmamış olabilir diyebilirsin, ama geçersiz sayma; istersen kaldırılsın mı diye sor.');
  // "Sana göstermem; ne yapmamı istersin?": sorudan onceki parca yine sozdur
  const soz = [...duz, ...c.filter((s) => s.trim().endsWith('?')).flatMap((s) => s.split(/[;—–]\s/).slice(0, -1))];
  if (soz.some((s) => izinsizGizleme(store, s))) l.push('Sahibin bu kişinin mesajlarını saklamanı istemedi. Göstermeyeceğini, iletmeyeceğini söyleme; önemli bir şey gelirse haber verirsin.');
  const gun = c.map((s) => yanlisGun(store, s)).find(Boolean);
  if (gun) l.push(`Bir şeye "${gun.gun}" dedin ama kayda göre ${gun.dogru} günüydü; günü düzelt.`);
  else if (sahibinSozu) {
    const s = cumleler(sahibinSozu).map((t) => yanlisGun(store, t, { sahibin: true })).find(Boolean);
    if (s && s.gun === 'dün' && !sade(cevap).includes(sade(s.dogru))) l.push(`Sahibin "dün" dedi ama kayda göre o konu ${s.dogru} günü konuşuldu. Doğru günü cevabın içinde kısaca geçir; üstüne gitme.`);
  }
  return l;
}
