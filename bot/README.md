# Бот замовлень

Приймає замовлення з форми сайту й надсилає копію в закриту групу Telegram. Замовлень не зберігає, команд із Telegram не приймає. Якщо він не працює, замовлення й далі приходять на пошту.

Це звичайний контейнер без сторонніх бібліотек. Нижче описано Google Cloud Run, але він запуститься на будь-якому хостингу з HTTPS.

## Перевірка

`./test.sh` (потрібні Go, Docker і curl).

## Налаштування

| Змінна | Що це |
|---|---|
| `SITE_ORIGIN` | адреса сайту без шляху, наприклад `https://cake.mixua.net` |
| `TELEGRAM_CHAT_ID` | номер групи, від’ємне число |
| `TELEGRAM_TOKEN_FILE` | шлях до файла з токеном бота |
| `TURNSTILE_SECRET_FILE` | шлях до файла із секретним ключем Turnstile |
| `PROXY_HOPS` | скільки проксі дописують `X-Forwarded-For` перед сервісом: 1 для Cloud Run, 0 без проксі |
| `PORT` або `LISTEN` | порт, типово 8080, або адреса з портом, наприклад `127.0.0.1:8081` |

`TELEGRAM_API` і `TURNSTILE_URL` потрібні лише для тестів. Без потрібних налаштувань сервіс не запускається.

Секрети читаються один раз під час запуску. **Токен не надсилайте в чат, пошту чи GitHub.**

## Вдома, поруч із сайтом

Бот слухає лише `127.0.0.1:8081`, запити йому передає nginx сайту за адресою `/order`. Контейнер працює в мережі сервера, тому `home/firewall.sh` закриває йому домашню мережу, Tailscale й інші сервіси сервера: лишаються DNS і HTTPS в інтернет. Без цих правил бот не стартує.

1. **Telegram.** Увімкніть двоетапну перевірку: Налаштування, Конфіденційність. Напишіть @BotFather `/newbot`, виберіть назву. Створіть закриту групу й додайте туди бота звичайним учасником.
2. **Turnstile.** Cloudflare, Turnstile, Add widget: домен сайту, режим Managed. З’являться два ключі: публічний (Site key) і секретний (Secret key).
3. **Секрети.** На Mac у папці репозиторію: `./bot/home/setup.sh`. Скрипт запитає токен і секретний ключ, сам знайде номер групи й покладе все на сервер. На екрані вони не з’являються.
4. **Запуск.** `./bot/home/deploy.sh`. Скрипт перевірить, що бот працює, а домашня мережа для нього закрита. Якщо ні, сам його зупинить.
5. **Сайт.** Розділ «Увімкнути на сайті».

## Увімкнути на сайті

Пробне замовлення можна зробити лише через саму форму, бо бот приймає тільки те, що пройшло Turnstile на нашому домені. Ризику для замовлень немає: пошта працює окремо.

1. В `order.js` впишіть `TURNSTILE_KEY` (публічний ключ) і `BOT_ENDPOINT`: `/order` вдома або адресу з `terraform output endpoint`.
2. Лише для іншого хостингу: додайте його адресу в `connect-src` у `nginx.conf`.
3. Запустіть `./test.sh` і викладіть сайт.
4. Одразу зробіть пробне замовлення. Номер на екрані, у листі й у групі має збігтися.
5. Якщо в групі порожньо, очистіть `BOT_ENDPOINT`, викладіть сайт і подивіться журнал.

## У Google Cloud Run

1. Бот, група й Turnstile: як вище, кроки 1 і 2. У @BotFather ще `/setjoingroups`, Disable.
2. Номер групи. Напишіть у групі `/start@назва_бота` і виконайте команду. Вона чекає на токен і не показує його:
   ```bash
   read -rs T; curl -s -K - <<<"url=https://api.telegram.org/bot$T/getUpdates" | grep -o '"chat":{"id":-[0-9]*'; unset T
   ```
