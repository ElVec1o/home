#!/bin/bash
cd /Users/vico/Documents/elvec1o/Proxima/game/parts/landfall/playtest
./c.sh '{"cmd":"eval","js":"(function(){const P=Tutorial.plan(Proxima.W,Proxima.S.tut.pl);const f=r=>[r.x0,r.y0,r.x1+1,r.y1+1];return JSON.stringify({road:f(P.road),reactor:f(P.reactor),water:f(P.water),oxygen:f(P.oxygen),house:f(P.house),farm:f(P.farm),dome:P.dome,start:P.start})})()"}'
