#!/bin/bash
# Збирає сайт і запускає його на rock-5c за адресою ADDR з файла .env
# Docker на платі без мереж bridge, тому контейнер у мережі хоста, а nginx слухає лише адресу в LAN.
set -euo pipefail
cd "$(dirname "$0")"
if [ -f .env ]; then . ./.env; fi
: "${ADDR:?задайте ADDR (адреса:порт) у файлі .env, зразок у .env.example}"
HOST=${ROCK:-rock} IMG=toy-samyi-tort:rock
docker buildx build --platform linux/arm64 --provenance=false --build-arg LISTEN=$ADDR -t $IMG --load .
docker save $IMG | gzip | ssh -o BatchMode=yes "$HOST" 'gunzip | sudo -n docker load'
ssh -o BatchMode=yes "$HOST" 'mkdir -p ~/toy-samyi-tort && cat > ~/toy-samyi-tort/run.sh && chmod 755 ~/toy-samyi-tort/run.sh && ~/toy-samyi-tort/run.sh' <<'R'
#!/bin/sh
# Сайт «Той самий торт». Створює або замінює лише контейнер toy-samyi-tort.
sudo -n docker rm -f toy-samyi-tort 2>/dev/null
exec sudo -n docker run -d --name toy-samyi-tort --network host --read-only \
  --tmpfs /tmp:rw,noexec,nosuid,size=16m,uid=65532,gid=65532,mode=0700 \
  --cap-drop=ALL --security-opt no-new-privileges --memory 128m --pids-limit 32 \
  --log-opt max-size=5m --log-opt max-file=2 --restart unless-stopped toy-samyi-tort:rock
R
