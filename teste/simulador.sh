#!/bin/bash
# Primeira olhada: abre o simulador, lista janelas e tira uma foto.
mkdir -p /tmp/saida
PK=$(dpkg-deb -f /tmp/sim.deb Package)
BIN=$(dpkg -L "$PK" | grep -E '\.desktop$' | head -1 | xargs grep -m1 '^Exec=' | sed 's/^Exec=//; s/ %.*//; s/"//g')
echo "programa: $BIN"
export DISPLAY=:99
Xvfb :99 -screen 0 1440x1000x24 >/dev/null 2>&1 &
sleep 2
"$BIN" --no-sandbox --disable-gpu --remote-debugging-port=9333 > /tmp/saida/sim.log 2>&1 &
sleep 30
curl -s localhost:9333/json/list | head -c 3000
ss -ltnp | head -20
xwininfo -root -tree | head -20
import -window root /tmp/saida/abriu.png
tail -c 4000 /tmp/saida/sim.log
D=$(dirname "$(readlink -f "$BIN")"); ls -la "$D" "$D/resources" | head -60
npx -y @electron/asar list "$D/resources/app.asar" 2>/dev/null | grep -v node_modules | head -80
