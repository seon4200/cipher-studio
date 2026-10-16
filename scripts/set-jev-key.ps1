param([switch]$SelfTest)
$ErrorActionPreference = 'Stop'
$checkout = Split-Path -Parent $PSScriptRoot
$compiled = Join-Path $env:TEMP ('cipher-jev-cli-' + [Guid]::NewGuid().ToString('N') + '.cjs')
$secret = $null
$pointer = [IntPtr]::Zero
$plain = $null
$payload = $null
$pipe = $null
$child = $null
$bytes = $null
try {
  Push-Location -LiteralPath $checkout
  try {
    & node -e "require('esbuild').buildSync({entryPoints:['scripts/jev-key-cli.ts'],bundle:true,platform:'node',format:'cjs',external:['electron'],outfile:process.argv[1]})" $compiled
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo compilar el guardado seguro.' }
  } finally { Pop-Location }
  if ($SelfTest) {
    $secret = ConvertTo-SecureString ([Guid]::NewGuid().ToString('N')) -AsPlainText -Force
  } else {
    $secret = Read-Host 'Clave de Jev (entrada oculta; no se enviara a ningun proveedor)' -AsSecureString
  }
  $pipeName = 'cipher-jev-' + [Guid]::NewGuid().ToString('N')
  $security = New-Object System.IO.Pipes.PipeSecurity
  $security.SetAccessRuleProtection($true, $false)
  $sid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User
  $rule = New-Object System.IO.Pipes.PipeAccessRule($sid, [System.IO.Pipes.PipeAccessRights]::FullControl, [System.Security.AccessControl.AccessControlType]::Allow)
  $security.AddAccessRule($rule)
  $pipe = New-Object System.IO.Pipes.NamedPipeServerStream($pipeName, [System.IO.Pipes.PipeDirection]::InOut, 1, [System.IO.Pipes.PipeTransmissionMode]::Byte, [System.IO.Pipes.PipeOptions]::Asynchronous, 4096, 4096, $security)
  $connection = $pipe.WaitForConnectionAsync()
  $start = New-Object System.Diagnostics.ProcessStartInfo
  $start.FileName = Join-Path $checkout 'node_modules\electron\dist\electron.exe'
  $start.Arguments = '"' + $compiled + '" --pipe=' + $pipeName
  if ($SelfTest) { $start.Arguments += ' --self-test' }
  $start.UseShellExecute = $false
  $start.CreateNoWindow = $true
  $start.RedirectStandardOutput = $true
  $start.RedirectStandardError = $true
  $child = New-Object System.Diagnostics.Process
  $child.StartInfo = $start
  [void]$child.Start()
  $outputTask = $child.StandardOutput.ReadToEndAsync()
  $errorTask = $child.StandardError.ReadToEndAsync()
  if (-not $connection.Wait(30000)) { throw 'El canal seguro no se conecto en 30 segundos.' }
  $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
  $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
  $payload = @{ key = $plain } | ConvertTo-Json -Compress
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($payload)
  $pipe.Write($bytes, 0, $bytes.Length)
  $pipe.Flush()
  $pipe.WaitForPipeDrain()
  $pipe.Dispose()
  $pipe = $null
  [Array]::Clear($bytes, 0, $bytes.Length)
  $plain = $null
  $payload = $null
  if (-not $child.WaitForExit(30000)) { throw 'El guardado seguro excedio 30 segundos.' }
  if ($child.ExitCode -ne 0) {
    $diagnostic = [regex]::Match($errorTask.Result, 'CIPHER_JEV_ERROR_[A-Z_]+').Value
    if (-not $diagnostic) { $diagnostic = 'CIPHER_JEV_PROCESS_FAILED' }
    throw ('No se pudo guardar la clave. Diagnostico seguro: ' + $diagnostic)
  }
  if ($SelfTest) { Write-Host 'Autoprueba cifrada completa: OK. Almacen real sin cambios.' }
  else { Write-Host 'Clave Jev guardada cifrada y verificada para el usuario actual de Windows.' }
} finally {
  if ($pipe) { $pipe.Dispose() }
  if ($child) { if (-not $child.HasExited) { $child.Kill() }; $child.Dispose() }
  if ($bytes) { [Array]::Clear($bytes, 0, $bytes.Length) }
  if ($pointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
  if ($secret) { $secret.Dispose() }
  $plain = $null
  $payload = $null
  Remove-Item -LiteralPath $compiled -Force -ErrorAction SilentlyContinue
}
