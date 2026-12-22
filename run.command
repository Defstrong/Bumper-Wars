#!/bin/sh
# Запускает игру и сервер комнат: через него телефоны становятся джойстиками.
cd "$(dirname "$0")" || exit 1
PATH="$PATH:$HOME/.dotnet:/usr/local/share/dotnet"
(for _ in $(seq 60); do curl -s -o /dev/null http://localhost:8080/ && open "http://localhost:8080/" && break; sleep 1; done) &
if command -v dotnet >/dev/null; then
  echo "Игру видят все в этой сети Wi-Fi, пока открыто окно. Остановить: Ctrl+C"
  exec dotnet run --project server -c Release
fi
echo "Нет .NET SDK: игра запустится без телефонов-джойстиков."
exec python3 -m http.server 8080 --bind 127.0.0.1
