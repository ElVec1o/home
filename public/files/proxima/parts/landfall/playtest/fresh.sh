#!/bin/bash
# fresh.sh <r> <map index 0-3> <seed> <tutorial 1/0>  -> new game via real clicks at the current size
cd /Users/vico/Documents/elvec1o/Proxima/game/parts/landfall/playtest
./c.sh '{"cmd":"nav","url":"http://localhost:8140/parts/landfall/index.html?skipintro&r='$1'","wait":1500}' >/dev/null
./c.sh '{"cmd":"eval","js":"localStorage.clear();sessionStorage.clear();location.reload()"}' >/dev/null; sleep 2
./c.sh '{"cmd":"bclick","text":"Quick start"}'
./c.sh '{"cmd":"bclick","sel":"#worlds button","i":'$2'}'
if [ -n "$3" ]; then ./c.sh '{"cmd":"eval","js":"document.getElementById(\"seed\").value='$3'"}' >/dev/null; fi
if [ "$4" = "0" ]; then ./c.sh '{"cmd":"bclick","sel":"#tut-on"}'; fi
./c.sh '{"cmd":"bclick","text":"Land","wait":6000}'
