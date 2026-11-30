$ErrorActionPreference = 'Stop'
$root = [System.IO.Path]::GetFullPath($PSScriptRoot)
$rootPrefix = $root.TrimEnd([System.IO.Path]::DirectorySeparatorChar) + [System.IO.Path]::DirectorySeparatorChar
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add('http://localhost:5500/')

try {
  $listener.Start()
} catch {
  Write-Error "Could not start the KPR token server on port 5500: $($_.Exception.Message)"
  exit 1
}

$mimeTypes = @{
  '.css' = 'text/css; charset=utf-8'
  '.html' = 'text/html; charset=utf-8'
  '.js' = 'application/javascript; charset=utf-8'
  '.jpg' = 'image/jpeg'
  '.jpeg' = 'image/jpeg'
  '.png' = 'image/png'
  '.svg' = 'image/svg+xml'
  '.txt' = 'text/plain; charset=utf-8'
}

$url = 'http://localhost:5500/'
Write-Host "Serving $root at $url"
Start-Process $url

try {
  while ($listener.IsListening) {
    $context = $listener.GetContext()
    $response = $context.Response

    try {
      $requestPath = [Uri]::UnescapeDataString($context.Request.Url.AbsolutePath.TrimStart('/'))
      if ([string]::IsNullOrWhiteSpace($requestPath)) {
        $requestPath = 'index.html'
      }

      $filePath = [System.IO.Path]::GetFullPath([System.IO.Path]::Combine($root, $requestPath))
      if (-not $filePath.StartsWith($rootPrefix, [System.StringComparison]::OrdinalIgnoreCase) -and $filePath -ne (Join-Path $root 'index.html')) {
        $response.StatusCode = 403
        $response.Close()
        continue
      }
      if (Test-Path -LiteralPath $filePath -PathType Container) {
        $filePath = Join-Path $filePath 'index.html'
      }
      if (-not (Test-Path -LiteralPath $filePath -PathType Leaf)) {
        $response.StatusCode = 404
        $response.Close()
        continue
      }

      $extension = [System.IO.Path]::GetExtension($filePath).ToLowerInvariant()
      if ($mimeTypes.ContainsKey($extension)) {
        $response.ContentType = $mimeTypes[$extension]
      } else {
        $response.ContentType = 'application/octet-stream'
      }
      $response.Headers['Access-Control-Allow-Origin'] = '*'
      $response.Headers['Cache-Control'] = 'no-cache'
      $bytes = [System.IO.File]::ReadAllBytes($filePath)
      $response.ContentLength64 = $bytes.Length
      if ($context.Request.HttpMethod -ne 'HEAD') {
        $response.OutputStream.Write($bytes, 0, $bytes.Length)
      }
      $response.Close()
    } catch {
      Write-Warning "Request failed: $($_.Exception.Message)"
      if ($response -and $response.OutputStream.CanWrite) {
        $response.StatusCode = 500
        $response.Close()
      }
    }
  }
} finally {
  $listener.Stop()
  $listener.Close()
}
