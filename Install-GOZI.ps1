param([ValidatePattern('^([01]\d|2[0-3]):[0-5]\d$')][string]$AtWIB='18:47')
$ErrorActionPreference='Stop'
$python = Join-Path $env:LOCALAPPDATA 'GOZI\env\Scripts\python.exe'
$store = Join-Path $env:LOCALAPPDATA 'GOZI\IDX'
if (!(Test-Path $python) -or !(Test-Path "$store\current.txt")) {throw "Start GOZI.cmd first"}
$action = New-ScheduledTaskAction -Execute $python -WorkingDirectory $PSScriptRoot -Argument ('-m backend.gozi.update "'+$store+'"')
$triggers = foreach ($hour in (@($AtWIB,'23:19') | Select-Object -Unique)) {
$trigger = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday,Tuesday,Wednesday,Thursday,Friday -At $hour
$trigger.StartBoundary = [DateTimeOffset]::UtcNow.ToOffset([TimeSpan]::FromHours(7)).ToString("yyyy-MM-dd")+'T'+$hour+':00+07:00'
$trigger
}
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 4)
$owner = New-ScheduledTaskPrincipal -UserId ([Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName 'GOZI Personal EOD' -Action $action -Trigger $triggers -Principal $owner -Settings $settings

if (Test-Path "$store\news-config.json") {
    $news = New-ScheduledTaskAction -Execute $python -WorkingDirectory $PSScriptRoot -Argument ('-m backend.gozi.news "'+$store+'"')
    $hourly = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Hours 1)
    Register-ScheduledTask -TaskName 'GOZI Personal News' -Action $news -Trigger $hourly -Principal $owner -Settings $settings
}
