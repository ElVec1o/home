cd /Users/vico/Documents/elvec1o/Proxima/game/parts/landfall/playtest
for t in road pow pipe; do
 node pt.js tool $t >/dev/null
 node pt.js drag 58.5 48.5 73.5 48.5 >/dev/null
 node pt.js drag 58.5 43.5 73.5 43.5 >/dev/null
 node pt.js drag 58.5 53.5 73.5 53.5 >/dev/null
 for x in 63.5 68.5 73.5; do node pt.js drag $x 38.5 $x 58.5 >/dev/null; done
done
