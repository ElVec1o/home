cd /Users/vico/Documents/elvec1o/Proxima/game/parts/landfall/playtest
for t in road pow pipe; do
 node pt.js tool $t >/dev/null
 node pt.js drag 58.5 48.5 76.5 48.5 >/dev/null
 node pt.js drag 64.5 40.5 64.5 56.5 >/dev/null
 node pt.js drag 70.5 40.5 70.5 56.5 >/dev/null
 node pt.js drag 76.5 40.5 76.5 56.5 >/dev/null
 node pt.js drag 64.5 40.5 76.5 40.5 >/dev/null
 node pt.js drag 64.5 56.5 76.5 56.5 >/dev/null
done
