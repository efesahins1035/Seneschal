import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseIcs, expand, parseDate, tzToUtc } from '../src/senses/ical.js';
import { Calendar, parseUrls, maskUrl } from '../src/senses/calendar.js';
import { openDb } from '../src/core/db.js';
import { Settings } from '../src/core/settings.js';
import { calendarText, channelsText } from '../src/mind/context.js';
import { tools } from '../src/hands/tools.js';

const ist = (s) => new Date(`${s}+03:00`).getTime(); // Turkiye saati
const ics = (...ev) => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'X-WR-CALNAME:Efe', ...ev.flatMap((e) => ['BEGIN:VEVENT', ...e, 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n');

test('iCal tarihleri: UTC, TZID, yerel, tüm gün', () => {
  assert.equal(parseDate('20261020T060000Z').utc, Date.UTC(2026, 9, 20, 6));
  assert.equal(parseDate('20261020T090000', { TZID: 'Europe/Istanbul' }).utc, ist('2026-10-20T09:00:00'));
  assert.equal(parseDate('20261020T090000').utc, ist('2026-10-20T09:00:00'), 'saat dilimi yoksa Türkiye');
  assert.equal(parseDate('20261020T090000', { TZID: 'Europe/Berlin' }).utc, Date.UTC(2026, 9, 20, 7), 'Berlin yaz saati +2');
  const d = parseDate('20261020', { VALUE: 'DATE' });
  assert.equal(d.allDay, true);
  assert.equal(d.utc, ist('2026-10-20T00:00:00'));
  assert.equal(tzToUtc({ y: 2026, mo: 3, d: 29, h: 3 }, 'Europe/Berlin'), Date.UTC(2026, 2, 29, 1), 'yaz saati geçişi');
  assert.equal(tzToUtc({ y: 2026, mo: 1, d: 1 }, 'Olmayan/Dilim'), ist('2026-01-01T00:00:00'), 'bilinmeyen dilim: Türkiye');
});

test('iCal: katlanmış satır, kaçışlar, alarm içi yok sayılır, iptal edilen gösterilmez', () => {
  const ev = parseIcs(ics(
    ['UID:a', 'SUMMARY:Teknofest\\, ön tasarım r', ' aporu', 'DTSTART:20261023T140000Z', 'DTEND:20261023T150000Z', 'LOCATION:Lab\\; B blok', 'BEGIN:VALARM', 'SUMMARY:alarm', 'END:VALARM'],
    ['UID:b', 'SUMMARY:İptal', 'STATUS:CANCELLED', 'DTSTART:20261024T140000Z'],
  ));
  assert.equal(ev[0].title, 'Teknofest, ön tasarım raporu');
  assert.equal(ev[0].location, 'Lab; B blok');
  assert.equal(ev[0].calendar, 'Efe');
  assert.equal(ev[0].length, 3600e3);
  const items = expand(ev, ist('2026-10-01T00:00:00'), ist('2026-11-01T00:00:00'));
  assert.deepEqual(items.map((i) => i.title), [ev[0].title]);
});

test('iCal tekrarlayanlar: haftalık ders (iki gün), istisna, taşınmış ders, bitiş tarihi', () => {
  const ev = parseIcs(ics(
    ['UID:ders', 'SUMMARY:Diferansiyel', 'DTSTART;TZID=Europe/Istanbul:20260928T100000', 'DTEND;TZID=Europe/Istanbul:20260928T115000',
      'RRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20261231T235959Z', 'EXDATE;TZID=Europe/Istanbul:20261021T100000'],
    // 26 Ekim pazartesi dersi 27 Ekim'e taşındı
    ['UID:ders', 'SUMMARY:Diferansiyel (telafi)', 'RECURRENCE-ID;TZID=Europe/Istanbul:20261026T100000', 'DTSTART;TZID=Europe/Istanbul:20261027T130000', 'DTEND;TZID=Europe/Istanbul:20261027T145000'],
  ));
  const items = expand(ev, ist('2026-10-19T00:00:00'), ist('2026-11-01T00:00:00'));
  const got = items.map((i) => [new Date(i.start).toISOString(), i.title]);
  assert.deepEqual(got, [
    [new Date(ist('2026-10-19T10:00:00')).toISOString(), 'Diferansiyel'],
    // 21 Ekim istisna
    [new Date(ist('2026-10-27T13:00:00')).toISOString(), 'Diferansiyel (telafi)'],
    [new Date(ist('2026-10-28T10:00:00')).toISOString(), 'Diferansiyel'],
  ]);
  assert.equal(items[0].end - items[0].start, 110 * 60e3);
  assert.equal(expand(ev, ist('2027-01-01T00:00:00'), ist('2027-02-01T00:00:00')).length, 0, 'bitiş tarihinden sonra yok');
});

test('iCal tekrarlayanlar: günlük sayılı, aylık ayın 2. salısı, yıllık doğum günü', () => {
  const ev = parseIcs(ics(
    ['UID:ilac', 'SUMMARY:İlaç', 'DTSTART:20261019T060000Z', 'RRULE:FREQ=DAILY;COUNT=3'],
    ['UID:toplanti', 'SUMMARY:Takım toplantısı', 'DTSTART;TZID=Europe/Istanbul:20260908T190000', 'RRULE:FREQ=MONTHLY;BYDAY=2TU'],
    ['UID:dogum', 'SUMMARY:Annemin doğum günü', 'DTSTART;VALUE=DATE:19700315', 'DTEND;VALUE=DATE:19700316', 'RRULE:FREQ=YEARLY'],
  ));
  const items = expand(ev, ist('2026-10-01T00:00:00'), ist('2027-04-01T00:00:00'));
  assert.equal(items.filter((i) => i.uid === 'ilac').length, 3);
  const tp = items.filter((i) => i.uid === 'toplanti').map((i) => new Date(i.start).toISOString().slice(0, 10));
  assert.deepEqual(tp.slice(0, 3), ['2026-10-13', '2026-11-10', '2026-12-08']);
  const dg = items.find((i) => i.uid === 'dogum');
  assert.equal(dg.allDay, true);
  assert.equal(dg.start, ist('2027-03-15T00:00:00'));
});

test('adresler: virgülle birden fazla, webcal, gizli kısım maskelenir', () => {
  assert.deepEqual(parseUrls('webcal://calendar.google.com/a.ics, https://x.com/b.ics ,çöp'), ['https://calendar.google.com/a.ics', 'https://x.com/b.ics']);
  const m = maskUrl('https://calendar.google.com/calendar/ical/efe%40gmail.com/private-abc123/basic.ics');
  assert.doesNotMatch(m, /abc123|efe/);
});

function setup(body, now = ist('2026-10-19T09:00:00')) {
  const store = openDb(':memory:');
  store.now = () => clock.t;
  const clock = { t: now };
  const events = [];
  const bus = { publish: (e) => { events.push(e); return e; }, ui() {} };
  const settings = new Settings({ secure: false, env: {} });
  settings.update({ calendar: { icalUrl: 'https://calendar.google.com/calendar/ical/x/private-y/basic.ics' } });
  const res = { body, status: 200 };
  const statuses = [];
  const cal = new Calendar({ settings, bus, store, now: () => clock.t, onStatus: (s) => statuses.push(s),
    fetchFn: async () => ({ ok: res.status === 200, status: res.status, text: async () => res.body }) });
  return { cal, store, events, res, clock, statuses };
}

test('takvim duyusu: ilk eşitlemede sel yok; sonra yeni ve saati değişen etkinlik olay olur', async () => {
  const vize = ['UID:vize', 'SUMMARY:Diferansiyel vize', 'DTSTART;TZID=Europe/Istanbul:20261021T090000', 'DTEND;TZID=Europe/Istanbul:20261021T110000', 'LOCATION:A105'];
  const { cal, store, events, res, statuses } = setup(ics(vize));
  const r = await cal.sync();
  assert.equal(r.yeni, 0);
  assert.equal(events.length, 0);
  assert.equal(statuses.at(-1).count, 1);
  assert.match(calendarText(store), /Diferansiyel vize — .*21 Ekim.*09:00 · A105 \[Efe\] \(2 gün sonra\)/);

  res.body = ics(['UID:vize', ...vize.slice(1, 2), 'DTSTART;TZID=Europe/Istanbul:20261022T090000', 'DTEND;TZID=Europe/Istanbul:20261022T110000', 'LOCATION:A105'],
    ['UID:sinema', 'SUMMARY:Dune', 'DTSTART;TZID=Europe/Istanbul:20261024T200000']);
  assert.equal((await cal.sync()).yeni, 2);
  assert.equal(events[0].kind, 'etkinlik_degisti');
  assert.match(events[0].text, /Salı.*yerine.*Perşembe|21 Ekim.*yerine.*22 Ekim/);
  assert.equal(events[1].kind, 'yeni_etkinlik');
  assert.match(events[1].text, /Takvime yeni etkinlik eklendi: Dune/);
  assert.equal((await cal.sync()).yeni, 0, 'aynısı tekrar olay olmaz');
});

test('takvim duyusu: bir saat içinde başlayan saatli etkinlik bir kez olay olur; tüm gün olmaz', async () => {
  const { cal, events, clock } = setup(ics(
    ['UID:t', 'SUMMARY:Takım toplantısı', 'DTSTART;TZID=Europe/Istanbul:20261019T100000'],
    ['UID:g', 'SUMMARY:Bayram', 'DTSTART;VALUE=DATE:20261019'],
  ));
  clock.t = ist('2026-10-19T08:30:00');
  await cal.sync();
  assert.equal(cal.checkSoon(), 0, '60 dakikadan fazla var');
  clock.t = ist('2026-10-19T09:15:00');
  assert.equal(cal.checkSoon(), 1);
  assert.match(events[0].text, /"Takım toplantısı" 45 dakika sonra/);
  assert.equal(cal.checkSoon(), 0, 'bir kez');
});

test('takvim duyusu: geçersiz adres anlaşılır hata, adres sızmaz', async () => {
  const { cal, res, statuses } = setup('');
  res.status = 404;
  await assert.rejects(cal.sync(), /geçersiz/);
  res.status = 200;
  res.body = '<html>giriş yap</html>';
  await assert.rejects(cal.sync(), /takvim döndürmedi/);
  assert.doesNotMatch(JSON.stringify(statuses), /private-y/);
});

test('takvim_oku ve bağlantı metni', async () => {
  const { cal } = setup(ics(['UID:a', 'SUMMARY:Kritik tasarım raporu', 'DTSTART;TZID=Europe/Istanbul:20261115T170000']));
  await cal.sync();
  const tool = tools.find((t) => t.name === 'takvim_oku');
  assert.match(await tool.run({ gun_sonra: 20, gun: 10 }, { gate: { services: { calendar: cal } } }), /Kritik tasarım raporu/);
  assert.match(await tool.run({ gun: 3 }, { gate: { services: { calendar: cal } } }), /etkinlik yok/);
  await assert.rejects(tool.run({}, { gate: { services: {} } }), /bağlı değil/);
  assert.match(channelsText({ calendar: cal }), /Takvim: bağlı/);
  assert.match(channelsText({}), /Takvim: bağlı değil/);
});

test('ayarlar: takvim adresi gizli; arayüze tam hali gitmez', () => {
  const s = new Settings({ secure: false, env: {} });
  s.update({ calendar: { icalUrl: ' https://calendar.google.com/calendar/ical/x/private-gizli/basic.ics ' } });
  assert.equal(s.get().calendar.icalUrl, 'https://calendar.google.com/calendar/ical/x/private-gizli/basic.ics');
  assert.equal(s.view().calendar.icalUrl.set, true);
  assert.doesNotMatch(JSON.stringify(s.view()), /private-gizli/);
});

test('takvim: tarayıcı adresi yapıştırılırsa çekmeden ne yapılacağını söyler; araç ve bağlam beklemeyi önermez', async () => {
  const { urlProblem } = await import('../src/senses/calendar.js');
  assert.match(urlProblem('https://calendar.google.com/calendar/u/0?cid=abc'), /tarayıcıdaki adresi.*iCal biçiminde gizli adres/);
  assert.equal(urlProblem('https://calendar.google.com/calendar/ical/x%40gmail.com/private-1/basic.ics'), null);
  assert.equal(urlProblem('https://outlook.office365.com/owa/calendar/a/b/calendar.ics'), null);
  const { cal, store } = setup('');
  let fetched = 0;
  cal.fetchFn = async () => { fetched++; return { ok: true, status: 200, url: '', text: async () => '' }; };
  cal.settings.update({ calendar: { icalUrl: 'https://calendar.google.com/calendar/u/0?cid=abc' } });
  await assert.rejects(cal.sync(), /tarayıcıdaki adresi/);
  assert.equal(fetched, 0);
  const tool = tools.find((t) => t.name === 'takvim_oku');
  await assert.rejects(tool.run({}, { gate: { services: { calendar: cal } } }), /okunamıyor.*Beklemek düzeltmez/);
  assert.match(channelsText({ calendar: cal }), /okunamıyor.*Beklemek bunu düzeltmez/);
  assert.equal(store.get('takvim', null), null);
});

test('takvim: Google giriş sayfasına yönlenirse aynı açık hata', async () => {
  const { cal } = setup('');
  cal.fetchFn = async () => ({ ok: true, status: 200, url: 'https://accounts.google.com/v3/signin', text: async () => '<!doctype html>' });
  await assert.rejects(cal.sync(), /tarayıcıdaki adresi/);
});
