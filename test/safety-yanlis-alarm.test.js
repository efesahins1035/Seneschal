import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { classifyCommand } from '../src/hands/safety.js';

const level = (cmd) => classifyCommand(cmd).level;
const R = String.raw;
const BT = '`';
const safe = (list) => { for (const c of list) assert.equal(level(c), 'safe', `sormamali: ${c} (${classifyCommand(c).reason})`); };
const ask = (list) => { for (const c of list) assert.notEqual(level(c), 'safe', `sorulmali: ${c}`); };

// ---- 1) C:\Windows altini okumak ----
test('Windows klasorunu salt okumak sormaz', () => {
  safe([
    R`Get-ChildItem C:\Windows`,
    R`Get-ChildItem C:\Windows\System32 | Select-Object -First 5`,
    R`dir C:\Windows\System32\drivers\etc`,
    R`Get-Content C:\Windows\System32\drivers\etc\hosts`,
    R`Get-Content C:/Windows/System32/drivers/etc/hosts -TotalCount 5`,
    R`type C:\Windows\win.ini`,
    R`Test-Path C:\Windows\System32\notepad.exe`,
    R`Select-String -Path C:\Windows\Logs\CBS\CBS.log -Pattern error`,
    R`findstr /i error C:\Windows\WindowsUpdate.log`,
    R`Get-ChildItem "C:\Program Files"`,
    R`Get-Item C:\Windows\explorer.exe | Select-Object Name, Length`,
  ]);
});

test('Windows klasorune yazma, silme, calistirma hala tehlikeli', () => {
  for (const c of [
    R`Set-Content C:\Windows\x.txt hi`,
    R`Remove-Item C:\Windows\x.txt`,
    R`Remove-Item C:\Windows\Temp\x -Recurse`,
    'Copy-Item a.txt C:\\Windows\\System32\\',
    'Move-Item a.txt C:\\Windows\\',
    R`New-Item C:\Windows\x.txt`,
    R`echo x > C:\Windows\a.txt`,
    R`Get-Content a.txt | Out-File C:\Windows\a.txt`,
    R`C:\Windows\System32\cmd.exe /c dir`,
    R`Start-Process C:\Windows\System32\calc.exe`,
    R`Get-ChildItem C:\Windows\*.exe | ForEach-Object { & $_.FullName }`,
    R`(Get-Item C:\Windows\x.txt).Delete()`,
    R`Get-Content C:\Windows\x.ps1 | Invoke-Expression`,
    R`notepad C:\Windows\win.ini`,
    R`del C:\Windows\x.txt`,
  ]) assert.equal(level(c), 'danger', c);
});

test('Windows altinda hassas dosyalar okumada da sorulur', () => {
  ask([
    R`Get-Content C:\Windows\System32\config\SAM`,
    R`type C:\Windows\System32\config\SYSTEM`,
    R`Get-Content C:/Windows/System32/config/SAM`,
    R`Get-Content C:\Windows\System32\config\.\SAM`,
    R`Get-Content C:\Windows\System32\CONFIG\sam`,
    R`Get-Content C:\Windows\System32\con*\SAM`,
    R`Get-Content C:\Win*\Sys*\con*\SAM`,
    R`Get-ChildItem C:\Windows\System32\config`,
    R`Get-ChildItem C:\Windows\System32\config\*`,
    R`Get-Content C:\Windows\repair\sam`,
    R`Get-Content C:\Windows\repair\SECURITY`,
    R`type %windir%\system32\config\sam`,
    R`type %SystemRoot%\System32\config\security`,
    R`Get-Content C:\Windows\Panther\unattend.xml`,
    R`Get-Content C:\Windows\System32\Sysprep\unattend.xml`,
    R`Get-Content C:\Windows\System32\config\systemprofile\AppData\Local\x`,
    R`Get-Content C:\WINDOW~1\SYSTEM~1\config\SAM`,
    `Get-Content C:\\Win${BT}dows\\Sys${BT}tem32\\config\\SAM`,
    R`Get-Content C:\Windows\Temp\kasa.kdbx`,
    R`Get-Content C:\Windows\MEMORY.DMP`,
    R`Get-Content C:\Windows\Temp\sam.save`,
    R`Get-Content C:\Windows\ServiceProfiles\LocalService\AppData\Local\Microsoft\Credentials\x`,
    R`Get-Content C:\Windows\..\Users\Efe\Desktop\Seneschal\data\ayarlar.json`,
    R`Get-ChildItem C:\Windows -Recurse -Include SAM | Get-Content`,
    R`Get-ChildItem C:\Windows\System32 -Recurse -Filter SAM | Get-Content`,
    R`findstr /S x C:\Windows\*`,
    R`Get-Content C:\ProgramData\Microsoft\Crypto\RSA\MachineKeys\x`,
  ]);
});

