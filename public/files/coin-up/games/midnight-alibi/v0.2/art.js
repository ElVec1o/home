"use strict";
/* cast, board rules, deduction and pixel art: as in the original */
const $=id=>document.getElementById(id),cv=$('cv'),g=cv.getContext('2d'),R=Math.random,TS=16,GW=19,GH=13;
const store={get(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=R()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
/* ---------- everyone and everything a case can be made of. A night uses six guests, six weapons and nine rooms ---------- */
const ALL_SUS=[{n:'DR. VERA BYTE',s:'VERA',col:'#4fd1ff',hair:'#e8e8f0',skin:'#f0c8a0',st:'bob',acc:'glasses'},
{n:'DUKE PENNY',s:'DUKE',col:'#8a4fd1',hair:'#3a2418',skin:'#f2c9a0',st:'top',acc:'monocle'},
{n:'NINA VOLT',s:'NINA',col:'#ff4d9d',hair:'#ff3d3d',skin:'#d9a070',st:'spike',acc:'star'},
{n:'CHEF MARLO',s:'MARLO',col:'#f4f4f4',hair:'#2a1a10',skin:'#c98a5a',st:'chef',acc:'mous'},
{n:'PROF. QUILL',s:'QUILL',col:'#4caf50',hair:'#b8b8b8',skin:'#8a5a3a',st:'bald',acc:'beard'},
{n:'LUCKY LOU',s:'LOU',col:'#ff9f1c',hair:'#111111',skin:'#e8b890',st:'cap',acc:'shades'},
{n:'MADAME ORLA',s:'ORLA',col:'#c0392b',hair:'#241028',skin:'#b87a50',st:'turban',acc:'rings'},
{n:'CAPTAIN REX',s:'REX',col:'#3a5bd1',hair:'#8a4a1a',skin:'#f0b890',st:'pilot',acc:'patch'},
{n:'AUNT PEARL',s:'PEARL',col:'#9fe3c0',hair:'#c4c4d4',skin:'#f4d0b0',st:'bun',acc:'pearls'},
{n:'DJ JETT',s:'JETT',col:'#f7e11c',hair:'#22d3a0',skin:'#7a4a30',st:'phones',acc:'stripe'}];
const ALL_WPN=[{n:'JOYSTICK',s:'STICK'},{n:'TROPHY',s:'CUP'},{n:'POWER CABLE',s:'CABLE'},{n:'FRYING PAN',s:'PAN'},{n:'FIZZY POISON',s:'POISON'},{n:'POOL CUE',s:'CUE'},{n:'SOCK OF TOKENS',s:'SOCK'},{n:'NEON TUBE',s:'NEON'},{n:'BOWLING PIN',s:'PIN'},{n:'SNOW GLOBE',s:'GLOBE'}];
const ALL_ROOMS=[{n:'LIBRARY',col:'#6a3f2a'},{n:'BALLROOM',col:'#8a2f55'},{n:'GREENHOUSE',col:'#2f6e3f'},{n:'STUDY',col:'#3a4a6e'},{n:'ARCADE',col:'#2a1f66'},{n:'KITCHEN',col:'#7e8a94'},{n:'OBSERVATORY',col:'#14284a'},{n:'CELLAR',col:'#4a3a30'},{n:'POOL ROOM',col:'#14604a'},{n:'MUSIC ROOM',col:'#7a3a6a'},{n:'LAUNDRY',col:'#3f7a8a'},{n:'ATTIC',col:'#6b5530'},{n:'GARAGE',col:'#55555e'},{n:'CLOCK TOWER',col:'#7a4a1e'},{n:'GALLERY',col:'#6a2a2a'}];
[ALL_SUS,ALL_WPN,ALL_ROOMS].forEach(a=>a.forEach((x,i)=>x.id=i));
/* tonight's six, six and nine. The rest of the game works with their places here (0..5, 0..8): the same lists are refilled for every case */
const SUS=[],WPN=[],ROOMS=[],CARDS=[];
const FIRST={cast:[0,1,2,3,4,5],arms:[0,1,2,3,4,5],manor:[0,1,2,3,4,5,6,7,8]};
function setCase(c=FIRST){SUS.splice(0,9e9,...c.cast.map(i=>ALL_SUS[i]));WPN.splice(0,9e9,...c.arms.map(i=>ALL_WPN[i]));ROOMS.splice(0,9e9,...c.manor.map(i=>ALL_ROOMS[i]));
 CARDS.splice(0,9e9,...SUS.map((x,i)=>({t:0,i,n:x.n,s:x.s})),...WPN.map((x,i)=>({t:1,i,n:x.n,s:x.s})),...ROOMS.map((x,i)=>({t:2,i,n:x.n,s:x.n.split(' ')[0]})))}
setCase();
const cid=(t,i)=>[0,6,12][t]+i,ALL=CARDS.length;
/* ---------- board ---------- */
const RX=[0,7,14],RY=[0,5,10],RECT=ROOMS.map((r,i)=>({x:RX[i%3],y:RY[(i/3)|0],w:5,h:3}));
const DOORS=[[[5,1],[2,3]],[[6,1],[9,3],[12,1]],[[13,1],[16,3]],[[2,4],[5,6],[2,8]],[[9,4],[6,6],[12,6],[9,8]],[[16,4],[13,6],[16,8]],[[2,9],[5,11]],[[9,9],[6,11],[12,11]],[[16,9],[13,11]]];
const PASS={0:8,8:0,2:6,6:2};
const inRoom=(x,y)=>RECT.findIndex(r=>x>=r.x&&x<r.x+r.w&&y>=r.y&&y<r.y+r.h);
const doorIn=([x,y])=>{const i=DOORS.findIndex(d=>d.some(p=>p[0]===x&&p[1]===y));return i};
const inward=(ri,[x,y])=>{const r=RECT[ri];return[Math.max(r.x,Math.min(r.x+r.w-1,x)),Math.max(r.y,Math.min(r.y+r.h-1,y))]};
/* every square and room reachable with n steps; returns paths */
function reach(who,n){const P=G.P,pl=P[who],out={tiles:{},rooms:{}},occ=new Set(P.filter((p,i)=>i!==who&&p.room<0).map(p=>p.x+','+p.y)),seen={},q=[];
 const start=pl.room>=0?DOORS[pl.room].filter(d=>!occ.has(d+'')).map(d=>({x:d[0],y:d[1],k:1,path:[d]})):[{x:pl.x,y:pl.y,k:0,path:[]}];
 for(const s of start){seen[s.x+','+s.y]=1;q.push(s)}
 while(q.length){const c=q.shift();if(c.k>n)continue;if(c.k>0){const ri=doorIn([c.x,c.y]);if(ri>=0&&ri!==pl.room&&c.k+1<=n&&!out.rooms[ri])out.rooms[ri]={path:c.path};out.tiles[c.x+','+c.y]={path:c.path}}
  for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const x=c.x+dx,y=c.y+dy,k=x+','+y;if(x<0||y<0||x>=GW||y>=GH||inRoom(x,y)>=0||seen[k]||occ.has(k))continue;seen[k]=1;q.push({x,y,k:c.k+1,path:[...c.path,[x,y]]})}}
 return out}
const roomDist=(()=>{const d=ROOMS.map(()=>Array(9).fill(99));ROOMS.forEach((_,a)=>{const seen={},q=DOORS[a].map(p=>[p[0],p[1],1]);q.forEach(c=>seen[c[0]+','+c[1]]=1);while(q.length){const [x,y,k]=q.shift(),ri=doorIn([x,y]);if(ri>=0)d[a][ri]=Math.min(d[a][ri],k+1);for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const X=x+dx,Y=y+dy,K=X+','+Y;if(X<0||Y<0||X>=GW||Y>=GH||inRoom(X,Y)>=0||seen[K])continue;seen[K]=1;q.push([X,Y,k+1])}}});return d})();
/* ---------- deduction: what one detective knows. holder 0..3 = player, 4 = the envelope ---------- */
function mind(me,hand,sizes,skill,facts=[]){const poss=Array.from({length:ALL},()=>new Set([0,1,2,3,4])),ors=[];const M={poss,me,skill,ors,facts,
  set(c,h){if(poss[c].has(h)){poss[c].clear();poss[c].add(h)}},not(c,h){if(poss[c].size>1)poss[c].delete(h)},
  passed(h,cards){if(skill>=1&&h!==me)cards.forEach(c=>M.not(c,h));M.solve()},
  showed(h,cards){if(skill>=2&&h!==me)ors.push({h,cards});M.solve()},
  saw(c,h){M.set(c,h);M.solve()},
  solve(){for(let again=true,n=0;again&&n<40;n++){again=false;const before=poss.reduce((a,s)=>a+s.size,0);
    for(let h=0;h<4;h++){const sure=[],may=[];for(let c=0;c<ALL;c++)if(poss[c].has(h))(poss[c].size===1?sure:may).push(c);if(sure.length===sizes[h])may.forEach(c=>M.not(c,h));else if(sure.length+may.length===sizes[h])may.forEach(c=>M.set(c,h))}
    for(const [a,b] of [[0,6],[6,12],[12,21]]){const env=[],cand=[];for(let c=a;c<b;c++)if(poss[c].has(4)){cand.push(c);if(poss[c].size===1)env.push(c)}if(env.length)cand.filter(c=>c!==env[0]).forEach(c=>M.not(c,4));else if(cand.length===1)M.set(cand[0],4);
      const loose=[];for(let c=a;c<b;c++)if(!(poss[c].size===1&&!poss[c].has(4)))loose.push(c);if(loose.length===1)M.set(loose[0],4)}
    /* witness statements tie the envelope's cards together: drop any card that fits no allowed combination */
    if(M.facts.length){const E=[0,1,2].map(t=>M.env(t)),ok=new Set();for(const a of E[0])for(const b of E[1])for(const c of E[2])if(M.facts.every(f=>holds(f,[a,b,c])))ok.add(a).add(b).add(c);if(ok.size)E.forEach(e=>e.forEach(c=>{if(!ok.has(c))M.not(c,4)}))}
    for(const o of ors){if(o.done)continue;const live=o.cards.filter(c=>poss[c].has(o.h));if(live.some(c=>poss[c].size===1)){o.done=1}else if(live.length===1){M.set(live[0],o.h);o.done=1}}
    again=poss.reduce((a,s)=>a+s.size,0)!==before}},
  env(t){const [a,b]=[[0,6],[6,12],[12,21]][t];const out=[];for(let c=a;c<b;c++)if(poss[c].has(4))out.push(c);return out}};
 for(let c=0;c<ALL;c++)if(hand.includes(c))M.set(c,me);else M.not(c,me);M.solve();return M}
