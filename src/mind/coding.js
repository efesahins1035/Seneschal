// Kodlama modu: sahibi kodla ilgili bir sey sorunca kodlama modeline gecilir, "kisa yaz" kurali kalkar,
// daha fazla adim kullanilir. Kural degil isaret: kod blogu, hata ciktisi, dosya yolu, programlama terimleri;
// onde bir gelistirme araci (VS Code, terminal...) aciksa daha az isaret yeter.
const FENCE = /```|^\s{4,}\S|`[^`\n]{2,}`/m;
const TRACE = /(Traceback \(most recent call last\)|^\s+at .+\(.+:\d+:\d+\)|\w+Error:|Exception:|SyntaxError|TypeError|undefined is not|segmentation fault|exit code \d+|npm ERR!|error\[E\d+\])/m;
const FILE = /\b[\w./\\-]+\.(js|mjs|cjs|ts|tsx|jsx|py|java|kt|c|cc|cpp|h|hpp|cs|go|rs|rb|php|swift|sql|sh|ps1|json|ya?ml|toml|html|css|scss|vue|svelte|ipynb|gradle|lua|dart)\b/i;
const TERMS = /\b(kod(u|da|un|lar|lama)?|fonksiyon|metod|method|class|sınıf|değişken|degisken|derle(me|yici)?|compile|debug|bug|hata ayıkla|refactor|regex|api|endpoint|json|npm|pip|git|commit|branch|merge|pull request|python|javascript|typescript|node|react|java|c\+\+|rust|golang|sql|veritabanı|query|algoritma|recursion|özyineleme|array|dizi|liste comprehension|async|await|promise|thread|docker|linux|bash|powershell|script|betik|stack overflow|ros|px4|ardupilot|mavlink|opencv|pytorch|tensorflow)\b/giu;
// Duz kod satiri (blok olmadan yapistirilmis): "const a = 1; a = 2;", "def f(x):", "print(x)"
const SYNTAX = /(\b(const|let|var|function|def|class|import|return|public|static|void|fn|func)\s+[\w{(]+.*[=(:;{])|\b(console\.log|print|printf|System\.out)\s*\(|=>|[;{}]\s*$|\w+\s*\([^)]*\)\s*[;{]|\b(js|ts|jsx|tsx|css|html)\b/im;
const IDE =/(visual studio|code|cursor|pycharm|intellij|webstorm|android studio|eclipse|sublime|notepad\+\+|vim|terminal|powershell|windows terminal|cmd|git bash|neovim|zed)/i;

export function isCoding(text, focusApp = null) {
  const t = String(text || '');
  if (FENCE.test(t) || TRACE.test(t) || SYNTAX.test(t)) return true;
  const terms = new Set((t.toLocaleLowerCase('tr').match(TERMS) || []).map((x) => x.toLocaleLowerCase('tr')));
  const file = FILE.test(t);
  if (terms.size >= 2 || (file && terms.size >= 1)) return true;
  // Onde gelistirme araci varken tek bir teknik isaret yeter
  if (focusApp && IDE.test(focusApp) && (terms.size >= 1 || file)) return true;
  return false;
}