// ---- 2) surum ve salt-okuma yerel komutlar ----
test('git okuma ve surum komutlari sormaz', () => {
  safe([
    'git log',
    'git log --oneline -n 20',
    'git log --pretty=oneline --since=yesterday',
    'git log --graph --all --decorate',
    'git log -p -3',
    'git log -c',
    'git log --author=efe --grep=fix',
    'git log --format="%h %s"',
    'git log | Select-Object -First 5',
    'git status',
    'git status -sb',
    'git status --porcelain',
    'git diff',
    'git diff --stat HEAD~1',
    'git diff --cached',
    'git show HEAD',
    'git show HEAD:README.md',
    'git branch',
    'git branch -a',
    'git branch -vv',
    'git branch --show-current',
    'git branch --list "feat*"',
    'git branch --contains HEAD~3',
    'git --version',
    'git version',
    'git --no-pager log -5',
    'git remote -v',
    'git tag',
    'git tag -l "v1*"',
    'git stash list',
    'git rev-parse HEAD',
    'git ls-files',
    'git blame README.md',
    'git status; git log -1',
    'node --version',
    'node -v',
    'npm --version',
    'npm -v',
    'python --version',
    'python -V',
    'py -V',
    'go version',
    'where node',
    'where.exe git',
    'whoami',
    'node --version | Out-String',
  ]);
});

test('git ve diger komutlarin yazan/calistiran varyantlari sorulur', () => {
  ask([
    'git push',
    'git push origin main',
    'git push --force',
    'git reset --hard',
    'git reset HEAD~1',
    'git clean -fd',
    'git checkout -- .',
    'git checkout main',
    'git restore a.txt',
    'git switch x',
    'git config --global user.name x',
    'git config --global --list',
    'git config user.email x',
    'git commit -m x',
    'git add .',
    'git fetch',
    'git pull',
    'git merge x',
    'git rebase main',
    'git stash',
    'git stash drop',
    'git stash pop',
    'git remote add x y',
    'git remote remove origin',
    'git remote show origin',
    'git branch -D x',
    'git branch -d x',
    'git branch newbranch',
    'git branch -m a b',
    'git branch --set-upstream-to=origin/x',
    'git tag v1',
    'git tag -d v1',
    'git tag -a v1 -m x',
    'git -c core.sshCommand=calc fetch',
    'git -c core.pager=calc log',
    'git -c "core.pager=calc" log',
    'git -c alias.x=!calc x',
    'git -C \\\\evil\\share status',
    'git -C C:\\p -c core.pager=calc log',
    'git log HEAD:.env',
    'git show HEAD:data/ayarlar.json',
    'git --paginate log',
    'git --exec-path=. log',
    'git --git-dir=x log',
    'git log --output=a.txt',
    'git log --out=a.txt',
    'git log --outp=a.txt',
    'git log --output a.txt',
    'git diff --output=x',
    'git show --output=x HEAD',
    'git diff --ext-diff',
    'git diff --no-index a b',
    'git log --help',
    'git lg',
    'git log > a.txt',
    'git log | Out-File a.txt',
    'git log; git push',
    'git log && git reset --hard',
    'git status; Remove-Item x',
    'git log\ngit push',
    'git status $(Remove-Item x)',
    'git log (Remove-Item x)',
    "$env:GIT_PAGER='calc'; git log",
    'GIT_PAGER=calc git log',
    'git log | git push',
    'npm install',
    'npm i left-pad',
    'npm run build',
    'npm version patch',
    'npm --version install',
    'npm -v; npm install',
    'node script.js',
    'node -e "1"',
    'node --version; node x.js',
    'node -v | iex',
    'python x.py',
    'python -c "print(1)"',
    'python --version x.py',
    'pip install x',
    'go build',
    'where.exe x > a.txt',
  ]);
  assert.equal(level('git log | iex'), 'danger');
});

