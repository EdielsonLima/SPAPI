' Tarefa do Windows "DRE Excel Sync" (08:00): roda scripts/sync-excel-to-production.js
' sem abrir janela e devolve ao agendador o codigo de saida do node (0 = ok, 1 = falhou).
' O "conhost --headless" usado ate 03/12/2026 sempre devolvia 0, e a falha ficava escondida.
' Saida do node acumulada em logs\dre-sync.log (fora do git).
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
pasta = fso.GetParentFolderName(WScript.ScriptFullName)
script = fso.BuildPath(pasta, "sync-excel-to-production.js")
logdir = fso.BuildPath(fso.GetParentFolderName(pasta), "logs")
If Not fso.FolderExists(logdir) Then fso.CreateFolder(logdir)
arqlog = fso.BuildPath(logdir, "dre-sync.log")
rc = sh.Run("cmd /c node """ & script & """ >> """ & arqlog & """ 2>&1", 0, True)
WScript.Quit rc
