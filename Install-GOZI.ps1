param([ValidatePattern('^([01]\d|2[0-3]):[0-5]\d$')][string]$AtWIB='17:15')
$ErrorActionPreference='Stop'
$python = Join-Path $env:LOCALAPPDATA 'GOZI\env\Scripts\python.exe'
$store = Join-Path $env:LOCALAPPDATA 'GOZI\IDX'
if (!(Test-Path $python) -or !(Test-Path "$store\current.txt")) {throw "Start GOZI.cmd first"}
$action = New-ScheduledTaskAction -Execute $python -WorkingDirectory $PSScriptRoot -Argument ('-m backend.gozi.update "'+$store+'"')
$trigger = New-ScheduledTaskTrigger -Daily -At $AtWIB
$trigger.StartBoundary = [DateTimeOffset]::UtcNow.ToOffset([TimeSpan]::FromHours(7)).ToString("yyyy-MM-dd")+'T'+$AtWIB+':00+07:00'
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 4)
$owner = New-ScheduledTaskPrincipal -UserId ([Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName 'GOZI Personal EOD' -Action $action -Trigger $trigger -Principal $owner -Settings $settings
