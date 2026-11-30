function Test-InkTagWaitCancellation {
    if(-not [Console]::IsInputRedirected -and [Console]::KeyAvailable) {
        $key=[Console]::ReadKey($true)
        if($key.Key -in @([ConsoleKey]::Q,[ConsoleKey]::Escape)){throw [OperationCanceledException]::new('Cancelled before programming')}
    }
}
function Wait-InkTagDeviceRetry([string]$Message) {
    Write-InitMessage $Message Yellow
    for($i=0;$i -lt 20;$i++){Test-InkTagWaitCancellation;Start-Sleep -Milliseconds 100}
}

function Get-InkTagJLinkCandidateDirectories {
    param([string]$RepoRoot = "")

    $directories = [System.Collections.Generic.List[string]]::new()
    if ($env:INKTAG_JLINK_HOME) { $directories.Add($env:INKTAG_JLINK_HOME) }

    $programFiles = [Environment]::GetFolderPath([Environment+SpecialFolder]::ProgramFiles)
    $programFilesX86 = [Environment]::GetEnvironmentVariable("ProgramFiles(x86)")
    foreach ($root in @($programFiles, $programFilesX86)) {
        if ($root) {
            $directories.Add((Join-Path $root "SEGGER\JLink_V788j"))
            $directories.Add((Join-Path $root "SEGGER\JLink"))
        }
    }

    if ($RepoRoot) {
        $directories.Add((Join-Path $RepoRoot ".tools\jlink\7.88j"))
        $directories.Add((Join-Path $RepoRoot ".tools\jlink"))
    }

    $directories.Add("/opt/SEGGER/JLink")

    foreach ($registryPath in @("HKLM:\SOFTWARE\SEGGER\J-Link", "HKLM:\SOFTWARE\WOW6432Node\SEGGER\J-Link")) {
        $entry = Get-ItemProperty -LiteralPath $registryPath -ErrorAction SilentlyContinue
        if ($null -ne $entry -and $entry.InstallPath) { $directories.Add([string]$entry.InstallPath) }
    }

    return @($directories | Where-Object { $_ } | Select-Object -Unique)
}

function Resolve-InkTagJLinkTool {
    param(
        [ValidateSet("JLink.exe", "JFlash.exe")]
        [string]$ToolName = "JLink.exe",
        [string]$ExplicitPath = "",
        [string]$RepoRoot = ""
    )

    if ($ExplicitPath) {
        if (!(Test-Path -LiteralPath $ExplicitPath -PathType Leaf)) {
            throw "SEGGER tool not found: $ExplicitPath"
        }
        return (Resolve-Path -LiteralPath $ExplicitPath).Path
    }

    $names = @($ToolName)
    if ($ToolName -eq "JLink.exe") { $names += "JLinkExe" }
    foreach ($directory in Get-InkTagJLinkCandidateDirectories -RepoRoot $RepoRoot) {
        foreach ($name in $names) {
            $candidate = Join-Path $directory $name
            if (Test-Path -LiteralPath $candidate -PathType Leaf) {
                return (Resolve-Path -LiteralPath $candidate).Path
            }
        }
    }

    foreach ($name in $names) {
        $command = Get-Command $name -ErrorAction SilentlyContinue
        if ($command) { return $command.Source }
    }
    throw "$ToolName was not found. Install SEGGER J-Link Software and Documentation Pack 7.88j, or set INKTAG_JLINK_HOME."
}

$script:InitProgressActive = $false

function Complete-InitProgress {
    if ($script:InitProgressActive) {
        Write-Host ''
        $script:InitProgressActive = $false
    }
}

