#!/bin/zsh
cd "${0:A:h}" || exit 1

# Non-interactive launcher shells do not automatically load nvm.
radar_nvm_dir="${NVM_DIR:-$HOME/.nvm}"
if [[ -s "$radar_nvm_dir/nvm.sh" ]]; then
 source "$radar_nvm_dir/nvm.sh" --no-use
 nvm use --silent default >/dev/null 2>&1 || nvm use --silent node >/dev/null 2>&1
fi
# Verify the selected runtime; skip missing, old or broken installations.
RADAR_NODE=''
for radar_candidate in "$(command -v node 2>/dev/null)" /opt/homebrew/bin/node /usr/local/bin/node "$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node"; do
 [[ -n "$radar_candidate" && -x "$radar_candidate" ]] || continue
 if "$radar_candidate" --input-type=module -e 'import {DatabaseSync} from "node:sqlite"; if(Number(process.versions.node.split(".")[0])<24)process.exit(1)' >/dev/null 2>&1; then
  RADAR_NODE="$radar_candidate"
  break
 fi
done
if [[ -z "$RADAR_NODE" ]]; then
 print 'Radar nenašiel funkčný Node.js 24 alebo novší s podporou SQLite.'
 print 'Stlačením Enter zavriete toto okno.'
 read
 exit 1
fi
print "Radar používa: $RADAR_NODE"
if [[ "${1:-}" == '--check' ]]; then
 "$RADAR_NODE" --version
 exit $?
fi
# Do not accidentally open an obsolete server that already owns the port.
if /usr/bin/curl --silent --fail --max-time 2 http://127.0.0.1:4318/local/state >/dev/null 2>&1; then
 if "$RADAR_NODE" --input-type=module -e 'const r=await fetch("http://127.0.0.1:4318/local/state");const s=await r.json();process.exit(s.version==="0.3.0"?0:1)' >/dev/null 2>&1; then
  print 'Radar už beží. Otváram jeho aktuálnu verziu.'
  open 'http://127.0.0.1:4318'
  exit 0
 fi
 print 'Na porte 4318 stále beží staršia verzia Radaru.'
 print 'V pôvodnom okne Terminálu stlačte Ctrl+C a potom spustite tento súbor znova.'
 print 'Stlačením Enter zavriete toto okno.'
 read
 exit 1
fi
# Open only after the local service actually responds.
(
 for radar_attempt in {1..30}; do
  if /usr/bin/curl --silent --fail --max-time 1 http://127.0.0.1:4318/local/state >/dev/null 2>&1; then
   open 'http://127.0.0.1:4318'
   exit 0
  fi
  sleep 1
 done
) &
radar_opener_pid=$!
"$RADAR_NODE" server.mjs
radar_exit=$?
kill "$radar_opener_pid" 2>/dev/null
if (( radar_exit != 0 && radar_exit != 130 )); then
 print '\nRadar sa zastavil s chybou uvedenou vyššie. Stlačením Enter zavriete okno.'
 read
fi
exit "$radar_exit"
