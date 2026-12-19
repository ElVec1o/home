#!/bin/bash
cd /Users/vico/Documents/elvec1o/Proxima/game/parts/landfall/playtest
python3 - <<'PY'
import json,subprocess
js=open('inj.js').read()
print(subprocess.run(['./c.sh',json.dumps({'cmd':'eval','js':js})],capture_output=True,text=True).stdout)
PY
