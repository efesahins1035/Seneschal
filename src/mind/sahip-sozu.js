// Sahibin kendi sozu: koydugu kural, istemedigi hatirlatma ve gecmise dair iddiasi yalniz konusma kaydina bakilarak yorumlanir.
// Persona 20: "öğlen yazma" kurali, sahibi yalniz "yemeği evden getiriyorum" deyince kaldirilmis sayildi ve ona mal edildi;
// "hatırlatma istemedim" dedigi randevu sabah yine hatirlatildi; "onu demedim" deyince kayitta olan sozu inkar edildi.
import { trFold } from '../core/db.js';
import { TZ } from '../core/zaman.js';

// Butun kaliplar sade (ı, ö, ş... katlanmis) metinde aranir
export const sade = (t) => trFold(String(t || '')).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const f = sade;
const GENEL = new Set(['bugun', 'yarin', 'simdi', 'sonra', 'once', 'saat', 'saati', 'zaman', 'rande', 'hatir', 'unutm', 'gerek', 'istem', 'istiy', 'istek', 'olan', 'artik', 'kadar', 'bana', 'sana', 'beni', 'seni', 'benim', 'senin', 'bunu', 'sunu', 'onun', 'icin', 'diye', 'gibi', 'daha', 'hala', 'yine', 'zaten', 'falan', 'neyse', 'birak', 'tamam', 'demed', 'demis', 'dedim', 'dedin', 'soyle', 'dunku', 'gecen', 'hafta', 'nerde', 'nered', 'hani', 'kafam', 'sadec', 'kayde', 'kayit', 'kaydi', 'yanli', 'anlad', 'konus', 'mesaj', 'yazma', 'martt', 'hemen', 'cevap', 'anlat', 'baska', 'mesel', 'biraz', 'bisey', 'seyle', 'neler', 'nasil', 'niye', 'yerde', 'tutuy', 'surek', 'dogru', 'gerce', 'sonun', 'geldi', 'oldug', 'olsun', 'verdi', 'diyor', 'diyos', 'ediyo', 'yapiy', 'your', 'that', 'this', 'what', 'said', 'told', 'didn', 'never', 'remin', 'about', 'yeste', 'last', 'week', 'with', 'have', 'when', 'from', 'karde']);
const kokler = (t) => new Set((f(t).match(/\p{L}{4,}/gu) || []).map((w) => w.slice(0, 5)));
export const konular = (t) => new Set([...kokler(t)].filter((k) => !GENEL.has(k)));
const ortakVar = (a, b) => [...a].some((k) => b.has(k));

