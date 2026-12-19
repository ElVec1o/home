#!/bin/bash
# tap.sh <css selector> : a real touch tap at the element's centre (selector is only used to find the pixel)
cd /Users/vico/Documents/elvec1o/Proxima/game/parts/landfall/playtest
JS=$(python3 -c "import json,sys;print(json.dumps({'cmd':'eval','js':'(function(){const e=document.querySelector(%s);if(!e)return null;const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()' % json.dumps(sys.argv[1])}))" "$1")
XY=$(./c.sh "$JS" | python3 -c "import sys,json;r=json.load(sys.stdin).get('r');print(*(r or []))")
[ -z "$XY" ] && { echo "NOTFOUND $1"; exit 1; }
set -- $XY
./c.sh '{"cmd":"touch","path":[[{"x":'$1',"y":'$2'}]],"wait":500}' >/dev/null; echo "tapped $XY"
