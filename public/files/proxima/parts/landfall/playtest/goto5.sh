#!/bin/bash
# goto5.sh i : SCRIPT: planet view then real click on the i-th GO THERE button (0 First Landing, 1 Marrow Creek)
cd /Users/vico/Documents/elvec1o/Proxima/game/parts/landfall/playtest
./c5.sh '{"cmd":"bclick","text":"planet","wait":1500}' >/dev/null; ./c5.sh '{"cmd":"bclick","text":"go there","i":'$1',"wait":3500}' >/dev/null