3. Створіть окремий проєкт Google Cloud, прив’яжіть платіжний акаунт і створіть закритий кошик для стану Terraform:
   ```bash
   gcloud services enable cloudresourcemanager.googleapis.com serviceusage.googleapis.com storage.googleapis.com --project ПРОЄКТ
   gcloud storage buckets create gs://ПРОЄКТ-tfstate --project ПРОЄКТ --location europe-west1 --uniform-bucket-level-access --public-access-prevention
   gcloud storage buckets update gs://ПРОЄКТ-tfstate --versioning
   ```
4. У `infra/` створіть `terraform.tfvars` (git його ігнорує) зі змінними з `variables.tf`. Номер репозиторію: `gh api repos/mixua/home-cake --jq .id`.
   ```bash
   gcloud auth application-default login
   terraform init -backend-config="bucket=ПРОЄКТ-tfstate"
   terraform apply
   ```
5. Секрети. Команда чекає на значення й не показує його. Повторіть для `bot-turnstile`:
   ```bash
   read -rs T; printf %s "$T" | gcloud secrets versions add bot-telegram --project ПРОЄКТ --data-file=-; unset T
   ```
6. Додайте в `terraform.tfvars` рядок `launch = true` і повторіть `terraform apply`.
7. GitHub, Settings, Environments: створіть середовище `bot`, увімкніть Required reviewers і дозвольте лише гілку `main`. Додайте змінні з `terraform output github_variables`. Захистіть `main` від прямих змін. Потім Actions, «Викласти бота», Run workflow.
8. Розділ «Увімкнути на сайті».

## Якщо щось сталося

| Що сталося | Вдома | У Cloud Run |
|---|---|---|
| Токен міг потрапити до чужих | @BotFather, `/revoke`, потім `setup.sh` і `deploy.sh` | `/revoke`, нова версія секрету, перезапуск, стару версію вимкніть: `gcloud secrets versions disable` |
| Витік ключа Turnstile | Cloudflare, Rotate secret key, потім так само | так само |
| Перезапустити | `ssh rock sudo systemctl restart order-bot` | `gcloud run services update order-bot --region europe-west1 --update-labels restarted=$(date +%s)` |
| Нова версія працює погано | `./bot/home/deploy.sh rollback` | `gcloud run services update-traffic order-bot --region europe-west1 --to-revisions РЕВІЗІЯ=100` |
| Журнал | `ssh rock sudo journalctl -u order-bot -o cat` | `gcloud run services logs read order-bot --region europe-west1` |
| Спам або копії не потрібні | очистіть `BOT_ENDPOINT` в `order.js` і викладіть сайт: лишиться пошта | так само |

Якщо лист є, а в Telegram немає, знайдіть у журналі номер замовлення. Відмову, після якої бота навіть не питали, журнал не покаже: наприклад, коли браузер покупця заблокував Turnstile.

У журналі для кожного замовлення є `result`:

| `result` | Значення |
|---|---|
| `sent` | доставлено |
| `human` | не пройдено перевірку від спаму |
| `field:…` | поле не збіглося з каталогом: найчастіше бота не викладено після зміни `catalog.js` |
| `rate`, `total` | забагато запитів з однієї адреси або за годину |
| `human-check`, `telegram` | збій у Turnstile або Telegram, причина в `error` |

## Передача іншому власнику

1. Бот: @BotFather, `/mybots`, Bot Settings, Transfer Ownership. Група: призначте нового власника.
2. Хостинг. Із домашнього сервера розгорніть бота в Cloud Run нового власника, потім на сервері: `sudo systemctl disable --now order-bot; sudo rm -r /etc/order-bot`. Якщо він уже в Cloud Run: додайте нового власника проєкту, змініть платіжний акаунт і `alert_email`, потім приберіть попереднього.
3. GitHub: передайте репозиторій. Його номер не змінюється, тому доступ до викладання збережеться.
4. Turnstile: створіть віджет в акаунті нового власника, оновіть обидва ключі.
5. Випустіть новий токен бота й вимкніть старі версії секретів.
