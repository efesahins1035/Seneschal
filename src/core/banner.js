// Terminal acilislarinda gorunen yazi (FIGlet "Calvin S"). Kurucu (kur.ps1) ve site kaynagi ayni yaziyi kopya olarak tasir.
export const BANNER = [
  '╔═╗┌─┐┌┐┌┌─┐┌─┐┌─┐┬ ┬┌─┐┬  ',
  '╚═╗├┤ │││├┤ └─┐│  ├─┤├─┤│  ',
  '╚═╝└─┘┘└┘└─┘└─┘└─┘┴ ┴┴ ┴┴─┘',
].join('\n');

// Renkli terminalde acik mor; NO_COLOR ya da yonlendirilmis cikti icin duz
export function bannerYaz(out = process.stdout) {
  const renk = out.isTTY && !process.env.NO_COLOR;
  out.write(`${renk ? `\x1b[38;5;183m${BANNER}\x1b[0m` : BANNER}\n\n`);
}
