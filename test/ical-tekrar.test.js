// Outlook ve Google'in yazdigi tekrar kurallari: yanlis gunde hatirlatma ya da kaybolan ders olmasin.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseIcs, expand } from '../src/senses/ical.js';

const gun = (y, m, d) => Date.UTC(y, m - 1, d);
const ac = (satirlar, from, to, tz = 'Europe/Istanbul') => expand(parseIcs(['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:x', 'SUMMARY:Ders', ...satirlar, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')), from, to)
  .map((e) => new Date(e.start).toLocaleString('sv-SE', { timeZone: tz }).slice(0, 16));
const DERS = ['DTSTART;TZID=Europe/Istanbul:20270104T090000', 'DTEND;TZID=Europe/Istanbul:20270104T100000']; // pazartesi

test('hafta içi her gün: hafta sonu gösterilmez (DAILY + BYDAY)', () => {
  const g = ac([...DERS, 'RRULE:FREQ=DAILY;BYDAY=MO,TU,WE,TH,FR'], gun(2027, 1, 7), gun(2027, 1, 13));
  assert.deepEqual(g, ['2027-01-07 09:00', '2027-01-08 09:00', '2027-01-11 09:00', '2027-01-12 09:00']);
});
test('hafta içi + COUNT: yalnız gerçek örnekler sayılır, uzak pencerede de', () => {
  const g = ac([...DERS, 'RRULE:FREQ=DAILY;BYDAY=MO,TU,WE,TH,FR;COUNT=22'], gun(2027, 1, 29), gun(2027, 3, 1));
  assert.deepEqual(g, ['2027-01-29 09:00', '2027-02-01 09:00', '2027-02-02 09:00']);
});
test('ayın son iş günü ve ilk iş günü (BYSETPOS)', () => {
  assert.deepEqual(ac([...DERS, 'RRULE:FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1'], gun(2027, 1, 5), gun(2027, 3, 1)), ['2027-01-29 09:00', '2027-02-26 09:00']);
  assert.deepEqual(ac([...DERS, 'RRULE:FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=1'], gun(2027, 5, 1), gun(2027, 6, 2)), ['2027-05-03 09:00', '2027-06-01 09:00']);
});
test('yılda bir "mayısın 2. pazarı" (YEARLY + BYMONTH + BYDAY)', () => {
  const g = ac(['DTSTART;VALUE=DATE:20250511', 'DTEND;VALUE=DATE:20250512', 'RRULE:FREQ=YEARLY;BYMONTH=5;BYDAY=2SU'], gun(2027, 1, 1), gun(2028, 12, 31));
  assert.deepEqual(g, ['2027-05-09 00:00', '2028-05-14 00:00']);
});
test('yılda iki ay (YEARLY + BYMONTH) ve sıradan yıldönümü', () => {
  assert.deepEqual(ac([...DERS, 'RRULE:FREQ=YEARLY;BYMONTH=1,7'], gun(2027, 1, 1), gun(2028, 2, 1)), ['2027-01-04 09:00', '2027-07-04 09:00', '2028-01-04 09:00']);
  assert.deepEqual(ac([...DERS, 'RRULE:FREQ=YEARLY'], gun(2029, 1, 1), gun(2030, 2, 1)), ['2029-01-04 09:00', '2030-01-04 09:00']);
});
test('yalnız gün yazılmış UNTIL son günü de kapsar', () => {
  assert.deepEqual(ac([...DERS, 'RRULE:FREQ=WEEKLY;UNTIL=20270118'], gun(2027, 1, 1), gun(2027, 3, 1)), ['2027-01-04 09:00', '2027-01-11 09:00', '2027-01-18 09:00']);
});
test('iki haftada bir, pazar başlangıçlı hafta (WKST=SU)', () => {
  const s = ['DTSTART;TZID=Europe/Istanbul:20270105T090000', 'DTEND;TZID=Europe/Istanbul:20270105T100000'];
  assert.deepEqual(ac([...s, 'RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=SU,TU;WKST=SU'], gun(2027, 1, 1), gun(2027, 1, 21)), ['2027-01-05 09:00', '2027-01-17 09:00', '2027-01-19 09:00']);
});
test('Outlook saat dilimi adı tanınır', () => {
  const g = ac(['DTSTART;TZID=W. Europe Standard Time:20270104T090000', 'DTEND;TZID=W. Europe Standard Time:20270104T100000'], gun(2027, 1, 1), gun(2027, 1, 9));
  assert.deepEqual(g, ['2027-01-04 11:00']);
});