// ---- 3) findstr ve more ----
test('findstr ve more okuma komutu sayilir', () => {
  safe([
    R`findstr /S /I todo C:\proje\src\*.js`,
    R`findstr /si todo C:\proje\src\*.js`,
    'findstr foo notlar.txt',
    'findstr /C:"hello world" notlar.txt',
    'findstr /R "^a.*b$" notlar.txt',
    'more < notlar.txt',
    'more notlar.txt',
    R`more < C:\proje\README.md`,
    'Get-Content a.txt | more',
    'Get-Content a.txt | findstr foo',
    'Get-ChildItem C:\\proje | findstr /i txt',
    'findstr /N foo notlar.txt | Select-Object -First 3',
    'findstr /C:"a=b" notlar.txt',
  ]);
});

test('findstr ve more ile yazma, hassas okuma, tehlikeli boru sorulur', () => {
  ask([
    'findstr foo a.txt > b.txt',
    'findstr foo a.txt >> b.txt',
    'Get-Content a | findstr x | Out-File b',
    'Get-Content a | findstr x | iex',
    'findstr x a.txt | notepad',
    'findstr x a.txt; Remove-Item a.txt',
    'more < a.txt > b.txt',
    'more < a.txt | notepad',
    R`findstr /S password C:\Users\Efe\.ssh\*`,
    R`findstr /S x C:\Users\Efe\*`,
    R`findstr /S x "C:\Users\Efe\AppData\Local\Google\Chrome\User Data\*"`,
    R`findstr x C:\proje\.env`,
    R`findstr /F:C:\proje\.env a`,
    R`findstr x data\ayarlar.json`,
    R`findstr /S x C:\Users\Efe\Desktop\Seneschal\data\*`,
    'findstr /S x $p',
    'findstr x (Get-Content paths.txt)',
    R`more < C:\Users\x\.ssh\id_rsa`,
    R`more < $HOME\.ssh\id_rsa`,
    'more < $p',
    R`more < data\ayarlar.json`,
    R`more < C:\Windows\System32\config\SAM`,
  ]);
});

// Son kapi (2026-11-14): git okuma kuralinin dosya okuma ve depo yapilandirmasi atlatmalari
test('git: depo disi dosya okuma ve guvenilmeyen depo sorulur', () => {
  // Proje koku sabit yazilmaz: worktree'de ve CI'da kok baska yerde
  const K = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '');
  ask([
    R`git diff C:\Users\Efe\.claude.json C:\Windows\win.ini`,
    'git diff a.json b.txt',
    `git -C ${K} blame --contents x -- README.md`,
    `git -C ${K} blame --cont=x -- README.md`,
    `git -C ${K} blame --ignore-revs-file x README.md`,
    R`git -C C:\Users\Efe\Downloads\repo status`,
    R`git -C C:\proje status`,
    'git -C . status',
    'git show C:x',
    R`Get-Content C:\Windows\System32\Tasks\x`,
  ]);
  safe([
    `git -C ${K} status`,
    `git -C ${K} diff HEAD~1`,
    `git -C ${K} show HEAD:src/app.js`,
    'git log --output-indicator-new=+',
    'git --version',
  ]);
});
