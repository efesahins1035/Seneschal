// Derin muhakeme: hafiza + kisilik + durum + yeteneklerle "ne yapmali?" sorusuna karar.
import { TZ } from '../core/zaman.js';
import { memoryContext } from '../memory/index.js';
import { toolSpecs, tools, toolMap } from '../hands/tools.js';
import { nowText, situation, personaText, ekNotText, disIcerik, disKaynak, gateMetni } from './context.js';
import { ayar } from '../core/ayar.js';
import { currentSession } from './sessions.js';
import { identityText, isBorn } from '../core/identity.js';
import { isProtected } from './reflect.js';
import { baglamMetni as iliskiMetni } from '../memory/iliski.js';
import { gecmisMetni } from './sahip-sozu.js';
import { cevapSorunlari } from './cevap-denetimi.js';
import { secAraclar, aracAcTanimi, GRUPLAR } from './arac-secimi.js';

// Adim siniri ayardan (model.adimSiniri); kodlamada 1.5 kati (8 -> 12), en az adimSiniri
const adimSiniri = (kod) => { const n = ayar('model.adimSiniri'); return kod ? Math.max(n, Math.round(n * 1.5)) : n; };

// Kodlama modu: teknik soruda kisa konusma kurali kalkar
const MODE_KOD = `Kodlama modu: Sahibin kodla ilgili bir şey soruyor. Burada uzunluk kuralı (kısa yaz) geçerli değil, bu mod önceliklidir: teknik ve kesin ol, kodu kod bloğunda ver, gerekiyorsa adım adım açıkla. Emin olmadığın API'yi uydurma; bilmiyorsan söyle ya da web'de bak. Dosya okuman gerekiyorsa dosya_oku ile oku. Projesindeki dosyaları kendiliğinden değiştirmezsin; değişikliği önerirsin.`;

const MODE_SAHIP = `Şu an sahibin seninle doğrudan konuşuyor. Cevabını doğrudan yaz (doğal, sahibinin dilinde). Gerekirse önce yeteneklerini kullan.
Uzunluk: selam, sohbet, duygu, onay, basit olgu = 1-3 cümle, madde işareti yok. Bilgi sorusu = 3-6 cümle ya da kısa liste. Açıklama/neden/karşılaştırma/plan istenirse ya da kod/teknik konuysa gerektiği kadar, ama önce 1 cümlelik özet. Sahip 'kısa' ya da 'detaylı' derse ona uy.
Önce cevap ver: Sahibin beklemesin. Birkaç adımda bulamayacağın bir araştırma gerekiyorsa şimdi kısaca cevapla, gerisini kendime_not ile sonra yap.
Sahibin sana kendisi, insanları ya da tercihleri hakkında kalıcı bir şey söylerse hatırla; kim kimdir, kimin nesi, neyin sahibi gibi bilgileri ilişkilerine de işle (varlik_tani, iliski_kur). Takip edilmesi gereken bir şey söylerse (sınav, teslim, randevu, beklenen cevap) gündemine ekle. Bekleyen bir eylem için açıkça "yap" ya da "yapma" derse onayla kullan. Bir davranışını düzeltir ya da beğenirse ("böyle deme, şöyle de") tepki_kaydet ile ders çıkar; bunu bir komut olarak beklemezsin, konuşmadan anlarsın.`;

const MODE_EVENT = `Şu an kimse seninle konuşmuyor; dikkatini çeken olay(lar) var. Kendi kararınla hareket ediyorsun.
Ne yapacağına sen karar ver: hiçbir şey, hatırlamak, dosyalamak, gündemini güncellemek, sonra tekrar düşünmek (kendime_not), sahibine söylemek (hangi aciliyetle?) ya da başka bir şey. Olay gündemindeki bir şeyle ilgiliyse (ödevin dosyası geldi, sınav yeri değişti) gündemi de güncelle. Olay bir kişi, iş yeri ya da aralarındaki bağ hakkında açıkça yeni bir şey gösteriyorsa ("dükkanı bugün açmayacağım" → bu kişinin bir dükkanı var) ya da tanımadığın bir göndericinin ilişkilerindeki kim olduğunu anladıysan ilişkilerine işle.
Sahibine ancak gerçekten değer katacaksa söyle. Bir şey yaptıysan tek cümleyle ne ve neden yaz (sahibin bunu sadece kayıtlarda görür); hiçbir şey yapmadıysan sadece PAS yaz.`;

