# Isolated synthetic smoke test. No production Compose file or account settings.
$ErrorActionPreference = 'Stop'
$project = 'rc-stage-' + [Guid]::NewGuid().ToString('N').Substring(0, 12)
$emptyEnv = New-TemporaryFile
$secretDir = Join-Path ([IO.Path]::GetTempPath()) $project
New-Item -ItemType Directory -Path $secretDir | Out-Null
$priorPath = $env:RC_STAGE_DIR
Push-Location (Join-Path $PSScriptRoot '..')
try {
    foreach ($key in 'matcher_token','renderer_token','mongo_admin','mongo_password','jwt_key') {
        $value = [Security.Cryptography.RandomNumberGenerator]::GetBytes(32)
        [IO.File]::WriteAllText((Join-Path $secretDir $key), [Convert]::ToHexString($value).ToLowerInvariant())
    }
    $env:RC_STAGE_DIR = $secretDir
    $compose = @('compose', '--env-file', $emptyEnv.FullName, '-p', $project, '-f', 'compose.phase2.yml')
    docker @compose --profile test config --quiet
    if ($LASTEXITCODE) { throw 'Invalid stage configuration' }
    docker @compose build matcher renderer api
    if ($LASTEXITCODE) { throw 'Stage build failed' }
    try {
        # Let Mongo finish its first-run initialization before starting both workers.
        docker @compose up --no-build --wait --wait-timeout 180 mongo
        if ($LASTEXITCODE) {
            docker @compose logs --tail 100 mongo
            throw 'Staging database startup failed'
        }
        docker @compose up --no-build --wait --wait-timeout 180 api
        if ($LASTEXITCODE) {
            docker @compose logs --tail 15
            throw 'Stage readiness failed'
        }
        docker @compose exec -T matcher python probe.py
        if ($LASTEXITCODE) { throw 'Worker probe failed' }
        docker @compose run --rm --no-deps -T client-probe
        if ($LASTEXITCODE) { throw 'Node probe failed' }
        docker @compose exec -T renderer python probe.py
        if ($LASTEXITCODE) { throw 'Document probe failed' }
        python -B -u scripts/check_staging.py
        if ($LASTEXITCODE) { throw 'Browser checks failed' }
        docker @compose exec -T mongo bash /check_restore.sh
        if ($LASTEXITCODE) { throw 'Restore failed' }
        $container = docker @compose ps -q
        if ($LASTEXITCODE -or !$container) { throw 'Missing matcher container' }
        docker stats --no-stream --format '{{.Name}} {{.MemUsage}}' $container
        if ($LASTEXITCODE) { throw 'Memory sampling failed' }
        docker @compose stop matcher renderer
        if ($LASTEXITCODE) { throw 'Worker shutdown failed' }
        docker @compose exec -T api node /check_worker_outage.mjs down
        if ($LASTEXITCODE) { throw 'Degraded mode failed' }
        docker @compose up --no-build --wait --wait-timeout 180 matcher renderer
        if ($LASTEXITCODE) { throw 'Worker restart failed' }
        docker @compose exec -T api node /check_worker_outage.mjs up
        if ($LASTEXITCODE) { throw 'Recovery failed' }
    } finally {
        docker @compose down --volumes --rmi local
        if ($LASTEXITCODE) { throw "Check cleanup of $project" }
    }
} finally {
    Pop-Location
    $env:RC_STAGE_DIR = $priorPath
    foreach ($key in 'matcher_token','renderer_token','mongo_admin','mongo_password','jwt_key') {
        $file = Join-Path $secretDir $key
        if (Test-Path -LiteralPath $file) { Remove-Item -LiteralPath $file }
    }
    Remove-Item -LiteralPath $secretDir
    Remove-Item -LiteralPath $emptyEnv.FullName
}
