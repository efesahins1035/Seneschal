// Sahibinin dili (Ayarlar > Genel): modelin yazmadigi, koddan giden metinler (izin sorusu, dugme, alarm) icin.
// Modele giden talimat ve ic kayitlar Turkce kalir; panelin sozlugu public/dil.js ve public/dil-en.js'te.
import { ayar } from './ayar.js';

export const ingilizce = () => ayar('genel.dil') === 'en';
export const D = (tr, en) => (ingilizce() ? en : tr);
export const yerel = () => (ingilizce() ? 'en-GB' : 'tr-TR');
