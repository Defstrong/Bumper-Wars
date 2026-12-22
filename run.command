#!/bin/sh
# Запускает игру и сервер комнат: через него телефоны становятся джойстиками.
cd "$(dirname "$0")" || exit 1
PATH="$PATH:$HOME/.dotnet:/usr/local/share/dotnet:/usr/local/bin:/opt/homebrew/bin"

open_when_ready() {
  # первая сборка образа занимает несколько минут
  (for _ in $(seq 600); do curl -s -o /dev/null http://localhost:8080/ && open "http://localhost:8080/" && break; sleep 1; done) &
}

if dotnet --list-sdks 2>/dev/null | grep -q '^8\.'; then
  echo "Игру видят все в этой сети Wi-Fi, пока открыто окно. Остановить: Ctrl+C"
  open_when_ready
  exec dotnet run --project server -c Release
fi

if command -v docker >/dev/null; then
  if ! docker info >/dev/null 2>&1; then
    echo "Docker установлен, но не запущен. Открой Docker Desktop и запусти этот файл снова."
    exit 1
  fi
  ip=$(ipconfig getifaddr "$(route -n get default 2>/dev/null | awk '/interface:/{print $2}')" 2>/dev/null || ipconfig getifaddr en0 || ipconfig getifaddr en1)
  [ -n "$ip" ] && export PUBLIC_URL="http://$ip:8080"
  echo "Игру видят все в этой сети Wi-Fi, пока открыто окно. Остановить: Ctrl+C"
  open_when_ready
  exec docker compose up --build
fi

echo "Нет ни Docker, ни .NET SDK 8: игра запустится без телефонов-джойстиков."
open_when_ready
exec python3 -m http.server 8080 --bind 127.0.0.1
