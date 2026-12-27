# KiwiMedia only. Run from an elevated Windows PowerShell on the KiwiMedia PC.
[CmdletBinding()]
param([switch]$ConfirmKiwiMedia)
$ErrorActionPreference = 'Stop'
if (-not $ConfirmKiwiMedia -or $env:COMPUTERNAME -ne 'KiwiMedia') { throw 'Run ONLY on KiwiMedia and explicitly pass -ConfirmKiwiMedia. KiwiOps and KiwiThunder must not be altered.' }
$root = 'C:\KiwiMedia\TTW-Catalogue'
New-Item -ItemType Directory -Force -Path $root | Out-Null
$worker = Join-Path $root 'Sync-Catalogue.ps1'
@'
$ErrorActionPreference = 'Stop'
$root = 'C:\KiwiMedia\TTW-Catalogue'
$log = Join-Path $root 'catalogue.log'
$lock = $null
try {
  try { $lock = [IO.File]::Open((Join-Path $root 'worker.lock'),'OpenOrCreate','ReadWrite','None') } catch { exit 0 }
  $tmp = Join-Path $root 'catalogue-feed.tmp'
  $final = Join-Path $root 'catalogue-feed.json'
  $previous = Join-Path $root 'catalogue-feed.previous.json'
  $ErrorActionPreference = 'Stop'
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  Invoke-WebRequest -UseBasicParsing -Uri 'https://tiptoetheworld.com/catalogue-media-feed.json' -OutFile $tmp -TimeoutSec 90
  $parsed = Get-Content -Raw -LiteralPath $tmp | ConvertFrom-Json
  $rows = @($parsed)
  if ($rows.Count -eq 0) { throw 'Empty feed rejected' }
  $ids = @{}
  foreach ($r in $rows) {
    if ($r.id -notmatch '^\d+$' -or $ids.ContainsKey([string]$r.id)) { throw 'Duplicate or invalid product ID' }
    $u = [Uri]$r.bookingUrl
    if ($u.Scheme -ne 'https' -or $u.Host -ne 'www.getyourguide.com' -or $u.AbsolutePath -notmatch ('-t'+[regex]::Escape([string]$r.id)+'/$') -or $u.Query -notmatch '(^\?|&)partner_id=MYN4RIJ(&|$)') { throw 'Invalid affiliate URL' }
    if (-not $r.name -or -not $r.city -or -not $r.country -or -not $r.guideUrl) { throw 'Incomplete product record' }
    $ids[[string]$r.id] = $true
  }
  if (Test-Path $final) { [IO.File]::Replace($tmp,$final,$previous,$true) } else { Move-Item -LiteralPath $tmp -Destination $final }
  Add-Content -LiteralPath $log -Value "$(Get-Date -Format o) OK: $($rows.Count) unique verified records synced"
  if ((Get-Item $log).Length -gt 1048576) { Move-Item -Force $log "$log.old" }
} catch {
  Add-Content -LiteralPath $log -Value "$(Get-Date -Format o) ERROR: $($_.Exception.Message)"
  exit 1
} finally { if ($lock) { $lock.Dispose() } }
'@ | Set-Content -LiteralPath $worker -Encoding UTF8
$taskName = 'KiwiMedia TTW Catalogue Sync'
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument ('-NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File "'+$worker+'"')
$startup = New-ScheduledTaskTrigger -AtStartup
$repeat = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 15) -RepetitionDuration (New-TimeSpan -Days 3650)
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 5) -ExecutionTimeLimit (New-TimeSpan -Minutes 5)
$principal = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
Register-ScheduledTask -TaskName $taskName -Action $action -Trigger @($startup,$repeat) -Settings $settings -Principal $principal -Force | Out-Null
Start-ScheduledTask -TaskName $taskName
$deadline = (Get-Date).AddSeconds(120)
do { Start-Sleep -Seconds 3; $task=Get-ScheduledTask -TaskName $taskName; $info=Get-ScheduledTaskInfo -TaskName $taskName } while ($task.State -eq 'Running' -and (Get-Date) -lt $deadline)
$diagnostic = @("COMPUTER: $env:COMPUTERNAME","TASK: $($task.TaskName)","STATE: $($task.State)","LAST RESULT: $($info.LastTaskResult)","FEED EXISTS: $(Test-Path (Join-Path $root 'catalogue-feed.json'))")
if (Test-Path (Join-Path $root 'catalogue.log')) { $diagnostic += Get-Content (Join-Path $root 'catalogue.log') -Tail 5 }
$diagnostic | Write-Output
try { $diagnostic -join [Environment]::NewLine | Set-Clipboard } catch {}
if ($info.LastTaskResult -ne 0 -or -not (Test-Path (Join-Path $root 'catalogue-feed.json'))) { throw 'Initial scheduled sync not verified. Inspect the diagnostic log.' }
