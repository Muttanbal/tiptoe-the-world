# Install only on the dedicated KiwiMedia PC. No publishing enabled by this installer.
[CmdletBinding()]
param([switch]$ConfirmKiwiMedia)
$ErrorActionPreference = 'Stop'
$report = & {
  try {
    if (!$ConfirmKiwiMedia -or $env:COMPUTERNAME -ne 'KiwiMedia') { throw 'Run only on KiwiMedia with -ConfirmKiwiMedia.' }
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    $admin = New-Object Security.Principal.WindowsPrincipal($identity)
    if (!$admin.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { throw 'Open Windows PowerShell as Administrator.' }
    $root = 'C:\KiwiMedia\TTW-Catalogue'
    $repo = 'C:\KiwiMedia\website\tiptoe-the-world'
    if (!(Test-Path (Join-Path $repo '.git'))) { throw 'Existing website clone is missing' }
    $node = (Get-Command node.exe -ErrorAction Stop).Source
    $git = (Get-Command git.exe -ErrorAction Stop).Source
    New-Item -ItemType Directory -Path $root -Force | Out-Null
    $engine = Join-Path $root 'catalogue-expand.mjs'
    if (Test-Path $engine) { Copy-Item $engine ($engine+'.'+(Get-Date -Format yyyyMMdd-HHmmss)+'.bak') }
    Copy-Item (Join-Path $PSScriptRoot 'catalogue-expand.mjs') $engine -Force
    $test = Join-Path $root 'catalogue-expand.test.mjs'
    Copy-Item (Join-Path $PSScriptRoot 'catalogue-expand.test.mjs') $test -Force
    Copy-Item (Join-Path $PSScriptRoot 'catalogue-dashboard.mjs') (Join-Path $root 'catalogue-dashboard.mjs') -Force
    & $node --test $test
    if ($LASTEXITCODE -ne 0) { throw 'Validator tests failed' }
    # Fail closed until the cloud task is coordinated and user explicitly enables local publishing.
    $flag = Join-Path $root 'enable-publishing.flag'
    if (Test-Path $flag) { throw 'Existing publish flag found; do not reinstall over an active publisher.' }
    $worker = Join-Path $root 'Run-Expansion.ps1'
    $nodeEsc = $node.Replace("'","''")
    $gitDirEsc = (Split-Path -Parent $git).Replace("'","''")
    $prefix = '$node = ' + "'" + $nodeEsc + "'" + "`r`n" + '$gitDir = ' + "'" + $gitDirEsc + "'" + "`r`n"
    $body = @'
$ErrorActionPreference = 'Continue'
$root = $PSScriptRoot
$env:Path = $gitDir + ';' + $env:Path
$env:GIT_TERMINAL_PROMPT = '0'
$env:GCM_INTERACTIVE = 'Never'
$env:GIT_OPTIONAL_LOCKS = '0'
$lock = $null
try {
  try { $lock = [IO.File]::Open((Join-Path $root 'expansion.lock'),'OpenOrCreate','ReadWrite','None') } catch { exit 0 }
  $log = Join-Path $root 'expansion.log'
  $resultFile = Join-Path $root 'expansion-last.json'
  $started = Get-Date
  $output = & $node (Join-Path $root 'catalogue-expand.mjs') 2>&1 | Out-String -Width 200
  $code = $LASTEXITCODE
  Add-Content $log ("{0:o} EXIT {1}`r`n{2}" -f (Get-Date),$code,$output)
  if ((Get-Item $log).Length -gt 2097152) { Move-Item -Force $log "$log.old" }
  $result = [ordered]@{ computer=$env:COMPUTERNAME; account=[Security.Principal.WindowsIdentity]::GetCurrent().Name; started=$started.ToString('o'); finished=(Get-Date).ToString('o'); exitCode=$code; unattendedAuth=($output -match 'UNATTENDED_AUTH_OK'); buildPassed=($output -match 'BUILD_OK'); dryRun=($output -match 'DRY_RUN_ONLY'); output=$output }
  $tmp = "$resultFile.tmp"
  $result | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $tmp -Encoding UTF8
  Move-Item $tmp $resultFile -Force
  & $node (Join-Path $root 'catalogue-dashboard.mjs') $root | Out-Null
  exit $code
} finally { if ($lock) { $lock.Dispose() } }
'@
    Set-Content -LiteralPath $worker -Value ($prefix+$body) -Encoding UTF8
    $taskName = 'KiwiMedia TTW Catalogue Expansion'
    $action = New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -Argument ('-NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File "'+$worker+'"') -WorkingDirectory $root
    $logon = New-ScheduledTaskTrigger -AtLogOn -User $identity.Name
    $repeat = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(5) -RepetitionInterval (New-TimeSpan -Hours 1) -RepetitionDuration (New-TimeSpan -Days 3650)
    $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -RestartCount 2 -RestartInterval (New-TimeSpan -Minutes 10) -ExecutionTimeLimit (New-TimeSpan -Minutes 20)
    $principal = New-ScheduledTaskPrincipal -UserId $identity.Name -LogonType Interactive -RunLevel Limited
    Register-ScheduledTask -TaskName $taskName -Action $action -Trigger @($logon,$repeat) -Settings $settings -Principal $principal -Force | Out-Null
    $resultFile = Join-Path $root 'expansion-last.json'
    if (Test-Path $resultFile) { Move-Item $resultFile ($resultFile+'.'+(Get-Date -Format yyyyMMdd-HHmmss)+'.bak') }
    Start-ScheduledTask -TaskName $taskName
    $deadline = (Get-Date).AddMinutes(4)
    while (!(Test-Path $resultFile) -and (Get-Date) -lt $deadline) { Start-Sleep -Seconds 4 }
    Write-Output "COMPUTER: $env:COMPUTERNAME"
    Get-ScheduledTask -TaskName $taskName | Select-Object TaskName,State | Format-List | Out-String
    Get-ScheduledTaskInfo -TaskName $taskName | Select-Object LastRunTime,LastTaskResult,NextRunTime | Format-List | Out-String
    if (!(Test-Path $resultFile)) { throw 'Scheduled run is still pending; inspect expansion.log later.' }
    $result = Get-Content $resultFile -Raw | ConvertFrom-Json
    Write-Output "SCHEDULED ACCOUNT: $($result.account)"
    Write-Output "AUTH OK: $($result.unattendedAuth)"
    Write-Output "BUILD OK: $($result.buildPassed)"
    Write-Output "DRY RUN: $($result.dryRun)"
    Write-Output $result.output
    if ($result.exitCode -ne 0 -or !$result.unattendedAuth -or !$result.buildPassed -or !$result.dryRun) { throw 'Scheduled acceptance test not passed. Publishing remains off.' }
    Write-Output ('DASHBOARD: '+(Join-Path $root 'dashboard.html'))
    Write-Output 'INSTALLATION VALIDATED — PUBLISHING DISABLED'
  } catch { Write-Output "ERROR: $($_.Exception.Message)" }
} 2>&1 | Out-String -Width 200
$report | Set-Clipboard
Write-Host $report
Write-Host 'Results copied; return to ChatGPT and press Ctrl+V.'
