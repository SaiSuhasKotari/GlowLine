# Glowline now-playing helper
# Reads Windows' "now playing" sessions (the same ones shown in the volume popup) and
# prints one JSON object per line. Accepts commands on stdin: toggle, play, pause, next, prev.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)

Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties, Windows.Media.Control, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]

$asTaskOp = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
} | Select-Object -First 1

function Await($op, [Type]$type) {
  $task = $asTaskOp.MakeGenericMethod($type).Invoke($null, @($op))
  if (-not $task.Wait(3000)) { return $null }
  return $task.Result
}

function Emit($obj) {
  $json = $obj | ConvertTo-Json -Compress -Depth 4
  [Console]::Out.WriteLine($json)
  [Console]::Out.Flush()
}

$mgrType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]
$propType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties]
$streamType = [Windows.Storage.Streams.IRandomAccessStreamWithContentType]

try {
  $mgr = Await ($mgrType::RequestAsync()) $mgrType
} catch {
  Emit @{ type = 'error'; message = "Could not open Windows media sessions: $($_.Exception.Message)" }
  exit 1
}
if ($null -eq $mgr) { Emit @{ type = 'error'; message = 'Windows media sessions did not respond.' }; exit 1 }
Emit @{ type = 'ready' }

function Pick-Session {
  $current = $mgr.GetCurrentSession()
  try {
    foreach ($s in $mgr.GetSessions()) {
      if ((Test-Wanted $s) -and $s.GetPlaybackInfo().PlaybackStatus.ToString() -eq 'Playing') { return $s }
    }
  } catch {}
  if ($current -and (Test-Wanted $current)) { return $current }
  try { foreach ($s in $mgr.GetSessions()) { if (Test-Wanted $s) { return $s } } } catch {}
  return $null
}

function Send-MediaCommand($cmd, $session) {
  if ($null -eq $session) { return }
  try {
    switch ($cmd) {
      'toggle' { $null = Await ($session.TryTogglePlayPauseAsync()) ([bool]) }
      'play'   { $null = Await ($session.TryPlayAsync()) ([bool]) }
      'pause'  { $null = Await ($session.TryPauseAsync()) ([bool]) }
      'next'   { $null = Await ($session.TrySkipNextAsync()) ([bool]) }
      'prev'   { $null = Await ($session.TrySkipPreviousAsync()) ([bool]) }
    }
  } catch { Emit @{ type = 'error'; message = "Command '$cmd' failed: $($_.Exception.Message)" } }
}

# Only sessions whose app id matches this regex are used (set by Glowline from the Behaviour settings)
$script:filter = $null
function Test-Wanted($s) {
  if ($null -eq $script:filter) { return $true }
  return ([string]$s.SourceAppUserModelId) -match $script:filter
}

$stdin = New-Object System.IO.StreamReader([Console]::OpenStandardInput())
$pending = $stdin.ReadLineAsync()
$lastKey = ''
$lastJson = ''
$lastSent = [DateTime]::MinValue
$props = $null
$tick = 0
$session = $null
$artTry = 3
$lastApp = ''
$artAt = [DateTime]::UtcNow

while ($true) {
  if ($pending.IsCompleted) {
    $line = $pending.Result
    if ($null -eq $line) { break }   # Glowline closed: stop
    $cmd = $line.Trim()
    if ($cmd.StartsWith('filter')) {
      $f = $cmd.Substring(6).Trim()
      $script:filter = if ($f) { $f } else { $null }
      $lastJson = ''
    } else {
      Send-MediaCommand $cmd $session
    }
    $pending = $stdin.ReadLineAsync()
  }

  try {
    $session = Pick-Session
    if ($null -eq $session) {
      $state = @{ type = 'state'; none = $true }
    } else {
      $appId = [string]$session.SourceAppUserModelId
      if ($appId -ne $lastApp) { $props = $null; $lastApp = $appId }
      if (($tick % 2) -eq 0 -or $null -eq $props) {
        $p = Await ($session.TryGetMediaPropertiesAsync()) $propType
        if ($null -ne $p) { $props = $p }
      }
      $tl = $session.GetTimelineProperties()
      $pb = $session.GetPlaybackInfo()
      $title = if ($props) { [string]$props.Title } else { '' }
      $artist = if ($props) { [string]$props.Artist } else { '' }
      if (-not $artist -and $props) { $artist = [string]$props.AlbumArtist }
      $album = if ($props) { [string]$props.AlbumTitle } else { '' }
      $key = "$($session.SourceAppUserModelId)|$artist|$title"
      $dur = ($tl.EndTime - $tl.StartTime).TotalMilliseconds
      $state = @{
        type = 'state'; none = $false
        app = [string]$session.SourceAppUserModelId
        title = $title; artist = $artist; album = $album; key = $key
        status = $pb.PlaybackStatus.ToString()
        pos = [math]::Round($tl.Position.TotalMilliseconds)
        dur = [math]::Round($dur)
        updated = $tl.LastUpdatedTime.ToUnixTimeMilliseconds()
      }

      if ($key -ne $lastKey -and $title) { $lastKey = $key; $artTry = 0; $artAt = [DateTime]::UtcNow }
      # Some players attach the cover a moment after the track changes, so read it three times.
      if ($title -and $artTry -lt 3 -and [DateTime]::UtcNow -ge $artAt) {
        $artTry++; $artAt = [DateTime]::UtcNow.AddMilliseconds(1500 * $artTry)
        $art = @{ type = 'art'; key = $key; data = $null }
        try {
          if ($props -and $props.Thumbnail) {
            $ws = Await ($props.Thumbnail.OpenReadAsync()) $streamType
            if ($ws) {
              $net = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($ws)
              $ms = New-Object System.IO.MemoryStream
              $net.CopyTo($ms)
              $mime = if ($ws.ContentType) { $ws.ContentType } else { 'image/png' }
              $art.data = "data:$mime;base64," + [Convert]::ToBase64String($ms.ToArray())
              $ms.Dispose(); $net.Dispose()
            }
          }
        } catch {}
        Emit $art
      }
    }

    $json = $state | ConvertTo-Json -Compress
    $now = [DateTime]::UtcNow
    if ($json -ne $lastJson -or ($now - $lastSent).TotalMilliseconds -gt 1000) {
      [Console]::Out.WriteLine($json); [Console]::Out.Flush()
      $lastJson = $json; $lastSent = $now
    }
  } catch {
    $props = $null
    Emit @{ type = 'error'; message = $_.Exception.Message }
    Start-Sleep -Milliseconds 500
  }
  $tick++
  Start-Sleep -Milliseconds 250
}
