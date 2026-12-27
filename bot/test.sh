#!/bin/bash
# Перевірка бота: тести коду, образ і запуск контейнера з бойовими обмеженнями
set -euo pipefail
cd "$(dirname "$0")"
PORT=${PORT:-18081} IMG=toy-samyi-tort-bot:test NAME=toy-samyi-tort-bot-test-$$ dir=$(mktemp -d)
fail() { echo "ПОМИЛКА: $*" >&2; exit 1; }
trap 'docker rm -f "$NAME" >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT

[ -z "$(gofmt -l .)" ] || fail "запустіть gofmt -w ."
go vet ./...
go test -race ./...

docker build -q -f Dockerfile -t "$IMG" .. >/dev/null || fail "образ не зібрався"
hard=(--read-only --cap-drop=ALL --security-opt no-new-privileges --memory 64m --pids-limit 64)
if docker run --rm "${hard[@]}" "$IMG" >/dev/null 2>&1; then fail "запустився без налаштувань"; fi

# вигадані значення, з ними сервіс нічого не надішле
echo "1:$(printf 'A%.0s' {1..35})" >"$dir/telegram"
echo test >"$dir/turnstile"
chmod 755 "$dir"; chmod 644 "$dir"/*
docker run -d --name "$NAME" -p "127.0.0.1:$PORT:8080" "${hard[@]}" -v "$dir:/run/secrets:ro" \
  -e SITE_ORIGIN=https://cake.example -e TELEGRAM_CHAT_ID=-1 \
  -e TELEGRAM_TOKEN_FILE=/run/secrets/telegram -e TURNSTILE_SECRET_FILE=/run/secrets/turnstile "$IMG" >/dev/null
base=http://127.0.0.1:$PORT i=0
until curl -fs -o /dev/null "$base/health"; do
  i=$((i + 1)); [ "$i" -lt 50 ] || { docker logs "$NAME" >&2; fail "сервіс не відповів"; }
  sleep 0.2
done
expect() { # код, далі параметри curl
  local want=$1 got; shift
  got=$(curl -s -o /dev/null -w '%{http_code}' "$@") || true
  [ "$got" = "$want" ] || fail "$*: код $got замість $want"
}
expect 404 "$base/"
expect 405 "$base/order"
expect 403 -X POST "$base/order"
expect 400 -H 'Origin: https://cake.example' -H 'Content-Type: application/json' -d '{' "$base/order"
expect 422 -H 'Origin: https://cake.example' -H 'Content-Type: application/json' -d '{}' "$base/order"
[ "$(docker inspect -f '{{.Config.User}}' "$IMG")" = 65532:65532 ] || fail "контейнер не від nonroot"
docker stop -t 10 "$NAME" >/dev/null
[ "$(docker inspect -f '{{.State.ExitCode}}' "$NAME")" = 0 ] || fail "сервіс не завершився коректно"
echo "OK: бот пройшов усі перевірки"
