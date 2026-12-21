#!/bin/bash
# cam5.sh x y dist pitch yaw name : SCRIPT: frame the camera with the camera api, then screenshot
cd /Users/vico/Documents/elvec1o/Proxima/game/parts/landfall/playtest
./c5.sh '{"cmd":"eval","js":"(function(){const c=Proxima.LS.cam.get();c.gdist='$3';c.gpitch='$4';c.gyaw='$5';Proxima.LS.cam.look('$1','$2',true);c.dist=c.gdist;c.pitch=c.gpitch;c.yaw=c.gyaw;return 1})()"}' >/dev/null
sleep 1.5
./c5.sh '{"cmd":"shot","file":"'$PWD'/rL/'$6'.png"}'