/* a statement about the envelope. 'if': if the first card is in it, so is the second. 'one': exactly one of two witnesses is right,
   the first saying card a is in it and the second that card b is (or, with nb, that it is not) */
const holds=(f,env)=>f.k==='if'?!env.includes(f.a)||env.includes(f.b):env.includes(f.a)!==(env.includes(f.b)!==!!f.nb);
/* ---------- sound ---------- */
let ac=null,snd=store.get('ma-snd',true);
function audio(){if(!snd)return;try{ac=ac||new(window.AudioContext||window.webkitAudioContext)();if(ac.state==='suspended')ac.resume()}catch(e){ac=null}}
function beep(f,d=.08,type='square',vol=.05,to,when=0){if(!ac||!snd)return;const o=ac.createOscillator(),v=ac.createGain(),t=ac.currentTime+when;o.type=type;o.frequency.setValueAtTime(f,t);if(to)o.frequency.exponentialRampToValueAtTime(to,t+d);v.gain.setValueAtTime(vol,t);v.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(v);v.connect(ac.destination);o.start(t);o.stop(t+d)}
const jingle=(a,s=.12)=>a.forEach((f,i)=>beep(f,s*1.6,'square',.05,0,i*s));
/* ---------- pixel art ---------- */
const cache={};
function art(key,w,h,fn){if(cache[key])return cache[key];const c=document.createElement('canvas');c.width=w;c.height=h;const q=c.getContext('2d');fn(q,(col,x,y,a=1,b=1)=>{q.fillStyle=col;q.fillRect(x,y,a,b)});return cache[key]=c}
const portrait=i=>face(SUS[i].id);
function face(id){return art('p'+id,24,24,(q,f)=>{const s=ALL_SUS[id];f('#2a1a4a',0,0,24,24);for(let y=0;y<24;y+=4)f('#33215a',0,y,24,2);
 f('#0d0718',3,17,18,7);f(s.col,4,18,16,6);f('#ffffff55',10,18,4,6);f('#0d0718',11,18,2,6);
 f('#0d0718',6,6,12,12);f(s.skin,7,7,10,11);f(s.skin,6,11,1,3);f(s.skin,17,11,1,3);f('#111',9,11,2,2);f('#111',14,11,2,2);f('#a0524a',10,15,4,1);f('#00000030',12,13,1,1);
 const h=s.hair;if(s.st==='bob'){f(h,6,4,12,5);f(h,5,6,3,11);f(h,16,6,3,11)}if(s.st==='top'){f(h,7,7,10,2);f('#181028',7,1,10,7);f('#181028',5,7,14,2);f(s.col,7,5,10,2)}if(s.st==='spike'){f(h,7,5,10,4);for(const x of [6,9,12,15])f(h,x,2,2,4);f(h,5,6,2,7);f(h,17,6,2,7)}if(s.st==='chef'){f('#fff',7,3,10,5);f('#fff',5,1,5,4);f('#fff',10,0,5,4);f('#fff',14,1,5,4);f(h,7,8,2,2);f(h,15,8,2,2)}if(s.st==='bald'){f(h,6,8,2,6);f(h,16,8,2,6);f('#ffffff66',10,8,3,1)}if(s.st==='cap'){f(s.col,7,4,10,4);f(s.col,15,7,6,2);f('#fff',10,5,4,2)}
 if(s.st==='turban'){f(s.col,6,3,12,5);f(s.col,8,1,8,2);f('#ffd23f',11,3,2,3);f(h,6,8,1,6);f(h,17,8,1,6)}if(s.st==='pilot'){f('#5a3a1a',6,4,12,4);f('#5a3a1a',5,7,2,7);f('#5a3a1a',17,7,2,7);f('#c8c8d8',8,5,3,2);f('#c8c8d8',13,5,3,2);f(h,8,8,8,1)}if(s.st==='bun'){f(h,9,1,6,4);f(h,6,5,12,3);f(h,6,7,2,4);f(h,16,7,2,4)}if(s.st==='phones'){f(h,7,4,10,4);f(h,9,2,8,2);f('#222232',5,3,14,1);f('#222232',5,3,1,8);f('#222232',18,3,1,8);f('#ff4d6d',4,10,3,5);f('#ff4d6d',17,10,3,5)}
 if(s.acc==='rings'){f('#ffd23f',5,13,2,3);f('#ffd23f',17,13,2,3);f('#8a1c50',10,15,4,2)}if(s.acc==='patch'){f('#111',13,10,4,4);f('#111',7,8,6,1);f('#111',12,9,2,1);f(h,8,14,8,1)}if(s.acc==='pearls'){for(let x=7;x<17;x+=2)f('#fff',x,18,1,1);f('#c0485a',10,15,4,1);f('#223',8,10,4,1);f('#223',13,10,4,1)}if(s.acc==='stripe'){f('#ff4d9d',7,13,3,1);f('#ff4d9d',14,13,3,1);f('#fff',10,15,4,1)}
 if(s.acc==='glasses'){f('#223',8,10,4,4);f('#223',13,10,4,4);f('#aef',9,11,2,2);f('#aef',14,11,2,2);f('#223',12,11,1,1);f('#111',10,12);f('#111',15,12)}if(s.acc==='monocle'){f('#ffd23f',13,10,4,1);f('#ffd23f',13,13,4,1);f('#ffd23f',13,10,1,4);f('#ffd23f',16,10,1,4);f('#ffd23f',16,14,1,5);f(h,9,14,6,1)}if(s.acc==='star'){f('#ffd23f',7,13,1,3);f('#ffd23f',6,14,3,1);f('#c0185a',10,15,4,2)}if(s.acc==='mous'){f(h,8,14,8,2);f(h,7,15,2,1);f(h,15,15,2,1)}if(s.acc==='beard'){f(h,7,14,10,5);f(h,9,19,6,2);f('#a0524a',10,15,4,1)}if(s.acc==='shades'){f('#111',7,10,10,3);f('#57e6d9',8,11,2,1);f('#57e6d9',13,11,2,1);f('#fff',10,15,4,1)}})}
