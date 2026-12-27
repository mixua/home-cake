#!/bin/sh
# Замикає бота: контейнер працює в мережі сервера, бо на платі немає bridge, тому обмежуємо його за номером користувача.
# Можна: відповідати nginx на localhost, питати DNS в 1.1.1.1 і 1.0.0.1, ходити на HTTPS в інтернеті.
# Не можна: домашня мережа, Tailscale, інші сервіси сервера, IPv6.
# Запускається перед кожним стартом бота; якщо не вдалося, бот не стартує.
set -eu
BOT_UID=65533 PORT=8081
apply() { # iptables або ip6tables
  t="$1 -w 10"
  $t -N ORDER-BOT 2>/dev/null || $t -F ORDER-BOT
  if [ "$1" = iptables ]; then
    $t -A ORDER-BOT -o lo -p tcp --sport $PORT -m conntrack --ctstate ESTABLISHED -j RETURN
    for net in 0.0.0.0/8 10.0.0.0/8 100.64.0.0/10 127.0.0.0/8 169.254.0.0/16 172.16.0.0/12 192.168.0.0/16 224.0.0.0/3; do
      $t -A ORDER-BOT -d $net -j REJECT
    done
    for dns in 1.1.1.1 1.0.0.1; do
      $t -A ORDER-BOT -d $dns -p udp --dport 53 -j RETURN
      $t -A ORDER-BOT -d $dns -p tcp --dport 53 -j RETURN
    done
    $t -A ORDER-BOT -p tcp --dport 443 -j RETURN
  fi
  $t -A ORDER-BOT -j REJECT
  # наше правило завжди перше
  while $t -D OUTPUT -m owner --uid-owner $BOT_UID -j ORDER-BOT 2>/dev/null; do :; done
  $t -I OUTPUT 1 -m owner --uid-owner $BOT_UID -j ORDER-BOT
}
apply iptables
apply ip6tables
