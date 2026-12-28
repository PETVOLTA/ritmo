#!/bin/bash
# Primeira olhada: abre o simulador, lista janelas e tira uma foto.
mkdir -p /tmp/saida
PK=$(dpkg-deb -f /tmp/sim.deb Package)
BIN=$(dpkg -L "$PK" | grep -E '\.desktop$' | head -1 | xargs grep -m1 '^Exec=' | sed 's/^Exec=//; s/ %.*//; s/"//g')
echo "programa: $BIN"
export DISPLAY=:99
Xvfb :99 -screen 0 1440x1000x24 >/dev/null 2>&1 &
sleep 2
"$BIN" --no-sandbox --disable-gpu > /tmp/saida/sim.log 2>&1 &
sleep 30
P=$(grep -oE 'ws://127.0.0.1:[0-9]+' /tmp/saida/sim.log | head -1 | grep -oE '[0-9]+$'); echo "devtools $P"
foto() { import -window root "/tmp/saida/$1.png"; }
node teste/cdp.mjs $P lista
xdotool mousemove 1192 183 click 1; sleep 12; foto 2-baixar
echo 'return document.body.innerText.slice(0,4000)' > /tmp/a.js; node teste/cdp.mjs $P /tmp/a.js
echo 'return [...document.querySelectorAll("button,input,[role=button],[class*=down]")].map(e=>e.tagName+"."+e.className+"|"+e.innerText.slice(0,40)+"|"+JSON.stringify(e.getBoundingClientRect())).join("\n").slice(0,6000)' > /tmp/a.js; node teste/cdp.mjs $P /tmp/a.js
npx -y @electron/asar extract /opt/simulator/resources/app.asar /tmp/asar
cd /tmp/asar/build/electron; wc -c process/*.js; for f in init-emulator-list device ide create-simulator; do echo "=== $f"; cat process/$f.js | cut -c1-1500 | head -160; done
which qemu-system-arm; docker --version; ls -R /opt/simulator/resources/firmware | head -20; ls /opt/simulator/resources/app.asar.unpacked
tail -c 1500 /tmp/saida/sim.log
