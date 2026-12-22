#!/bin/sh
# Игра на телефоне в той же сети Wi-Fi. Отдаются только файлы игры, без .git и остальной папки.
cd "$(dirname "$0")" || exit 1
ip=$(ipconfig getifaddr en0 || ipconfig getifaddr en1) || { echo "Нет подключения к Wi-Fi"; exit 1; }
dir=$(mktemp -d) || exit 1
trap 'rm -rf "$dir"' EXIT
trap 'exit 0' INT TERM
cp -R index.html css js "$dir"
echo "Открой на телефоне: http://$ip:8081"
echo "Игру видят все в этой сети, пока открыто окно. Остановить: Ctrl+C"
python3 -m http.server 8081 --bind "$ip" --directory "$dir"
