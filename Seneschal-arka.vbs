' Seneschal'i pencere acmadan arka planda baslatir (Windows acilisinda kullanilir).
Set sh = CreateObject("WScript.Shell")
dir = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
sh.CurrentDirectory = dir
sh.Run "node --disable-warning=ExperimentalWarning src\main.js", 0, False
