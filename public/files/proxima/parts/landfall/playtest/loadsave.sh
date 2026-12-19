#!/bin/bash
# loadsave.sh <file> : SCRIPT state setup: leave the game page (so it cannot overwrite), put a saved game in localStorage, open the game, Continue (real click)
cd /Users/vico/Documents/elvec1o/Proxima/game/parts/landfall/playtest
./c.sh '{"cmd":"nav","url":"http://localhost:8140/parts/landfall/README.md","wait":500}' >/dev/null
python3 - "$1" <<'PY'
import json,subprocess,sys
d=open(sys.argv[1]).read()
js="localStorage.setItem('proxima-landfall-v1',"+json.dumps(d)+");'ok'"
print(subprocess.run(['./c.sh',json.dumps({'cmd':'eval','js':js})],capture_output=True,text=True).stdout)
PY
./c.sh '{"cmd":"nav","url":"http://localhost:8140/parts/landfall/index.html?skipintro&r='$RANDOM'","wait":2500}' >/dev/null
./c.sh '{"cmd":"bclick","text":"Continue","wait":7000}'
