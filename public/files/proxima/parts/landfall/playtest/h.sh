#!/bin/bash
# h.sh shot name | h.sh click x y | status
cd /Users/vico/Documents/elvec1o/Proxima/game/parts/landfall/playtest
case $1 in
 shot) ./c.sh '{"cmd":"shot","file":"'$PWD'/r3/'$2'.png"}';;
 click) ./c.sh '{"cmd":"click","x":'$2',"y":'$3',"wait":'${4:-300}'}';;
 st) ./st.sh;;
 coach) ./tut.sh;;
esac
