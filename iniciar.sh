#!/usr/bin/env bash
# Inicia el servidor de desarrollo de PlasticSim 3D y abre la web en el navegador.
# Pensado para lanzarse con doble clic desde el archivo "Iniciar PlasticSim 3D.desktop".
set -u

cd "$(dirname "$(readlink -f "$0")")" || exit 1

PORT="${PORT:-5173}"
URL="http://localhost:${PORT}/"
LOG=".iniciar.log"

# Los lanzadores gráficos suelen arrancar con un PATH mínimo: añadimos las
# rutas habituales de Node.js (nvm, volta y rutas del sistema).
for dir in \
  "$HOME"/.local/share/nvm/v*/bin \
  "$HOME"/.nvm/versions/node/*/bin \
  "$HOME"/.volta/bin; do
  if [ -x "$dir/node" ]; then
    case ":$PATH:" in
      *":$dir:"*) ;;
      *) PATH="$dir:$PATH" ;;
    esac
  fi
done
export PATH

notify_error() {
  printf 'Error: %s\n' "$1" >&2
  if command -v notify-send >/dev/null 2>&1; then
    notify-send -u critical "PlasticSim 3D" "$1" >/dev/null 2>&1 || true
  fi
  if command -v zenity >/dev/null 2>&1; then
    zenity --error --title="PlasticSim 3D" --text="$1" >/dev/null 2>&1 || true
  fi
  exit 1
}

is_server_up() {
  command -v curl >/dev/null 2>&1 || return 1
  curl -fsS --max-time 2 "$URL" 2>/dev/null | grep -qi "PlasticSim"
}

open_browser() {
  if command -v xdg-open >/dev/null 2>&1; then
    xdg-open "$URL" >/dev/null 2>&1 &
  elif command -v gio >/dev/null 2>&1; then
    gio open "$URL" >/dev/null 2>&1 &
  elif command -v sensible-browser >/dev/null 2>&1; then
    sensible-browser "$URL" >/dev/null 2>&1 &
  else
    printf 'Abre esta dirección en tu navegador: %s\n' "$URL"
  fi
}

if ! command -v node >/dev/null 2>&1; then
  notify_error "No se encontró Node.js. Instala Node.js 20 o superior y vuelve a intentarlo."
fi

if [ ! -f "node_modules/vite/bin/vite.js" ]; then
  printf 'Instalando dependencias por primera vez...\n'
  : > "$LOG"
  if command -v pnpm >/dev/null 2>&1; then
    pnpm install >>"$LOG" 2>&1 || notify_error "No se pudieron instalar las dependencias. Revisa $LOG."
  elif command -v npx >/dev/null 2>&1; then
    npx --yes pnpm@11.28.5 install >>"$LOG" 2>&1 || notify_error "No se pudieron instalar las dependencias. Revisa $LOG."
  elif command -v npm >/dev/null 2>&1; then
    npm install >>"$LOG" 2>&1 || notify_error "No se pudieron instalar las dependencias. Revisa $LOG."
  else
    notify_error "No se encontró pnpm, npx ni npm para instalar las dependencias."
  fi
fi

if ! is_server_up; then
  : > "$LOG"
  printf '[inicio] %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" >> "$LOG"
  if command -v setsid >/dev/null 2>&1; then
    nohup setsid node "node_modules/vite/bin/vite.js" --host --port "$PORT" --strictPort >>"$LOG" 2>&1 < /dev/null &
  else
    nohup node "node_modules/vite/bin/vite.js" --host --port "$PORT" --strictPort >>"$LOG" 2>&1 < /dev/null &
  fi

  for _ in $(seq 1 60); do
    if is_server_up; then break; fi
    sleep 0.5
  done

  if ! is_server_up; then
    notify_error "El servidor no respondió en $URL. Revisa el archivo $LOG."
  fi
fi

open_browser
