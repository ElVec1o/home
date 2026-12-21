#!/bin/bash
# run.sh <speedbtnx> <seconds>: real click on a speed button, wait, real click on pause, report
cd /Users/vico/Documents/elvec1o/Proxima/game/parts/landfall/playtest
./h.sh click $1 674 100 >/dev/null; sleep $2; ./h.sh click 34 674 100 >/dev/null
node pt.js st
./c.sh '{"cmd":"eval","js":"[...document.querySelectorAll(\"#advisors > *\")].map(e=>e.innerText.replace(/\\n/g,\" \").slice(0,200)).filter(t=>!/Nothing to report/.test(t)).join(\"\\n\")+\"\\n##\"+[...document.querySelectorAll(\"#toast\")].map(e=>e.innerText)+\" ## \"+[...document.querySelectorAll(\".chip,#chips *\")].map(e=>e.innerText).join(\"|\")"}' | sed 's/\\n/\n/g'
