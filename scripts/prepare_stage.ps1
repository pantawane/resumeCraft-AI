# Load only the Tectonic v33 package bundle, never a resume or application directory.
$ErrorActionPreference = 'Stop'
$cache = if ($env:TECTONIC_CACHE_DIR) { $env:TECTONIC_CACHE_DIR } else {
    Join-Path $env:LOCALAPPDATA 'TectonicProject\Tectonic\cache'
}
$bundle = Join-Path $cache 'bundles'
$hash = '6ffe055852f8faf66c0acbe1a7fb27f87b869a90bad1204f3bf4d9683f597c7c'
if (!(Test-Path -LiteralPath "$bundle/data/$hash/article.cls")) {
    throw 'Prepare the Tectonic 0.17 v33 package cache as described in matching/README.md.'
}
$target = Join-Path $PSScriptRoot '../.local-data/texstage'
New-Item -ItemType Directory -Force "$target/bundles/data", "$target/bundles/hashes" | Out-Null
$archive = "$target/linux.tar.gz"
if (!(Test-Path -LiteralPath $archive)) {
    Invoke-WebRequest 'https://github.com/tectonic-typesetting/tectonic/releases/download/tectonic%400.17.0/tectonic-0.17.0-x86_64-unknown-linux-musl.tar.gz' -OutFile $archive
}
if ((Get-FileHash -LiteralPath $archive).Hash -ne '8533d07f9ccbd7a65824b9e0459041bca34af1eb33daba48f59215593753a3b7') {
    throw 'Tectonic archive checksum mismatch.'
}
Copy-Item -LiteralPath "$bundle/data/$hash" -Destination "$target/bundles/data/" -Recurse -Force
Copy-Item -LiteralPath "$bundle/data/$hash.index" -Destination "$target/bundles/data/" -Force
Copy-Item "$bundle/hashes/*default_bundle_v33.tar" "$target/bundles/hashes/" -Force
Copy-Item "$bundle/data/*default_bundle_v33.tar.prefetch" "$target/bundles/data/" -Force
$prior = $env:VITE_BASE_URL
try {
    if ($env:VERCEL_ENV) { throw 'Run the stage locally, outside Vercel.' }
    $env:VITE_BASE_URL = 'http://127.0.0.1:15008'
    npm.cmd run build --prefix "$PSScriptRoot/../client" -- --outDir ../.local-data/phase2-ui
    if ($LASTEXITCODE) { throw 'Client build failed' }
} finally {
    $env:VITE_BASE_URL = $prior
}
