# Upgrade the existing Stage 13/14 workers only. Run as John, elevated.
[CmdletBinding()]
param([switch]$ConfirmKiwiMedia)
$report = & {
 $ErrorActionPreference = 'Stop'
 $root = 'C:\KiwiMedia\TTW-Catalogue'
 $repo = 'C:\KiwiMedia\website\tiptoe-the-world'
 $expand = 'KiwiMedia TTW Catalogue Expansion'
 $sync = 'KiwiMedia TTW Catalogue Sync'
 $locks = @()
 $changed = $false
 $backup = $null
 Write-Output '=== KIWI MEDIA STAGE 15 ==='
 function Run-Checked {
  param([string]$Exe,[string[]]$ArgsList)
  $ErrorActionPreference = 'Continue'
  & $Exe @ArgsList
  if ($LASTEXITCODE -ne 0) { throw "$Exe failed: $LASTEXITCODE" }
 }
 try {
  if (!$ConfirmKiwiMedia -or $env:COMPUTERNAME -ne 'KiwiMedia') { throw 'Run on KiwiMedia only.' }
  $me = [Security.Principal.WindowsIdentity]::GetCurrent()
  $admin = New-Object Security.Principal.WindowsPrincipal($me)
  if (!$admin.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { throw 'Open Windows PowerShell as Administrator.' }
  foreach ($file in @('enable-publishing.flag','enable-images.flag','catalogue-expand.mjs','catalogue-dashboard.mjs','Sync-Catalogue.ps1','Run-Expansion.ps1','expansion-last.json')) {
   if (!(Test-Path "$root\$file")) { throw "Stage 13/14 prerequisite missing: $file" }
  }
  $prior = Get-Content "$root\expansion-last.json" -Raw | ConvertFrom-Json
  if (!$prior.unattendedAuth) { throw 'Existing scheduled authentication not verified.' }
  $cfg = Get-Content "$PSScriptRoot\catalogue-publisher.json" -Raw | ConvertFrom-Json
  if ($cfg.publisher -ne 'kiwimedia') { throw 'Publisher authority not KiwiMedia.' }
  $oldE = Get-ScheduledTask -TaskName $expand
  $oldS = Get-ScheduledTask -TaskName $sync
  if ($oldE.State -eq 'Disabled' -or $oldS.State -eq 'Disabled') { throw 'Existing task disabled; investigate before upgrading.' }
  if ($oldE.Principal.UserId -notin @($me.Name,$env:USERNAME)) { throw 'Run as the existing scheduled publishing account.' }
  if ($oldE.Settings.MultipleInstances -ne 'IgnoreNew' -or $oldS.Settings.MultipleInstances -ne 'IgnoreNew') { throw 'Existing overlap protection not verified.' }
  $node = (Get-Command node.exe).Source
  $python = 'C:\KiwiMedia\.venv\Scripts\python.exe'
  $env:GIT_TERMINAL_PROMPT='0'; $env:GCM_INTERACTIVE='Never'
  Run-Checked 'git.exe' @('-C',$repo,'push','--dry-run','origin','origin/main:refs/heads/kiwimedia-permission-check')
  Run-Checked $node @('--test',"$PSScriptRoot\catalogue-expand.test.mjs")
  Run-Checked $node @('--check',"$PSScriptRoot\catalogue-dashboard.mjs")
  Run-Checked $python @("$PSScriptRoot\activity-image-import.test.py")
  $deadline=(Get-Date).AddMinutes(5)
  foreach ($name in @('expansion.lock','worker.lock')) {
   $lock=$null
   do {
    try { $lock=[IO.File]::Open("$root\$name",'OpenOrCreate','ReadWrite','None') } catch { Start-Sleep -Seconds 3 }
   } while (!$lock -and (Get-Date) -lt $deadline)
   if (!$lock) { throw "Worker busy: $name. Retry later." }
   $locks += $lock
  }
  $backup=Join-Path $root ('stage15-backup-'+(Get-Date -Format yyyyMMdd-HHmmss))
  New-Item -ItemType Directory -Path $backup | Out-Null
  $files=@('catalogue-expand.mjs','catalogue-dashboard.mjs','Run-Sync-And-Dashboard.ps1')
  foreach ($f in $files) { if (Test-Path "$root\$f") { Copy-Item "$root\$f" "$backup\$f" } }
  Export-ScheduledTask -TaskName $expand | Set-Content "$backup\expansion.xml" -Encoding Unicode
  Export-ScheduledTask -TaskName $sync | Set-Content "$backup\sync.xml" -Encoding Unicode
  $changed=$true
  foreach ($f in @('catalogue-expand.mjs','catalogue-dashboard.mjs')) { Copy-Item "$PSScriptRoot\$f" "$root\$f" -Force }
  # Keep existing repaired sync worker, including its lock and array handling.
  $nodeEsc=$node.Replace("'","''")
  $wrapper=@'
$ErrorActionPreference='Continue'
$root=$PSScriptRoot
$ps="$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
& $ps -NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File "$root\Sync-Catalogue.ps1"
$syncCode=$LASTEXITCODE
& $node "$root\catalogue-dashboard.mjs" $root
$dashCode=$LASTEXITCODE
if ($syncCode -ne 0) { exit $syncCode }
exit $dashCode
'@
  Set-Content "$root\Run-Sync-And-Dashboard.ps1" -Value (('$node = '+"'"+$nodeEsc+"'")+[Environment]::NewLine+$wrapper) -Encoding UTF8
  $errors=$null; $tokens=$null
  $null=[System.Management.Automation.Language.Parser]::ParseFile("$root\Run-Sync-And-Dashboard.ps1",[ref]$tokens,[ref]$errors)
  if ($errors.Count) { throw 'Sync wrapper syntax validation failed.' }
  $eTriggers=@($oldE.Triggers | Where-Object { !$_.Repetition.Interval })
  $sTriggers=@($oldS.Triggers | Where-Object { !$_.Repetition.Interval })
  $eTriggers+=New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(2) -RepetitionInterval (New-TimeSpan -Minutes 15) -RepetitionDuration (New-TimeSpan -Days 3650)
  $sTriggers+=New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 5) -RepetitionDuration (New-TimeSpan -Days 3650)
  $action=New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -Argument ('-NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File "'+"$root\Run-Sync-And-Dashboard.ps1"+'"') -WorkingDirectory $root
  Set-ScheduledTask -TaskName $expand -Trigger $eTriggers | Out-Null
  Set-ScheduledTask -TaskName $sync -Trigger $sTriggers -Action $action | Out-Null
  $newE=Get-ScheduledTask -TaskName $expand
  $newS=Get-ScheduledTask -TaskName $sync
  if ($newE.Principal.UserId -ne $oldE.Principal.UserId -or $newS.Principal.UserId -ne $oldS.Principal.UserId) { throw 'Scheduled account changed.' }
  if ('PT15M' -notin @($newE.Triggers.Repetition.Interval) -or 'PT5M' -notin @($newS.Triggers.Repetition.Interval)) { throw 'New trigger verification failed.' }
  $changed=$false
  foreach ($lock in $locks) { $lock.Dispose() }; $locks=@()
  Write-Output 'STAGE 13/14 FLAGS, ACCOUNT, LOCKS AND PUBLISH AUTHORITY PRESERVED'
  Write-Output 'PUBLISHING: 15 minutes; SYNC + DASHBOARD: 5 minutes'
  $start=Get-Date
  foreach ($task in @($sync,$expand)) { if ((Get-ScheduledTask -TaskName $task).State -ne 'Running') { Start-ScheduledTask -TaskName $task } }
  $deadline=(Get-Date).AddMinutes(3)
  do {
   Start-Sleep -Seconds 5
   $fresh=(Test-Path "$root\dashboard.html") -and (Get-Item "$root\dashboard.html").LastWriteTime -ge $start -and (Get-Item "$root\catalogue-feed.json").LastWriteTime -ge $start
  } while (!$fresh -and (Get-Date) -lt $deadline)
  foreach ($task in @($expand,$sync)) {
   Get-ScheduledTask -TaskName $task | Select-Object TaskName,State | Format-List
   Get-ScheduledTaskInfo -TaskName $task | Select-Object LastRunTime,LastTaskResult,NextRunTime | Format-List
  }
  $feed=Get-Content "$root\catalogue-feed.json" -Raw | ConvertFrom-Json
  Write-Output "SYNCED ACTIVITIES: $(@($feed).Count)"
  Write-Output "UNIQUE IDS: $(@($feed.id | Sort-Object -Unique).Count)"
  Write-Output "WITH IMAGES: $(@($feed | Where-Object {$_.image.path}).Count)"
  Write-Output "FRESH SYNC AND DASHBOARD: $fresh"
  Write-Output "BACKUP: $backup"
  Write-Output 'STAGE 15 SCHEDULES ACTIVATED; check next completed publisher result for live deployment.'
  Get-Content "$root\expansion-last.json" -Raw
  if (Test-Path "$root\dashboard.html") { Start-Process "$root\dashboard.html" }
 } catch {
  Write-Output "ERROR: $($_.Exception.Message)"
  if ($changed -and $backup) {
   try {
    foreach ($f in $files) { if (Test-Path "$backup\$f") { Copy-Item "$backup\$f" "$root\$f" -Force } else { Remove-Item "$root\$f" -ErrorAction SilentlyContinue } }
    Set-ScheduledTask -TaskName $expand -Trigger $oldE.Triggers -Action $oldE.Actions | Out-Null
    Set-ScheduledTask -TaskName $sync -Trigger $oldS.Triggers -Action $oldS.Actions | Out-Null
    Write-Output 'Previous tasks and workers restored.'
   } catch { Write-Output "ROLLBACK ERROR: $($_.Exception.Message). Backups: $backup" }
  }
 } finally { foreach ($lock in $locks) { $lock.Dispose() } }
 Write-Output '=== END OF REPORT ==='
} 2>&1 | Out-String -Width 200
$report | Set-Clipboard
Write-Host $report
Write-Host 'Results copied. Return to ChatGPT and press Ctrl+V.'
