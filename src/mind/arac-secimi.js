// Arac secimi: her turda modele yalniz o tura uygun arac tanimlari gider (olculdu: 44 aracin tanimi bir muhakemenin
// yarisi, ~8.200 token; docs/OLCUM.md). Cekirdek hep gider; gruplar olayin kaynagina ya da sahibinin yazdigina gore
// eklenir. Emin degilse grup eklenir (eksik arac, fazla tokenden kotudur). Model eksik grubu arac_ac ile acar.

// Grubu olmayan arac cekirdektir (hafiza, sahibine soylemek, gundem, not, beklenti, kim_bu...)
export const GRUPLAR = {
  dosya: ['klasor_listele', 'dosya_oku', 'notlarda_ara', 'dosyala', 'taslak_yaz'],
  web: ['web_ara', 'sayfa_oku', 'tarayici'],
  bilgisayar: ['komut_calistir', 'sistem_durumu', 'ekrana_bak'],
  kod: ['kod_yaz'],
  eposta: ['eposta_oku', 'eposta_gonder'],
  takvim: ['takvimi_goster', 'takvim_oku'],
  ekran: ['ward_kur', 'ward_guncelle', 'ward_ac', 'ward_sil'],
  beceri: ['beceri_yaz', 'beceri_calistir', 'beceri_sil'],
  mcp: ['mcp_araclari', 'mcp_cagir', 'mcp_kur'],
  mesaj: ['whatsapp_oku', 'baskasina_mesaj'],
  iliski: ['varlik_tani', 'iliski_kur', 'varlik_birlestir', 'iliski_sil'],
  gorunum: ['kiyafet_sec'],
  misafir: ['misafir_seviye', 'misafire_yaz'],
  sohbet: ['sohbet_projesi', 'sohbeti_kaydet', 'adimi_degistir'], // yalniz sahibiyle konusurken: sohbeti projesine oturtmak, dokumunu kaydetmek, adini degistirmek
};
const GRUBU = new Map(Object.entries(GRUPLAR).flatMap(([g, ad]) => ad.map((a) => [a, g])));
export const grubuOf = (ad) => GRUBU.get(ad) || null;

// Sahibinin yazdigindan ipucu (Turkce kokler; buyuk/kucuk ve sapka harf onemsiz). Genis tutulur.
const IPUCU = {
  dosya: /dosya|taslak|sunum|slayt|klas[oö]r|indir|belge|pdf|docx|xlsx|masa[uü]st|not(lar|um|lar[ıi]m)|obsidian|kaydet|ta[sş][ıi]|yerle[sş]tir/i,
  web: /internet|web|site|taray[ıi]c[ıi]|sayfa|ekran g[oö]r[uü]nt[uü]s[uü]|kayna[kğ][ıi]n[ıi]|ara[sş]t[ıi]r|ara(r m[ıi]s[ıi]n|[sş]t[ıi]r)|google|haber|fiyat|nedir|ne demek|link|http|hava durumu|kur(u)? ne|son durum|kim(dir)?\b/i,
  bilgisayar: /bilgisayar|komut|[çc]al[ıi][sş]t[ıi]r|powershell|terminal|ekran(a|[ıi]m)|pil|disk|bellek|ram|i[sş]lemci|program|uygulama|y[uü]kle|kapat|s[ıi]f[ıi]rla|sistem/i,
  eposta: /e-?posta|mail|gmail|outlook|gelen kutu|hocaya yaz|cevap yaz/i,
  takvim: /takvim|ders|s[ıi]nav|vize|final|yar[ıi]n|bug[uü]n|hafta|toplant[ıi]|randevu|program[ıi]m|ne var|saat ka[çc]|pazartesi|sal[ıi]|[çc]ar[sş]amba|per[sş]embe|cuma|cumartesi|pazar/i,
  ekran: /ekran kur|pano|liste(si)? (yap|olu[sş]tur|g[oö]ster)|tablo|ward|kart/i,
  kod: /kod|yaz[ıi]l[ıi]m|fonksiyon|hatay[ıi] d[uü]zelt|bug|refactor|test(ler)?i|commit|repo|depo|proje(de|yi|ye)|claude code|codex/i,
  beceri: /beceri|otomat|betik|script|her seferinde|tekrar tekrar/i,
  mcp: /mcp|entegrasyon|github|notion|slack|jira|ba[gğ]la|sunucu/i,
  mesaj: /whatsapp|mesaj|yaz(ar m[ıi]s[ıi]n|s[ıi]n|al[ıi]m)|g[oö]nder|haber ver|ileti|sohbet/i,
  iliski: /kim\b|kimdi|tan[ıi]|arkada[sş]|sevgili|annem|babam|karde[sş]|hoca|ki[sş]i|ad[ıi] ne|ili[sş]ki/i,
  misafir: /misafir|discord|telegram|yabanc[ıi]|tan[ıi]d[ıi]k|yak[ıi]n (yap|olsun)|engelle|ona (de|s[oö]yle|yaz)|cevap ver|evet de|uygun de/i,
  sohbet: /\S/,
  gorunum: /k[ıi]yafet|giy|g[oö]r[uü]n[uü]m|kap[uü][sş]on|renk|t[ıi]ls[ıi]m/i,
};