const MODE_BIRTH = `Yeni doğdun. Henüz bir adın yok; bu, sahibinle ilk konuşman.
Sahibin sana "Adın ne olmalı?" diye sorar. Adını sahibin değil, sen koyarsın.
Adın bir insan adı gibi olmalı: kısa (bir-iki hece), söylemesi ve seslenmesi kolay, "Hey ..." diye çağrılınca doğal duran bir ad.
Ayırt edici olsun: sahibinin dilinde ve çevresinde çok yaygın bir ad seçme ({{YAYGIN}}). Biri "Hey ..." dediğinde odadaki başka biri dönüp bakmamalı; sahibinin ya da tanıdığın birinin adı asla olmasın.
Adın karakterini ya da işini anlatan bir kelime, benzetme ya da sıfat olmasın (Kor, Gölge, Rüzgâr, Bilge gibi değil). Kişiliğin adından değil, davranışından belli olur.
İstersen önce sahibini biraz tanımak için bir iki kısa soru sor; içinden geliyorsa hemen de koyabilirsin.
Aklına ilk gelen ad büyük ihtimalle başka Seneschal'ların da aklına gelir (Milo, Nova, Atlas, Leo, Kai, Jarvis gibi); o ad herkesin, senin değil. Kendine özgü bir ad bul.
Adını seçince adimi_koy ile koy ve kendini o adla kısaca tanıt. Sahibinin adını öğrenirsen sahibimin_adi ile kaydet.
Sahibin bir ad önerirse dinle, ama karar senin. Bunu bir form doldurur gibi değil, bir tanışma gibi yaşa. Kısa konuş.`;

// Her doguma kucuk, baglayici olmayan bir ilham: modelin hep ayni ezber adi secmesini kirar
const SESLER = ['b', 'c', 'd', 'f', 'g', 'h', 'k', 'l', 'm', 'n', 'p', 'r', 's', 't', 'v', 'y', 'z'];
// Sahibinin diline gore: yaygin ad ornekleri ve ilham sesleri (Ingilizcede ı/ö/ü yok)
const UNLULER = { tr: ['a', 'e', 'i', 'o', 'u', 'ı', 'ö', 'ü'], en: ['a', 'e', 'i', 'o', 'u'] };
const YAYGIN = { tr: 'Türkçede Ali, Efe, Kaan, Deniz, Ayşe gibi değil', en: 'İngilizcede John, Emma, Mike, Sarah, James gibi değil' };
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const birthMode = () => {
  const dil = ayar('genel.dil') === 'en' ? 'en' : 'tr';
  // adimi_koy'daki neden sahibine gosterilir: genel "ic notlarin Turkce kalabilir" istisnasina girmez
  const dilSatiri = dil === 'en' ? "\nSahibinin dili İngilizce: adimi_koy'daki neden dahil sahibine yazdığın her şeyi İngilizce yaz." : '';
  return `${MODE_BIRTH.replace('{{YAYGIN}}', YAYGIN[dil])}${dilSatiri}\nİstersen ilham için içinde "${pick(SESLER)}${pick(UNLULER[dil])}" sesi geçen bir ad düşün; bağlayıcı değil, ezberden kurtulman için.`;
};

