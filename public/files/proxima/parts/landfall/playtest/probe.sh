#!/bin/bash
cd /Users/vico/Documents/elvec1o/Proxima/game/parts/landfall/playtest
for p in "420 300" "430 340" "440 450" "340 380" "300 300" "600 300" "560 450" "260 380"; do
  set -- $p
  ./c.sh '{"cmd":"click","x":'$1',"y":'$2',"wait":400}' > /dev/null
  T=$(./c.sh '{"cmd":"eval","js":"(function(){const t=document.getElementById(\"tip\");return t&&!t.hidden?t.innerText:\"-\"})()"}')
  echo "$p: $T"
done
