#!/bin/bash
# shots5.sh prefix : SCRIPT: load y220 save, go to Marrow Creek (list entry 1) and First Landing (entry 0); three zoom shots each over the empty blocks / pads
cd /Users/vico/Documents/elvec1o/Proxima/game/parts/landfall/playtest
./loadsave5.sh saves/y220.json >/dev/null
./c5.sh '{"cmd":"bclick","text":"settlement","wait":1500}' >/dev/null
./c5.sh '{"cmd":"bclick","text":"planet","wait":1500}' >/dev/null; ./c5.sh '{"cmd":"bclick","text":"go there","i":1,"wait":3500}' >/dev/null
./cam5.sh 50 62 90 0.95 -0.4 ${1}_m_far >/dev/null
./cam5.sh 50 64 40 0.8 -0.6 ${1}_m_mid >/dev/null
./cam5.sh 48 66 20 0.9 -0.6 ${1}_m_near >/dev/null
./cam5.sh 52 66 55 1.35 0 ${1}_m_top >/dev/null
./c5.sh '{"cmd":"bclick","text":"planet","wait":1500}' >/dev/null; ./c5.sh '{"cmd":"bclick","text":"go there","i":0,"wait":3500}' >/dev/null
./cam5.sh 26 56 60 1.3 -0.3 ${1}_f_top >/dev/null
./cam5.sh 24 56 18 0.5 -0.9 ${1}_f_near >/dev/null
