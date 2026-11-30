$script:GrGuideText = if ($Language -eq 'zh') {
    @{
        intro = 'InkTag GR 完整刷机'
        chooseFull = '选择固件和主板'
        generateStage = '生成 MCU BIN'
        generated = 'BIN 已生成：{0}'
        receipt = '刷机记录：{0}'
        binIntro = 'InkTag GR BIN 刷机'
        binExplanation = '选择完整 MCU 烧录 BIN，保留同目录的 flash-map.json 和主板配置，以及配套 Full ZIP。'
        binPicker = '选择 BIN 文件'
        binPath = '输入路径'
        binChoice = '选择方式（Enter 取消）'
        binFile = 'BIN 文件路径（Enter 取消）'
        binInvalid = '无效的选项，请选择 1 或 2。'
        binCancelled = '已取消 BIN 选择，未访问设备。'
        binMissing = '找不到所选的 BIN 文件。'
        binSelection = '主板：{0}（{1}）；BIN：{2}'
        binImpact = '此操作按默认值初始化 MCU 用户资料，并跳过独立 SPI 图片 Flash。'
        wiring = '用 J-Link 连接 SWDIO、SWCLK、GND 和目标参考电压，给设备供电。需安装 Goodix GProgrammer 和 SEGGER J-Link。'
        procedure = '流程：选择并校验完整固件与主板 → 确认完整刷机 → 等待并核对设备 → 写入与回读校验。'
        cancel = '选择或确认时按 Enter 取消，等待设备时按 Esc 取消。确认前不会访问设备。'
        firmware = '选择完整固件编号（Enter 取消）'
        firmwareSelected = '已采用固件'
        dialog = '选择 InkTag 完整固件 ZIP'
        firmwareCancelled = '已取消固件选择。'
        firmwareInvalid = '无效的固件编号。'
        board = '选择准确主板编号（Enter 取消）'
        boardMissing = '未找到工具随附的主板配置。'
        boardInvalid = '无效的主板编号。'
        console = '已安装的 GR5xxx_console.exe 路径'
        probe = '选择 J-Link 探针编号（Enter 取消）'
        waiting = '正在等待 J-Link 和目标设备。现在请按 RESET 或断电再上电，按 Esc 取消。'
        waitStage = '等待设备'
        deviceDetected = '已检测到设备：{0}（{1:F2} V）'
        waitCancelled = '已取消等待，未写入。'
        confirmStage = '确认刷机'
        prepareStage = '核对设备与准备写入'
        detected = '已核对设备：{0}（{1}）；固件：{2}'
        retained = '已核验的保留项：地址={0}，Pro={1}，SDK 配置={2}'
        clear = '清除普通设置、密码、Find、图片索引和健康历史，跳过独立 SPI 图片 Flash。'
        gui = 'MCU 镜像已包含 GUI 资源。'
        writeStage = '写入 MCU Flash'
        verifyStage = '回读并逐字节校验'
        resetStage = '复位并启动设备'
        doneStage = '写入和回读校验已完成，已发送启动复位。'
        selection = '主板：{0}（{1}）；完整固件：{2}'
        fullImpact = '完整刷机会清除 MCU 上的设置、密码、Find、图片索引和健康历史。脚本会尝试保留同机可验证的地址、Pro 和 SDK 配置，并跳过独立 SPI 图片 Flash。'
        confirmation = '继续刷机？[y/N]'
        fullCancelled = '已取消完整刷机，未访问设备。'
        errorPrefix = '刷机失败'
    }
} else {
    @{
        intro = 'InkTag GR Full flashing'
        chooseFull = 'Select firmware and board'
        generateStage = 'Generate MCU BIN'
        generated = 'BIN generated: {0}'
        receipt = 'Flashing report: {0}'
        binIntro = 'InkTag GR BIN flashing'
        binExplanation = 'Select a complete MCU flash BIN. Keep its flash-map.json, board configuration and matching Full ZIP in place.'
        binPicker = 'Select a BIN file'
        binPath = 'Enter a path'
        binChoice = 'Choose a method (Enter cancels)'
        binFile = 'BIN file path (Enter cancels)'
        binInvalid = 'Invalid option. Choose 1 or 2.'
        binCancelled = 'BIN selection cancelled before device access.'
        binMissing = 'The selected BIN file was not found.'
        binSelection = 'Board: {0} ({1}); BIN: {2}'
        binImpact = 'This initializes MCU user data with defaults and skips external SPI image Flash.'
        wiring = 'Connect J-Link SWDIO, SWCLK, GND and target reference voltage, and power the device. Install Goodix GProgrammer and SEGGER J-Link.'
        procedure = 'Select and validate the Full package and board, confirm Full flashing, wait for and verify the device, then write and verify readback.'
        cancel = 'Press Enter to cancel a selection or confirmation, or Esc while waiting. Device access starts after confirmation.'
        firmware = 'Select the Full firmware number (Enter cancels)'
        firmwareSelected = 'Using firmware'
        dialog = 'Select an InkTag Full firmware ZIP'
        firmwareCancelled = 'Firmware selection cancelled.'
        firmwareInvalid = 'Invalid firmware number.'
        board = 'Select the exact board number (Enter cancels)'
        boardMissing = 'No supported board configuration was bundled with these tools.'
        boardInvalid = 'Invalid board number.'
        console = 'Path to the installed GR5xxx_console.exe'
        probe = 'Select the J-Link probe number (Enter cancels)'
        waiting = 'Waiting for J-Link and the target. Press RESET or power-cycle the device now. Press Esc to cancel.'
        waitStage = 'Wait for the device'
        deviceDetected = 'Device detected: {0} ({1:F2} V)'
        waitCancelled = 'Cancelled while waiting, before writing.'
        confirmStage = 'Confirm flashing'
        prepareStage = 'Verify the target and prepare to write'
        detected = 'Board: {0} ({1}); firmware: {2}'
        retained = 'Retained after verification: address={0}, Pro={1}, SDK overrides={2}'
        clear = 'Clear: ordinary settings, password, Find, image index and health history. External image Flash is skipped.'
        gui = 'MCU image includes GUI resources.'
        writeStage = 'Write MCU Flash'
        verifyStage = 'Verify complete readback'
        resetStage = 'Reset and start the device'
        doneStage = 'Write and readback verified. Startup reset requested.'
        selection = 'Board: {0} ({1}); Full firmware: {2}'
        fullImpact = 'Full flashing clears MCU settings, passwords, Find, the image index and health history. It attempts to retain verifiable same-device address, Pro and SDK settings, and skips external SPI image Flash.'
        confirmation = 'Continue flashing? [y/N]'
        fullCancelled = 'Full flashing cancelled before device access.'
        errorPrefix = 'Flashing failed'
    }
}

