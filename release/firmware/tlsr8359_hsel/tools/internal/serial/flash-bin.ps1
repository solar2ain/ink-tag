[CmdletBinding()]
param(
    [Parameter(HelpMessage='Complete512-KiB or qualified1-MiB bin from generate-bin.ps1. Written unchanged at address0. Signed Pro needs only BIN; unsigned Base also requires the matching same-name JSON beside it.')][Alias('Firmware','File')][string]$Bin = '',
    [Parameter(HelpMessage='Required exact CH340 serial port, e.g. COM13.')][string]$Port = '',
    [Parameter(HelpMessage='Always verify complete readback on the same halted connection. Interactive runs default to complete readback. -NonInteractive without -Verify checks Stage0 before reset.')][switch]$Verify,
    [Parameter(HelpMessage='Confirm replacing identity/calibration, Pro, credentials and data inside the complete bin extent without prompting.')][switch]$Yes,
    [Parameter(HelpMessage='UART/SWS baud; 0 uses the selected board registered write baud. Explicit overrides still require a representable hardware divider.')][ValidateSet(0,460800,576000,921600)][int]$Baud = 0,
    [Parameter(HelpMessage='Repair mode: use exact-UID/JEDEC checks to prepare a halted 24 MHz/460800 programming link. Firmware starts at its normal clock.')][switch]$PrepareClock24,
    [Parameter(HelpMessage='Initial capture baud for -PrepareClock24. Use 460800 if 921600 capture is unreliable.')][ValidateSet(460800,921600)][int]$CaptureBaud = 921600,
    [Parameter(HelpMessage='Optional supported Flash JEDEC override when the actual part differs from the bin board registration. Actual part/status are still checked.')][ValidatePattern('^$|^(EB6013|EB6014|856013)$')][string]$FlashJedec = '',
    [Parameter(HelpMessage='Initial SWS detection window, in milliseconds.')][ValidateRange(1000,120000)][int]$ActivationMs = 30000,
    [Parameter(HelpMessage='RTS-to-RESET pulse, in milliseconds; requires the physical reset wire.')][ValidateRange(50,2000)][int]$ResetPulseMs = 500,
    [Parameter(HelpMessage='Retry initial contact only; never replay writing.')][switch]$RetryDetect,
    [Parameter(HelpMessage='Initial-contact retry window in seconds. Zero waits until canceled.')][ValidateRange(0,3600)][int]$DetectTimeoutSeconds = 120,
    [Parameter(HelpMessage='Optional path to the maintained UART/SWS backend.')][string]$ToolPath = '',
    [Parameter(HelpMessage='Python executable with tools dependencies installed.')][string]$Python = 'python',
    [Parameter(HelpMessage='Optional new evidence directory. Existing directories are refused.')][string]$OutputDirectory = '',
    [Parameter(HelpMessage='Inspect the bin offline; no hardware access or output files.')][switch]$DryRun,
    [Parameter(HelpMessage='Require explicit inputs; never open dialogs or prompt for missing values.')][switch]$NonInteractive,
    [Parameter(HelpMessage='Show options without hardware access.')][Alias('h')][switch]$Help,
    [Parameter(ValueFromRemainingArguments=$true)][object[]]$RemainingArguments
)
if ($env:INKTAG_TLSR_FLASH_RETRY -eq '1') {
    if (!$PSBoundParameters.ContainsKey('RetryDetect')) { $RetryDetect = $true }
    if (!$PSBoundParameters.ContainsKey('DetectTimeoutSeconds')) { $DetectTimeoutSeconds = 0 }
}
. (Join-Path $PSScriptRoot 'terminal-log.ps1')
$terminalColour=Get-InkTagTerminalColour
try {
    Set-InkTagTerminalEnglish
    $ErrorActionPreference='Stop'
    . (Join-Path $PSScriptRoot 'tlsr8359-uart-sws-common.ps1')
    $repoRoot=Get-Tlsr8359RepoRoot
    . (Join-Path $repoRoot 'tools/internal/serial/powershell-cli.ps1')
    $guard=Invoke-InkTagCliGuard -ScriptPath $PSCommandPath -HelpRequested $Help -RemainingArguments $RemainingArguments `
        -Summary 'TLSR CH340 direct bin write: no old Flash/UID capture, no preservation or repackaging; optional -Verify; writes exactly the bin extent'
    if ($null -ne $guard) { exit $guard }
    . (Join-Path $PSScriptRoot 'file-selection.ps1')
    if (!$DryRun -and !$NonInteractive) {
        if ([string]::IsNullOrWhiteSpace($Bin)) {
            Write-InkTagTerminalStage (Get-InkTagFlashText 'TLSR BIN FLASHING GUIDE' 'TLSR BIN 烧录说明')
            Write-Host (Get-InkTagFlashText 'Use the BIN for your exact board and screen. Connect the CH340 to the tag via SWS and common ground.' '请使用与主板和屏幕匹配的 BIN，并连接 CH340 的 SWS 和地线。')
            Write-Host (Get-InkTagFlashText 'Direct BIN flashing replaces data in the main Flash range. To preserve device data, use flash.bat.' '直接刷 BIN 会覆盖主 Flash 写入范围内的数据。需要保留设备资料时，请用 flash.bat。')
            Write-Host ''
            Write-Host (Get-InkTagFlashText '1. Choose a BIN file' '1. 选择 BIN 文件')
            Write-Host (Get-InkTagFlashText '2. Enter the BIN path' '2. 输入 BIN 路径')
            switch (([string](Read-Host (Get-InkTagFlashText 'Select 1 or 2' '请输入 1 或 2'))).Trim()) {
                '1' {
                    $binDirectory = Join-Path $repoRoot 'flash-images'
                    if (!(Test-Path -LiteralPath $binDirectory -PathType Container)) { $binDirectory = $PSScriptRoot }
                    $Bin = Select-InkTagToolFile -Title (Get-InkTagFlashText 'Select generated initialization BIN' '选择初始化 BIN 文件') -Filter 'Initialization BIN (*.bin)|*.bin' -Directory $binDirectory
                }
                '2' {
                    $Bin = ([string](Read-Host (Get-InkTagFlashText 'BIN path' 'BIN 文件路径'))).Trim().Trim('"')
                    if (!$Bin) { throw (Get-InkTagFlashText 'Cancelled; no device accessed.' '已取消，未访问设备。') }
                    if (!(Test-Path -LiteralPath $Bin -PathType Leaf)) {
                        throw (Get-InkTagFlashText 'BIN file not found; no device accessed.' '找不到 BIN 文件，未访问设备。')
                    }
                }
                '' { throw (Get-InkTagFlashText 'Cancelled; no device accessed.' '已取消，未访问设备。') }
                default { throw (Get-InkTagFlashText 'Select 1 or 2; no device accessed.' '请选择 1 或 2，未访问设备。') }
            }
        }
        if ([string]::IsNullOrWhiteSpace($Port) -or $Port -eq 'auto') {
            Write-InkTagTerminalStage (Get-InkTagFlashText 'SELECT SERIAL PORT' '选择串口')
            $Port = Select-TlsrSerialPort
        }
    }
    if (!$Bin) { throw '-Bin <generated.bin> is required; no device accessed.' }
    if (!$DryRun -and (!$Port -or $Port -eq 'auto')) { throw 'An exact -Port is required; no automatic device selection.' }
    $pythonExe=Resolve-TlsrPython -RequestedPython $Python
    $reviewJson=& $pythonExe (Join-Path $repoRoot 'tools/internal/python/tlsr_bin_flash.py') --bin $Bin
    if ($LASTEXITCODE -ne 0) { throw 'Bin validation failed; no device accessed.' }
    $review=($reviewJson -join "`n") | ConvertFrom-Json
    $autoNebularLink=$review.board -eq 'hs_nebular420' -and !$PSBoundParameters['Baud'] -and
        !$PSBoundParameters.ContainsKey('PrepareClock24')
    if ($autoNebularLink) { $Baud=576000 }
    elseif (!$Baud) { $Baud=[int]$review.flash_contract.uartSws.writeBaud }
    if (!$PSBoundParameters.ContainsKey('ActivationMs')) { $ActivationMs=[int]$review.flash_contract.uartSws.activationMs }
    if (!$PSBoundParameters.ContainsKey('PrepareClock24') -and $review.board -eq 'hs_nebular420' -and $Baud -eq 460800) {
        $PrepareClock24 = $true
    }
    if ($PrepareClock24 -and $Baud -ne 460800) { throw '-PrepareClock24 requires -Baud 460800; no device accessed.' }
    if ($PSBoundParameters.ContainsKey('CaptureBaud') -and !$PrepareClock24) { throw '-CaptureBaud requires -PrepareClock24; no device accessed.' }
    $review | Add-Member -MemberType NoteProperty -Name selected_uart_baud -Value $Baud
    $review | Add-Member -MemberType NoteProperty -Name selected_activation_ms -Value $ActivationMs
    $review | Add-Member -MemberType NoteProperty -Name prepare_clock24 -Value ([bool]$PrepareClock24)
    $allow32mLink=$review.board -eq 'hs_nebular420' -and !$PSBoundParameters['Baud'] -and !$PSBoundParameters.ContainsKey('CaptureBaud')
    $initialCaptureBaud=if ($allow32mLink) { 576000 } else { $CaptureBaud }
    if ($PrepareClock24) { $review | Add-Member -MemberType NoteProperty -Name capture_uart_baud -Value $initialCaptureBaud }
    if ($DryRun) { $review | ConvertTo-Json -Depth 8; exit 0 }
    if (!$FlashJedec) { $FlashJedec=[string]$review.flash_contract.flashJedecId }
    if (!$FlashJedec) { throw 'No registered Flash model; supply the actual supported -FlashJedec. No device accessed.' }
    $source=(Resolve-Path -LiteralPath $Bin).Path
    Write-InkTagTerminalStage (Get-InkTagFlashText 'DIRECT BIN WRITE' '直接刷入 BIN')
    $macHint=if ($review.automatic_mac) { 'automatic at first boot' } else { $review.mac }
    Write-InkTagTerminalMessage ('PCB: {0}; bin MAC: {1}; bytes: {2}; SHA256: {3}' -f $review.board_marking,$macHint,$review.image_bytes,$review.image_sha256)
    Write-InkTagTerminalMessage ('UART/SWS baud: {0}; automatic clock/divider validation remains mandatory.' -f $Baud)
    $impact=Get-InkTagFlashText 'Writes this BIN unchanged to {0}. Replaces identity/calibration, Pro, passwords, settings, fonts and images inside that range. Separate NFC EEPROM is untouched.' '将 BIN 原样写入 {0}，覆盖该范围内的设备身份、校准、授权、密码、设置、字库和图片。独立 NFC EEPROM 不受影响。'
    Write-InkTagTerminalMessage ($impact -f $review.write_range) -Level WARNING
    $askReadback = !$NonInteractive -and !$PSBoundParameters.ContainsKey('Verify')
    if ($askReadback) {
        Write-InkTagTerminalMessage (Get-InkTagFlashText 'Complete readback is selected by default after writing.' '写入后默认执行完整回读，可手动跳过。')
    } elseif ($Verify) { Write-InkTagTerminalMessage 'Write once, then compare the entire bin extent before final reset.' }
    else { Write-InkTagTerminalMessage 'Only Stage0 will be checked before reset. Result will be WRITTEN-NOT-VERIFIED.' -Level WARNING }
    if (!$Yes) {
        Write-Host ''
        $answer=Read-Host -Prompt (Get-InkTagFlashText 'Continue? [y/N]' '确认继续？[y/N]')
        if (!$answer -or $answer.Trim().ToLowerInvariant() -ne 'y') { throw (Get-InkTagFlashText 'Cancelled; no device accessed.' '已取消，未访问设备。') }
    }
    $resolvedPort=Resolve-TlsrSerialPort -RequestedPort $Port -RequireQualifiedCh340
    $backend=Resolve-Tlsr825xComFlasher -RequestedPath $ToolPath
    if (!$OutputDirectory) {
        $tag=[DateTime]::UtcNow.ToString('yyyyMMddTHHmmssfffZ')+'-'+[Guid]::NewGuid().ToString('N').Substring(0,8)
        $OutputDirectory=Join-Path (Get-Tlsr8359CaptureRoot) ('bin/'+$tag)
    }
    if (Test-Path -LiteralPath $OutputDirectory) { throw 'Evidence directory exists; no write.' }
    $null=New-Item -ItemType Directory -Path $OutputDirectory
    $directory=(Resolve-Path -LiteralPath $OutputDirectory).Path
    $receipt=Join-Path $directory 'result.json'
    Write-InkTagTerminalStage (Get-InkTagFlashText 'CONNECT AND VERIFY THE TAG' '连接并核对标签')
    $writeActivationMs=$ActivationMs
    if ($PrepareClock24) {
        $uidFile=Join-Path $directory 'programming-link.json'
        Write-InkTagTerminalMessage 'Preparing a stopped UART/SWS link and checking UID/JEDEC. No Factory/Settings/App pre-read or Flash erase/program.'
        $identifyOptions=@($backend,'--port',$resolvedPort,'--baud',"$initialCaptureBaud",'--activation-ms',"$ActivationMs",'--reset-pulse-ms',"$ResetPulseMs",'--clock-mhz','0','--samples','3','--uid-output',$uidFile,'--expected-jedec',$FlashJedec.ToUpperInvariant(),'--halted-program-clock24','--hold-cpu')
        if ($allow32mLink) { $identifyOptions+='--allow-32m-program-link' }
        if ($RetryDetect) { $identifyOptions+=@('--retry-detect','--detect-timeout',"$DetectTimeoutSeconds") }
        $identifyPreference=$ErrorActionPreference
        try {
            $ErrorActionPreference='Continue'
            & $pythonExe -u (Join-Path $PSScriptRoot 'tlsr825x-flash-identify.py') @identifyOptions 2>&1 | Tee-Object -FilePath (Join-Path $directory 'programming-link.log') | Show-InkTagTerminalLog -CompletionMessage 'Programming-link preparation finished; no Flash erased/programmed.'
            $identifyExit=$LASTEXITCODE
        } finally { $ErrorActionPreference=$identifyPreference }
        if ($identifyExit -ne 0) { throw 'Programming link not confirmed; no Flash write or reset.' }
        $link=Get-Content -LiteralPath $uidFile -Raw | ConvertFrom-Json
        $linkBaud=[int]$link.clockPreparation.uartBaud
        $allowedLink=$linkBaud -eq 460800 -or ($allow32mLink -and $linkBaud -eq 576000 -and
            $link.clockPreparation.mode -eq 'captured-576')
        if ($link.schema -ne 'inktag-tlsr-live-flash-uid-v1' -or !$link.cpuHeld -or
            $link.port -ne $resolvedPort -or $link.jedec -ne $FlashJedec.ToUpperInvariant() -or
            $link.flashWrites -ne 0 -or !$link.clockPreparation.cpuHalted -or !$allowedLink -or
            $link.uidHex -notmatch '^[0-9A-F]{32}$' -or
            @($link.samples).Count -ne 3 -or @($link.samples | Where-Object { $_ -ne $link.uidHex }).Count -ne 0) {
            throw 'Programming-link receipt incomplete; no Flash write.'
        }
        $Baud=$linkBaud
        Write-InkTagTerminalMessage ("Prepared UART/SWS rate: $Baud baud. Rechecking the same unit before Flash unlock.")
        $writeActivationMs=0 # Preserve held CPU/link; do not reset between preparation and write.
    }
    $options=@($backend,'-p',$resolvedPort,'-b',"$Baud",'-t',"$writeActivationMs",'--inktag-reset-pulse-ms',"$ResetPulseMs",'--inktag-flash-jedec',$FlashJedec.ToUpperInvariant(),'--inktag-bin-receipt',$receipt,'--inktag-bin-sha256',$review.image_sha256)
    if ($PrepareClock24) { $options+=@('--inktag-bin-link-receipt',$uidFile) }
    if ($autoNebularLink) { $options+='--inktag-nebular-bin-link' }
    if ($review.application_profile -eq 'base') { $options+=@('--inktag-bin-context-sha256',$review.companion_sha256) }
    if ($Verify -or $askReadback) { $options+=@('--inktag-post-write-verify-file',(Join-Path $directory 'readback.bin')) }
    if ($askReadback) { $options+='--inktag-ask-post-write-readback' }
    if ($RetryDetect -and !$PrepareClock24) { $options+=@('--inktag-retry-detect','--inktag-detect-timeout',"$DetectTimeoutSeconds") }
    $options+=@('-r','wf','0',$source)
    $nativePreference=$ErrorActionPreference
    try {
        $ErrorActionPreference='Continue'
        & $pythonExe -u (Join-Path $PSScriptRoot 'tlsr825x-early-activate.py') @options 2>&1 | Tee-Object -FilePath (Join-Path $directory 'write.log') | Show-InkTagTerminalLog -CompletionMessage 'Bin transport finished; checking its receipt.'
        $transportExit=$LASTEXITCODE
    } finally { $ErrorActionPreference=$nativePreference }
    if ($transportExit -ne 0) { throw 'Bin write failed/unknown; no automatic write retry. Retain this evidence directory.' }
    $result=Get-Content -LiteralPath $receipt -Raw | ConvertFrom-Json
    if ($result.readbackRequested -isnot [bool] -or (!$askReadback -and $result.readbackRequested -ne [bool]$Verify)) { throw 'Readback policy in the transport receipt differs from the requested policy.' }
    $expected=if ($result.readbackRequested) { 'BIN-READBACK-MATCHED' } else { 'BIN-WRITTEN-NOT-VERIFIED' }
    if ($result.status -ne $expected -or $result.imageSha256 -ne $review.image_sha256 -or $result.writtenBytes -ne $review.image_bytes -or !$result.wholeChipResetRequested) { throw 'Incomplete/mismatched bin receipt; installation unconfirmed.' }
    if ($result.readbackRequested -and $result.readbackSha256 -ne $review.image_sha256) { throw 'Readback mismatch; installation unconfirmed.' }
    Write-Host ''
    $resultLevel=if ($result.readbackRequested) { 'SUCCESS' } else { 'WARNING' }
    Write-InkTagTerminalMessage ($result.status+'; evidence: '+$receipt) -Level $resultLevel
} catch {
    $message=$_.Exception.Message
    $level=if ($message -in @('Cancelled; no device accessed.','已取消，未访问设备。')) { 'WARNING' } else { 'ERROR' }
    Write-InkTagTerminalMessage $message -Level $level
    exit 1
} finally { Restore-InkTagTerminalColour $terminalColour }
