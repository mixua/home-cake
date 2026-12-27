#!/bin/bash
# Питає токен бота й ключ Turnstile та кладе їх на домашній сервер. На екрані й на цьому комп’ютері вони не лишаються.
# Запускати самому в терміналі: ./bot/home/setup.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
if [ -f .env ]; then . ./.env; fi
HOST=${ROCK:-rock} ORIGIN=${SITE_ORIGIN:-https://cake.mixua.net}
fail() { echo "ПОМИЛКА: $*" >&2; exit 1; }
[ -t 0 ] || fail "запустіть у терміналі"
ssh "$HOST" 'sudo -n true' || fail "немає доступу до сервера $HOST"

read -rsp "Токен бота від @BotFather (на екрані не з’явиться): " token; echo
[[ "$token" =~ ^[0-9]+:[A-Za-z0-9_-]{30,}$ ]] || fail "це не схоже на токен"
api() { curl -sS --max-time 20 -K - <<<"url=https://api.telegram.org/bot$token/$1"; } # токен не потрапляє в список процесів

me=$(api getMe) || fail "немає зв’язку з Telegram"
grep -q '"ok":true' <<<"$me" || fail "Telegram не прийняв токен"
name=$(sed -E 's/.*"username":"([^"]+)".*/\1/' <<<"$me")
grep -q '"can_read_all_group_messages":false' <<<"$me" || fail "у @BotFather увімкніть privacy mode: /setprivacy, Enable"
echo "Бот: @$name"
read -rp "Додайте його в закриту групу, напишіть там /start@$name і натисніть тут Enter. "
ids=$(api getUpdates | grep -oE '"chat":\{"id":-[0-9]+' | grep -oE -- '-[0-9]+' | sort -u || true)
[ -n "$ids" ] || fail "групи не видно. Напишіть у ній /start@$name і запустіть скрипт ще раз"
[ "$(wc -l <<<"$ids")" -eq 1 ] || fail "бот у кількох групах: залиште його в одній, зачекайте добу або створіть нового бота"
if grep -qE '"status":"(administrator|creator)"' <<<"$(api "getChatMember?chat_id=$ids&user_id=${token%%:*}")"; then
  fail "бот у групі адміністратор. Зробіть його звичайним учасником"
fi

read -rsp "Секретний ключ Turnstile (на екрані не з’явиться): " key; echo
[[ "$key" =~ ^[A-Za-z0-9_-]{20,}$ ]] || fail "це не схоже на ключ"

remote='set -eu; umask 077
sudo -n install -d -m 755 /etc/order-bot
sudo -n install -d -m 500 -o 65533 -g 65533 /etc/order-bot/secrets
put() { sudo -n install -m "$2" -o "$3" -g "$3" /dev/null "$1.new"; sudo -n tee "$1.new" >/dev/null; sudo -n mv "$1.new" "$1"; }
IFS= read -r a; IFS= read -r b; IFS= read -r c; IFS= read -r d
printf "%s\n" "$a" | put /etc/order-bot/secrets/telegram 400 65533
printf "%s\n" "$b" | put /etc/order-bot/secrets/turnstile 400 65533
printf "%s\n%s\n" "$c" "$d" | put /etc/order-bot/env 600 0'
printf '%s\n' "$token" "$key" "TELEGRAM_CHAT_ID=$ids" "SITE_ORIGIN=$ORIGIN" | ssh "$HOST" "$remote"
unset token key
echo "Готово: секрети на сервері. Група: $ids. Далі: ./bot/home/deploy.sh"
echo "Останнє в @BotFather: /setjoingroups, @$name, Disable. Тоді бота не додадуть в інші групи."
