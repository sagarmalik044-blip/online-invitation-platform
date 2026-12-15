Get-MpComputerStatus | Select-Object AMServiceEnabled,RealTimeProtectionEnabled,AntivirusEnabled,AntispywareEnabled,AMProductVersion,AntivirusSignatureVersion | Format-List
Get-MpPreference | Select-Object DisableRealtimeMonitoring,ExclusionPath | Format-List
