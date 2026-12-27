# Stage 14 read-only preflight; run only from a disposable detached KiwiMedia worktree.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
if ($env:COMPUTERNAME -ne 'KiwiMedia' -or (Split-Path -Leaf $root) -notlike 'TTW14-*') {
    throw 'Run only on KiwiMedia from a disposable TTW14-* worktree.'
}
function Run-Checked {
    param([string]$Exe, [string[]]$Arguments)
    $ErrorActionPreference = 'Continue'
    & $Exe @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Exe failed: $LASTEXITCODE" }
}
$python = 'C:\KiwiMedia\.venv\Scripts\python.exe'
Push-Location $root
try {
    if ((git rev-parse --abbrev-ref HEAD) -ne 'HEAD') { throw 'Detached worktree required.' }
    Write-Output '--- Verify image processing ---'
    Run-Checked $python @('-c','import PIL; print(PIL.__version__)')
    Run-Checked $python @('ops/activity-image-import.test.py')
    Run-Checked 'node' @('--test','ops/catalogue-expand.test.mjs')
    Write-Output '--- Import real Commons photograph ---'
    Run-Checked $python @('ops/activity-image-import.py',$root,"$root\ops\activity-image-seed.json")
    $photos = Get-Content 'activity-photo-manifest.json' -Raw | ConvertFrom-Json
    $photo = $photos.'205102'
    if (!$photo -or $photo.credit -ne 'ContributorQ' -or $photo.license -ne 'CC BY 3.0') {
        throw 'Verified replacement photograph not imported. Inspect IMAGE_HOLD output.'
    }
    $photo | ConvertTo-Json -Depth 5
    Run-Checked 'node' @('scripts/build-destinations.mjs')
    Run-Checked 'node' @('scripts/build-search.mjs')
    Run-Checked 'node' @('scripts/build-activity-catalogue.mjs')
    Run-Checked 'node' @('--test','tests/search.test.cjs','tests/catalogue-photos.test.mjs')
    $feed = Get-Content 'catalogue-media-feed.json' -Raw | ConvertFrom-Json
    $row = $feed | Where-Object { $_.id -eq '205102' }
    if (!$row.image.path -or $row.bookingUrl -notmatch '[?&]partner_id=MYN4RIJ(&|$)') {
        throw 'Photo or affiliate tracking missing.'
    }
    $file = Join-Path $root ($row.image.path.TrimStart('/'))
    if (!(Test-Path $file) -or (Get-Item $file).Length -gt 350000) { throw 'Optimised asset missing or oversized.' }
    foreach ($style in @('culture','nature','scenic')) {
        $page = Get-Content "activities/japan/tokyo/$style/index.html" -Raw
        if (!$page.Contains($row.image.path) -or !$page.Contains('data-image-product="205102"') -or !$page.Contains('ContributorQ')) {
            throw "Photo association or attribution missing from $style."
        }
        Write-Output "IMAGE VERIFIED: $style"
    }
    Write-Output "IMAGE SIZE: $((Get-Item $file).Length) bytes"
    Write-Output "AFFILIATE URL: $($row.bookingUrl)"
    Write-Output 'STAGE 14A PASSED'
    Write-Output 'PRODUCTION NOT MODIFIED'
} finally { Pop-Location }
