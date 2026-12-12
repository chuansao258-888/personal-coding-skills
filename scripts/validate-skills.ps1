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

    python -X utf8 -m unittest discover -s skills/module-introduction/scripts -p 'test_*.py' -v
    if ($LASTEXITCODE -ne 0) {
        throw "Module documentation validator tests failed with exit code $LASTEXITCODE."
    }

    git diff --check
    if ($LASTEXITCODE -ne 0) {
        throw "git diff --check failed with exit code $LASTEXITCODE."
    }
}
finally {
    Pop-Location
}
