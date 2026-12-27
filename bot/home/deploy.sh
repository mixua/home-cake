#!/bin/bash
# Збирає бота й запускає його на домашньому сервері поруч із сайтом. Сайту не чіпає.
# Перед першим запуском: ./bot/home/setup.sh. Повернути попередню версію: ./bot/home/deploy.sh rollback
set -euo pipefail
cd "$(dirname "$0")/../.."
if [ -f .env ]; then . ./.env; fi
HOST=${ROCK:-rock} IMG=toy-samyi-tort-bot
run() { ssh -o BatchMode=yes "$HOST" "$@"; }
run 'sudo -n test -s /etc/order-bot/secrets/telegram -a -s /etc/order-bot/secrets/turnstile -a -s /etc/order-bot/env' || { echo "Спершу ./bot/home/setup.sh" >&2; exit 1; }

if [ "${1:-}" = rollback ]; then
  run "sudo -n docker tag $IMG:previous $IMG:rock"
else
  docker buildx build --platform linux/arm64 --provenance=false -f bot/Dockerfile -t $IMG:rock --load .
  run "sudo -n docker tag $IMG:rock $IMG:previous 2>/dev/null || true"
  docker save $IMG:rock | gzip | run 'gunzip | sudo -n docker load'
  run 'cat > /tmp/order-bot-firewall && sudo -n install -m 755 -o root -g root /tmp/order-bot-firewall /etc/order-bot/firewall.sh; rm -f /tmp/order-bot-firewall' <bot/home/firewall.sh
  run 'sudo -n tee /etc/systemd/system/order-bot.service >/dev/null' <bot/home/order-bot.service
fi

run 'bash -s' <<'R'
set -euo pipefail
fail() { echo "ПОМИЛКА: $*" >&2; sudo -n journalctl -u order-bot -n 20 --no-pager -o cat >&2; sudo -n systemctl stop order-bot; echo "Бота зупинено, замовлення йдуть на пошту." >&2; exit 1; }
sudo -n systemctl daemon-reload
sudo -n systemctl enable -q order-bot
sudo -n systemctl restart order-bot || fail "не запустився"
i=0; until curl -fs -o /dev/null --max-time 2 http://127.0.0.1:8081/health; do i=$((i + 1)); [ $i -lt 30 ] || fail "не відповідає"; sleep 1; done

# Перевіряємо ізоляцію від імені того самого користувача, що й бот
as() { sudo -n setpriv --reuid=65533 --regid=65533 --clear-groups curl -s -o /dev/null --max-time 6 "$@"; }
lan=$(hostname -I | tr ' ' '\n' | grep -E '^(192\.168|10)\.' | head -1)
gw=$(ip -4 route show default | awk '{print $3; exit}')
for u in "http://$lan:8080" "http://127.0.0.1:80" "http://127.0.0.1:8081/health" "http://$gw" "http://$lan:22"; do
  code=0; as "$u" || code=$?
  [ $code -eq 7 ] || fail "ізоляція не діє: $u, код curl $code замість 7"
done
tg=$(getent ahostsv4 api.telegram.org | awk '{print $1; exit}')
as --resolve "api.telegram.org:443:$tg" https://api.telegram.org || fail "бот не має доступу до Telegram"
echo "OK: бот працює, домашня мережа для нього закрита"
R
