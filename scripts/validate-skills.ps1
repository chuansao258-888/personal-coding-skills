[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$validator = Join-Path $PSScriptRoot 'validate_skills.py'

Push-Location $repoRoot
try {
    python -X utf8 $validator
    if ($LASTEXITCODE -ne 0) {
        throw "Skill validation failed with exit code $LASTEXITCODE."
    }

    # unittest reports on stderr; Windows PowerShell 5.1 would turn that into a
    # terminating error under 'Stop', so judge the run by its exit code only.
    $ErrorActionPreference = 'Continue'
    python -X utf8 -m unittest discover -s skills/module-introduction/scripts -p 'test_*.py' -v 2>&1 | Out-Host
    $testExitCode = $LASTEXITCODE
    $ErrorActionPreference = 'Stop'
    if ($testExitCode -ne 0) {
        throw "Module documentation validator tests failed with exit code $testExitCode."
    }

    git diff --check
    if ($LASTEXITCODE -ne 0) {
        throw "git diff --check failed with exit code $LASTEXITCODE."
    }
}
finally {
    Pop-Location
}
