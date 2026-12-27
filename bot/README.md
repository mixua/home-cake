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
| `PORT` | порт, типово 8080 |

`TELEGRAM_API` і `TURNSTILE_URL` потрібні лише для тестів. Без потрібних налаштувань сервіс не запускається.

Секрети читаються один раз під час запуску. **Токен не надсилайте в чат, пошту чи GitHub.**

## Перше розгортання

1. **Telegram.** Увімкніть двоетапну перевірку. У @BotFather: `/newbot`. Створіть закриту групу й додайте бота звичайним учасником, не адміністратором. Потім у @BotFather: `/setjoingroups`, Disable. Privacy mode має лишатися увімкненим.
2. **Номер групи.** Напишіть у групі `/start@назва_бота`, потім виконайте команду нижче. Вона запитає токен і не залишить його в історії терміналу:
   ```bash
   read -rs T; curl -s -K - <<<"url=https://api.telegram.org/bot$T/getUpdates" | grep -o '"chat":{"id":-[0-9]*'; unset T
   ```
3. **Turnstile.** У Cloudflare створіть віджет для домену сайту, режим Managed.
4. **Google Cloud.** Створіть окремий проєкт і прив’яжіть платіжний акаунт. Створіть закритий кошик для стану Terraform:
   ```bash
   gcloud services enable cloudresourcemanager.googleapis.com serviceusage.googleapis.com storage.googleapis.com --project ПРОЄКТ
   gcloud storage buckets create gs://ПРОЄКТ-tfstate --project ПРОЄКТ --location europe-west1 --uniform-bucket-level-access --public-access-prevention
   gcloud storage buckets update gs://ПРОЄКТ-tfstate --versioning
   ```
5. **Інфраструктура.** У `infra/` створіть `terraform.tfvars` (git його ігнорує) зі змінними з `variables.tf`. Номер репозиторію: `gh api repos/mixua/home-cake --jq .id`.
   ```bash
   gcloud auth application-default login
   terraform init -backend-config="bucket=ПРОЄКТ-tfstate"
   terraform apply
   ```
6. **Секрети.** Впишіть значення, вони не потрапляють у Terraform. Команда чекає на введення, наприкінці натисніть Enter і Ctrl+D:
   ```bash
   gcloud secrets versions add bot-telegram --project ПРОЄКТ --data-file=-
   gcloud secrets versions add bot-turnstile --project ПРОЄКТ --data-file=-
   ```
7. **Сервіс.** Додайте в `terraform.tfvars` рядок `launch = true` і повторіть `terraform apply`.
8. **GitHub.** Settings, Environments: створіть середовище `bot`, увімкніть Required reviewers і дозвольте лише гілку `main`. Додайте змінні з `terraform output github_variables`. Захистіть гілку `main` від прямих змін. Потім Actions, «Викласти бота», Run workflow.
9. **Сайт.** Коли тестове замовлення дійшло в групу:
   - в `order.js` впишіть `BOT_ENDPOINT` (з `terraform output endpoint`) і `TURNSTILE_KEY` (публічний ключ);
   - у `nginx.conf`, рядок `Content-Security-Policy`, додайте адресу сервісу в `connect-src`, а `https://challenges.cloudflare.com` у `script-src` і в новий `frame-src`;
   - запустіть `./test.sh` у корені й викладіть сайт.

## Якщо щось сталося

| Що сталося | Що робити |
|---|---|
| Токен міг потрапити до чужих | @BotFather, `/revoke`. Додайте нову версію секрету (крок 6), перезапустіть сервіс, стару версію вимкніть: `gcloud secrets versions disable` |
| Витік ключа Turnstile | У Cloudflare: Rotate secret key. Далі так само |
| Треба перезапустити | `gcloud run services update order-bot --region europe-west1 --update-labels restarted=$(date +%s)` |
| Нова версія працює погано | `gcloud run services update-traffic order-bot --region europe-west1 --to-revisions РЕВІЗІЯ=100`. Список: `gcloud run revisions list`. Після виправлення поверніть `--to-latest` |
| Копії не потрібні або спам | Очистіть `BOT_ENDPOINT` в `order.js` і викладіть сайт: лишиться пошта |
| Лист є, а в Telegram немає | Журнал: `gcloud run services logs read order-bot --region europe-west1`. Пошукайте номер замовлення |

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
2. Google Cloud: додайте нового власника проєкту, змініть платіжний акаунт і `alert_email`, потім приберіть попереднього.
3. GitHub: передайте репозиторій. Його номер не змінюється, тому доступ до викладання збережеться.
4. Turnstile: створіть віджет в акаунті нового власника, оновіть обидва ключі.
5. Випустіть новий токен бота й вимкніть старі версії секретів.
