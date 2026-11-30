[CmdletBinding()]
param(
    [Parameter(Mandatory=$true)][ValidateSet('generate','flash-hex','preserve')][string]$Action,
    [string]$Firmware='', [string]$Config='', [string]$Output='', [string]$ImageDirectory='',
    [ValidateSet('auto','base','pro')][string]$SourceProfile='auto',
    [Alias('Snr')][string]$JLinkSerial='', [string]$JLinkExe='',
    [int]$FrequencyHz=500000, [ValidateRange(1,86400)][int]$OperationTimeoutSeconds=180,
    [switch]$NoWait, [int]$IntervalSeconds=1, [int]$TimeoutSeconds=0,
    [ValidateSet('en','zh')][string]$Language='en', [switch]$InteractiveLaunch,
    [switch]$Yes, [switch]$DryRun, [switch]$Json, [Alias('h')][switch]$Help
)
$ToolRoot=Split-Path -Parent $PSScriptRoot
$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'terminal-log.ps1')
function Write-NordicInstruction([string]$English,[string]$Chinese,[ConsoleColor]$Colour) {
    $message=if($Language -eq 'zh'){$Chinese}else{$English}
    if($Json -or $DryRun){ [Console]::Error.WriteLine($message); return }
    if($PSBoundParameters.ContainsKey('Colour') -and !(Test-Path Env:NO_COLOR) -and (Test-NordicInteractiveTerminal)){
        Write-Host $message -ForegroundColor $Colour
    } else { Write-Host $message }
}
function Show-NordicFileDialog([string]$Title,[string]$Filter,[string]$Directory='') {
    Add-Type -AssemblyName System.Windows.Forms
    $dialog=New-Object Windows.Forms.OpenFileDialog
    try {
        $dialog.Title=$Title
        $dialog.Filter=$Filter
        $dialog.CheckFileExists=$true
        $dialog.RestoreDirectory=$true
        if($Directory -and (Test-Path -LiteralPath $Directory -PathType Container)){$dialog.InitialDirectory=$Directory}
        if($dialog.ShowDialog() -eq [Windows.Forms.DialogResult]::OK){return $dialog.FileName}
        return ''
    } finally {$dialog.Dispose()}
}
function Select-NordicInitializationFirmware {
    $choices=@()
    foreach($directory in @($ToolRoot,(Split-Path $ToolRoot -Parent),(Join-Path $ToolRoot 'firmware'),(Join-Path (Split-Path $ToolRoot -Parent) 'firmware'),(Join-Path (Split-Path $ToolRoot -Parent) 'full'))) {
        if(!(Test-Path -LiteralPath $directory -PathType Container)){continue}
        foreach($file in @(Get-ChildItem -LiteralPath $directory -File -Filter '*.zip' | Sort-Object Name)) {
            try {$null=Read-NordicNativeFirmware $file.FullName $SourceProfile}
            catch {Write-NordicInstruction ("Skipping {0}: {1}" -f $file.Name,$_.Exception.Message) ("跳过 {0}：{1}" -f $file.Name,$_.Exception.Message);continue}
            $choices+=$file.FullName
        }
    }
    if(!$choices.Count) {
        Write-NordicInstruction 'No bundled Full firmware found. Choose an external complete Full ZIP; OTA/App-only files are not accepted.' '未找到随附的完整固件。请选择外部 Full ZIP；不能选择 OTA 或单独 App。'
        $title=if($Language -eq 'zh'){'选择 nRF52832 完整刷机包（Full ZIP）'}else{'Select nRF52832 complete Full ZIP'}
        return Show-NordicFileDialog $title 'Full firmware (*.zip)|*.zip'
    }
    if($choices.Count -eq 1) {
        Write-NordicInstruction ('Using Full firmware: {0}' -f [IO.Path]::GetFileName($choices[0])) ('已自动采用完整固件：{0}' -f [IO.Path]::GetFileName($choices[0]))
        return $choices[0]
    }
    Write-Host ''
    Write-NordicInstruction 'Available Full firmware:' '可选的完整固件：' Cyan
    for($i=0;$i -lt $choices.Count;$i++){Write-Host ('{0}. {1}' -f ($i+1),[IO.Path]::GetFileName($choices[$i]))}
    Write-NordicInstruction 'Firmware number (empty cancels)' '请选择固件编号（直接回车取消）'
    $answer=[string](Read-Host);if(!$answer.Trim()){return ''}
    $number=0
    if(![int]::TryParse($answer.Trim(),[ref]$number) -or $number -lt 1 -or $number -gt $choices.Count){throw 'Invalid firmware number; select a listed Full package.'}
    return $choices[$number-1]
}
function Select-NordicInitializationBoard {
    $boards=@()
    $directory=Join-Path $ToolRoot 'configs'
    if(!(Test-Path -LiteralPath $directory -PathType Container)){throw "Board configuration directory missing: $directory"}
    foreach($file in @(Get-ChildItem -LiteralPath $directory -File | Sort-Object Name)) {
        if($file.Extension -notin @('.toml','.json')){continue}
        try {$null=Read-NordicNativeConfiguration $file.FullName} catch {Write-NordicInstruction ("Invalid board file {0}: {1}" -f $file.Name,$_.Exception.Message) ("主板配置无效 {0}：{1}" -f $file.Name,$_.Exception.Message);continue}
        # The native configuration validator admits this exact PCB marking.
        $boards+=@{path=$file.FullName;name=('PriceETag V1.7 ({0})' -f $file.BaseName)}
    }
    if(!$boards.Count){throw 'No supported board configurations supplied; use -Config with a supported TOML/JSON file.'}
    Write-Host ''
    Write-NordicInstruction 'Available boards:' '可选的主板：' Cyan
    for($i=0;$i -lt $boards.Count;$i++){Write-Host ('{0}. {1}' -f ($i+1),$boards[$i].name)}
    Write-NordicInstruction 'Board number (empty cancels)' '请选择主板编号（直接回车取消）'
    $answer=[string](Read-Host)
    if(!$answer.Trim()){return ''}
    $number=0
    if(![int]::TryParse($answer.Trim(),[ref]$number) -or $number -lt 1 -or $number -gt $boards.Count){throw 'Select a listed board number.'}
    return $boards[$number-1].path
}
try {
    if($InteractiveLaunch) {
        Write-Host ''
        Write-NordicInstruction 'InkTag nRF52832 Full flashing' 'InkTag nRF52832 完整刷机' Cyan
        Write-NordicInstruction 'Install SEGGER J-Link 7.88j. Connect J-Link USB, GND, VCC reference, SWDIO and SWCLK to the powered board.' '请安装 SEGGER J-Link 7.88j；连接 USB，并接好已供电主板的 GND、VCC 参考电压、SWDIO、SWCLK。'
        Write-NordicInstruction 'The tool uses the sole local Full firmware or asks you to select one, then asks for the matching board. Review and confirm complete flashing before waiting for the device. User data is cleared; only verified same-device Pro is retained. HEX programming is followed by independent readback.' '只有一份可用的完整固件时直接采用，否则提示选择，再选匹配主板；复核并确认完整刷机后才等待设备。将清除用户数据，仅保留验证通过的本机 Pro，使用 HEX 刷写并独立读回校验。'
        Write-NordicInstruction 'Cancel a selection with an empty answer/Cancel; Q or Ctrl+C cancels waiting. Programming errors are never automatically retried.' '选择时直接回车或点取消退出；等待时按 Q 或 Ctrl+C 取消。刷写失败不会自动重试。'
    }
    if($Help){Write-Output 'flash.bat -Firmware app-full.zip -Config board.toml [-JLinkSerial SERIAL] [-Yes] [-Json] (recommended)';Write-Output 'No arguments: use the only local Full or choose one, select the board, then review and confirm. Press a key to close afterward.';Write-Output 'Flashing waits for the J-Link/target by default; Q or Ctrl+C cancels. -NoWait detects once; -TimeoutSeconds bounds readiness. Parameterized BAT calls never pause.';Write-Output 'generate-hex.bat -Firmware app-full.zip -Config board.toml [-Output DIR]';Write-Output 'Generation defaults to a folder named after the config in the current directory.';Write-Output 'flash-hex.bat [-ImageDirectory DIR] [-Firmware ORIGINAL_FULL.zip] [-JLinkSerial SERIAL] [-Yes] [-Json] [-Language en|zh]';Write-Output 'Use -Yes -Json for a single JSON success result on stdout. -DryRun prints the offline plan.';exit 0}
    . (Join-Path $ToolRoot 'internal/native-planner.ps1')
    $interactive=(!$Yes -and !$DryRun)
    if($Action -eq 'flash-hex') {
        $selectedHex=''
        $boardRelease=Split-Path $ToolRoot -Parent
        if(!$ImageDirectory -and $interactive){
            Write-Host ''
            Write-NordicInstruction 'InkTag nRF52832 HEX flashing' 'InkTag nRF52832 HEX 刷机' Cyan
            Write-NordicInstruction 'Select the HEX file. Keep initialization.json and the board config with it, and keep the original Full ZIP.' '请选择 HEX 文件。保留同目录的 initialization.json 和主板配置，并保留原始 Full ZIP。'
            Write-NordicInstruction 'This procedure clears ordinary device data.' '此操作将清除设备普通数据。' Yellow
            Write-Host ''
            $title=if($Language -eq 'zh'){'选择 nRF52832 HEX 文件'}else{'Select nRF52832 HEX file'}
            $selectedHex=Show-NordicFileDialog $title 'Intel HEX (*.hex)|*.hex' (Join-Path $boardRelease 'flash-images')
            if($selectedHex){$ImageDirectory=[IO.Path]::GetDirectoryName($selectedHex)}
        }
        if(!$ImageDirectory){if($interactive){Write-Output 'Cancelled';exit 0};throw 'ImageDirectory is required'}
        $ImageDirectory=[IO.Path]::GetFullPath($ImageDirectory)
        $manifest=Read-NordicJson ([IO.File]::ReadAllBytes((Join-Path $ImageDirectory 'initialization.json')))
        $manifestKeys=@('schemaVersion','buildTarget','layout','initializationMode','sourceProfile','configurationFile','mainFlashSha256','files')
        if($manifest.schemaVersion -eq 4){$manifestKeys+='sourceFirmware'}
        Assert-NordicKeys $manifest $manifestKeys 'initialization manifest'
        if($manifest.schemaVersion -notin @(2,3,4) -or $manifest.buildTarget -cne 'nrf52832_priceetag' -or $manifest.layout -cne 'N3V1' -or $manifest.initializationMode -cne 'clean' -or $manifest.sourceProfile -notin @('base','pro') -or $manifest.configurationFile -notin @('board.toml','board.json')){throw 'Initialization target/layout/profile mismatch'}
        $firmwareFile='source-full.zip';$hexFile='main-flash.hex';$firmwareDir=$ImageDirectory
        if($manifest.schemaVersion -eq 3) {
            $firmwareNames=@($manifest.files.path -cmatch '^InkTag-(BASIC|PRO)-[0-9.]+-nrf52832_priceetag-full\.zip$')
            $hexNames=@($manifest.files.path -cmatch '^InkTag-(BASIC|PRO)-[0-9.]+-nrf52832_priceetag-[A-Za-z0-9_.-]+-flash\.hex$')
            if($firmwareNames.Count -ne 1 -or $hexNames.Count -ne 1){throw 'Invalid release firmware or HEX filename'}
            $firmwareFile=$firmwareNames[0];$hexFile=$hexNames[0]
            $firmwareDir=[IO.Path]::GetFullPath((Join-Path $ImageDirectory '../../full'))
        }
        if($selectedHex -and [IO.Path]::GetFileName($selectedHex) -ine $hexFile){
            throw $(if($Language -eq 'zh'){'请选择清单中的 HEX 文件：'+$hexFile}else{'Select the HEX file listed in initialization.json: '+$hexFile})
        }
        $names=@($manifest.configurationFile,$hexFile,'addresses.json')
        if($manifest.schemaVersion -ne 4){$names+= $firmwareFile}
        if(@($manifest.files).Count -ne $names.Count){throw 'Initialization file set mismatch'}
        $seen=@{}
        foreach($entry in $manifest.files) {
            Assert-NordicKeys $entry @('path','bytes','sha256') 'initialization file'
            if($names -cnotcontains $entry.path -or $seen.ContainsKey($entry.path)){throw 'Unknown/duplicate initialization file'}
            $seen[$entry.path]=$true;$p=Join-Path $(if($entry.path -ceq $firmwareFile){$firmwareDir}else{$ImageDirectory}) $entry.path
            if(!(Test-Path -LiteralPath $p -PathType Leaf) -or ((Get-Item -LiteralPath $p).Attributes -band [IO.FileAttributes]::ReparsePoint) -or (Get-Item -LiteralPath $p).Length -ne $entry.bytes -or [InkTagNordicImage]::Hash([IO.File]::ReadAllBytes($p)) -cne $entry.sha256){throw 'Initialization files missing/changed/linked'}
        }
        if($manifest.schemaVersion -eq 4){
            $source=$manifest.sourceFirmware
            Assert-NordicKeys $source @('path','sha256') 'source Full firmware'
            if([IO.Path]::GetFileName($source.path) -cne $source.path -or
                [IO.Path]::GetExtension($source.path) -ine '.zip' -or $source.sha256 -cnotmatch '^[0-9a-f]{64}$'){
                throw 'Invalid source Full ZIP binding'
            }
            if(!$Firmware){
                foreach($directory in @($ImageDirectory,[IO.Path]::GetDirectoryName($ImageDirectory),$PWD.Path,(Join-Path $boardRelease 'full'))){
                    if(!$directory){continue}
                    $candidate=Get-Item -LiteralPath (Join-Path $directory $source.path) -ErrorAction SilentlyContinue
                    if($candidate -is [IO.FileInfo] -and $candidate.Length -le 2097152 -and
                        [InkTagNordicImage]::Hash([IO.File]::ReadAllBytes($candidate.FullName)) -ceq $source.sha256){
                        $Firmware=$candidate.FullName
                        break
                    }
                }
                if(!$Firmware -and $interactive){
                    Write-NordicInstruction ('Choose the original Full ZIP: '+$source.path) ('请选择原始 Full ZIP：'+$source.path)
                    $title=if($Language -eq 'zh'){'选择原始 Full ZIP'}else{'Select the original Full ZIP'}
                    $Firmware=Show-NordicFileDialog $title 'Full firmware (*.zip)|*.zip' $ImageDirectory
                    if(!$Firmware){Write-Output 'Cancelled';exit 0}
                }
            }
            if(!$Firmware){throw 'Original Full ZIP not found; specify it with -Firmware.'}
            $Firmware=[IO.Path]::GetFullPath($Firmware)
        }else{
            $Firmware=Join-Path $firmwareDir $firmwareFile
        }
        $Config=Join-Path $ImageDirectory $manifest.configurationFile
        $SourceProfile=$manifest.sourceProfile
        $configured=Get-NordicNativeConfigured $Firmware $Config $SourceProfile
        if($manifest.schemaVersion -eq 4 -and $configured.firmwareSha256 -cne $manifest.sourceFirmware.sha256){
            throw 'The Full ZIP does not match the original package recorded in initialization.json.'
        }
        $expectedHex=[Text.Encoding]::ASCII.GetBytes([InkTagNordicImage]::WriteHex($configured.image))
        if($manifest.mainFlashSha256 -cne [InkTagNordicImage]::Hash($configured.image) -or ![InkTagNordicImage]::Equal($expectedHex,[IO.File]::ReadAllBytes((Join-Path $ImageDirectory $hexFile)))){throw 'Initialization HEX differs from verified package/config'}
    } else {
        if(!$Firmware -and $interactive){$Firmware=Select-NordicInitializationFirmware}
        if(!$Firmware){if($interactive){Write-Output 'Cancelled';exit 0};throw 'Firmware is required'}
        $Firmware=[IO.Path]::GetFullPath($Firmware)
        $null=Read-NordicNativeFirmware $Firmware $SourceProfile
        if(!$Config){
            if(!$interactive){throw 'Config is required for unattended generation'}
            $Config=Select-NordicInitializationBoard
            if(!$Config){Write-Output 'Cancelled';exit 0}
        }
        $Firmware=[IO.Path]::GetFullPath($Firmware);$Config=[IO.Path]::GetFullPath($Config)
        $configured=Get-NordicNativeConfigured $Firmware $Config $SourceProfile
        $SourceProfile=$configured.profile
    }
    if($Action -eq 'generate') {
        if(!$Output){$Output=Join-Path $PWD.Path ([IO.Path]::GetFileNameWithoutExtension($Config))}
        $Output=[IO.Path]::GetFullPath($Output)
        if(Test-Path -LiteralPath $Output){throw 'Output must be a new directory; existing material is preserved'}
        if($DryRun){@{deviceAccess=$false;pythonRequired=$false;sourceProfile=$SourceProfile;bytes=524288;address=0;output=$Output}|ConvertTo-Json;exit 0}
        [void][IO.Directory]::CreateDirectory($Output)
        [IO.File]::WriteAllText((Join-Path $Output 'main-flash.hex'),[InkTagNordicImage]::WriteHex($configured.image),[Text.Encoding]::ASCII)
        $configName='board'+[IO.Path]::GetExtension($Config).ToLowerInvariant();[IO.File]::Copy($Config,(Join-Path $Output $configName))
        $hash=[InkTagNordicImage]::Hash($configured.image)
        $addresses=@{schemaVersion=1;buildTarget='nrf52832_priceetag';layout='N3V1';nativeFirmwareVersion=[InkTagNordicImage]::U32($configured.image,0x5f008);compatibilityEpoch=1;initializationMode='clean';deviceReadRequiredForGeneration=$false;pythonRequired=$false;ranges=@(@{space='internal-flash';file='main-flash.hex';address=0;bytes=524288;sha256=[InkTagNordicImage]::Hash([IO.File]::ReadAllBytes((Join-Path $Output 'main-flash.hex')))});skipRanges=@(@{space='FICR';address=0x10000000;bytes=4096},@{space='UICR';address=0x10001000;bytes=4096});externalFlash='not accessed';identity='Hardware FICR/SDK address at startup; no foreign unit identity or Pro';qr='Not precomputed; import through WebUI'}
        Write-NordicNativeJson (Join-Path $Output 'addresses.json') $addresses
        $files=@();foreach($name in @($configName,'main-flash.hex','addresses.json')){$p=Join-Path $Output $name;$files+=@{path=$name;bytes=(Get-Item -LiteralPath $p).Length;sha256=[InkTagNordicImage]::Hash([IO.File]::ReadAllBytes($p))}}
        $source=@{path=[IO.Path]::GetFileName($Firmware);sha256=$configured.firmwareSha256}
        Write-NordicNativeJson (Join-Path $Output 'initialization.json') @{schemaVersion=4;buildTarget='nrf52832_priceetag';layout='N3V1';initializationMode='clean';sourceProfile=$SourceProfile;configurationFile=$configName;mainFlashSha256=$hash;sourceFirmware=$source;files=$files}
        if($env:INKTAG_GENERATE_INTERACTIVE -eq '1' -and !$Json){
            Write-NordicInstruction ('HEX generated in: '+$Output) ('HEX 已生成至：'+$Output) Green
        }else{
            @{generated=$true;writtenToDevice=$false;output=$Output;mainFlashBytes=524288;mainFlashSha256=$hash;pythonRequired=$false}|ConvertTo-Json
        }
        exit 0
    }
    $mode=if($Action -eq 'flash-hex'){'clean'}else{'preserve'}
    $flashArguments=@{Firmware=$Firmware;Config=$Config;SourceProfile=$SourceProfile;NativeInitialization=$true;InitializationMode=$mode;JLinkSerial=$JLinkSerial;JLinkExe=$JLinkExe;FrequencyHz=$FrequencyHz;OperationTimeoutSeconds=$OperationTimeoutSeconds;Yes=$Yes;DryRun=$DryRun;Json=$Json;Verbose=([bool]$PSBoundParameters['Verbose'])}
    $flashArguments.RetryDetect=(!$NoWait);$flashArguments.NoWait=$NoWait
    $flashArguments.IntervalSeconds=$IntervalSeconds;$flashArguments.TimeoutSeconds=$TimeoutSeconds
    $flashArguments.Language=$Language
    if($Action -eq 'flash-hex'){$flashArguments.ExpectedInitializationSha256=$manifest.mainFlashSha256}
    & (Join-Path $PSScriptRoot 'flash.ps1') @flashArguments
    exit $global:LASTEXITCODE
} catch {
    if(!$Json -and !$DryRun){Write-Host ''}
    Write-NordicInstruction 'Flashing stopped. See the error below; no automatic retry.' '刷机已停止。具体错误如下，不会自动重试。' Red
    [Console]::Error.WriteLine($_.Exception.Message)
    exit 1
}
