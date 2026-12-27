param([string]$ScriptPath, [string]$AudioPath, [string]$VoiceName, [int]$Rate = 0, [switch]$ListVoices)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$speaker = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
    if ($ListVoices) {
        $speaker.GetInstalledVoices() | Where-Object Enabled | ForEach-Object {
            '{0} [{1}]' -f $_.VoiceInfo.Name, $_.VoiceInfo.Culture
        }
        return
    }
    if (-not $ScriptPath -or -not $AudioPath -or -not $VoiceName) {
        throw 'Informe ScriptPath, AudioPath e VoiceName. Use -ListVoices para consultar as vozes locais.'
    }
    if ($Rate -lt -10 -or $Rate -gt 10) { throw 'Rate deve estar entre -10 e 10.' }
    $transcript = [IO.File]::ReadAllText((Resolve-Path -LiteralPath $ScriptPath).Path).Trim()
    if (-not $transcript) { throw 'Roteiro vazio.' }
    $target = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($AudioPath)
    if ([IO.Path]::GetExtension($target) -ne '.wav') { throw 'A saida deve terminar em .wav.' }
    $speaker.SelectVoice($VoiceName)
    $speaker.Rate = $Rate
    if ([IO.File]::Exists($target)) { throw 'A saida ja existe.' }
    $temporary = Join-Path ([IO.Path]::GetDirectoryName($target)) ('.rota-voice-' + [guid]::NewGuid().ToString('N') + '.wav')
    try {
        $format = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(
            24000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen,
            [System.Speech.AudioFormat.AudioChannel]::Mono
        )
        $speaker.SetOutputToWaveFile($temporary, $format)
        $speaker.Speak($transcript)
        $speaker.SetOutputToNull()
        [IO.File]::Move($temporary, $target)
    } finally {
        $speaker.SetOutputToNull()
        if ([IO.File]::Exists($temporary)) { [IO.File]::Delete($temporary) }
    }
} finally {
    $speaker.Dispose()
}
