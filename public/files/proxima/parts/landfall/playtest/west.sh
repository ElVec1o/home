cd /Users/vico/Documents/elvec1o/Proxima/game/parts/landfall/playtest
for t in road pow pipe; do
 node pt.js tool $t >/dev/null
 for y in 40.5 43.5 48.5 53.5 56.5; do node pt.js drag 38.5 $y 20.5 $y >/dev/null; done
 for x in 33.5 28.5 23.5 20.5; do node pt.js drag $x 40.5 $x 56.5 >/dev/null; done
done