. (Join-Path $script:GrCleanRoot 'tools/platforms/goodix/common/programmer/internal/terminal-log.ps1')

function Write-GrStage {
    param([string]$Message,[string]$Level='INFO')
    Write-Host ''
    Write-InkTagTerminalStage $Message $Level
}

function Show-GrTransferProgress {
    param([string]$Text,[int]$Previous)
    $write='(?:Programming|Downloading)[ \t]+(?<percent>[0-9]{1,3})%'
    $read='\{"Device":"[0-9]+","Status":"Reading","Progress":(?<percent>[0-9]{1,3})\}'
    $rows=[regex]::Matches($Text,"(?im)^[ \t]*(?:$write|$read)[ \t]*\r?$")
    if(!$rows.Count){return $Previous}
    $percent=[int]$rows[$rows.Count-1].Groups['percent'].Value
    if($percent -le $Previous -or $percent -gt 100){return $Previous}
    $filled=[int][Math]::Floor($percent/5)
    Write-InkTagTerminalProgress ('[{0}{1}] {2,3}%' -f ('#'*$filled),('-'*(20-$filled)),$percent)
    return $percent
}

function Show-GrFileDialog {
    param([string]$Title,[string]$Filter)
    Add-Type -AssemblyName System.Windows.Forms
    $dialog = New-Object System.Windows.Forms.OpenFileDialog
    try {
        $dialog.Title = $Title
        $dialog.Filter = $Filter
        $dialog.CheckFileExists = $true
        $dialog.RestoreDirectory = $true
        if ($dialog.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {
            return $dialog.FileName
        }
    } finally {
        $dialog.Dispose()
    }
}

function Show-GrFirmwareDialog {
    Show-GrFileDialog $script:GrGuideText.dialog 'Full firmware ZIP (*.zip)|*.zip'
}

function Select-GrFirmware {
    param([string]$ToolDirectory,[ValidateSet('gr5331','gr551x')][string]$Port)
    $parent = Split-Path -Parent $ToolDirectory
    $folders = @($ToolDirectory, (Join-Path $ToolDirectory 'full'),
                 $parent, (Join-Path $parent 'full'))
    $files = @(foreach ($folder in $folders) {
        if (Test-Path -LiteralPath $folder -PathType Container) {
            Get-ChildItem -LiteralPath $folder -Filter '*.zip' -File
        }
    })
    $chips = if ($Port -ceq 'gr5331') { @('GR5331') } else { @('GR5513','GR5515') }
    $family = $null
    $bundleManifest = Join-Path $parent 'inktag-goodix-tools.json'
    if (Test-Path -LiteralPath $bundleManifest -PathType Leaf) {
        $family = (Get-GrJson ([InkTag.GoodixBytes]::ReadFile($bundleManifest,131072))).firmwareFamily
    }
    $files = @(foreach ($file in ($files | Sort-Object -Property FullName -Unique)) {
        foreach ($chip in $chips) {
            try {
                $package = Read-GrFirmware $file.FullName $chip
            } catch {
                continue
            }
            if (!$family -or $package.family -ceq $family) { $file }
            break
        }
    })
    if (!$files.Count) {
        $selected = Show-GrFirmwareDialog
        Assert-Gr (![string]::IsNullOrWhiteSpace($selected)) $script:GrGuideText.firmwareCancelled
        return $selected
    }
    if ($files.Count -eq 1) {
        Write-InkTagTerminalMessage ('{0}: {1}' -f $script:GrGuideText.firmwareSelected,$files[0].Name) -Level SUCCESS -Bare
        return $files[0].FullName
    }
    for ($i = 0; $i -lt $files.Count; $i++) {
        Write-InkTagTerminalMessage ('  {0}. {1}' -f ($i + 1), $files[$i].FullName) -Bare
    }
    $answer = Read-GrText $script:GrGuideText.firmware
    Assert-Gr (![string]::IsNullOrWhiteSpace($answer)) $script:GrGuideText.firmwareCancelled
    $number = 0
    Assert-Gr ([int]::TryParse($answer, [ref]$number) -and $number -ge 1 -and
        $number -le $files.Count) $script:GrGuideText.firmwareInvalid
    return $files[$number - 1].FullName
}

function Test-GrWaitCancelled {
    if (![Console]::IsInputRedirected -and [Console]::KeyAvailable) {
        return [Console]::ReadKey($true).Key -eq [ConsoleKey]::Escape
    }
    return $false
}