function Write-InitProgressLine([string]$Text) {
    if ($Json) { return }
    $width = 0
    $cells = 0
    if ($Host.Name -eq 'ConsoleHost' -and ![Console]::IsOutputRedirected) {
        try {
            $width = [Console]::WindowWidth - 1
            $cells = $Host.UI.RawUI.LengthInBufferCells($Text)
        } catch { $width = 0 }
    }
    if ($width -le 0 -or $cells -gt $width) {
        Complete-InitProgress
        Write-InitMessage $Text Cyan
        return
    }
    $line = [string][char]13 + $Text + (' ' * ($width - $cells))
    if (Test-Path Env:NO_COLOR) { Write-Host $line -NoNewline }
    else { Write-Host $line -NoNewline -ForegroundColor Cyan }
    $script:InitProgressActive = $true
}

function Format-InitProgressBar([int]$Done,[int]$Total) {
    $filled = [int][Math]::Floor(20 * $Done / $Total)
    return '[' + ('#' * $filled) + ('.' * (20 - $filled)) + ']'
}

function Show-InitNativeProgress([hashtable]$State,[int]$Seconds) {
    if ($State.ContainsKey('Percent') -and $State.Percent -lt 100) {
        $bar = Format-InitProgressBar $State.Percent 100
        $detail = "$($State.Phase) $($State.Percent)%"
    } else {
        $position = $Seconds % 34
        if ($position -gt 17) { $position = 34 - $position }
        $bar = '[' + ('.' * $position) + '###' + ('.' * (17 - $position)) + ']'
        $detail = if($Language -eq 'zh'){'等待本阶段结果'}else{'Waiting for stage result'}
    }
    $elapsed = if($Language -eq 'zh'){'已用'}else{'elapsed'}
    $message = '{0} {1} {2} | {3} {4}s' -f $State.Caption,$bar,$detail,$elapsed,$Seconds
    if ($message -ne $State.Last) {
        Write-InitProgressLine $message
        $State.Last = $message
    }
}

function Receive-InitNativeProgress([string]$Chunk,$Stream,[hashtable]$State,[int]$Seconds) {
    foreach ($character in $Chunk.ToCharArray()) {
        if ($character -in [char]13,[char]10) { $Stream.ProgressLine = ''; continue }
        if ($character -eq [char]8) {
            if ($Stream.ProgressLine.Length) { $Stream.ProgressLine = $Stream.ProgressLine.Substring(0,$Stream.ProgressLine.Length-1) }
            continue
        }
        $Stream.ProgressLine += $character
        if ($character -eq '%' -and $Stream.ProgressLine -match '^\s*(Comparing|Erasing|Programming|Verifying)\s+flash\s+\[(\d{1,3})%$') {
            $State.Phase = $Matches[1]
            $State.Percent = [int]$Matches[2]
            Show-InitNativeProgress $State $Seconds
        }
    }
}

