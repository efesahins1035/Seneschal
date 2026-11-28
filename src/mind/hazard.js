// Tehlike: can ve mal guvenligi. Bu olaylar modelin muhakemesine birakilmaz: tercih dersleri ("gece bildirim
// gonderme"), sessiz saatler ve "sus" bunlari bastiramaz. Model ne derse desin (ya da modele ulasilamasa bile)
// sahibine acil bildirim gider. Polisi/acil servisi yine de kendisi aramaz (SENESCHAL.md 4.1).
// Isaretler dar tutulur: "yangin gibi oyun" degil, alarm ve acil durum ifadeleri.
const HAZARD = new RegExp([
  'duman (dedekt[öo]r[üu]|alarm[ıi])', 'yang[ıi]n (alarm[ıi]|var|[çc][ıi]kt[ıi])', 'ev(de|im) yan[ıi]yor', 'gaz ka[çc]a[ğg][ıi]', 'gaz alarm[ıi]',
  'karbon ?monoksit', '\\bco alarm', 'su bask[ıi]n[ıi]', 'sel bast[ıi]', 'h[ıi]rs[ıi]z alarm[ıi]', 'alarm [çc]al[ıi]yor', 'kap[ıi] zorlan[ıi]yor',
  // Guvenlik sirketi alarmlari (kapi/hareket sensoru): oyun alani, Selim'de gece atolye alarmi sessiz kalmisti
  'sens[öo]r[üu]? tetiklendi', 'izinsiz giri[şs]', 'devriye y[öo]nlendirildi', 'hareket alg[ıi]land[ıi]',
  'bay[ıi]ld[ıi]', 'kalp krizi', 'nefes alam[ıi]yor', 'd[üu][şs]t[üu] (ve )?kalkam[ıi]yor', 'kan(ama)? durmuyor', 'ambulans [çc]a[ğg][ıi]r',
  'smoke (alarm|detector)', 'fire alarm', 'gas leak', 'carbon monoxide', 'intruder alarm', 'fall detected', 'd[üu][şs]me alg[ıi]land[ıi]',
].join('|'), 'iu');

// Sahibinin kendi sohbet mesajlari degil, dunyadan gelen olaylar (ev, telefon, WhatsApp, e-posta...)
export const isHazard = (e) => Boolean(e && !['web', 'telegram', 'kendim', 'ritim', 'gorunum'].includes(e.source) && HAZARD.test(String(e.text || '').toLocaleLowerCase('tr')));