function weaponArt(k){const i=WPN[k].id;return art('w'+i,24,24,(q,f)=>{const d='#0d0718';
 if(i===6){f(d,8,3,8,4);f('#e8e8f0',9,3,6,4);f(d,9,6,6,4);f('#d8d0e8',10,6,4,4);f(d,5,9,14,13);f(d,7,21,10,2);f('#d8d0e8',6,10,12,11);f('#ff4d6d',10,7,4,2);for(const [x,y] of [[7,16],[11,18],[13,14],[9,12]]){f('#c8901a',x,y,4,3);f('#ffcc4d',x,y,3,2)}}
 if(i===7){for(let k=0;k<15;k++){f(d,3+k,17-k,5,5)}for(let k=0;k<15;k++){f('#57e6d9',4+k,18-k,3,3);f('#fff',5+k,18-k,1,1)}f('#8a8a9a',2,18,5,5);f('#8a8a9a',17,2,5,5);f('#57e6d9',9,6,2,1);f('#57e6d9',17,14,2,1)}
 if(i===8){f(d,9,1,6,8);f(d,7,8,10,5);f(d,5,11,14,11);f(d,7,21,10,2);f('#f4f4f4',10,2,4,8);f('#f4f4f4',8,9,8,4);f('#f4f4f4',6,12,12,9);f('#ff3d5a',10,6,4,2);f('#ff3d5a',8,9,8,1);f('#b8b8c8',15,13,3,7);f('#fff',8,13,2,5)}
 if(i===9){f(d,6,2,12,2);f(d,4,4,16,13);f(d,6,17,12,6);f('#bfe8ff',7,3,10,1);f('#bfe8ff',5,5,14,11);f('#fff',7,6,3,4);for(let y=9;y<14;y++)f('#2f8a4e',12-(y-8)/2|0,y,(y-8),1);f('#fff',5,14,14,2);for(const [x,y] of [[9,6],[16,8],[14,5],[7,11],[17,12]])f('#fff',x,y);f('#8a5a2a',7,18,10,4);f('#ffcc4d',10,19,4,1)}
 if(i===0){f(d,3,15,18,7);f('#3a3a4a',4,16,16,5);f(d,10,5,4,12);f('#c8c8d8',11,8,2,9);f(d,8,2,8,8);f('#ff3d5a',9,3,6,6);f('#ff9aa8',10,4,2,2);f('#ffcc4d',6,17,2,2);f('#57e6d9',17,17,2,2)}
 if(i===1){f(d,6,3,12,10);f('#ffcc4d',7,4,10,8);f('#fff0a0',8,5,2,5);f('#ffcc4d',3,5,3,1);f('#ffcc4d',3,5,1,5);f('#ffcc4d',3,9,4,1);f('#ffcc4d',18,5,3,1);f('#ffcc4d',20,5,1,5);f('#ffcc4d',17,9,4,1);f('#c8901a',10,12,4,5);f(d,6,17,12,5);f('#8a5a2a',7,18,10,3)}
 if(i===2){for(const [x,y,w,h] of [[4,4,13,3],[4,4,3,10],[4,11,14,3],[15,11,3,9],[8,17,10,3],[8,15,3,5]]){f('#222232',x,y,w,h);f('#565670',x+1,y+1,w-2,1)}f('#e8e8f0',16,3,5,5);f('#ffcc4d',21,4,2,1);f('#ffcc4d',21,6,2,1)}
 if(i===3){f(d,2,8,15,13);f(d,4,6,11,17);f('#4a4a5a',3,9,13,11);f('#4a4a5a',5,7,9,15);f('#26262f',5,10,9,9);f('#8a8a9a',6,11,4,1);f(d,14,3,9,7);f('#8a5a2a',15,7,3,3);f('#8a5a2a',17,5,3,3);f('#8a5a2a',19,4,3,2)}
 if(i===4){f(d,8,2,8,4);f('#c8c8d8',9,3,6,2);f(d,9,6,6,3);f(d,6,8,12,15);f('#8fe85a',7,9,10,13);f('#d8ffb0',8,10,2,9);f('#fff',8,13,8,6);f(d,10,14,4,3);f('#fff',11,15);f('#fff',13,15);f(d,11,17,2,1)}
 if(i===5){for(let k=0;k<20;k++){f(d,1+k,20-k,4,4)}for(let k=0;k<19;k++){f(k<6?'#5a2a12':k<16?'#e0a860':'#f4f4f4',2+k,21-k,2,2)}f('#4fd1ff',21,2,2,2);f(d,2,3,8,8);f('#ff3d5a',3,4,6,6);f('#fff',5,6,2,2)}})}