function Invoke-InkTagJLinkProcess {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory = $true)][string]$FilePath,
        [string[]]$Arguments,
        [Parameter(Mandatory = $true)][string]$StdoutPath,
        [Parameter(Mandatory = $true)][string]$StderrPath,
        [string]$Label = "jlink",
        [ValidateRange(1, 86400)][int]$OperationTimeoutSeconds = 120,
        [switch]$ShowProgress
    )
    # Commander 7.88j can silently reject an overlong Windows command-file
    # path. Fail explicitly before starting it, rather than polling the board.
    if ($env:OS -eq 'Windows_NT') {
        for ($index = 0; $index -lt $Arguments.Count - 1; $index++) {
            if ($Arguments[$index] -eq '-CommanderScript' -and
                ($Arguments[$index + 1].Length -ge 260 -or
                 ([System.IO.Path]::GetFullPath($Arguments[$index + 1])).Length -ge 260)) {
                throw 'J-Link 7.88j command path exceeds MAX_PATH; choose a shorter -OutputDir. No programmer started.'
            }
        }
    }
    $start = [System.Diagnostics.ProcessStartInfo]::new()
    $start.FileName = $FilePath
    $start.UseShellExecute = $false
    $start.CreateNoWindow = $true
    $start.RedirectStandardOutput = $true
    $start.RedirectStandardError = $true
    if ($start.PSObject.Properties.Name -contains "ArgumentList") {
        foreach ($argument in $Arguments) { $start.ArgumentList.Add($argument) }
    } else {
        # Windows PowerShell 5.1/.NET Framework has no ArgumentList. Quote each
        # argv value, including trailing backslashes and embedded quotes.
        $start.Arguments = (@($Arguments | ForEach-Object {
            '"' + [regex]::Replace([regex]::Replace($_, '(\\*)"', '$1$1\"'), '(\\+)$', '$1$1') + '"'
        }) -join " ")
    }
    $process = [System.Diagnostics.Process]::new()
    $process.StartInfo = $start
    $encoding = [System.Text.UTF8Encoding]::new($false)
    $outFile = [System.IO.StreamWriter]::new($StdoutPath, $false, $encoding)
    $errFile = [System.IO.StreamWriter]::new($StderrPath, $false, $encoding)
    $outFile.AutoFlush = $errFile.AutoFlush = $true
    $nativeStarted = $false
    $completedNormally = $false
    $streams = @()
    $displayProgress = $ShowProgress -and !$Json
    $caption = switch ($Label) {
        'program-mcu' { if($Language -eq 'zh'){'写入内置 Flash'}else{'Internal Flash write'} }
        'internal-readback' { if($Language -eq 'zh'){'回读内置 Flash'}else{'Internal Flash readback'} }
        default { if($Language -eq 'zh'){'清理诊断状态'}else{'Clear diagnostics'} }
    }
    $progressState = @{Caption=$caption;Last=''}
    $lastActivity = -1
    $nativeWatch = [Diagnostics.Stopwatch]::StartNew()
    try {
        $null = $process.Start()
        $nativeStarted = $true
        foreach ($entry in @(@($process.StandardOutput, $outFile, 'stdout'), @($process.StandardError, $errFile, 'stderr'))) {
            $buffer = [char[]]::new(4096)
            $streams += [pscustomobject]@{ Reader=$entry[0]; Writer=$entry[1]; Name=$entry[2]; Buffer=$buffer; Pending=''; ProgressLine=''; Task=$entry[0].ReadAsync($buffer, 0, $buffer.Length) }
        }
        while (@($streams | Where-Object { $null -ne $_.Task }).Count) {
            if($script:InitSession -and $script:InitSession.WaitingForDevice){Test-InkTagWaitCancellation}
            $advanced = $false
            foreach ($stream in $streams) {
                if ($null -eq $stream.Task -or -not $stream.Task.IsCompleted) { continue }
                $count = $stream.Task.GetAwaiter().GetResult()
                $stream.Task = $null
                if ($count -gt 0) {
                    $chunk = [string]::new($stream.Buffer, 0, $count)
                    $stream.Writer.Write($chunk) # Preserve CR/LF, partial output and flushed raw bytes.
                    if ($displayProgress -and $stream.Name -eq 'stdout') {
                        Receive-InitNativeProgress $chunk $stream $progressState ([int][Math]::Floor($nativeWatch.Elapsed.TotalSeconds))
                    }
                    $stream.Pending += $chunk
                    $stream.Task = $stream.Reader.ReadAsync($stream.Buffer, 0, $stream.Buffer.Length)
                }
                do {
                    $separator = [regex]::Match($stream.Pending, '[\r\n]')
                    if ($separator.Success) {
                        $line = $stream.Pending.Substring(0, $separator.Index)
                        $stream.Pending = $stream.Pending.Substring($separator.Index + 1)
                    } elseif ($count -eq 0) { $line = $stream.Pending; $stream.Pending = '' }
                    else { break }
                    if ($line) {
                        $exitModeBanner = $line -match '^\s*J-Link Commander will now exit on Error\.?\s*$'
                        $diagnostic = $stream.Name -eq 'stderr' -or $line -match '(?i)\b(error|failed|failure|cannot|could not|warning|fault|abort)\b'
                        if ($VerbosePreference -eq 'Continue' -or ($diagnostic -and !$exitModeBanner)) {
                            Complete-InitProgress
                            Write-InitMessage ("[{0}] [{1}] {2}" -f (Get-Date -Format 'HH:mm:ss'), $Label, $line) Yellow
                        }
                    }
                } while ($separator.Success)
                $advanced = $true
            }
            if ($nativeWatch.Elapsed.TotalSeconds -ge $OperationTimeoutSeconds) { throw "Native tool timeout; write outcome may be unknown. No replay. Raw logs: $StdoutPath" }
            $seconds = [int][Math]::Floor($nativeWatch.Elapsed.TotalSeconds)
            if ($displayProgress -and $seconds -gt $lastActivity) {
                $lastActivity = $seconds
                Show-InitNativeProgress $progressState $seconds
            }
            if (-not $advanced) { Start-Sleep -Milliseconds 10 }
        }
        $remaining = [Math]::Max(1, [int](1000 * ($OperationTimeoutSeconds - $nativeWatch.Elapsed.TotalSeconds)))
        if (-not $process.WaitForExit($remaining)) { throw "Native tool timeout after stream closure; no replay. Raw logs: $StdoutPath" }
        $exitCode = $process.ExitCode
        $completedNormally = $true
    } finally {
        # Cancellation leaves write authority unknown. Stop the native helper
        # and keep flushed raw logs; the caller must never auto-replay a write.
      try { if ($displayProgress) { Complete-InitProgress } }
      finally {
        if ($nativeStarted -and -not $process.HasExited) {
            $process.Kill()
            $process.WaitForExit()
        }
        if ($nativeStarted -and -not $completedNormally) {
            # Finish outstanding reads after stopping the helper. Bytes already
            # emitted before cancellation must stay in the original raw logs.
            foreach ($stream in $streams) {
                if ($null -ne $stream.Task) {
                    $tailCount = $stream.Task.GetAwaiter().GetResult()
                    if ($tailCount -gt 0) { $stream.Writer.Write($stream.Buffer, 0, $tailCount) }
                }
                $stream.Writer.Write($stream.Reader.ReadToEnd())
            }
        }
        $outFile.Dispose()
        $errFile.Dispose()
        $process.Dispose()
      }
    }
    return [pscustomobject]@{
        ExitCode = $exitCode
        Text = (([System.IO.File]::ReadAllText($StdoutPath)) + "`n" + [System.IO.File]::ReadAllText($StderrPath))
        Log = $StdoutPath
    }
}

