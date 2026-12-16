# Keep the original PowerShell host and argument binding for interactive flash tools.
$scriptPath = $args[0]
$forwardArguments = @()
if ($args.Count -gt 1) { $forwardArguments = $args[1..($args.Count - 1)] }
if ($env:INKTAG_FLASH_LOG) {
    try {
        # Windows PowerShell appends ASCII to an existing file without a BOM.
        $existing = [IO.File]::ReadAllBytes($env:INKTAG_FLASH_LOG)
        if ($existing.Length -lt 3 -or $existing[0] -ne 0xEF -or $existing[1] -ne 0xBB -or $existing[2] -ne 0xBF) {
            [IO.File]::WriteAllText($env:INKTAG_FLASH_LOG, [Text.Encoding]::ASCII.GetString($existing), [Text.UTF8Encoding]::new($true))
        }
        Start-Transcript -LiteralPath $env:INKTAG_FLASH_LOG -Append -ErrorAction Stop | Out-Null
    } catch {
        [Console]::Error.WriteLine("Could not start the flash transcript: " + $_.Exception.Message)
    }
}
try {
    if (!(Test-Path -LiteralPath $scriptPath -PathType Leaf)) {
        throw "Missing flash script: $scriptPath"
    }
    $global:LASTEXITCODE = $null
    # Write the tool's text through the host so native stdout reaches the transcript.
    & $scriptPath @forwardArguments | ForEach-Object { Write-Host $_ }
    $scriptOk = $?
    if ($null -ne $LASTEXITCODE) { exit $LASTEXITCODE }
    if ($scriptOk) { exit 0 }
    exit 1
} catch {
    [Console]::Error.WriteLine($_.ToString())
    exit 1
}
