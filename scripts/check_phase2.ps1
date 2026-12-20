# Isolated synthetic smoke test. No production Compose file or account settings.
$ErrorActionPreference = 'Stop'
$project = 'rc-stage-' + [Guid]::NewGuid().ToString('N').Substring(0, 12)
$emptyEnv = New-TemporaryFile
$tokenFile = New-TemporaryFile
$priorPath = $env:RC_STAGE_MATCHER_FILE
Push-Location (Join-Path $PSScriptRoot '..')
try {
    python -B -c "import secrets,sys,pathlib; pathlib.Path(sys.argv[1]).write_text(secrets.token_hex(32),encoding='ascii')" $tokenFile.FullName
    if ($LASTEXITCODE) { throw 'Secret generation failed' }
    $env:RC_STAGE_MATCHER_FILE = $tokenFile.FullName
    $compose = @('compose', '--env-file', $emptyEnv.FullName, '-p', $project, '-f', 'compose.phase2.yml')
    docker @compose --profile test config --quiet
    if ($LASTEXITCODE) { throw 'Invalid stage configuration' }
    docker @compose build matcher
    if ($LASTEXITCODE) { throw 'Matcher build failed' }
    try {
        docker @compose up --no-build --wait --wait-timeout 90 matcher
        if ($LASTEXITCODE) {
            docker @compose logs --tail 15 matcher
            throw 'Matcher readiness failed'
        }
        docker @compose exec -T matcher python probe.py
        if ($LASTEXITCODE) { throw 'Worker probe failed' }
        docker @compose run --rm --no-deps -T client-probe
        if ($LASTEXITCODE) { throw 'Node probe failed' }
        $container = docker @compose ps -q matcher
        if ($LASTEXITCODE -or !$container) { throw 'Missing matcher container' }
        docker stats --no-stream --format '{{.Name}} {{.MemUsage}}' $container
    } finally {
        docker @compose down --rmi local
        if ($LASTEXITCODE) { throw "Check cleanup of $project" }
    }
} finally {
    Pop-Location
    $env:RC_STAGE_MATCHER_FILE = $priorPath
    Remove-Item -LiteralPath $tokenFile.FullName
    Remove-Item -LiteralPath $emptyEnv.FullName
}
