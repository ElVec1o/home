#!/bin/bash
# loadsave.sh <file>: SCRIPT: put a save string into localStorage, reload, press Continue with the real mouse
cd /Users/vico/Documents/elvec1o/Proxima/game/parts/landfall/playtest
./c11.sh '{"cmd":"nav","url":"http://localhost:8140/x404","wait":800}' >/dev/null
python3 - "$1" <<'PY'
import sys,json,urllib.request
s=open(sys.argv[1]).read()
js="localStorage.setItem('proxima-landfall-v1',"+json.dumps(s)+");1"
req=urllib.request.Request('http://localhost:9421',data=json.dumps({'cmd':'eval','js':js}).encode()); print(urllib.request.urlopen(req,timeout=120).read()[:60])
PY
./c11.sh '{"cmd":"nav","url":"http://localhost:8140/parts/landfall/index.html","wait":6000}' >/dev/null
./c11.sh "{\"cmd\":\"bclick\",\"text\":\"continue\",\"wait\":6000}"