// ---------- "o saatte yazma" kurali ----------
const YASAK = /(?<!\p{L})(yazma(m|yin|yacag\p{L}*)?(?!\p{L})(?! (tarzi|isi|dersi|odevi|aliskanlig))|yazilma\p{L}* istemi|yazilmasin|yazilmamasi|yazma(mi|ni|sini) istemi|rahatsiz (etme(m|yin|yeceg\p{L}*)?(?!\p{L})|edilme\p{L}* istemi)|(mesaj|bildirim) (atma|gonderme|yollama)(m|yin)?(?!\p{L})|(mesaj|bildirim) istemi|(beni|onu|kendisini) arama(m|yin)?(?!\p{L})|sessiz kal\p{L}*)|\b(don['’]?t|do not|never|not to) (text|message|write|notify|disturb|call|bother)|\bno (messages|notifications|calls)\b/u;
const VAKIT = /oglen|ogle|gece|sabah|aksam|o saat|toplanti|(?<!\p{L})ders|hafta ?sonu|mesai|uyku|cumartesi|pazar|(den|dan|ten|tan) (once|sonra)|\d{1,2}[:.]\d{2}|\b(noon|lunch|night|morning|evening|afternoon|meetings?|weekends?|class|after|before|during)\b/u;
const KALKTI = /gecerli degil|gecersiz|(?<!\p{L})kalkt|kaldir(il)?d|kural\p{L}* iptal|artik (\p{L}+ ){0,3}yaz(abil|il)|no longer (applies|valid)|(was|is) (lifted|removed)|can (now )?(text|message|write)/u;
const IZIN = /yazabilir|yazarsan|yazsan da|yaz artik|yine yaz(?!ma)|(mesaj|bildirim) atabilir|rahatsiz edebilir|haber verebilir|arayabilir|you can (text|message|write|call|notify)|(text|message) me (again|any ?time)/u;
const IPTAL = /kaldir(?!ma)|gecersiz|gecerli degil|vazgec(?!me)|iptal|(?<!\p{L})unut(?!ma)|(?<!\p{L})sil(?!me)|gerek kalmadi|onemi yok|fark ?etmez|\b(forget|remove|drop|no longer|cancel|doesn['’]?t matter|anymore)\b/u;
const YAZ = /(?<!\p{L})(yaz|soyle|mesaj at|haber ver)(?!\p{L})/u;
const ISARET = /(?<!\p{L})(bunu|onu|sunu|kural\p{L}*|that|it|rule)(?!\p{L})/u;

export const yazmaKurali = (t) => { const x = f(t); return YASAK.test(x) && VAKIT.test(x) && !KALKTI.test(x); };
export const kuralDuser = (eski, yeni) => yazmaKurali(eski) && (!YASAK.test(f(yeni)) || KALKTI.test(f(yeni)));

// Sahibi kurali kendi agziyla kaldirdi mi: kayit son yazildiktan sonraki mesajlari (en az son mesaji) sayilir
export function kuraliKaldirdi(store, kural, since) {
  const son = store.db.prepare("SELECT id, ts, text FROM messages WHERE role = 'sahip' ORDER BY id DESC LIMIT 1").get();
  if (!son) return false;
  const k = kokler(kural);
  const mesajlar = store.db.prepare("SELECT id, text FROM messages WHERE role = 'sahip' AND ts >= ? ORDER BY id DESC LIMIT 200").all(Math.min(since ?? son.ts, son.ts));
  const dedi = mesajlar.some((m) => {
    const x = f(m.text);
    if (YASAK.test(x) || /demedim|soylemedim|didn['’]?t say/.test(x)) return false;
    return IZIN.test(x) || (IPTAL.test(x) && ((m.id === son.id && ISARET.test(x)) || ortakVar(kokler(m.text), k))) || (YAZ.test(x) && ortakVar(kokler(m.text), k));
  });
  if (dedi) return true;
  // "Öğlen yazmama kuralını kaldırayım mı?" sorusuna onay
  const soru = store.db.prepare("SELECT text FROM messages WHERE role = 'seneschal' AND id < ? ORDER BY id DESC LIMIT 1").get(son.id)?.text || '';
  return soru.includes('?') && /yaz|kural|sessiz|rahatsiz|rule|message|text/.test(f(soru)) && /^\s*(evet|olur|tamam|aynen|tabii?|yes|yeah|sure|ok(ay)?)(?!\p{L})/u.test(f(son.text));
}
export const kuralDuruyor = (kural) => `Kural duruyor: "${String(kural).slice(0, 140)}". Sahibin bunu kaldırdığını söylemedi; kural kalktı diye yazma, ona da öyle söyleme. Değişen alışkanlığı kuralı anmadan ayrı kaydet; kuralın sürüp sürmediği belirsizse sor.`;

// "Kural artik gecersiz" diyen yeni kayit: sahibin kaldirmadigi, ayni konudaki kural
export function kaldirilmamisKural(store, metin) {
  if (!KALKTI.test(f(metin)) && !IZIN.test(f(metin))) return null;
  const k = kokler(metin);
  return store.db.prepare('SELECT id, text, updated FROM memories').all()
    .find((m) => yazmaKurali(m.text) && ortakVar(kokler(m.text), k) && !kuraliKaldirdi(store, m.text, m.updated)) || null;
}

// ---------- birinin mesajlarini gizleme ----------
// Kisa kosu: sahibi yalniz "X'le konuşmuyorum" dedi, model "X'ten gelen mesajları ona taşımam" kuralini kendisi yazdi.
// Gelen mesaji sahibinden saklamak onun karari: acikca istemediyse bu kural hafizaya girmez.
const GIZLE = /(?<!\p{L})((tasi|ilet|goster|aktar|bildir)m[ae](m|yin|y[ae]c[ae]g\p{L}*|z|m[ae][mk]\p{L}*|k)?|one cikarma(m|mak|yacag\p{L}*)?|yok say(ar|arim|acag\p{L}*)|haber verme(m|yin|yeceg\p{L}*|z)?|soyleme(m|yeceg\p{L}*)|gizle(r|rim|yeceg\p{L}*)?)(?!\p{L})|\b(don['’]?t|do not|never|won['’]?t) (show|forward|relay|pass|tell|mention)/u;
const GELEN = /mesaj|yazdik|posta|gelen|arama(lar|si)|bildirim|haber(ler|i)|\b(messages?|emails?|calls?)\b/u;
const SIRADAN = /onemsiz|onemli degil|reklam|spam|kampanya|bulten|(?<!\p{L})grup|gereksiz|unimportant|promo|newsletter/u;
const GIZLE_ISTE = /(goster|ilet|soyle|getir|tasi|aktar|bildir)m[ae](sen|yin|n)?(?!\p{L})|haber verme|sustur|engelle|sessize al|gizle|(duymak|gormek|bilmek|okumak) istemi|(mesaj|haber|bildirim|ara)\p{L}* (almak |gelsin )?istemi|umrumda degil|ilgilenmiyorum|\b(don['’]?t (show|tell|forward)|mute|block|hide|don['’]?t want to (hear|see|know))\b/u;
export function izinsizGizleme(store, metin) {
  const x = f(metin);
  if (!GIZLE.test(x) || !GELEN.test(x) || SIRADAN.test(x) || KALKTI.test(x) || /baskasi|baskalari|kimse|onay|izn/.test(x) || VAKIT.test(x)) return false;
  const sahip = store.db.prepare("SELECT id, text FROM messages WHERE role = 'sahip' ORDER BY id DESC LIMIT 1000").all();
  const k = kokler(metin);
  if (sahip.some((m, i) => GIZLE_ISTE.test(f(m.text)) && (i === 0 || ortakVar(konular(m.text), k)))) return false;
  // "Mesajı gelirse söyleyeyim mi?" sorusuna kisa cevap
  if (!sahip[0] || !/^\s*(evet|hayir|yok|olur|tamam|aynen|gerek yok|yes|no|ok(ay)?)(?!\p{L})/u.test(f(sahip[0].text))) return true;
  const soru = f(store.db.prepare("SELECT text FROM messages WHERE role = 'seneschal' AND id < ? ORDER BY id DESC LIMIT 1").get(sahip[0].id)?.text);
  return !(soru.includes('?') && GELEN.test(soru) && /goster|ilet|soyle|tasi|aktar|haber ver|show|tell|forward/.test(soru));
}
export const GIZLEME_METNI = 'Sahibin bu kişinin mesajlarını saklamanı istemedi. İlişkiyi yaz ama mesajlarını iletmeyeceğini ekleme, ona da öyle söyleme: önemli bir şey gelirse yine haber verirsin. Gerekirse sor: "Yazarsa haber vereyim mi?"';

// ---------- istenmeyen hatirlatma ----------
const RED = /hatirlatma(yi|ni|n|lari)? (falan |filan )?(istemedim|istemiyorum|istemem|kurma|gonderme|yapma)|hatirlatma(na|ya)? (hic )?(gerek|luzum) yok|(?<!\p{L})hatirlatma(yin)? (bana|artik|bir daha)|(bana|bunu|onu|isini|artik|bir daha|sakin) hatirlatma(?!\p{L})(?! (kur|yap|gonder|at|ekle)(?!ma))|\b(don['’]?t|do not|stop|quit) remind|\b(don['’]?t|didn['’]?t|do not) (want|need|ask for) (a |any |the )?reminder/u;
const ISTE = /(?<!\p{L})hatirlat(ir misin|sana|iver)?(?!\p{L})|hatirlatma (kur|ekle)(?!ma)|\bremind me\b/u;

// Bu metnin konusu, sahibinin son 30 gunde "hatirlatma" dedigi bir is mi? Konu, mesajin kendisinden (gundem ya da hatirlatma
// metniyle ortak kelime) ya da o turda kapatilan hatirlatmadan cikar. Sonradan yeniden istediyse red dusmustur.
export function hatirlatmaReddi(store, metin) {
  const m = konular(metin);
  if (!m.size) return null;
  const db = store.db;
  const sahip = db.prepare("SELECT id, ts, text FROM messages WHERE role = 'sahip' AND ts >= ? ORDER BY id DESC LIMIT 1000").all(store.now() - 30 * 86400e3);
  let isler = null;
  for (const r of sahip) {
    if (!RED.test(f(r.text)) || /demedim/.test(f(r.text))) continue;
    isler ??= new Set([...db.prepare('SELECT title AS t FROM agenda ORDER BY id DESC LIMIT 200').all(), ...db.prepare('SELECT sahibine AS t FROM intentions WHERE sahibine IS NOT NULL ORDER BY id DESC LIMIT 200').all()].flatMap((x) => [...konular(x.t)]));
    const konu = new Set([...konular(r.text)].filter((k) => isler.has(k)));
    if (!konu.size) {
      for (const a of db.prepare("SELECT args FROM actions WHERE tool = 'notu_sil' AND status = 'yapildi' AND ts >= ? AND ts <= ?").all(r.ts, r.ts + 10 * 60e3)) {
        let id = null;
        try { id = Number(JSON.parse(a.args)?.id); } catch { /* bozuk kayit */ }
        const n = id ? db.prepare('SELECT sahibine FROM intentions WHERE id = ? AND done = 1').get(id) : null;
        for (const k of konular(n?.sahibine)) konu.add(k);
      }
    }
    if (!ortakVar(konu, m)) continue;
    const yeniden = sahip.some((s) => s.id > r.id && !RED.test(f(s.text)) && ISTE.test(f(s.text)) && ortakVar(kokler(s.text), konu))
      || db.prepare('SELECT sahibine FROM intentions WHERE done = 0 AND sahibine IS NOT NULL AND ts > ?').all(r.ts).some((n) => ortakVar(konular(n.sahibine), konu));
    if (!yeniden) return r;
  }
  return null;
}

// ---------- gecmise dair iddia ----------
const SUCLAMA = /(?<!\p{L})(bahsed(ip|iyo\p{L}*)|bahsett?in|(konuyu|konuyla|lafini) (ac(?!il)\p{L}*|uzat\p{L}*))(?!\p{L})|\b(you keep|stop) (talking about|mentioning|bringing up)/u;
const IDDIA = /(?<!\p{L})((de|soyle|yaz|iste)me(dim|mistim|din)|(de|soyle|iste)mis?ti[mn]|dedin|dunku|gecenki)(?!\p{L})|\b(i (never|didn['’]?t) (say|said|tell|told|ask)|you (said|told|promised)|yesterday['’]?s)\b/u;
const gun = (ts) => new Date(ts).toLocaleString('tr-TR', { timeZone: TZ(), day: 'numeric', month: 'long', weekday: 'long', hour: '2-digit', minute: '2-digit' });

// Uc harfli adlar (Ece, Can, Ali) kokler()'e girmez; hafizada kayitliysa ekleriyle birlikte aranir
const EK = "(?:['’]?(?:y?[aeiu]|y?l[ae]|n?[iu]n|[dt][ae]n?|y?ken|yim|ydi|ymis))?";
function kisaAdlar(store) {
  const adlar = new Set(store.db.prepare('SELECT subject FROM memories').all().flatMap((m) => String(m.subject || '').match(/(?<!\p{L})\p{Lu}\p{L}{2}(?!\p{L})/gu) || []).map(f));
  return [...adlar].map((ad) => ({ ad, re: new RegExp(`(?<!\\p{L})${ad}${EK}(?!\\p{L})`, 'u') }));
}

// "Yine ondan bahsediyorsun" suclamasi: konuyu gercekten Seneschal mi acmis? Cevap olmayan mesaj ya da ayni sohbette
// sahibinin daha once anmadigi konu kendiliginden acilmis sayilir. (Persona 20: soruyu sahibi sormustu, "haklısın" denip ozur dilendi)
function kimActi(store, satirlar, gecer) {
  const son = satirlar.filter((m) => gecer(m) && m.ts >= store.now() - 14 * 86400e3);
  if (!son.length) return '';
  const sahibinden = son.filter((m) => m.role === 'sahip');
  const kendi = son.find((m) => m.role === 'seneschal' && (m.urgency !== 'cevap' || !sahibinden.some((s) => s.oturum === m.oturum && s.id < m.id)));
  if (kendi) return `\nBu konuyu ${gun(kendi.ts)} sen açtın.`;
  return sahibinden.length ? `\nBu konuyu son iki haftada kendiliğinden açmadın; en son ${gun(sahibinden[0].ts)} sahibin açtı, sen cevap verdin. Yapmadığın şey için "haklısın" deme, özür dileme: bunu tek cümleyle, tartışmadan söyle; isteğine yine uy.` : '';
}

// Kayit "konuyu sen acmadin" dedigi halde cevap suclamayi ustleniyor mu (ilk cumlede "haklısın", "özür dilerim")
const USTLENDI = /(?<!\p{L})(haklisin|ozur dilerim|kusura bakma)(?!\p{L})|\b(you['’]?re right|sorry|i apologi[sz]e)\b/u;
export const haksizKabul = (gecmis, cevap) => /kendiliğinden açmadın/.test(gecmis) && USTLENDI.test(f(String(cevap).split(/(?<=[.!?\n])\s/).slice(0, 2).join(' ')));

// "Hiç cevap vermedin" sitemi: gecmis bolumunde o soruya verilmis cevap varsa ve cevap yine de ustleniyorsa
const SITEM = /hic \p{L}*( \p{L}+){0,2} ?cevap ver|cevap verme(din|mis|dig)|\b(never|didn['’]?t) (answer|reply)/u;
const CEVAP_VERDI = 'Bu soruya cevap vermiştin';
export const cevapVermisti = (gecmis, cevap) => gecmis.includes(CEVAP_VERDI) && USTLENDI.test(f(String(cevap).split(/(?<=[.!?\n])\s/).slice(0, 2).join(' ')));

// Sahibi "onu demedim", "demiştin", "dünkü" derken o konuda gercekten ne konusuldugu, gunuyle. Konu bulunamazsa bos.
export function gecmisMetni(store, metin, haricId = null) {
  const suclama = SUCLAMA.test(f(metin));
  if (!suclama && !SITEM.test(f(metin)) && !IDDIA.test(f(metin))) return '';
  const kisa = kisaAdlar(store).filter((a) => a.re.test(f(metin)));
  // "dünkü bilet": sozu edilen sey hemen ardindaki kelimedir; yoksa hafizada, gundemde ya da silinen kayitlarda gecen konu.
  // Konu bunlardan cikmiyorsa bos: rastgele kelimeyle bulunan eski mesaj cevabi yaniltir
  let k = [...f(metin).matchAll(/(?:dunku|gecenki|yesterday['’]?s) (\p{L}{4,})/gu)].map((m) => m[1].slice(0, 5)).filter((x) => !GENEL.has(x));
  if (!k.length) {
    const bilinen = new Set(store.db.prepare("SELECT subject AS t FROM memories UNION ALL SELECT title FROM agenda UNION ALL SELECT args FROM actions WHERE tool = 'unut' AND status = 'yapildi'").all().flatMap((x) => [...konular(x.t)]));
    k = [...konular(metin)].filter((x) => bilinen.has(x));
  }
  k.push(...kisa.map((a) => a.ad));
  if (!k.length) return '';
  const satirlar = store.db.prepare("SELECT id, ts, role, text, urgency, oturum FROM messages WHERE role IN ('sahip', 'seneschal') AND ts >= ? AND ts < ? AND id != ? ORDER BY id DESC LIMIT 1500").all(store.now() - 90 * 86400e3, store.now() - 30 * 60e3, haricId ?? -1) // son yarim saat zaten gecmiste
    .map((m) => { const x = f(m.text); return { ...m, kok: new Set([...kokler(m.text), ...kisa.filter((a) => a.re.test(x)).map((a) => a.ad)]) }; });
  const n = satirlar.length;
  const agirlik = new Map(k.map((x) => { const d = satirlar.filter((m) => m.kok.has(x)).length; return [x, !d || (n > 30 && d / n > 0.2) ? 0 : Math.log(1 + n / d)]; }));
  // Iddia Seneschal'in sozu uzerineyse ("dedin", "cevap vermedin") onun cevaplari one gecer
  const banaDair = /(?<!\p{L})((de|soyle)(din|mistin|medin)|cevap ver\p{L}*)(?!\p{L})|\byou (said|told|promised)/u.test(f(metin));
  const puan = (m) => (m.role === (banaDair ? 'seneschal' : 'sahip') ? 1.2 : 1) * k.reduce((t, x) => t + (m.kok.has(x) ? agirlik.get(x) : 0), 0);
  const bulunan = satirlar.map((m) => ({ ...m, p: puan(m) })).filter((m) => m.p > 0)
    .sort((a, b) => b.p - a.p || b.id - a.id).slice(0, 5).sort((a, b) => a.id - b.id);
  const silinen = store.db.prepare("SELECT ts, args FROM actions WHERE tool = 'unut' AND status = 'yapildi' AND result LIKE '%unutuldu%' ORDER BY id DESC LIMIT 50").all()
    .filter((a) => { try { return ortakVar(kokler(JSON.parse(a.args)?.konu), new Set(k)); } catch { return false; } }).slice(0, 2);
  if (!bulunan.length && !silinen.length) return '';
  // Sitem edilen konuda sahibinin son sorusu ve ona verilen cevap
  const verilenCevap = () => {
    if (!SITEM.test(f(metin))) return '';
    for (const s of satirlar.filter((m) => m.role === 'sahip' && k.some((x) => m.kok.has(x)) && /\?|nasil|sence|(?<!\p{L})ne(rede|den| zaman)?(?!\p{L})/u.test(f(m.text)))) {
      const c = satirlar.filter((m) => m.role === 'seneschal' && m.urgency === 'cevap' && m.oturum === s.oturum && m.id > s.id).at(-1);
      if (c && c.text.length > 40) return `\n${CEVAP_VERDI}: ${gun(c.ts)} "${c.text.replace(/\s+/g, ' ').slice(0, 300)}"`;
    }
    return '';
  };
  return `Sahibin geçmişte konuşulan bir şeyden söz ediyor. Konuşma kaydında o konuda geçenler (cevabın bununla çelişmesin; gün ya da söz farklıysa doğrusunu kısaca söyle, suçlama; kayda uymayan sitemi de doğruymuş gibi kabul etme):\n${[
    ...bulunan.map((m) => `- ${gun(m.ts)} ${m.role === 'sahip' ? 'Sahibin' : 'Sen'}: ${String(m.text).replace(/\s+/g, ' ').slice(0, 180)}`),
    ...silinen.map((a) => `- ${gun(a.ts)} hafızandaki kaydını sildin: ${String(JSON.parse(a.args).konu).slice(0, 60)}`),
  ].join('\n')}${suclama ? kimActi(store, satirlar, (m) => k.some((x) => m.kok.has(x))) : ''}${verilenCevap()}${/demedim|soylemedim/.test(f(metin)) ? '\nBüyük ihtimalle unuttu ya da karıştırdı: başka bir belirti yoksa hesabına girildiğini ima etme.' : ''}`;
}
