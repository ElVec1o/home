"use strict";
/* Two phones: each hides its own fleet, then the shots are all that travel. Both run the same battle;
   the only chance in it (the supply crates) comes from a number the host picks. */
let N=null;
const netMode=()=>!!M&&M.mode==='net';
const seeded=a=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};

function duelOpen(){duelLeave();const me={};N=me;
  me.duo=EvDuo.open({title:'IRON TIDE · TWO PHONES',
    up(link,isHost){if(N!==me)return;Object.assign(me,{link,host:!!isHost,round:0,fleets:{},shots:[],seed:null});
      if(me.host){me.seed=Math.random()*1e9|0;me.again=opt.again?1:0;link.send({t:'seed',seed:me.seed,again:me.again});duelSetup()}},
    data:duelData,
    lost(){duelLeave();wipeFn=null;toTitle()},
    back(){N=null}})}
function duelLeave(){const n=N;N=null;if(n&&n.duo)n.duo.close()}

function duelSetup(){startMatch('net',0);M.seat=N.host?0:1;M.setup=M.seat;M.again=!!N.again;M.rng=seeded(N.seed+N.round);N.shots=N.shots.filter(s=>s.round===N.round);
  wipeFn=null;wipe=0;scene='setup';sceneT=0}

function duelReady(){const ships=M.boards[M.seat].ships.map(s=>[s.x,s.y,s.v]);N.link.send({t:'fleet',round:N.round,ships});scene='netwait';sceneT=0}
function duelAgain(){N.round++;duelSetup()}

/* a fleet from the other phone is taken only if it is five ships that fit the sea */
function duelFleet(ships){if(!Array.isArray(ships)||ships.length!==FLEET.length)return null;const b=newBoard();for(const s of b.ships)s.x=-1;
  for(let i=0;i<FLEET.length;i++){const [x,y,v]=Array.isArray(ships[i])?ships[i]:[],s=b.ships[i];if(![x,y].every(Number.isInteger)||(v!==0&&v!==1)||x<0||y<0)return null;s.v=v;s.x=x;s.y=y;if(!fits(b,s))return null}
  return b.ships}

function duelData(m){if(!N||!m||typeof m!=='object')return;
  if(m.t==='seed'&&!N.host&&N.seed===null&&Number.isInteger(m.seed)){N.seed=m.seed;N.again=m.again?1:0;duelSetup()}
  else if(m.t==='fleet'&&Number.isInteger(m.round)){const f=duelFleet(m.ships);if(f)N.fleets[m.round]=f}
  else if(m.t==='shot'&&[m.x,m.y,m.round].every(Number.isInteger)&&m.x>=0&&m.x<10&&m.y>=0&&m.y<10&&WEAPONS.some(w=>w.k===m.k))N.shots.push(m)}

/* every frame: start when both fleets are in, and play the other side's shots when the board is ready for them */
function duelStep(){if(!N||!netMode())return;
  if(scene==='netwait'&&N.fleets[N.round]){M.boards[1-M.seat].ships=N.fleets[N.round];M.started=true;M.first=M.turn=N.round&1;/* rematches take turns to start */wipeFn=null;wipe=0;scene='battle';sceneT=0;
    for(const [b,r] of targets())b.rect={...r};say(M.seat===M.turn?'YOUR MOVE, ADMIRAL':'THE ENEMY SHOOTS FIRST');sfx('alarm');dropCrate();return}
  if(scene==='battle'&&!M.busy&&!M.over&&M.turn!==M.seat&&N.shots.length&&N.shots[0].round===N.round){const s=N.shots.shift();fire(s.x,s.y,s.k)}}

/* my own shot: played here and told to the other phone */
function shoot(x,y,k){if(fire(x,y,k)&&netMode()&&N)N.link.send({t:'shot',round:N.round,x,y,k})}