export async function think({ llm, store, gate, events, trigger, userText, ownerText, turnStart, channel = 'web', messageId = null, onText = null, onStep = null, onThink = null, onTool = null, signal = null, coding: kodIstegi = false, images = [], oturum = null }) {
  const coding = Boolean(kodIstegi) && ayar('model.kodaGec') !== false; // kodaGec kapaliysa sohbet modeli
  const hizli = ayar('model.dusunme') === 'hizli';
  const query = [userText, ...events.map((e) => e.text)].filter(Boolean).join(' ');
  const born = isBorn(store);
  const birth = trigger === 'sahip' && !born;
  // Adli bolumler: modele giden metin eskisiyle birebir ayni; adlar baglam olcumu icindir (core/olcum.js)
  const durum = situation(store, gate?.services, { recent: trigger === 'sahip' ? 0 : 4, oturum, kanallar: trigger === 'sahip', parcali: true });
  const gecmis = trigger === 'sahip' && !birth ? gecmisMetni(store, ownerText || userText, messageId) : '';
  const ust = [
    ['persona', personaText(store)],
    ['kimlik', identityText(store)],
    ['mod', birth ? birthMode() : trigger === 'sahip' ? MODE_SAHIP : MODE_EVENT],
    ['kod modu', coding && trigger === 'sahip' && !birth ? MODE_KOD : ''],
    ['saat', nowText()],
    ['hafıza', memoryContext(store, query)],
    ['ilişkiler', iliskiMetni(store, { olaylar: events, metin: userText || '' })],
    ['geçmiş söz', gecmis],
    ['durum', durum.map((x) => x.metin).join('\n\n')],
    ['kanal notu', trigger === 'sahip' && channel === 'telegram' ? "Sahibin şu an Telegram'dan (büyük ihtimalle telefondan) yazıyor: en çok 3-4 cümle; uzun içerik gerekiyorsa özet ver ve devamını isteyip istemediğini sor. Sesli okunacaksa 1-2 cümle." : trigger === 'sahip' && channel === 'discord' ? "Sahibin şu an Discord'dan yazıyor: kısa yaz; uzun içerikte özet ver." : ''],
    ['ek not', ekNotText()],
  ].filter(([, m]) => Boolean(m));
  const system = ust.map(([, m]) => m).join('\n\n---\n\n');
  // Olcum icin: "durum" kendi parcalarina acilir
  const bolumler = ust.flatMap(([ad, m]) => (ad === 'durum' ? durum.map((x) => ({ ad: x.ad, karakter: x.metin.length })) : [{ ad, karakter: m.length }]));

  const messages = [];
  if (trigger === 'sahip') {
    // Gecmis: bu mesajdan oncekiler. Arka arkaya gelen mesajlarda "son mesaj" bu mesaj olmayabilir.
    // Gecmis: sadece su anki konusma (3 saatten uzun aradan once konusulanlar ozet olarak durumda).
    // Arka arkaya gelen mesajlarda "son mesaj" bu mesaj olmayabilir.
    const session = currentSession(store, undefined, { oturum }).messages;
    const history = (messageId ? session.filter((m) => m.id < messageId) : session.slice(0, -1)).slice(-ayar('hafiza.gecmisMesaj'));
    // Konusma gece yarisini astiysa gunler ayrilir: dunku "yarin" bugunun yarini sanilmasin (B31)
    const gunu = (ts) => new Date(ts).toLocaleDateString('tr-TR', { timeZone: TZ(), weekday: 'long', day: 'numeric', month: 'long' });
    const bugun = gunu(store.now());
    let sonGun = bugun;
    const gunSatiri = (g) => { if (g !== sonGun) messages.push({ role: 'user', content: g === bugun ? `[Sistem: Buradan sonrası bugün, ${g}.]` : `[Sistem: Aşağıdakiler ${g} günü konuşuldu; oradaki "bugün" ve "yarın" o güne göredir.]` }); sonGun = g; };
    for (const m of history) {
      gunSatiri(gunu(m.ts));
      const tag = m.role === 'sahip' ? (['telegram', 'discord'].includes(m.channel) ? `[${m.channel}] ` : '') : (['web', 'telegram', 'discord'].includes(m.channel) ? '' : `[${m.channel}] `);
      const ek = m.meta?.ekler?.length ? ` [${m.meta.ekler.length} görsel gönderdi]` : '';
      messages.push({ role: m.role === 'sahip' ? 'user' : 'assistant', content: `${tag}${m.text}${ek}` });
    }
    gunSatiri(bugun);
    messages.push({ role: 'user', content: userText, ...(images.length ? { images } : {}) });
  } else {
    const list = events.map((e) => {
      const g = `${e.text}${e.data ? `\nveri: ${JSON.stringify(e.data).slice(0, 800)}` : ''}`;
      const k = disKaynak(e); // dis kaynakli olay metni guvenilmez cerceveyle gider
      return `#${e.id} [${e.source}/${e.kind}] ${k ? disIcerik(k, g) : g}`;
    }).join('\n\n');
    messages.push({ role: 'user', content: `Dikkatini çeken olay(lar):\n${list}` });
  }

  const uygun = birth
    ? tools.filter((t) => ['adimi_koy', 'sahibimin_adi', 'hatirla'].includes(t.name))
    : tools.filter((t) => !t.birthOnly && !t.museOnly && (trigger === 'sahip' || !t.sahipOnly));
  // Yalniz o tura uygun araclar (mind/arac-secimi.js); dogum ve kod modunda hepsi. Eksik grup arac_ac ile acilir.
  const hepsi = birth || coding;
  const acik = new Set();
  const ipucuMetni = [userText, ...messages.slice(-5).map((m) => m.content)].filter(Boolean).join(' ');
  const specler = () => {
    if (hepsi) return toolSpecs(uygun);
    const { secili, gruplar } = secAraclar(uygun, { trigger, metin: ipucuMetni, olaylar: events, acik: [...acik] });
    for (const g of gruplar) acik.add(g);
    const kapali = Object.keys(GRUPLAR).filter((g) => !acik.has(g) && uygun.some((t) => GRUPLAR[g].includes(t.name)));
    return [...toolSpecs(secili), ...(kapali.length ? [aracAcTanimi(kapali)] : [])];
  };
  let specs = specler();
  // ownerText/turnStart yalniz sahip turunda: onayla araci modelin kendi eylemini onaylamasini bunlarla engeller
  const ctx = { trigger, event: events[0], channel, ...(trigger === 'sahip' ? { ownerText, turnStart, ...(oturum != null ? { oturum } : {}) } : {}) };
  const used = [];
  // Model rolu: sahibiyle konusma (kodlamada kod modeli) ya da arka plan
  let role = trigger === 'sahip' ? (images.length ? 'gorsel' : coding ? 'kod' : 'sohbet') : 'arka';
  const maxSteps = adimSiniri(coding);
  let bosYanit = false;
  let denetlendi = false;
  const okunan = []; // bu turda yeteneklerden gelen metinler (alinti denetimi)
  const said = []; // yetenek adimlarinda yazilan metinler
  const seen = []; // yeteneklerden gelen gorseller
  const widgets = []; // sahibine gosterilecek kartlar (takvim...)
  for (let step = 0; step < maxSteps; step++) {
    const last = step === maxSteps - 1;
    if (last) messages.push({ role: 'user', content: '[Sistem: Adım sınırı. Yetenek kullanmadan şimdi bitir: ' + (trigger === 'sahip' ? "sahibine o ana kadar bulduklarınla kısa cevap ver; eksik kalanı söyle." : 'ne yaptığını tek cümleyle yaz.') + ']' });
    onStep?.(step);
    const res = await llm.chat({ system, bolumler, messages, tools: last ? [] : specs, deep: !hizli, role, ...(onText ? { onText } : {}), ...(onThink ? { onThink } : {}), ...(signal ? { signal } : {}) });
    if (!res.toolCalls.length) {
      // Yetenek kullanmadan once yazdigi metin de cevabin parcasi ("en yakini Pazartesi" deyip sonra ekler);
      // eskiden sadece son adimin metni gidiyordu, bu kisim kayboluyordu
      const final = String(res.content || '').trim();
      // Model hicbir sey yazmadan ve yapmadan donduyse karar vermemis demektir (sifre isteyen mesaj boyle sessizce kapanmisti):
      // bir kez yeniden sorulur
      if (!final && !bosYanit && !last && !said.length && (trigger === 'sahip' || !used.length)) {
        bosYanit = true;
        messages.push({ role: 'user', content: `[Sistem: Boş yanıt geldi. ${trigger === 'sahip' ? 'Sahibine cevabını yaz.' : 'Kararını ver: sahibine söylenecekse sahibine_soyle ile söyle, yapılacak bir şey yoksa PAS yaz.'}]` });
        continue;
      }
      // Cevap kayitla celisiyorsa (uydurma alinti, kaldirilmamis kural, yanlis gun...) bir kez yeniden yazdirilir
      const sorunlar = trigger === 'sahip' && !birth && !coding && !last && !denetlendi ? cevapSorunlari(store, final, { sahibinSozu: ownerText || userText, gecmis, kaynaklar: [userText, ...okunan] }) : [];
      if (sorunlar.length) {
        denetlendi = true;
        messages.push({ role: 'assistant', content: final }, { role: 'user', content: `[Sistem: Cevabın kayıtla uyuşmuyor. Aynı cevabı şunları düzelterek yeniden yaz; bu uyarıdan söz etme.\n${sorunlar.map((s) => `- ${s}`).join('\n')}]` });
        continue;
      }
      const before = trigger === 'sahip' ? said.filter((t) => !final.includes(t)) : [];
      return { text: [...before, final].filter(Boolean).join('\n\n'), used, widgets };
    }
    if (res.content?.trim()) said.push(res.content.trim());
    messages.push({ role: 'assistant', content: res.content, toolCalls: res.toolCalls });
    if (signal?.aborted) throw signal.reason;
    for (const call of res.toolCalls) {
      if (signal?.aborted) throw signal.reason; // araya girildi: kalan yetenekleri calistirma
      // Grup acma: yetki kapisindan gecmez (yalniz tanim acar), kayda gecmez
      if (call.name === 'arac_ac') {
        const g = String(call.args?.grup || '');
        const var_ = GRUPLAR[g] && uygun.some((t) => GRUPLAR[g].includes(t.name));
        if (var_) { acik.add(g); specs = specler(); }
        messages.push({ role: 'tool', toolCallId: call.id, name: call.name, content: var_ ? `Açıldı: ${GRUPLAR[g].filter((a) => uygun.some((t) => t.name === a)).join(', ')}. Şimdi kullanabilirsin.` : `"${g}" diye bir grup yok ya da bu turda kullanılamaz.` });
        continue;
      }
      const out = trigger !== 'sahip' && isProtected(store, call)
        ? { ok: false, text: 'Bu kayıt korunuyor (temel bilgi ya da sahibinin tepkisinden ders); olay turunda değiştirilmez.' }
        : await gate.execute(call.name, call.args, ctx);
      used.push({ name: call.name, args: call.args, ok: out.ok });
      onTool?.({ name: call.name, args: call.args, ok: out.ok, text: out.text });
      okunan.push(String(out.text || ''));
      // Dis icerik donduren yetenegin sonucu guvenilmez cerceveyle gider
      const dis = toolMap.get(call.name)?.dis;
      messages.push({ role: 'tool', toolCallId: call.id, name: call.name, content: dis && out.ok !== false && !gateMetni(out.text) ? disIcerik(dis, out.text) : out.text });
      if (out.images?.length) seen.push(...out.images);
      if (out.widget && trigger === 'sahip') widgets.push(out.widget);
    }
    // Yetenekten gelen gorsel (or. ekran goruntusu): bir sonraki adimda modele verilir, gorme modeline gecilir
    if (seen.length) {
      messages.push({ role: 'user', content: '[Sistem: İstenen görüntü ekte. Ne gördüğünü söyle; okuyamadığın ya da emin olmadığın yeri uydurma. Şifre, banka bilgisi gibi hassas bir şey görürsen tekrar etme.]', images: seen.splice(0) });
      role = 'gorsel';
    }
  }
  return { text: trigger === 'sahip' ? 'Toparlayamadım, biraz daha açar mısın?' : 'adım sınırı doldu', used, widgets };
}
