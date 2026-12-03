param([switch]$RequestAccess, [switch]$Probe)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)

try {
    Add-Type -AssemblyName System.Runtime.WindowsRuntime
    $listenerType = [Windows.UI.Notifications.Management.UserNotificationListener, Windows.UI.Notifications.Management, ContentType=WindowsRuntime]
    $null = [Windows.UI.Notifications.UserNotification, Windows.UI.Notifications, ContentType=WindowsRuntime]
    $null = [Windows.UI.Notifications.NotificationKinds, Windows.UI.Notifications, ContentType=WindowsRuntime]
    $null = [Windows.UI.Notifications.Management.UserNotificationListenerAccessStatus, Windows.UI.Notifications.Management, ContentType=WindowsRuntime]

    function Await-Operation($Operation, [Type]$ResultType) {
        $asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
            $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetGenericArguments().Count -eq 1 -and
            $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
        } | Select-Object -First 1
        $task = $asTask.MakeGenericMethod($ResultType).Invoke($null, @($Operation))
        if (-not $task.Wait(15000)) { throw 'Windows notification access timed out.' }
        $task.Result
    }

    $listener = $listenerType::Current
    $access = $listener.GetAccessStatus().ToString()
    if ($RequestAccess -and $access -eq 'Unspecified') {
        $access = (Await-Operation $listener.RequestAccessAsync() ([Windows.UI.Notifications.Management.UserNotificationListenerAccessStatus])).ToString()
    }
    if ($access -ne 'Allowed') {
        @{ status = $access.ToLowerInvariant(); notifications = @() } | ConvertTo-Json -Compress
        exit
    }
    $items = @(Await-Operation ($listener.GetNotificationsAsync([Windows.UI.Notifications.NotificationKinds]::Toast)) ([System.Collections.Generic.IReadOnlyList[Windows.UI.Notifications.UserNotification]]))
    if ($Probe -or $RequestAccess) {
        @{ status = 'allowed'; count = $items.Count } | ConvertTo-Json -Compress
        exit
    }
    $notifications = @($items | Sort-Object CreationTime -Descending | Select-Object -First 5 | ForEach-Object {
        $binding = $_.Notification.Visual.GetBinding('ToastGeneric')
        if ($null -ne $binding) {
            $text = @($binding.GetTextElements() | ForEach-Object { $_.Text }) -join '. '
            if ($text) { @{ app = $_.AppInfo.DisplayInfo.DisplayName; text = $text.Substring(0, [Math]::Min(600, $text.Length)) } }
        }
    })
    @{ status = 'allowed'; count = $items.Count; notifications = $notifications } | ConvertTo-Json -Depth 4 -Compress
} catch {
    # Never include notification bodies or arbitrary exception text in diagnostics.
    @{ status = 'unavailable'; notifications = @() } | ConvertTo-Json -Compress
}
