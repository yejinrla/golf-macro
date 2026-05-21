$ErrorActionPreference = "Stop"

$RootDir = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$NpmPath = (Get-Command npm).Source
$TaskName = "Homenocktown Golf Seat Maintenance"

$Action = New-ScheduledTaskAction -Execute $NpmPath -Argument "run run" -WorkingDirectory $RootDir
$Trigger = New-ScheduledTaskTrigger -Daily -At 8:30AM
$Settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries

Register-ScheduledTask -TaskName $TaskName -Action $Action -Trigger $Trigger -Settings $Settings -Force | Out-Null

Write-Host "등록 완료: $TaskName"
Write-Host "매일 08:30에 자동 실행됩니다."
Write-Host "즉시 시험 실행: Start-ScheduledTask -TaskName '$TaskName'"
