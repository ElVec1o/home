#!/bin/bash
cd /Users/vico/Documents/elvec1o/Proxima/game/parts/landfall/playtest
./c.sh '{"cmd":"eval","js":"(function(){const g=i=>{const e=document.getElementById(i);return e?e.innerText.replace(/\\n/g,\" \"):\"\"};return [\"r-year\",\"r-ip\",\"r-funds\",\"r-pop\",\"r-rank\"].map(g).join(\" | \")+\" || NOW: \"+(document.querySelector(\"#now,.now\")||{innerText:\"?\"}).innerText.slice(0,240).replace(/\\n/g,\" \")})()"}'
