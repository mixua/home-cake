#!/bin/bash
# Димовий тест сайту: збирає образ, запускає контейнер і перевіряє відповіді
set -euo pipefail
cd "$(dirname "$0")"
PORT=${PORT:-18080} IMG=toy-samyi-tort:test NAME=toy-samyi-tort-test-$$
base=http://127.0.0.1:$PORT
fail() { echo "ПОМИЛКА: $*" >&2; exit 1; }

for f in catalog.js order.js gallery.js story.js; do node --check "$f" || fail "синтаксис $f"; done

# ціни й начинки в HTML написано вручну, тому звіряємо їх з catalog.js
node <<'JS' || fail "ціни або начинки не збігаються з catalog.js"
const fs = require('fs'), assert = require('assert'), read = f => fs.readFileSync(f, 'utf8');
const raw = read('catalog.js'), { pieces: PIECES, cakes: CAKES } = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)); // бот читає так само
const cake = id => CAKES.find(c => c.id === id), num = s => s.match(/\d+/g).map(Number);
const menu = JSON.parse(read('index.html').match(/ld\+json">\n(.*)\n/)[1]).hasMenu.hasMenuSection.flatMap(s => s.hasMenuItem);
const got = menu.map(({ name, offers: o }) => [name, o.lowPrice ? [o.lowPrice, o.highPrice] : [o.price ?? o.priceSpecification.price]]);
const want = [...CAKES.flatMap(c => c.sizes ? c.sizes.map(z => [`${c.name} ${z.name}`, num(z.price)]) : c.kg ? [[c.name, [c.kg]]] : []), ...PIECES.map(p => [p.name, [p.price]])];
assert.deepStrictEqual(got, want);
const kg = id => `${cake(id).kg} грн за кг`, both = [kg('biscuit'), kg('classic'), ...cake('biscuit').fills, ...cake('classic').fills];
const pages = {
  'bento-torty': [cake('bento').price, ...cake('bento').sizes.flatMap(z => [z.size, z.price]), ...cake('bento').fills],
  'musovi-torty': [kg('mousse'), ...[0.8, 1, 1.4, 2].map(n => `${n * cake('mousse').kg} грн`), ...cake('mousse').fills],
  'vesilni-torty': [...both, ...[3, 5].map(n => `${n * cake('biscuit').kg} грн`)],
  'dytiachi-torty': both
};
const flat = s => s.replace(/&nbsp;/g, ' ').replace(/(\d) (?=\d{3}\b)/g, '$1');
for (const [f, a] of Object.entries(pages)) { const t = flat(read(`${f}.html`).split('<main>')[1]); for (const x of a) assert(t.includes(x), `${f}.html: немає «${x}»`); }
// десерти в тексті: кожна ціна за штуку має бути в списку
const ok = new Set([...PIECES.map(p => p.price), ...CAKES.flatMap(c => c.kg ? [c.kg, ...[0.8, 1, 1.4, 2, 3, 5].map(n => n * c.kg)] : c.sizes ? c.sizes.flatMap(z => num(z.price)) : [])]);
for (const f of Object.keys(pages)) for (const m of flat(read(`${f}.html`)).matchAll(/(\d+) грн/g)) assert(ok.has(+m[1]), `${f}.html: зайва ціна ${m[0]}`);
JS

# справжні замовлення йдуть лише з бойового домену
grep -qxF "const LIVE = location.hostname === 'cake.mixua.net';" order.js || fail "у order.js змінено умову LIVE"

# адреса бота має бути дозволена в CSP, інакше браузер мовчки заблокує копію замовлення
bot=$(sed -nE "s/^const BOT_ENDPOINT = '([^']*)'.*/\1/p" order.js)
if [ -n "$bot" ]; then
  [[ "$bot" =~ ^(https://[^/]+)?/order$ ]] || fail "BOT_ENDPOINT має бути /order або https://…/order"
  allowed() { grep -qE "Content-Security-Policy \"([^\"]*; )?$1 [^;\"]*$2[ ;\"]" nginx.conf || fail "у CSP, $1 немає $2"; }
  allowed connect-src "${BASH_REMATCH[1]:-'self'}"
  allowed script-src https://challenges.cloudflare.com
  allowed frame-src https://challenges.cloudflare.com
  grep -qE "^const TURNSTILE_KEY = '[^']+'" order.js || fail "немає TURNSTILE_KEY"
fi

meta=$(LC_ALL=C grep -rlaE 'Exif|EXIF' img || true) # там буває GPS
[ -z "$meta" ] || fail "приберіть метадані EXIF: $meta"

# параметри форми лише після #: адреси з ?pick Google сканує як копії головної
if grep -nE 'href="[^"#]*\?' *.html; then fail "посилання з ? створює для Google копію сторінки"; fi
hrefs=$(grep -ohE 'href="\./#pick=[^"]*"' *.html | sort -u)
for id in $(grep -oE 'pick=[a-z]+' <<<"$hrefs" | cut -d= -f2 | sort -u); do grep -qE "\"id\": *\"$id\"" catalog.js || fail "у catalog.js немає $id"; done
for n in $(grep -oE 'sample=[0-9]+' <<<"$hrefs" | cut -d= -f2); do grep -qE "^ +\[$n, '" gallery.js || fail "у gallery.js немає фото $n"; done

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

refs=$(grep -ohE '(src|href)="[^"]+"' *.html | cut -d'"' -f2 | grep -vE '^(#|[a-z]+:)' | sed 's/#.*//; s/&amp;/\&/g; s#^\./##' | sort -u)
for p in $refs robots.txt sitemap.xml img/og.jpg; do expect 200 "/$p"; done
for p in $(grep -oE 'cake\.mixua\.net/[^<]*' sitemap.xml | sed 's#^[^/]*/##'); do
  expect 200 "/$p"
  grep -qF "<link rel=\"canonical\" href=\"https://cake.mixua.net/$p\">" "$p" || fail "$p: canonical не збігається із sitemap.xml"
  html=$(curl -s "$base/$p") # не через конвеєр: grep -q закриває його раніше, і curl повертає помилку
  grep -qE '"style\.css\?v=[0-9a-f]{8}"' <<<"$html" || fail "$p: style.css без версії"
done
expect 200 /
page=$(curl -s "$base/")
for f in style.css story.js catalog.js order.js gallery.js; do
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