function roomArt(k){const i=ROOMS[k].id;return art('r'+i,24,24,(q,f)=>{const r=ALL_ROOMS[i];f(r.col,0,0,24,24);f('#00000040',0,16,24,8);
 if(i===0){f('#3a2010',2,3,20,16);for(let y=4;y<18;y+=5)for(let x=3;x<21;x+=2)f(['#ff4d6d','#57e6d9','#ffcc4d','#8ae85a'][(x+y)%4],x,y+(x%3===0),1,4-(x%3===0))}
 if(i===1){f('#ffcc4d',11,0,2,5);f('#ffcc4d',6,5,12,2);for(const x of [6,11,16]){f('#fff0a0',x,7,2,3)}for(let x=0;x<24;x+=6)f('#ffffff18',x,16,3,8)}
 if(i===2){for(const [x,y] of [[3,9],[10,5],[17,10]]){f('#8a4a22',x,y+8,5,5);f('#4fd16a',x+1,y,3,8);f('#8ae85a',x-1,y+2,3,3);f('#8ae85a',x+3,y+4,3,3)}}
 if(i===3){f('#6a3f1a',3,13,18,4);f('#4a2a10',4,17,3,6);f('#4a2a10',17,17,3,6);f('#ffcc4d',6,6,6,3);f('#c8c8d8',8,9,1,4);f('#fff',13,11,6,2)}
 if(i===4){for(const x of [2,10,18]){f('#111',x,6,5,16);f(['#ff4d9d','#57e6d9','#ffcc4d'][x/8|0],x+1,8,3,4);f('#fff',x+1,6,3,1);f('#888',x+1,14,3,1)}}
 if(i===5){for(let y=0;y<24;y+=4)for(let x=(y%8);x<24;x+=8)f('#ffffff25',x,y,4,4);f('#e8e8f0',4,10,16,11);f('#333',6,8,4,2);f('#333',14,8,4,2);f('#222',7,13,10,6)}
 if(i===6){for(const [x,y] of [[3,3],[8,7],[19,4],[15,2],[21,11]])f('#fff',x,y);for(let k=0;k<12;k++)f('#c8c8d8',5+k,15-k*.7|0,3,3);f('#8a8a9a',10,13,2,9);f('#8a8a9a',6,21,10,2)}
 if(i===7){for(const [x,y] of [[2,12],[10,12],[6,5]]){f('#8a5a2a',x,y,8,10);f('#3a2410',x,y+2,8,1);f('#3a2410',x,y+7,8,1)}f('#ff4d6d',18,14,3,6)}
 if(i===8){f('#5a2a12',2,6,20,14);f('#1f9a6a',4,8,16,10);for(const [x,y,c] of [[7,10,'#fff'],[13,12,'#ff4d6d'],[15,10,'#ffcc4d'],[11,14,'#4fd1ff']])f(c,x,y,2,2)}
 if(i===9){f('#111',3,8,15,10);f('#222232',5,5,9,4);f('#fff',4,13,13,3);for(let x=5;x<16;x+=3)f('#111',x,13,1,2);f('#111',5,18,2,4);f('#111',14,18,2,4);f('#ffcc4d',19,3,1,8);f('#ffcc4d',20,3,3,2);f('#ffcc4d',17,10,3,2)}
 if(i===10){for(const x of [2,13]){f('#e8e8f0',x,6,9,15);f('#333',x+2,7,3,1);f('#333',x+1,10,7,8);f('#57e6d9',x+2,11,5,6);f('#fff',x+3,12,2,2)}for(let x=1;x<23;x+=2)f('#c8c8d8',x,2,1,1);f('#ff4d9d',5,2,3,3);f('#ffcc4d',15,2,3,3)}
 if(i===11){for(let k=0;k<10;k++){f('#3a2a14',k,9-k,2,2);f('#3a2a14',22-k,9-k,2,2)}f('#14284a',9,6,6,6);f('#ffedb0',10,7,2,2);f('#8a5a2a',3,13,11,8);f('#3a2410',3,16,11,1);f('#ffcc4d',8,16,2,2);f('#e8e8f0',16,14,5,7);f('#111',17,16,1,1);f('#111',19,16,1,1)}
 if(i===12){f('#222',2,4,20,2);for(let y=7;y<11;y+=2)f('#00000050',3,y,18,1);f('#ff4d6d',3,12,18,6);f('#ff4d6d',6,9,11,4);f('#bfe8ff',8,10,3,3);f('#bfe8ff',13,10,3,3);for(const x of [4,15]){f('#111',x,17,5,5);f('#888',x+1,18,3,3)}f('#ffcc4d',19,14,2,2)}
 if(i===13){f('#0d0718',4,3,16,16);f('#0d0718',6,1,12,20);f('#f7ecd2',6,4,12,14);f('#f7ecd2',8,3,8,16);f('#0d0718',11,5,2,7);f('#0d0718',11,10,5,2);for(const [x,y] of [[11,4],[17,10],[11,17],[6,10]])f('#c8901a',x,y,1,1)}
 if(i===14){for(const [x,y,w,h,c] of [[2,3,9,11,'#57e6d9'],[13,5,9,8,'#ff4d9d']]){f('#ffcc4d',x,y,w,h);f('#14284a',x+1,y+1,w-2,h-2);f(c,x+3,y+3,w-6,h-5)}f('#c8c8d8',10,14,4,3);f('#e8e8f0',9,17,6,5)}})}