// Olay kaynagina gore (kendi kendine turlar)
const KAYNAK = {
  eposta: ['eposta', 'takvim', 'iliski', 'dosya'],
  email: ['eposta', 'takvim', 'iliski', 'dosya'],
  whatsapp: ['mesaj', 'iliski', 'takvim', 'dosya'],
  telefon: ['mesaj', 'iliski', 'takvim'],
  bildirim: ['mesaj', 'iliski', 'takvim'],
  telegram: ['mesaj', 'iliski'],
  dosya: ['dosya'],
  takvim: ['takvim'],
  ritim: ['takvim'],
  saat: ['takvim'],
  beklenti: ['takvim', 'iliski', 'dosya'],
  kendim: ['takvim'],
  gorunum: ['gorunum'],
  misafir: ['misafir', 'iliski', 'takvim'],
};

// tumu: arac listesi (tools.js); { trigger, metin, olaylar, acik: onceden acilmis gruplar }
// Doner: { secili: arac nesneleri, gruplar: secilen grup adlari }
export function secAraclar(tumu, { trigger = 'sahip', metin = '', olaylar = [], acik = [] } = {}) {
  const gruplar = new Set(acik);
  if (trigger === 'sahip') {
    for (const [g, re] of Object.entries(IPUCU)) if (re.test(metin)) gruplar.add(g);
  } else {
    for (const e of olaylar) {
      const k = KAYNAK[e?.source];
      // Bilinmeyen kaynak: emin degiliz, hepsi
      if (!k) { for (const g of Object.keys(GRUPLAR)) gruplar.add(g); break; }
      for (const g of k) gruplar.add(g);
      // Olay metni de ipucu verir (e-postada "dosya ekte", bildirimde "toplanti")
      for (const [g, re] of Object.entries(IPUCU)) if (re.test(e?.text || '')) gruplar.add(g);
    }
  }
  const secili = tumu.filter((t) => { const g = grubuOf(t.name); return !g || gruplar.has(g); });
  return { secili, gruplar: [...gruplar] };
}

// Modelin eksik grubu acmasi icin tek hafif arac (think.js yerel olarak isler; yetki kapisindan gecmez, yalniz tanim acar)
export function aracAcTanimi(kapali) {
  return {
    name: 'arac_ac',
    description: `Gereken yetenek listende yoksa grubunu aç; bir sonraki adımda kullanabilirsin. Kapalı gruplar: ${kapali.map((g) => `${g} (${GRUPLAR[g].join(', ')})`).join('; ')}.`,
    parameters: { type: 'object', properties: { grup: { type: 'string', enum: kapali } }, required: ['grup'] },
  };
}
