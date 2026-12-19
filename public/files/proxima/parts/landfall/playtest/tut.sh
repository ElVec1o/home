#!/bin/bash
cd /Users/vico/Documents/elvec1o/Proxima/game/parts/landfall/playtest
./c.sh '{"cmd":"eval","js":"(function(){const c=document.querySelector(\".coach, #coach\");return c&&!c.hidden?c.innerText.replace(/\\n+/g,\" | \"):\"(no coach)\"})()"}'
