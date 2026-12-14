@echo off
setlocal
cd /d "%~dp0"
set "URL=http://localhost:5173/"

where node >nul 2>nul
if errorlevel 1 (
  echo No se encontro Node.js. Instala Node.js 20 o superior y vuelve a intentarlo.
  pause
  exit /b 1
)

if not exist "node_modules\.bin\vite.cmd" (
  echo Instalando dependencias por primera vez...
  where pnpm >nul 2>nul
  if errorlevel 1 (
    call npx --yes pnpm@11.28.5 install
  ) else (
    call pnpm install
  )
  if errorlevel 1 (
    echo No se pudieron instalar las dependencias.
    pause
    exit /b 1
  )
)

start "PlasticSim 3D" /min cmd /c "node node_modules\vite\bin\vite.js --host --port 5173 --strictPort"
powershell -NoProfile -ExecutionPolicy Bypass -Command "for ($i = 0; $i -lt 60; $i++) { try { Invoke-WebRequest -UseBasicParsing -Uri '%URL%' -TimeoutSec 1 | Out-Null; Start-Process '%URL%'; exit 0 } catch { Start-Sleep -Milliseconds 500 } }; exit 1"
if errorlevel 1 (
  echo No se pudo iniciar el servidor. Revisa que el puerto 5173 este libre.
  pause
  exit /b 1
)
exit /b 0
