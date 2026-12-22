#!/bin/sh
# Локальный запуск: игра состоит из ES-модулей, браузер не открывает их с диска напрямую.
cd "$(dirname "$0")" || exit 1
(sleep 1 && open "http://localhost:8080/") &
exec python3 -m http.server 8080 --bind 127.0.0.1
