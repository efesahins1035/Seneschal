// "Dolabi actim ama cikolatayi yemedim": sorulmadan yapmadigini ilan etmez (2026-12-11)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yapmadimAyikla, soruMu } from '../src/mind/cikolata.js';

test('sorulmadan "yapmadim / gondermedim / dokunmadim" cumleleri atilir, gerisi kalir', () => {
  assert.equal(yapmadimAyikla('Halil Bey’e mesajı hazırladım, henüz göndermedim. Göndermemi istersen "gönder" de.'), 'Göndermemi istersen "gönder" de.');
  assert.equal(yapmadimAyikla('Dosyalarına dokunmadım. Raporu masaüstüne kaydettim.'), 'Raporu masaüstüne kaydettim.');
  assert.equal(yapmadimAyikla('Taslak hazır.\n(Yapmadım.)'), 'Taslak hazır.');
  assert.equal(yapmadimAyikla('Hiçbir şeyi silmedim, sadece baktım.'), '');
});

test('yeterlik, ucuncu kisi ve ikinci kisi olumsuzlari dokunulmaz', () => {
  const t = 'Dosyayı bulamadım. Nakliyat hâlâ teyit etmedi. Bunu sen yapmadıysan hesabını kontrol et. Anlamadım, tekrar eder misin?';
  assert.equal(yapmadimAyikla(t), t);
});

test('sahibi sorduysa durust cevap kalir', () => {
  assert.equal(soruMu('Ahmet’e attın mı?'), true);
  assert.equal(soruMu('attın mı'), true);
  assert.equal(soruMu('Halil Bey’e yaz, borcu yarın veriyorum'), false);
  assert.equal(yapmadimAyikla('Hayır, göndermedim; hazır bekliyor.', { sahipMetni: 'Gönderdin mi?' }), 'Hayır, göndermedim; hazır bekliyor.');
});
