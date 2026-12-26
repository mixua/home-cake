#!/bin/bash
# Димовий тест сайту: збирає образ, запускає контейнер і перевіряє відповіді
set -euo pipefail
cd "$(dirname "$0")"
PORT=${PORT:-18080} IMG=toy-samyi-tort:test NAME=toy-samyi-tort-test-$$
base=http://127.0.0.1:$PORT
fail() { echo "ПОМИЛКА: $*" >&2; exit 1; }

for f in order.js gallery.js story.js; do node --check "$f" || fail "синтаксис $f"; done

meta=$(LC_ALL=C grep -rlaE 'Exif|EXIF' img || true) # там буває GPS
[ -z "$meta" ] || fail "приберіть метадані EXIF: $meta"

docker build -q -t "$IMG" . >/dev/null || fail "образ не зібрався"
trap 'docker rm -f "$NAME" >/dev/null 2>&1 || true' EXIT
# ті самі обмеження, що в deploy-rock.sh, лише мережа з портом на localhost
docker run -d --name "$NAME" -p "127.0.0.1:$PORT:8080" --read-only \
  --tmpfs /tmp:rw,noexec,nosuid,size=16m,uid=65532,gid=65532,mode=0700 \
  --cap-drop=ALL --security-opt no-new-privileges --memory 128m --pids-limit 32 "$IMG" >/dev/null || fail "контейнер не запустився"

i=0
until curl -fs -o /dev/null "$base/"; do
  i=$((i + 1)); [ "$i" -lt 50 ] || { docker logs "$NAME" >&2 || true; fail "сайт не відповів на $base"; }
  sleep 0.2
done

expect() { # код шлях
  local got
  got=$(curl -s -o /dev/null -w '%{http_code}' "$base$2") || true
  [ "$got" = "$1" ] || fail "$2: код $got замість $1"
}

refs=$(grep -oE '(src|href)="[^"]+"' index.html | cut -d'"' -f2 | grep -vE '^(#|[a-z]+:)' | sort -u)
for p in $refs robots.txt sitemap.xml img/og.jpg; do expect 200 "/$p"; done
expect 200 /
page=$(curl -s "$base/")
for f in style.css story.js order.js gallery.js; do
  v=$(grep -oE "\"$f\?v=[0-9a-f]{8}\"" <<<"$page" | tr -d '"') || fail "$f без версії на сторінці"
  expect 200 "/$v"
done

ids=$(grep -oE "^ +\[[0-9]+, '" gallery.js | grep -oE '[0-9]+')
[ -n "$ids" ] || fail "у gallery.js не знайдено фото"
for n in $ids; do
  for p in "img/roboty/r$n.webp" "img/roboty/r$n-s.webp"; do
    [ -f "$p" ] || fail "немає файла $p"
    expect 200 "/$p"
  done
done

for p in /.env /.git/config /nginx.conf /Dockerfile /README.md /nope; do expect 404 "$p"; done

headers() { curl -s -D - -o /dev/null "$base$1" | tr -d '\r'; }
for p in / /nope; do
  h=$(headers "$p")
  for name in Content-Security-Policy X-Content-Type-Options Referrer-Policy Permissions-Policy Cross-Origin-Opener-Policy; do
    grep -qi "^$name: " <<<"$h" || fail "$p: немає заголовка $name"
  done
  grep -qi "^Content-Security-Policy: .*'nonce-[0-9a-f]" <<<"$h" || fail "$p: у CSP немає nonce"
  if grep -qiE '^Server: .*[0-9]' <<<"$h"; then fail "$p: Server показує версію"; fi
  again=$(headers "$p")
  [ "$(grep -i '^Content-Security-Policy:' <<<"$h")" != "$(grep -i '^Content-Security-Policy:' <<<"$again")" ] || fail "$p: nonce не змінюється"
done

echo "OK: усі перевірки пройдено"