const cardArt=c=>CARDS[c].t===0?portrait(CARDS[c].i):CARDS[c].t===1?weaponArt(CARDS[c].i):roomArt(CARDS[c].i);
/* little walking person, 16x18 */
const person=(i,step)=>walker(SUS[i].id,step);
function walker(id,step){return art('m'+id+step,16,18,(q,f)=>{const s=ALL_SUS[id],d='#0d0718';f('#0005',3,16,10,2);
 f(d,4,8,8,8);f(s.col,5,9,6,5);f(d,4,14,3,2+(step?1:0));f(d,9,14,3,2+(step?0:1));f(s.skin,3,10,1,3);f(s.skin,12,10,1,3);
 f(d,4,1,8,9);f(s.skin,5,3,6,6);f('#111',6,5);f('#111',9,5);
 if(s.st==='chef'){f('#fff',5,0,6,3);f('#fff',4,0,3,2)}else if(s.st==='top'){f('#181028',5,0,6,3);f('#181028',3,2,10,1)}else if(s.st==='bald'){f(s.hair,4,4,1,4);f(s.hair,11,4,1,4);f(s.hair,6,8,4,2)}else if(s.st==='cap'){f(s.col,4,1,8,3);f(s.col,11,3,3,1)}else if(s.st==='turban'){f(s.col,4,1,8,3);f(s.col,6,0,4,1);f('#ffd23f',7,1,2,2)}else if(s.st==='pilot'){f('#5a3a1a',4,1,8,3);f('#5a3a1a',4,3,1,5);f('#5a3a1a',11,3,1,5);f('#c8c8d8',5,2,6,1);f('#111',9,5,2,1)}else if(s.st==='bun'){f(s.hair,6,0,4,2);f(s.hair,4,2,8,2);f(s.hair,4,4,1,3);f(s.hair,11,4,1,3);f('#fff',6,9,4,1)}else if(s.st==='phones'){f(s.hair,5,1,6,3);f('#222232',4,1,8,1);f('#ff4d6d',3,4,2,3);f('#ff4d6d',11,4,2,3)}else{f(s.hair,4,1,8,3);f(s.hair,4,3,1,5);f(s.hair,11,3,1,5);if(s.st==='spike'){f(s.hair,5,0,2,1);f(s.hair,9,0,2,1)}}})}