function Assert-InkTagJLink788j {
    [CmdletBinding()]
    param([Parameter(Mandatory = $true)][string]$JLinkExe, [string]$LogDir = '')

    $verified = Get-Variable -Name InkTagVerifiedJLink788j -Scope Script -ErrorAction SilentlyContinue
    if ($null -ne $verified -and $verified.Value -eq $JLinkExe) { return }
    if (-not $LogDir) { $LogDir = [System.IO.Path]::GetTempPath() }
    $temporary = Join-Path $LogDir ("inktag-jlink-version-" + [Guid]::NewGuid().ToString("N"))
    New-Item -ItemType Directory -Force -Path $temporary | Out-Null
    try {
        $commandFile = Join-Path $temporary "version.jlink"
        $stdoutFile = Join-Path $temporary "stdout.log"
        $stderrFile = Join-Path $temporary "stderr.log"
        Set-Content -LiteralPath $commandFile -Encoding ASCII -Value "exit"
        $result = Invoke-InkTagJLinkProcess -FilePath $JLinkExe -StdoutPath $stdoutFile -StderrPath $stderrFile `
            -Label "version" -Arguments @("-NoGui", "1", "-AutoConnect", "0", "-CommanderScript", $commandFile)
        if ($result.ExitCode -ne 0 -or $result.Text -notmatch "(?i)J-Link Commander V7\.88j") {
            throw "InkTag requires J-Link Commander 7.88j. Actual executable: $JLinkExe"
        }
        $script:InkTagVerifiedJLink788j = $JLinkExe
    }
    finally {
        # Keep original version stdout/stderr even on a version refusal.
        Write-Verbose "J-Link version evidence: $temporary"
    }
}

function Resolve-InkTagJLinkSerial {
    [CmdletBinding()]
    param([string]$Snr = '', [Parameter(Mandatory = $true)][string]$JLinkExe,
          [Parameter(Mandatory = $true)][string]$LogDir,[switch]$WaitForDevice,[switch]$Interactive)

    if ($Snr) {
        if ($Snr -notmatch '^\d+$') { throw 'J-Link serial must contain digits only.' }
        if(-not $WaitForDevice){return $Snr}
    }
    while($true) {
    $id = [Guid]::NewGuid().ToString('N')
    $scriptPath = Join-Path $LogDir "probe-list-$id.jlink"
    Set-Content -LiteralPath $scriptPath -Encoding ASCII -Value @('ShowEmuList USB', 'exit')
    # Enumeration only: no Device, SWD connect, halt, reset or memory command.
    $result = Invoke-InkTagJLinkProcess -FilePath $JLinkExe `
        -Arguments @('-NoGui', '1', '-AutoConnect', '0', '-CommanderScript', $scriptPath) `
        -StdoutPath (Join-Path $LogDir "probe-list-$id.stdout.log") `
        -StderrPath (Join-Path $LogDir "probe-list-$id.stderr.log") -Label 'USB-probe-list' `
        -Verbose:($VerbosePreference -eq 'Continue')
    if ($result.ExitCode -ne 0) { throw "Could not list J-Link USB probes. See $($result.Log)" }
    $probeMatches = [regex]::Matches($result.Text, '(?im)^J-Link\[\d+\]:\s*Connection:\s*USB,\s*Serial number:\s*(\d+),')
    if ($probeMatches.Count -eq 0 -or ($Snr -and @($probeMatches | Where-Object {$_.Groups[1].Value -eq $Snr}).Count -eq 0)) {
        if(-not $WaitForDevice){throw 'No J-Link USB probe found. Connect one J-Link and try again.'}
        Wait-InkTagDeviceRetry $script:InitMessages.waitingProbe
        continue
    }
    if($Snr){
        Write-InitMessage ($script:InitMessages.probeDetected -f $Snr) Green
        return $Snr
    }
    if ($probeMatches.Count -ne 1) {
        $serials = @($probeMatches | ForEach-Object { $_.Groups[1].Value })
        if (!$Interactive) { throw "Multiple J-Link probes found ($($serials -join ', ')). Specify -Snr." }
        for ($i=0; $i -lt $serials.Count; $i++) { Write-Host ('{0}. J-Link {1}' -f ($i + 1), $serials[$i]) }
        $answer = Read-Host $script:InitMessages.probePrompt
        if (!$answer) { throw [OperationCanceledException]::new('Cancelled before target access.') }
        $number = 0
        if (![int]::TryParse($answer, [ref]$number) -or $number -lt 1 -or $number -gt $serials.Count) {
            throw $script:InitMessages.probeInvalid
        }
        $serial = $serials[$number - 1]
    } else {
        $serial = $probeMatches[0].Groups[1].Value
    }
    Write-InitMessage ($script:InitMessages.probeDetected -f $serial) Green
    return $serial
    }
}

function Get-InkTagJLinkDeviceRoot {
    $isLinuxValue = Get-Variable -Name IsLinux -ErrorAction SilentlyContinue
    $isMacValue = Get-Variable -Name IsMacOS -ErrorAction SilentlyContinue
    if ($null -ne $isLinuxValue -and $isLinuxValue.Value) { return (Join-Path $HOME ".config/SEGGER/JLinkDevices") }
    if ($null -ne $isMacValue -and $isMacValue.Value) { return (Join-Path $HOME "Library/Application Support/SEGGER/JLinkDevices") }
    if (!$env:APPDATA) { throw "APPDATA is unavailable; cannot resolve the SEGGER user device-pack directory." }
    return (Join-Path $env:APPDATA "SEGGER\JLinkDevices")
}