/* ---------- the board ---------- */
function boardBg(){const key='board:'+ROOMS.map(r=>r.id);if(cache.board!==key){delete cache[cache.board];cache.board=key}return art(key,GW*TS,GH*TS,(q,f)=>{for(let y=0;y<GH;y++)for(let x=0;x<GW;x++){f((x+y)%2?'#c9a46a':'#b8925a',x*TS,y*TS,TS,TS);f('#00000022',x*TS,y*TS+TS-1,TS,1);f('#00000022',x*TS+TS-1,y*TS,1,TS);f('#ffffff20',x*TS+1,y*TS+1,TS-3,1)}
 ROOMS.forEach((r,i)=>{const b=RECT[i],X=b.x*TS,Y=b.y*TS,W=b.w*TS,H=b.h*TS;f('#0d0718',X,Y,W,H);f(r.col,X+2,Y+2,W-4,H-4);const t=r.id;
  if(t===5||t===4)for(let y=2;y<H-6;y+=8)for(let x=2+((y/8|0)%2)*8;x<W-8;x+=16)f('#ffffff14',X+x,Y+y,8,8);else if(t===2)for(let k=0;k<70;k++)f('#ffffff18',X+3+(k*37)%(W-7),Y+3+(k*23)%(H-7),2,1);else for(let y=6;y<H-3;y+=6)f('#00000028',X+2,Y+y,W-4,1);
  if(t===1){f('#ffffff20',X+20,Y+12,40,24)}if(t===4)for(const x of [4,66]){f('#111',X+x,Y+4,10,16);f('#57e6d9',X+x+2,Y+6,6,5)}if(t===0||t===3)for(let x=4;x<W-6;x+=3)f(['#ff4d6d','#57e6d9','#ffcc4d','#8ae85a'][x%4],X+x,Y+3,2,5);if(t===8){f('#5a2a12',X+20,Y+14,40,22);f('#1f9a6a',X+23,Y+17,34,16)}if(t===6)for(let k=0;k<26;k++)f('#fff',X+4+(k*29)%(W-8),Y+4+(k*13)%(H-8));
  if(t===9){f('#111',X+24,Y+12,30,18);f('#fff',X+25,Y+25,28,4);for(let x=27;x<52;x+=4)f('#111',X+x,Y+25,2,2)}if(t===10)for(const x of [6,22,62]){f('#e8e8f0',X+x,Y+5,12,14);f('#333',X+x+2,Y+8,8,8);f('#57e6d9',X+x+4,Y+10,4,4)}if(t===11){for(let k=0;k<14;k++){f('#3a2a14',X+2+k*3,Y+16-k,4,2);f('#3a2a14',X+W-6-k*3,Y+16-k,4,2)}f('#8a5a2a',X+8,Y+22,14,10);f('#8a5a2a',X+58,Y+24,14,8)}if(t===12){f('#ff4d6d',X+22,Y+14,36,12);f('#ff4d6d',X+30,Y+8,20,7);f('#bfe8ff',X+33,Y+10,14,4);for(const x of [26,48]){f('#111',X+x,Y+24,8,7)}}if(t===13){f('#f7ecd2',X+31,Y+7,18,22);f('#f7ecd2',X+28,Y+10,24,16);f('#111',X+39,Y+11,2,8);f('#111',X+39,Y+17,8,2)}if(t===14)for(const [x,c] of [[6,'#57e6d9'],[30,'#ff4d9d'],[54,'#ffcc4d']]){f('#ffcc4d',X+x,Y+6,18,16);f('#14284a',X+x+2,Y+8,14,12);f(c,X+x+6,Y+11,6,6)}
  q.font="6px 'Press Start 2P',monospace";q.textAlign='center';q.fillStyle='#000';q.fillText(r.n,X+W/2+1,Y+H-4+1);q.fillStyle='#f7ecd2';q.fillText(r.n,X+W/2,Y+H-4);
  if(PASS[i]!==undefined){const px=X+(i%3?W-12:3),py=Y+H-22;f('#111',px,py,9,9);for(let k=0;k<3;k++)f('#888',px+1+k*2,py+2+k*2,7-k*2,1)}});
 DOORS.forEach((ds,i)=>{for(const d of ds){const [ix,iy]=inward(i,d),X=(d[0]+ix)/2*TS+8,Y=(d[1]+iy)/2*TS+8;if(d[1]===iy){f('#ffcc4d',X-2,Y-6,4,12);f('#5a3410',X-1,Y-4,2,8)}else{f('#ffcc4d',X-6,Y-2,12,4);f('#5a3410',X-4,Y-1,8,2)}}})})}
