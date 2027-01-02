"use strict";
/* One engine for one or two players. The host (or the only device) runs the case; a second phone sends what its
   player does and receives only what that player may see. ME is the seat of this device. */
let G=null,ME=0,net=null,duo=null,night=0,score=0,credits=3,heroIx=0,guestHero=null,wins=[0,0],story=0,gen=0,fast=false,paused=false,held=[];
let hi=store.get('ma-hi',null);
if(!Array.isArray(hi)||!hi.length||!hi.every(h=>Array.isArray(h)&&typeof h[0]==='string'&&Number.isFinite(h[1])))hi=[['ACE',9000],['BEA',6000],['CAL',3000]];
hi=hi.slice(0,5).map(h=>[h[0].slice(0,3).replace(/[<>&"]/g,''),h[1]]);
const sleep=ms=>{const my=gen;return new Promise(r=>setTimeout(function go(){if(my!==gen)return;paused?held.push(go):r()},fast?0:ms))};
/* solo only: while the pause screen is up, timers and walking tokens wait */
const unpause=()=>{paused=false;held.splice(0).forEach(f=>f())};
const guest=()=>!!net&&net.role==='guest';
const send=m=>{if(net)net.link.send(m)};
const nameOf=(i,seat=ME)=>i===seat?'YOU':G.P[i].name;
const NIGHTS=[{n:'NIGHT ONE',who:'BIG SAL ARCADE MANOR',rivals:[['GUS',0],['MIMI',0],['HOLT',1]]},{n:'NIGHT TWO',who:'THE STORM',rivals:[['MIMI',1],['HOLT',1],['IVY',2]]},{n:'NIGHT THREE',who:'THE LAST COIN',rivals:[['HOLT',2],['IVY',2],['NOIR',2]]}];

/* ---------- what each seat hears and sees. to = a seat, or -1 for everyone ---------- */
const FX={
 log(t){const m=$('msg'),p=document.createElement('p'),at=m.scrollTop,h=m.scrollHeight;p.textContent=t;m.prepend(p);while(m.children.length>150)m.lastChild.remove();m.scrollTop=at>4?at+m.scrollHeight-h:0},
 beep:(...a)=>beep(...a),jingle:(a,s)=>jingle(a,s),
 burst(x,y,col,n=16){for(let i=0;i<n;i++){const a=R()*7,v=20+R()*60;G.fx.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,t:.4+R()*.5,col})}},
 word(x,y,text,col='#ffcc4d',s){G.fx.push({x:Math.max(40,Math.min(264,x)),y:Math.max(12,y),vx:0,vy:-12,t:1.3,col,text,s})}};
function fx(to,k,...a){if(to<0||to===ME)FX[k](...a);if(guest()===false&&net&&to!==0)send({t:'fx',k,a})}
/* a line in the case log, worded for whoever reads it */
function tell(text){fx(0,'log',text(0));if(net)fx(1,'log',text(1))}
const burst=(x,y,col,n)=>fx(-1,'burst',x,y,col,n),word=(x,y,text,col,s)=>fx(-1,'word',x,y,text,col,s);

/* ---------- kinds of case ---------- */
const KINDS={classic:{n:'CLASSIC CASE',d:'Question the guests and work out who holds what.'},
 alibi:{n:'THE ALIBIS',d:'Two statements, both true. Each one ties two parts of the answer together.'},
 liar:{n:'THE LIAR',d:'Two witnesses spoke. One is lying and one is not.'},
 lab:{n:'THE CRIME LAB',d:'Each detective starts with a private lab finding. ? squares give findings instead of cards.'}};
let lastKind='',duoKind='any';
function pickKind(){if(net&&duoKind!=='any')return duoKind;if(!net&&night===0&&!store.get('ma-seen',0))return'classic';const k=Object.keys(KINDS).filter(k=>k!==lastKind);return k[R()*k.length|0]}
const typeOf=c=>CARDS[c].t;
const clause=c=>{const x=CARDS[c];return x.t===0?x.s+' did it':x.t===1?'the weapon was the '+x.n:'it happened in the '+x.n};
const denial=c=>{const x=CARDS[c];return x.t===0?x.s+' did not do it':x.t===1?'the weapon was not the '+x.n:'it did not happen in the '+x.n};
const factText=f=>f.k==='if'?'ALIBI: if '+clause(f.a)+', then '+clause(f.b)+'.':'WITNESS A: "'+clause(f.a).toUpperCase()+'." WITNESS B: "'+(f.nb?denial:clause)(f.b).toUpperCase()+'." Exactly one is telling the truth.';
/* how many suspects, weapons and rooms still fit every statement */
function fitting(facts){const ok=[new Set,new Set,new Set];for(let a=0;a<6;a++)for(let b=6;b<12;b++)for(let c=12;c<ALL;c++)if(facts.every(f=>holds(f,[a,b,c])))[a,b,c].forEach((x,t)=>ok[t].add(x));return ok.map(o=>o.size)}
/* statements are drawn until they agree with the envelope and leave plenty open */
function makeFacts(kind,env){const any=()=>R()*ALL|0,out=[];
 /* one witness says a thing was so, the other that a thing was not. Half the time the first is the honest one */
 if(kind==='liar'){const first=R()<.5,pair=shuffle([0,1,2]),pick=t=>{if(first)return env[t];let c;do c=any();while(typeOf(c)!==t||env.includes(c));return c};return[{k:'one',a:pick(pair[0]),b:pick(pair[1]),nb:1}]}
 if(kind!=='alibi')return out;
 for(let n=0;out.length<2&&n<500;n++){const f={k:'if',a:R()*12|0,b:any()};if(typeOf(f.a)===typeOf(f.b)||!holds(f,env)||out.some(o=>o.a===f.a||o.b===f.b||o.a===f.b&&o.b===f.a))continue;
  const left=fitting([...out,f]);if(left[0]>=4&&left[1]>=4&&left[2]>=6)out.push(f)}
 return out}
/* lab traits: [category, who has it (by guest, weapon, or place on the floor plan), said if the answer has it, said if not] */
const TRAITS=[[0,[0,1,5,7],'A smudged lens print: the culprit wears something over the eyes.','A clear-eyed sighting: nothing over the culprit\'s eyes.'],
 [0,[1,3,5,6,7,9],'A hat-band thread: the culprit had something on their head.','The camera caught a bare head.'],
 [0,[0,4,8],'A grey hair was on the cabinet.','The hair on the cabinet is not grey or white.'],
 [0,[3,4],'A bristle from a beard or moustache.','The culprit was smooth-faced.'],
 [1,[1,3,6,8,9],'The bruise is deep: a heavy weapon.','The bruise is shallow: nothing heavy.'],
 [1,[2,5,7],'Struck from a distance: something long.','Struck up close: nothing long.'],
 [1,[4,7,9],'Splinters of glass by the body.','Not a splinter of glass anywhere.'],
 [1,[1,2,3,6],'A trace of metal on the collar.','No trace of metal at all.'],
 [2,[0,1,2],'Rain on the sill: a room along the TOP of the manor.','Not a room along the TOP of the manor.'],
 [2,[6,7,8],'Cellar dust: a room along the BOTTOM of the manor.','Not a room along the BOTTOM of the manor.'],
 [2,[0,3,6],'The west wind got in: a room on the LEFT side.','Not a room on the LEFT side.'],
 [2,[2,5,8],'Moonlight on the floor: a room on the RIGHT side.','Not a room on the RIGHT side.'],
 [2,[0,2,6,8],'Cobwebs on Sal: a room with a secret passage.','No secret passage leads from that room.']];
/* a finding that rules out one suspect or weapon, or up to two rooms, this detective still thinks possible, or null */
function makeFind(m,env){const has=(c,list)=>list.includes(CARDS[c].t===2?CARDS[c].i:CARDS[c].t===0?SUS[CARDS[c].i].id:WPN[CARDS[c].i].id),good=[];
 for(const [t,list,yes,no] of TRAITS){const v=has(env[t],list),out=m.env(t).filter(c=>has(c,list)!==v);if(out.length&&out.length<=(t===2?2:1))good.push({out,text:(v?yes:no)+' Rules out '+out.map(c=>CARDS[c].s).join(', ')+'.'})}
 return good.length?good[R()*good.length|0]:null}
function addFind(p,f){p.finds.push(f);f.out.forEach(c=>p.mind.not(c,4));p.mind.solve()}
const MOTIVES=[['Sal sold her cabinet firmware to a rival.','Sal laughed at her thesis on pinball physics.','The token fits the slot on her unfinished machine.'],
 ['The Duke owed Sal more than his house is worth.','Sal proved the family crest came from a cereal box.','The Duke collects gold and cannot bear a gap.'],
 ['Sal wiped her name off the high-score table.','He banned her from the dance machine for life.','The token was her first prize, never handed over.'],
 ['Sal called the midnight soup "reheated".','The kitchen was to be turned into a claw-machine hall.','Sal had the only copy of Marlo\'s secret recipe.'],
 ['Sal burned the last page of the professor\'s book.','The token bears an inscription Quill must be first to read.','Sal cheated at their chess match for thirty years.'],
 ['Lou bet everything that Sal would give him the token.','Sal caught the loaded dice and kept them.','Luck ran out, and the token is said to bring it back.'],
 ['She foresaw Sal selling the manor, and disliked the ending.','Sal asked for his money back after every reading.','The cards told her the token was hers.'],
 ['Sal sold the Captain a plane with one wing.','The token is all that is left of a sunken cargo.','Sal told the whole bar the Captain is afraid of heights.'],
 ['Pearl was left out of the will, twice.','Sal unplugged her favourite cabinet mid-game.','She knitted Sal forty sweaters and he wore none.'],
 ['Sal pulled the plug in the middle of the big set.','Sal pressed JETT\'s best track under his own name.','The token would pay for a whole new sound system.']];
const motiveOf=()=>G.motive===undefined||G.motive===null?'':MOTIVES[SUS[CARDS[G.env[0]].i].id][G.motive];
const pickN=(n,k)=>shuffle([...Array(n).keys()]).slice(0,k);

/* ---------- state ---------- */
function newCase(){const two=!!net,humans=two?[heroIx,guestHero===heroIx?(guestHero+1)%ALL_SUS.length:guestHero]:[heroIx];
 const set={cast:[...humans,...shuffle([...ALL_SUS.keys()].filter(i=>!humans.includes(i))).slice(0,6-humans.length)].sort((a,b)=>a-b),arms:pickN(ALL_WPN.length,6).sort((a,b)=>a-b),manor:pickN(ALL_ROOMS.length,9)};setCase(set);
 const kind=pickKind(),env=[cid(0,R()*6|0),cid(1,R()*6|0),cid(2,R()*9|0)],facts=makeFacts(kind,env),deck=shuffle([...Array(ALL).keys()].filter(c=>!env.includes(c))),hands=[[],[],[],[]];deck.forEach((c,i)=>hands[i%4].push(c));
 const starts=[[6,3],[12,3],[6,9],[12,9]],seats=humans.map(i=>set.cast.indexOf(i));
 const chars=[...seats,...shuffle([0,1,2,3,4,5].filter(i=>!seats.includes(i))).slice(0,4-seats.length)];
 const sizes=hands.map(h=>h.length),nd=NIGHTS[night];
 const P=hands.map((h,i)=>{const human=i<humans.length,riv=human?null:nd.rivals[i-1];return{hand:h.sort((a,b)=>a-b),x:starts[i][0],y:starts[i][1],vx:starts[i][0],vy:starts[i][1],room:-1,sus:chars[i],human,name:human?(two?'P'+(i+1):'YOU'):riv[0],out:false,summoned:false,mind:mind(i,h,sizes,human?2:riv[1],human||riv[1]?facts:[]),notes:{},seen:[],finds:[],lens:1}});
 const spare=[0,1,2,3,4,5].filter(i=>!chars.includes(i)),rs=shuffle([0,1,2,3,4,5,6,7,8]);
 G={env,set,kind,facts,motive:R()*3|0,P,turn:0,turns:0,phase:'roll',dice:[1,1],roll:0,can:null,rolling:false,spare:spare.map((s,i)=>({sus:s,room:rs[i],vx:0,vy:0})),wpn:[0,1,2,3,4,5].map(i=>({i,room:rs[i+2],vx:-1,vy:-1})),clues:[[0,3],[18,3],[0,9],[18,9]].map(([x,y])=>({x,y,on:true})),over:false,fx:[],night,duo:two};
 for(const s of G.spare){const [x,y]=roomSpot(s.room,3);s.vx=x;s.vy=y}for(const w of G.wpn){const [x,y]=weaponSpot(w.room,w.i);w.vx=x;w.vy=y}
 /* the least sharp rivals make nothing of statements or lab work */
 if(kind==='lab')for(const p of P)if(p.human||p.mind.skill){const f=makeFind(p.mind,env);if(f)addFind(p,f)}
 $('msg').innerHTML='';hud()}
const roomSpot=(ri,k)=>{const r=RECT[ri];return[r.x+.4+(k%4)*1.05,r.y+1.55]};
const weaponSpot=(ri,i)=>{const r=RECT[ri];return[r.x+.2+(i%4)*1.15,r.y+.55]};
/* one player: the case is kept after each thing you do; between cases, where you had got to is kept */
const solo=()=>!net&&!!G&&!G.duo;
function keep(phase){if(!solo()||G.over||G.turn!==0)return;phase=phase||G.phase;if(phase==='busy')return;const P=G.P.map(p=>{const {mind,moving,...rest}=p;return{...rest,poss:mind.poss.map(s=>[...s]),skill:mind.skill,ors:mind.ors}});
 store.set('ma-save',{night,score,credits,heroIx,set:G.set,kind:G.kind,facts:G.facts,motive:G.motive,env:G.env,turns:G.turns,phase,roll:G.roll,dice:G.dice,P,spare:G.spare,wpn:G.wpn,clues:G.clues,log:[...$('msg').children].map(p=>p.textContent)})}
/* a note ticked while the others are playing goes into the kept case */
function keepNotes(i){if(!solo())return;if(G.turn===0&&G.phase!=='busy')return keep();const s=saved();if(s&&s.P){s.P[i].notes=G.P[i].notes;store.set('ma-save',s)}}
/* between: 'next' = a case is about to start, 'lost' = the CONTINUE? screen, 'end' = the final score */
const mark=(between,more)=>store.set('ma-save',{between,night,score,credits,heroIx,...more});
const forget=()=>store.set('ma-save',null);
/* the kept game, or null when there is none or it is damaged */
function saved(){const s=store.get('ma-save',null),arr=(a,n)=>Array.isArray(a)&&(n===undefined||a.length===n),card=c=>int(c,ALL),env=e=>arr(e,3)&&e.every(card);
 const ids=(a,n,max)=>arr(a,n)&&a.every(v=>int(v,max))&&new Set(a).size===n,cards=v=>v&&ids(v.cast,6,ALL_SUS.length)&&ids(v.arms,6,ALL_WPN.length)&&ids(v.manor,9,ALL_ROOMS.length);
 if(!s||!int(s.night,3)||!int(s.heroIx,ALL_SUS.length)||!Number.isFinite(s.score)||!Number.isFinite(s.credits))return null;
 /* a case kept by an earlier version has none of these: it is a classic case with the first cast */
 if(s.set!==undefined&&!cards(s.set)||s.kind!==undefined&&!KINDS.hasOwnProperty(s.kind)||s.motive!=null&&!int(s.motive,3)||s.facts!==undefined&&!(arr(s.facts)&&s.facts.every(f=>f&&(f.k==='if'||f.k==='one')&&card(f.a)&&card(f.b))))return null;
 if(s.between!==undefined)return s.between==='next'||s.between==='end'||s.between==='lost'&&env(s.env)&&typeof s.why==='string'?s:null;
 const who=p=>p&&int(p.sus,6)&&typeof p.name==='string'&&arr(p.hand)&&p.hand.every(card)&&arr(p.poss,ALL)&&p.poss.every(a=>arr(a))&&arr(p.ors)&&arr(p.seen)&&!!p.notes&&(p.finds===undefined||arr(p.finds)&&p.finds.every(f=>f&&typeof f.text==='string'&&arr(f.out)&&f.out.every(card)))&&int(p.room+1,10)&&[p.x,p.y,p.vx,p.vy].every(Number.isFinite);
 return env(s.env)&&arr(s.P,4)&&s.P.every(who)&&arr(s.spare)&&arr(s.wpn,6)&&arr(s.clues)&&arr(s.log)&&Number.isFinite(s.turns)?s:null}
function resume(){const s=saved();if(!s){forget();return menu()}gen++;night=s.night;score=s.score;credits=s.credits;heroIx=s.heroIx;
 if(s.between==='next')return nightScreen();
 if(s.between==='end')return ending();
 if(s.between==='lost'){G={...demoBoard(),env:s.env,motive:s.motive};setCase(s.set);return loseCase(s.why)}
 setCase(s.set);const facts=s.facts||[],sizes=s.P.map(p=>p.hand.length);
 const P=s.P.map((p,i)=>{const {poss,skill,ors,...rest}=p,m=mind(i,p.hand,sizes,skill);poss.forEach((a,c)=>{m.poss[c].clear();a.forEach(h=>m.poss[c].add(h))});m.ors.push(...ors);m.facts=skill?facts:[];return{finds:[],...rest,mind:m}});
 const phase=['move','ask','done'].includes(s.phase)?s.phase:'roll';
 G={env:s.env,set:s.set||FIRST,kind:s.kind||'classic',facts,motive:s.motive,P,turn:0,turns:s.turns,phase,dice:s.dice||[1,1],roll:s.roll||0,can:null,rolling:false,spare:s.spare,wpn:s.wpn,clues:s.clues,over:false,fx:[],night};
 if(phase==='move')G.can=reach(0,G.roll);
 $('bMenu').hidden=false;$('msg').innerHTML='';s.log.reverse().forEach(FX.log);hide();hud();FX.log('Back to the case. Your turn.')}

/* ---------- panel ---------- */
function cardEl(c,tag='div',cls=''){const e=document.createElement(tag);e.className='card '+cls;e.title=CARDS[c].n;const k=document.createElement('canvas');k.width=k.height=24;k.getContext('2d').drawImage(cardArt(c),0,0);const s=document.createElement('span');s.textContent=CARDS[c].s;e.append(k,s);return e}
function hud(){if(!G||!G.P.length)return;const me=G.P[ME];$('who').textContent='';G.P.forEach((p,i)=>{const d=document.createElement('div');d.className=(i===G.turn?'on ':'')+(p.out?'out':'');const k=document.createElement('canvas');k.width=k.height=24;k.getContext('2d').drawImage(portrait(p.sus),0,0);d.append(k,nameOf(i));$('who').append(d)});
 $('hand').textContent='';me.hand.forEach(c=>$('hand').append(cardEl(c)));
 const mine=G.turn===ME&&!G.over&&G.phase!=='busy'&&!me.out;
 $('bRoll').disabled=!(mine&&G.phase==='roll');$('bRoll').textContent=G.roll?'ROLLED '+G.dice[0]+'+'+G.dice[1]:'ROLL';
 $('bAsk').disabled=!(mine&&me.room>=0&&(G.phase==='ask'||G.phase==='roll'&&me.summoned));
 $('bAccuse').disabled=!mine;$('bEnd').disabled=!(mine&&G.phase!=='roll');$('bLens').disabled=!(mine&&me.lens>0);$('bLens').textContent='LENS x'+me.lens;
 const pass=mine&&G.phase==='roll'&&PASS[me.room]!==undefined;$('passbtn')?.remove();if(pass){const b=document.createElement('button');b.id='passbtn';b.dataset.k='P';b.textContent='PASSAGE TO '+ROOMS[PASS[me.room]].n;b.style.gridColumn='1/-1';b.onclick=()=>doIt('pass');$('acts').append(b)}}

/* ---------- moving ---------- */
function tween(obj,x,y,ms){if(fast){obj.vx=x;obj.vy=y;return Promise.resolve()}const sx=obj.vx,sy=obj.vy,my=gen;let last=performance.now(),run=0;return new Promise(res=>{const step=()=>{if(my!==gen)return;const now=performance.now();if(!paused)run+=now-last;last=now;const k=Math.min(1,run/ms);obj.vx=sx+(x-sx)*k;obj.vy=sy+(y-sy)*k;k<1?requestAnimationFrame(step):res()};step()})}
async function walk(i,path,room){const p=G.P[i];p.moving=true;if(p.room>=0&&path.length){const d=path[0],[ix,iy]=inward(p.room,d);p.vx=ix;p.vy=iy}p.room=-1;p.summoned=false;
 for(const [x,y] of path){await tween(p,x,y,130);fx(-1,'beep',160+(x+y)%3*30,.04,'triangle',.05);p.x=x;p.y=y}
 if(room>=0){const [ix,iy]=inward(room,[p.x,p.y]);await tween(p,ix,iy,130);await settle(i,room)}
 p.moving=false}
async function settle(i,room){const p=G.P[i];p.room=room;const [x,y]=roomSpot(room,i);await tween(p,x,y,220);p.x=Math.round(x);p.y=Math.round(y);burst((x+.5)*TS,(y+.5)*TS,'#ffcc4d',10);fx(-1,'beep',440,.1,'square',.04,660)}
async function rollDice(i){G.phase='busy';G.rolling=true;hud();for(let k=0;k<8&&!fast;k++){G.dice=[1+(R()*4|0),1+(R()*4|0)];fx(-1,'beep',200+R()*300,.04);await sleep(60)}
 G.dice=[1+(R()*4|0),1+(R()*4|0)];G.roll=G.dice[0]+G.dice[1];const p=G.P[i];word((p.vx+.5)*TS,p.vy*TS-4,String(G.roll),'#ffcc4d',14);await sleep(350);G.rolling=false}
async function claimClue(i){const p=G.P[i];if(p.room>=0)return;const c=G.clues.find(c=>c.on&&c.x===p.x&&c.y===p.y);if(!c)return;c.on=false;
 const f=G.kind==='lab'&&(p.human||p.mind.skill)&&makeFind(p.mind,G.env);
 if(f){addFind(p,f);burst(c.x*TS+8,c.y*TS+8,'#57e6d9',24);if(p.human){keep('done');fx(i,'jingle',[660,880,1320]);fx(i,'word',c.x*TS+8,c.y*TS,'CLUE!','#57e6d9')}tell(s=>nameOf(i,s)+' found a piece of evidence.');if(p.human){fx(i,'log','LAB: '+f.text);await ask(i,'find',['FROM THE LAB',f.text])}return}
 const unknown=[];G.P.forEach((o,j)=>{if(j!==i)o.hand.forEach(k=>{if(p.mind.poss[k].size>1)unknown.push([k,j])})});burst(c.x*TS+8,c.y*TS+8,'#57e6d9',24);if(!unknown.length)return;const [k,j]=unknown[R()*unknown.length|0];p.mind.saw(k,j);
 if(!p.human&&keepsNotes(i))note(i,k,j);
 if(p.human){note(i,k,j);keep('done');fx(i,'jingle',[660,880,1320]);fx(i,'word',c.x*TS+8,c.y*TS,'CLUE!','#57e6d9');tell(s=>nameOf(i,s)+' found a hidden clue.');await ask(i,'reveal',['A HIDDEN CLUE',G.P[j].name+' holds this card.',k])}else tell(()=>p.name+' found a hidden clue.')}
async function passage(i){const p=G.P[i],to=PASS[p.room];burst((p.vx+.5)*TS,(p.vy+.5)*TS,'#8a4fd1',24);fx(-1,'beep',500,.35,'sawtooth',.05,90);await sleep(250);const [x,y]=roomSpot(to,i);p.vx=x;p.vy=y;p.room=to;p.x=Math.round(x);p.y=Math.round(y);p.summoned=false;burst((x+.5)*TS,(y+.5)*TS,'#8a4fd1',24);tell(s=>(i===s?'You take':p.name+' takes')+' a secret passage to the '+ROOMS[to].n+'.')}

/* ---------- what a person does, from this device or the other one ---------- */
const int=(v,n)=>Number.isInteger(v)&&v>=0&&v<n;
function doIt(a,arg){audio();if(guest())send({t:'act',a,arg});else act(ME,a,arg)}
async function act(i,a,arg){if(!G||!G.P.length||G.over)return;const p=G.P[i];if(!p||!p.human)return;
 if(a==='mark'){const [k,v]=arg||[];if(/^\d+:[0-3]$/.test(k)&&int(v,4)){p.notes[k]=v;keepNotes(i)}return}
 if(G.turn!==i||p.out||G.phase==='busy')return;const room=p.room,my=gen;
 if(a==='roll'&&G.phase==='roll'){await rollDice(i);G.can=reach(i,G.roll);G.phase='move';hud();fx(i,'log',Object.keys(G.can.rooms).length?'Tap a glowing room or square.':'No room in reach. Tap a glowing square.');
  if(!Object.keys(G.can.tiles).length&&!Object.keys(G.can.rooms).length){G.phase='done';G.can=null;fx(i,'log','You are boxed in.')}}
 else if(a==='pass'&&G.phase==='roll'&&PASS[room]!==undefined){G.phase='busy';hud();await passage(i);G.phase='ask'}
 else if(a==='move'&&G.phase==='move'&&arg){const [x,y]=arg,ri=inRoom(x,y);let dest=null,to=-1;if(ri>=0&&G.can.rooms[ri]){dest=G.can.rooms[ri].path;to=ri}else if(G.can.tiles[x+','+y])dest=G.can.tiles[x+','+y].path;else return;
  G.can=null;G.phase='busy';hud();await walk(i,dest,to);await claimClue(i);G.phase=to>=0?'ask':'done';fx(i,'log',to>=0?'You are in the '+ROOMS[to].n+'. Question someone.':'Turn over when you are ready.')}
 else if(a==='ask'&&room>=0&&(G.phase==='ask'||G.phase==='roll'&&p.summoned)&&arg&&int(arg[0],6)&&int(arg[1],6)){G.can=null;await question(i,arg[0],arg[1]);G.phase='done'}
 else if(a==='accuse'&&arg&&int(arg[0],6)&&int(arg[1]-6,6)&&int(arg[2]-12,9))return accuse(i,arg);
 else if(a==='lens'&&p.lens>0&&int(arg,4)&&arg!==i){const o=G.P[arg],un=o.hand.filter(c=>!p.seen.includes(c));if(!un.length){fx(i,'log','You already know every card '+o.name+' holds.');return}
  const was=G.phase;G.phase='busy';p.lens--;const c=un[R()*un.length|0];p.mind.saw(c,arg);note(i,c,arg);keep(was);fx(i,'jingle',[880,1100]);hud();await ask(i,'reveal',['THROUGH THE LENS',o.name+' holds this card.',c]);G.phase=was}
 else if(a==='end'&&G.phase!=='roll')return nextTurn();
 else return;
 if(my!==gen)return;hud();keep();handOver()}
/* a seat whose player has left is played by the computer */
function handOver(){if(!G||G.over||G.phase==='busy'||G.P[G.turn].human)return;if(G.phase==='roll')aiTurn(G.turn);else nextTurn()}

/* ---------- questions ---------- */
/* a notebook is kept for every person, and for a friend's seat while the computer holds it */
const keepsNotes=i=>G.P[i].human||!!G.duo&&i===1;
async function question(i,sus,wpn){const p=G.P[i],room=p.room,cards=[cid(0,sus),cid(1,wpn),cid(2,room)];G.phase='busy';p.summoned=false;hud();
 /* the accused and the weapon are brought to the room */
 const pi=G.P.findIndex(o=>o.sus===sus),obj=pi>=0?G.P[pi]:G.spare.find(s=>s.sus===sus),w=G.wpn[wpn];
 if(pi!==i){const [x,y]=roomSpot(room,pi>=0?pi:3);await tween(obj,x,y,380);obj.room=room;if(pi>=0){obj.x=Math.round(x);obj.y=Math.round(y);obj.summoned=true}burst((x+.5)*TS,(y+.5)*TS,SUS[sus].col,14)}
 const [wx,wy]=weaponSpot(room,wpn);await tween(w,wx,wy,300);w.room=room;burst((wx+.4)*TS,(wy+.4)*TS,'#fff',12);fx(-1,'beep',300,.2,'square',.05,900);
 word((p.vx+.5)*TS,p.vy*TS-2,SUS[sus].s+'?','#fff');tell(s=>nameOf(i,s)+': was it '+SUS[sus].n+' with the '+WPN[wpn].n+' in the '+ROOMS[room].n+'?');await sleep(p.human?400:900);
 for(let k=1;k<4;k++){const j=(i+k)%4,o=G.P[j],has=cards.filter(c=>o.hand.includes(c));
  if(!has.length){G.P.forEach(q=>q.mind.passed(j,cards));word((o.vx+.5)*TS,o.vy*TS-2,'PASS','#aaa');tell(s=>nameOf(j,s)+' cannot disprove it.');G.P.forEach((q,n)=>{if(n!==j&&keepsNotes(n))cards.forEach(c=>noteNo(n,c,j))});fx(-1,'beep',120,.15,'sawtooth',.04);await sleep(650);continue}
  let show;if(o.human){if(net)fx(1-j,'log',o.name+' is choosing a card to show.');show=await ask(j,'pick',[nameOf(i,j)+(i===j?'':' ASKS')+'. SHOW ONE CARD',has]);if(!has.includes(show))show=has[0]}else show=has.find(c=>o.shown?.[i]?.includes(c))??has[R()*has.length|0];
  (o.shown=o.shown||{}),(o.shown[i]=o.shown[i]||[]).push(show);
  G.P.forEach((q,n)=>{if(n===i)q.mind.saw(show,j);else q.mind.showed(j,cards)});
  word((o.vx+.5)*TS,o.vy*TS-2,'NO!','#ff4d6d');fx(-1,'jingle',[520,390],.09);tell(s=>nameOf(j,s)+' disproved it.');
  if(!p.human&&keepsNotes(i))note(i,show,j);
  if(p.human){note(i,show,j);keep('done');await ask(i,'reveal',[o.name+' SHOWS YOU','It was not in the envelope.',show])}else await sleep(500);
  hud();return j}
 tell(()=>'Nobody could disprove it!');word((p.vx+.5)*TS,p.vy*TS-10,'NOBODY!','#57e6d9',12);fx(-1,'jingle',[392,523,659]);if(p.human&&cards.some(c=>!p.hand.includes(c)))fx(i,'log','Interesting. Check your notebook.');await sleep(600);hud();return -1}

/* ---------- the computer's turn ---------- */
const cardsOf=t=>[[0,6],[6,12],[12,21]][t];
function wanted(m,t,hand){const env=m.env(t);if(env.length===1){const own=hand.filter(c=>CARDS[c].t===t);return own.length?own[0]:env[0]}return shuffle(env)[0]}
function solved(m){return[0,1,2].every(t=>m.env(t).length===1)}
async function aiTurn(i){const p=G.P[i],m=p.mind;await sleep(350);
 if(solved(m))return accuse(i,[0,1,2].map(t=>m.env(t)[0]));
 const all=[0,1,2,3,4,5,6,7,8],size=m.poss.reduce((a,s)=>a+s.size,0);p.idle=size===p.size?(p.idle||0)+1:0;p.size=size;
 let need=m.env(2).length>1?m.env(2).map(c=>CARDS[c].i):all;
 /* three turns with nothing new: try somewhere other than this room and the one its passage leads to */
 if(p.idle>2){const away=r=>r!==p.room&&r!==PASS[p.room];need=need.filter(away);if(!need.length)need=all.filter(away)}
 if(p.room>=0&&p.summoned&&need.includes(p.room)){}
 else if(p.room>=0&&PASS[p.room]!==undefined&&need.includes(PASS[p.room]))await passage(i);
 else{await rollDice(i);const c=reach(i,G.roll),open=Object.keys(c.rooms).map(Number),good=open.filter(r=>need.includes(r));
  if(good.length||open.length&&R()<.3){const r=shuffle(good.length?good:open)[0];await walk(i,c.rooms[r].path,r)}
  else{let best=null,bd=1e9;for(const k in c.tiles){const [x,y]=k.split(',').map(Number);let d=1e9;for(const r of need)if(r!==p.room)for(const [a,b] of DOORS[r])d=Math.min(d,Math.abs(a-x)+Math.abs(b-y));if(G.clues.some(q=>q.on&&q.x===x&&q.y===y))d-=4;if(d<bd){bd=d;best=c.tiles[k]}}
   if(best)await walk(i,best.path,-1);await claimClue(i);return nextTurn()}}
 if(p.room<0)return nextTurn();
 await question(i,CARDS[wanted(m,0,p.hand)].i,CARDS[wanted(m,1,p.hand)].i);
 if(solved(m)&&m.skill>0){await sleep(500);return accuse(i,[0,1,2].map(t=>m.env(t)[0]))}
 nextTurn()}
async function nextTurn(){if(!G||G.over)return;if(G.back)seatBack();do{G.turn=(G.turn+1)%4}while(G.P[G.turn].out);G.roll=0;G.can=null;G.phase='roll';const p=G.P[G.turn];
 if(G.turn===0)G.turns++;hud();
 if(!p.human)return aiTurn(G.turn);
 fx(G.turn,'beep',880,.08);fx(G.turn,'beep',1175,.12,'square',.05,0,.09);fx(G.turn,'log','Your turn.'+(p.summoned?' You were summoned: you may question here.':''));if(net)fx(1-G.turn,'log',p.name+"'s turn.");keep()}

/* ---------- accusation ---------- */
async function accuse(i,three){G.phase='busy';G.can=null;hud();const p=G.P[i],right=three.every((c,k)=>c===G.env[k]),my=gen;
 if(solo())forget();
 if(net)send({t:'verdict',name:p.name,i,three,right});await verdict(i,p.name,three,right);if(my!==gen)return;
 if(right){G.over=true;return finish(i)}
 p.out=true;hud();
 /* the case goes on while a person can still solve it */
 if(!G.P.some(q=>q.human&&!q.out)){G.over=true;return finish(-1,p.human?'Wrong accusation.':p.name+' accused wrongly.')}
 tell(s=>nameOf(i,s)+' accused wrongly and '+(i===s?'are':'is')+' out.');await nextTurn()}
function verdict(i,name,three,right){return new Promise(res=>{const u=ui('');const h=document.createElement('h2');h.textContent=i===ME?'YOU ACCUSE...':name+' ACCUSES...';const row=document.createElement('div');row.className='row';u.append(h,row);
 const my=gen;(async()=>{for(const c of three){await sleep(650);const e=cardEl(c,'div','big');e.style.width='72px';row.append(e);beep(200,.3,'sawtooth',.06,80)}await sleep(900);if(my!==gen)return;const t=document.createElement('h1');t.textContent=right?'GUILTY!':'WRONG!';t.style.color=right?'#57e6d9':'#ff4d6d';u.append(t);right?jingle([523,659,784,1046]):jingle([300,240,180],.2);await sleep(1400);if(h.isConnected)hide();res()})()})}
const answerText=env=>SUS[CARDS[env[0]].i].n+', with the '+WPN[CARDS[env[1]].i].n+', in the '+ROOMS[CARDS[env[2]].i].n+'.'+(motiveOf()?'<br><br>MOTIVE: '+motiveOf():'');
function finish(winner,why){
 /* the other phone left: the computer finished the match, and it counts for nothing in the solo campaign */
 if(!net&&G.duo)return ui(`<h1>${winner===0?'YOU SOLVED IT':'CASE LOST'}</h1><div class="box">${winner===0?'':(why||G.P[winner].name+' solved it first.')+'<br><br>'}It was ${answerText(G.env)}</div><button data-a="title">TITLE</button>`,'solid');
 if(net){if(winner===0||winner===1)wins[winner]++;const m={t:'end',winner,name:winner<0?'':G.P[winner].name,why:why||'',answer:answerText(G.env),wins};send(m);return duoEnd(m)}
 if(winner===0)return winCase();loseCase(why||G.P[winner].name+' solved it first.')}

/* ---------- screens ---------- */
function ui(html,cls=''){const u=$('ui');u.className=cls;u.innerHTML=html;u.hidden=false;u.scrollTop=0;$('bg').hidden=!/\btitled\b/.test(cls);if(matchMedia('(pointer:fine)').matches)queueMicrotask(()=>(u.querySelector('[data-first]')||u.querySelector('button'))?.focus({preventScroll:true}));return u}
function hide(){$('ui').hidden=true;$('bg').hidden=true}
function winCase(){const speed=Math.max(0,30-G.turns)*100,clean=G.P[0].lens?500:0,pts=1000*(night+1)+speed+clean;score+=pts;const last=night===2;
 if(last)mark('end');else mark('next',{night:night+1});
 ui(`<h1>CASE CLOSED</h1><div class="box">${answerText(G.env)}<br><br>CASE ${1000*(night+1)}<br>SPEED BONUS ${speed} (${G.turns} turns)<br>LENS UNUSED ${clean}<br><span style="color:#ffcc4d">SCORE ${score}</span></div>${last?'<div class="box">Big Sal opens the cabinet. The golden token is yours, detective.</div>':''}<button data-a="${last?'end':'nextnight'}">${last?'FINISH':'NEXT NIGHT ▶'}</button>`,'solid')}
function loseCase(why){mark('lost',{why,env:G.env,set:G.set,motive:G.motive});ui(`<h1>CASE LOST</h1><div class="box">${why}<br><br>It was ${answerText(G.env)}</div><div class="row">${credits>0?`<button data-a="retry" class="blink">CONTINUE? ${credits} CREDITS</button>`:''}<button data-a="end" class="alt">GIVE UP</button></div>`,'solid')}
function duoEnd(m){const won=m.winner===ME;ui(`<h1>${m.winner<0?'CASE LOST':won?'YOU SOLVED IT':m.name+' SOLVED IT'}</h1><div class="box">${m.why?m.why+'<br><br>':''}It was ${m.answer}<br><br><span style="color:#ffcc4d">CASES WON · YOU ${m.wins[ME]} · OTHER ${m.wins[1-ME]}</span></div><div class="row">${guest()?'<p class="blink">The host can deal a new case.</p>':'<button data-a="level">NEW CASE ▶</button>'}<button data-a="leave" class="alt">LEAVE</button></div>`,'solid');if(won)jingle([523,659,784,1046,1318])}
function ending(){const table='<div class="box"><table>'+hi.slice(0,5).map((h,i)=>`<tr><th>${i+1}. ${h[0]}</th><th>${h[1]}</th></tr>`).join('')+'</table></div>';
 ui(`<h1>GAME OVER</h1><h2>SCORE ${score}</h2>${score>0&&(hi.length<5||score>hi[hi.length-1][1])?'<div class="row"><input id="ini" maxlength="3" value="YOU" aria-label="Your initials" style="width:84px;font:13px var(--f);text-align:center;text-transform:uppercase"><button data-a="save">SAVE</button></div>':''}${table}<button data-a="done">TITLE</button>`,'solid')}
function leave(){duo?.close();duo=null;net=null;ME=0;guestHero=null;wins=[0,0]}
function title(){gen++;paused=false;held=[];leave();G=demoBoard();night=0;$('bMenu').hidden=true;story=0;$('msg').innerHTML='';
 ui(`<h1>MIDNIGHT<br>ALIBI</h1><h2>A MURDER. THREE NIGHTS. ONE TOKEN.</h2><div class="gap"></div><button data-a="menu" class="blink">INSERT COIN</button><h3>TOP DETECTIVE ${hi[0][0]} ${hi[0][1]}</h3>`,'titled')}
function menu(dropped){const s=saved();ui(`<h1>MIDNIGHT<br>ALIBI</h1>${dropped?'<div class="box">To get back in: the host opens MENU and lets you back. Then choose TWO PHONES and Join a table.</div>':''}<div class="col">${s?`<button data-a="resume" data-first>CONTINUE · ${s.between==='end'?'FINAL SCORE':NIGHTS[s.night].n}</button>`:''}<button data-a="new">NEW INVESTIGATION</button><button data-a="duo">TWO PHONES</button><button data-a="how" class="alt">HOW TO PLAY</button><button data-a="title" class="alt">TITLE</button></div>`,'titled dim')}
function demoBoard(){const rs=shuffle([0,1,2,3,4,5,6,7,8]);setCase({cast:pickN(ALL_SUS.length,6),arms:pickN(ALL_WPN.length,6),manor:pickN(ALL_ROOMS.length,9)});return{P:[],spare:[0,1,2,3,4,5].map((s,i)=>{const [x,y]=roomSpot(rs[i],3);return{sus:s,vx:x,vy:y}}),wpn:[0,1,2,3,4,5].map(i=>{const [x,y]=weaponSpot(rs[(i+3)%9],i);return{i,vx:x,vy:y}}),clues:[],fx:[],can:null,turn:-1}}
const STORY=[['A STORMY NIGHT, 1994','Big Sal ran the finest arcade manor in the county. At midnight the lights went out.'],
['THE CRIME','When they came back, Sal lay silent beside his empty token cabinet. The golden token was gone.'],
['THE SUSPECTS','Six of the regulars came that night. Six possible weapons. Nine rooms. Exactly one combination is the truth.'],
['THE RIVALS','Other detectives want the reward. They listen to every answer. So should you.']];
function startNew(){story=0;score=0;credits=3;night=0;storyScreen()}
function storyScreen(){const s=STORY[story];ui(`<canvas id="scene" width="240" height="110" style="width:min(100%,560px,96vh);image-rendering:pixelated;border:3px solid #f7ecd2;flex:none"></canvas><div class="box"><h2>${s[0]}</h2><p>${s[1]}</p></div><div class="row"><button data-a="next" data-first>NEXT ▶</button><button data-a="skip" class="alt">SKIP</button></div>`,'solid')}
function drawScene(){const c=$('scene');if(!c)return;const q=c.getContext('2d');q.imageSmoothingEnabled=false;const f=(col,x,y,w,h)=>{q.fillStyle=col;q.fillRect(x,y,w,h)};
 const flash=(T%3.2)<.12;f(flash?'#6a7ac0':'#1a1240',0,0,240,110);
 if(story===0){f('#ffedb0',200,12,14,14);f('#0a0618',40,45,160,65);for(const x of [40,110,180]){f('#0a0618',x,28,20,20);f('#0a0618',x+6,20,8,10)}for(let i=0;i<10;i++)f(flash||i===3&&(T*2|0)%2?'#1a1240':'#ffcc4d',50+i%5*32,55+(i/5|0)*22,9,12)}
 if(story===1){f('#3a2414',0,78,240,32);f('#111',150,28,40,52);f('#57e6d9',154,34,32,30);f('#1a1240',164,40,12,18);q.drawImage(weaponArt(1),60,66,24,24);f('#f7ecd2',90,84,44,8);f('#8a4fd1',106,80,20,8);f('#f2c29a',128,80,10,8);if((T*3|0)%2){q.fillStyle='#ff4d6d';q.font="14px 'Press Start 2P',monospace";q.fillText('?!',96,62)}}
 if(story===2){for(let i=0;i<6;i++){const y=28+Math.sin(T*2.5+i)*3;q.drawImage(portrait(i),8+i*38,y,34,34);q.drawImage(weaponArt(i),13+i*38,74,24,24)}}
 if(story===3){[1,3,4].forEach((s,i)=>q.drawImage(person(s,(T*5+i|0)%2),34+i*62+Math.sin(T+i)*10,44,48,54));f('#ffcc4d',200,20,3,30);q.strokeStyle='#ffcc4d';q.lineWidth=4;q.beginPath();q.arc(201,20,14,0,7);q.stroke()}
 q.strokeStyle='#bcd8ff66';q.lineWidth=1;for(let i=0;i<50;i++){const x=(i*53+T*60)%240,y=(i*31+T*190)%110;q.beginPath();q.moveTo(x,y);q.lineTo(x-2,y+6);q.stroke()}}
/* the title picture: the manor in the storm and the six suspects under it, filling the whole screen */
function drawTitle(){const c=$('bg');if(c.hidden)return;const W=320,H=Math.max(120,Math.min(260,Math.round(W*$('root').clientHeight/$('root').clientWidth)||180));if(c.width!==W||c.height!==H){c.width=W;c.height=H}
 const q=c.getContext('2d');q.imageSmoothingEnabled=false;const f=(col,x,y,w,h)=>{q.fillStyle=col;q.fillRect(x|0,y|0,w,h)},flash=(T%5.3)<.1;
 const sky=q.createLinearGradient(0,0,0,H);sky.addColorStop(0,flash?'#5a68b0':'#0d0820');sky.addColorStop(.65,flash?'#8a90c8':'#33206a');sky.addColorStop(1,'#1a1030');q.fillStyle=sky;q.fillRect(0,0,W,H);
 for(let i=0;i<60;i++)if((i*7+(T*2|0))%11)f('#ffffff55',(i*67)%W,(i*29)%(H*.45),1,1);
 q.fillStyle='#ffedb0';q.beginPath();q.arc(276,H*.2,16,0,7);q.fill();q.fillStyle='#e8d090';q.fillRect(270,H*.2-6,5,4);q.fillRect(280,H*.2+3,4,4);
 const base=H-Math.round(Math.min(66,H*.26)),d='#08050f',k=Math.max(.6,Math.min(1,(base-58)/108));q.save();q.translate(W/2*(1-k),base*(1-k));q.scale(k,k);
 f(d,44,base-46,232,46);f(d,120,base-72,80,30);f(d,34,base-70,34,70);f(d,252,base-70,34,70);
 for(const [x,w,y] of [[34,34,base-70],[252,34,base-70],[120,80,base-72]])for(let k=0;k<w/2;k+=2)f(d,x+k,y-k*.8-2,w-k*2,3);
 let n=0;for(const [x,y] of [[42,-58],[54,-58],[42,-34],[54,-34],[260,-58],[272,-58],[260,-34],[272,-34],[80,-34],[98,-34],[216,-34],[234,-34],[132,-60],[156,-64],[180,-60],[132,-36],[180,-36]]){const off=n++===((T/1.7)|0)%17;f(off?'#1a1240':n%5?'#ffcc4d':'#ff9a3c',x,base+y,7,10);f(d,x+3,base+y,1,10)}
 f('#ff4d6d',152,base-22,16,22);f(d,159,base-22,2,22);q.restore();
 f('#150d26',0,base,W,H-base);for(let x=0;x<W;x+=16)f('#201438',x,base+(x/16%2)*5+6,14,3);
 for(let i=0;i<ALL_SUS.length;i++){const x=6+i*31,y=base-8+Math.sin(T*2+i*1.3)*2;q.drawImage(walker(i,0),x,y,32,36)}
 q.strokeStyle='#bcd8ff55';q.lineWidth=1;for(let i=0;i<70;i++){const x=(i*53+T*70)%W,y=(i*31+T*210)%H;q.beginPath();q.moveTo(x,y);q.lineTo(x-2,y+6);q.stroke()}}
function heroScreen(){const u=ui(`<h2>WHO DO YOU PLAY AS?</h2><div class="row" id="heroes"></div><p>It changes your looks only. You can still be the culprit.</p>${net?'<button data-a="leave" class="alt">LEAVE</button>':''}`,'solid');ALL_SUS.forEach((s,i)=>{const b=document.createElement('button');b.className='card big';b.title=s.n;const k=document.createElement('canvas');k.width=k.height=24;k.getContext('2d').drawImage(face(i),0,0);const t=document.createElement('span');t.textContent=s.s;b.append(k,t);b.dataset.a='hero';b.dataset.i=i;u.querySelector('#heroes').append(b)})}
const waitScreen=t=>ui(`<h2>TWO PHONES</h2><p class="blink">${t}</p><button data-a="leave" class="alt">LEAVE</button>`,'solid');
function levelScreen(){ui(`<h2>HOW SHARP ARE THE RIVALS?</h2><p>You two, plus two computer detectives.</p><button data-a="kind" class="alt">CASE: ${duoKind==='any'?'SURPRISE ME':KINDS[duoKind].n}</button><div class="col">${NIGHTS.map((n,i)=>`<button data-a="deal" data-i="${i}">${n.who} ${'★'.repeat(i+1)}</button>`).join('')}<button data-a="leave" class="alt">LEAVE</button></div>`,'solid')}
/* what kind of case this is, with its statements or this seat's findings */
const briefLines=()=>[...G.facts.map(factText),...(G.P[ME].finds||[]).map(f=>'LAB: '+f.text)];
const briefHtml=()=>`<div class="box"><h3>${KINDS[G.kind].n}</h3><p>${KINDS[G.kind].d}</p>${briefLines().map(t=>'<p>'+t+'</p>').join('')}</div>`;
const brief=()=>ui(`<h2>CASE FILE</h2>${briefHtml()}<button data-a="close" data-first>OK</button>`);
function nightScreen(){gen++;newCase();lastKind=G.kind;store.set('ma-seen',1);const n=NIGHTS[night];$('bMenu').hidden=false;ui(`<h2>${n.n}</h2><h1>${n.who}</h1>${briefHtml()}<div class="box">Rivals: ${n.rivals.map(r=>r[0]+' '+'★'.repeat(r[1]+1)).join('   ')}</div><button data-a="start" class="blink" data-first>BEGIN ▶</button>`,'clear')}
function deal(n){night=n;gen++;newCase();$('bMenu').hidden=false;hide();lastKind=G.kind;send({t:'deal'});sync(true);logFile();if(G.kind!=='classic')fx(1,'log','CASE FILE is at the top of your NOTEBOOK.');G.facts.forEach(f=>fx(1,'log',factText(f)));tell(s=>s===0?'Your turn. Press ROLL.':G.P[0].name+' starts.');if(G.kind!=='classic')brief()}
function logFile(){briefLines().reverse().forEach(FX.log)}
const HOWTO='<h2>HOW TO PLAY</h2><div class="box" style="text-align:left">1. One suspect, one weapon and one room are sealed in the envelope. Find all three.<br>2. ROLL, then tap a glowing room. ? squares give a free clue.<br>3. In a room, QUESTION: name a suspect and a weapon. The next detective who holds one of those cards must show it to you.<br>4. Your NOTEBOOK ticks what you have seen. Tap a box to mark your own theories.<br>5. ACCUSE when sure. A wrong accusation puts you out.<br>Some cases add alibis, a liar or lab findings: they are at the top of your NOTEBOOK.<br>LENS lets you peek at one rival card, once a case.<br>TWO PHONES: one hosts, one joins with the room code or QR. First to solve wins.<br><span class="keys">KEYS: R roll · arrows + Enter move · Q question · N notebook · A accuse · L lens · P passage · E end turn · M menu · Esc back.</span></div>';
function openDuo(){audio();leave();gen++;
 duo=EvDuo.open({title:'TWO PHONES',
  up(link,isHost){net={link,role:isHost?'host':'guest'};ME=isHost?0:1;guestHero=null;wins=[0,0];$('bMenu').hidden=false;heroScreen()},
  data:onData,
  lost:friendLost,
  back(){duo=null;menu()}})}

/* the other phone is gone for good. The host plays on, and may let them back in from the menu */
function friendLost(){const wasHost=!!net&&net.role==='host';duo?.close();duo=null;
 if(wasHost&&G&&G.P.length&&!G.over){net=null;G.back=false;const p=G.P[1];p.human=false;p.name='RIVAL';for(const k in asked){asked[k]();delete asked[k]}FX.log('The other player left. The computer takes their seat. MENU lets them back in.');hud();if(!$('ui').hidden&&/LEAVE/.test($('ui').textContent)){hide();unpause()}/* the computer waits until the card about it has been read */paused=true;handOver();return unpause}else{title();menu(!wasHost)}}
/* the same case, the same seat: they get it back as soon as the computer is not in the middle of its turn */
function seatBack(){G.back=false;const p=G.P[1];p.human=true;p.name='P2'}
function welcome(){if(!net||!G||G.over)return;send({t:'deal'});sync(true);send({t:'fx',k:'log',a:['Welcome back.']})}
function invite(){audio();hide();paused=true;duo?.close();
 duo=EvDuo.open({title:'LET YOUR FRIEND BACK IN',
  up(link,isHost){if(!isHost){duo.close();duo=null;FX.log('To let your friend back in, choose Host a table.');return unpause()}
   net={link,role:'host',back:true};ME=0;if(G.turn!==1)seatBack();else G.back=true;FX.log('Your friend is back.');welcome();hud();unpause()},
  data:onData,lost:friendLost,back(){duo=null;unpause()}})}

/* ---------- questions put to one seat ---------- */
let asked={},askId=0,queue=Promise.resolve();
const dialog=(kind,a)=>kind==='pick'?pick(...a):kind==='find'?finding(...a):reveal(...a);
function finding(head,text){return new Promise(res=>{if(fast)return res();const u=ui('');const h=document.createElement('h2');h.textContent=head;const p=document.createElement('div');p.className='box';p.textContent=text;const b=document.createElement('button');b.textContent='OK';b.onclick=()=>{hide();hud();res()};u.append(h,p,b);b.focus({preventScroll:true})})}
function ask(seat,kind,a){if(seat===ME)return dialog(kind,a);if(!net)return Promise.resolve(kind==='pick'?a[1][0]:undefined);
 return new Promise(res=>{const id=++askId,my=gen;asked[id]=v=>{if(my===gen)res(v)};send({t:'ask',id,kind,a})})}
function reveal(head,sub,c){return new Promise(res=>{if(fast)return res();const u=ui('');const h=document.createElement('h2');h.textContent=head;const e=cardEl(c,'div','big');e.style.width='84px';const p=document.createElement('p');p.textContent=CARDS[c].n+'. '+sub;const b=document.createElement('button');b.textContent='OK';b.onclick=()=>{hide();hud();res()};u.append(h,e,p,b);b.focus({preventScroll:true})})}
function pick(head,cards){return new Promise(res=>{if(fast)return res(cards[0]);open();function open(){const u=ui('');const h=document.createElement('h2');h.textContent=head;const row=document.createElement('div');row.className='row';for(const c of cards){const e=cardEl(c,'button','big');e.style.width='80px';e.onclick=()=>{hide();res(c)};row.append(e)}const n=document.createElement('button');n.textContent='NOTEBOOK';n.className='alt';n.onclick=()=>notebook(open);u.append(h,row,n)}})}

/* ---------- the link ---------- */
function onData(m){if(!net||!m||typeof m!=='object')return;
 if(net.role==='host'){
  if(m.t==='hero'&&net.back)welcome();
  else if(m.t==='hero'&&int(m.i,ALL_SUS.length)){guestHero=m.i;if($('ui').querySelector('#wait-guest'))levelScreen()}
  else if(m.t==='act'&&['roll','pass','move','ask','accuse','lens','end','mark'].includes(m.a))act(1,m.a,m.arg);
  else if(m.t==='ans'&&asked[m.id]){const f=asked[m.id];delete asked[m.id];f(m.v)}
  return}
 if(m.t==='s')receive(m.s);
 else if(m.t==='fx'&&FX[m.k]){if(G&&G.fx)FX[m.k](...m.a)}
 else if(m.t==='deal'){gen++;$('msg').innerHTML='';hide();$('bMenu').hidden=false;G=null;hudKey='';fresh=true}
 else if(m.t==='ask'){const my=gen;dialog(m.kind,m.a).then(v=>{if(my===gen)send({t:'ans',id:m.id,v})})}
 else if(m.t==='verdict'){if(G)verdict(m.i,m.name,m.three,m.right)}
 else if(m.t==='end')duoEnd(m)}
/* what the second phone may know: never the envelope, never another hand */
function view(){return{set:G.set,kind:G.kind,facts:G.facts,turn:G.turn,phase:G.phase,roll:G.roll,dice:G.dice,rolling:G.rolling,night:G.night,over:G.over,can:G.turn===1?G.can:null,spare:G.spare,wpn:G.wpn,clues:G.clues,
 P:G.P.map((p,i)=>({sus:p.sus,name:p.name,human:p.human,x:p.x,y:p.y,vx:+p.vx.toFixed(2),vy:+p.vy.toFixed(2),room:p.room,out:p.out,summoned:p.summoned,moving:!!p.moving,...(i===1?{hand:p.hand,notes:p.notes,seen:p.seen,finds:p.finds,lens:p.lens}:{})}))}}
let sent='',sentAt=0;
function sync(force){if(!net||net.role!=='host'||!G||!G.P.length)return;const s=view(),t=JSON.stringify(s),now=Date.now();if(!force&&t===sent&&now-sentAt<1000)return;sent=t;sentAt=now;send({t:'s',s})}
setInterval(sync,90);
let hudKey='',fresh=false;
function receive(s){setCase(s.set);const old=G&&G.P.length?G:null;s.fx=old?old.fx:[];s.P.forEach((p,i)=>{const o=old&&old.P[i];p.rx=o?o.rx:p.vx;p.ry=o?o.ry:p.vy});G=s;
 /* the panel is rebuilt only when something on it changes, so a tap is never lost under it */
 const k=JSON.stringify([s.turn,s.phase,s.roll,s.set,s.P.map(p=>[p.out,p.name,p.room,p.summoned,p.lens,p.hand])]);if(k!==hudKey){hudKey=k;hud()}if(fresh){fresh=false;if(s.kind!=='classic'&&$('ui').hidden)brief()}}

/* ---------- buttons ---------- */
$('ui').addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!b.dataset.a)return;audio();beep(660,.05);const a=b.dataset.a;
 if(a==='menu')menu();
 else if(a==='how')ui(HOWTO+'<button data-a="menu">BACK</button>','solid');else if(a==='title')title();
 else if(a==='new'){if(saved())ui('<h2>START OVER?</h2><p>Your saved investigation will be replaced.</p><div class="col"><button data-a="menu" data-first>KEEP IT</button><button data-a="wipe" class="bad">START OVER</button></div>','solid');else startNew()}else if(a==='wipe')startNew();else if(a==='next'){if(++story<STORY.length)storyScreen();else heroScreen()}else if(a==='skip')heroScreen();
 else if(a==='resume')resume();
 else if(a==='duo')openDuo();else if(a==='invite')invite();
 else if(a==='hero'){heroIx=+b.dataset.i;if(!net)nightScreen();else if(guest()){send({t:'hero',i:heroIx});waitScreen('The host is setting up the case…')}else if(guestHero===null)ui('<h2>TWO PHONES</h2><p class="blink" id="wait-guest">Waiting for the other player to choose…</p><button data-a="leave" class="alt">LEAVE</button>','solid');else levelScreen()}
 else if(a==='level')levelScreen();else if(a==='kind'){const k=['any',...Object.keys(KINDS)];duoKind=k[(k.indexOf(duoKind)+1)%k.length];levelScreen()}else if(a==='deal')deal(+b.dataset.i);
 else if(a==='leave'){title();menu()}
 else if(a==='start'){hide();hud();logFile();FX.log('Your turn. Press ROLL.');keep()}
 else if(a==='nextnight'){night++;nightScreen()}else if(a==='retry'){credits--;mark('next');nightScreen()}else if(a==='end'){mark('end');ending()}else if(a==='done'){forget();title()}
 else if(a==='save'){hi.push([($('ini').value||'YOU').toUpperCase().slice(0,3).replace(/[<>&"]/g,''),score]);hi.sort((x,y)=>y[1]-x[1]);hi.length=Math.min(hi.length,5);store.set('ma-hi',hi);forget();score=0;ending()}
 else if(a==='close'){hide();unpause()}else if(a==='quit')title()});
function chooser(head,types,ok){const u=ui(''),sel={};const h=document.createElement('h2');h.textContent=head;u.append(h);const go=document.createElement('button'),back=document.createElement('button');
 for(const t of types){const row=document.createElement('div');row.className='row';const [a,b]=cardsOf(t);for(let c=a;c<b;c++){const e=cardEl(c,'button',G.P[ME].seen.includes(c)||cleared(G.P[ME]).has(c)?'x':'');e.onclick=()=>{sel[t]=c;[...row.children].forEach(x=>x.classList.toggle('sel',x===e));go.disabled=types.some(k=>sel[k]===undefined);beep(500,.04)};row.append(e)}u.append(row)}
 go.textContent=types.length===3?'ACCUSE!':'ASK';go.disabled=true;go.className=types.length===3?'bad':'';go.onclick=()=>{hide();ok(types.map(t=>sel[t]))};back.textContent='BACK';back.className='alt';back.dataset.a='close';const r=document.createElement('div');r.className='row';r.append(back,go);u.append(r)}
$('bRoll').onclick=()=>doIt('roll');$('bEnd').onclick=()=>doIt('end');
$('bAsk').onclick=()=>{if($('bAsk').disabled)return;audio();chooser('WHO, WITH WHAT, IN THE '+ROOMS[G.P[ME].room].n+'?',[0,1],([s,w])=>doIt('ask',[CARDS[s].i,CARDS[w].i]))};
$('bAccuse').onclick=()=>{if($('bAccuse').disabled)return;audio();chooser('FINAL ACCUSATION. NO SECOND CHANCES',[0,1,2],three=>doIt('accuse',three))};
$('bLens').onclick=()=>{if($('bLens').disabled)return;audio();const u=ui('<h2>WHOSE HAND DO YOU PEEK AT?</h2><div class="row" id="lr"></div><button data-a="close" class="alt">BACK</button>');
 G.P.forEach((p,j)=>{if(j===ME)return;const b=document.createElement('button');b.textContent=p.name;b.onclick=()=>{hide();doIt('lens',j)};u.querySelector('#lr').append(b)})};
/* ---------- notebook. marks: 0 blank, 1 has, 2 has not, 3 maybe ---------- */
const nk=(c,j)=>c+':'+j,MARK=['','✔','·','?'];
function note(i,c,j){const p=G.P[i];if(!p.seen.includes(c))p.seen.push(c);for(let k=0;k<4;k++)p.notes[nk(c,k)]=k===j?1:2}
function noteNo(i,c,j){const n=G.P[i].notes;if(!n[nk(c,j)]||n[nk(c,j)]===3)n[nk(c,j)]=2}
const cleared=p=>new Set((p.finds||[]).flatMap(f=>f.out));
function notebook(back){const me=G.P[ME],mine=me.hand,cols=[ME,...[0,1,2,3].filter(j=>j!==ME)],others=cols.slice(1),no=cleared(me),file=briefLines();let html='<h2>NOTEBOOK</h2>'+(file.length?'<div class="box file">'+file.map(t=>'<p>'+t+'</p>').join('')+'</div>':'')+'<div class="cols">';
 for(const [t,label] of [[0,'SUSPECTS'],[1,'WEAPONS'],[2,'ROOMS']]){const [a,b]=cardsOf(t);const rows=[...Array(b-a).keys()].map(k=>a+k),open=rows.filter(c=>!me.seen.includes(c)&&!mine.includes(c)&&!no.has(c));
  html+=`<table><thead><tr><th>${label}</th>${cols.map(j=>`<th>${nameOf(j).slice(0,3)}</th>`).join('')}</tr></thead><tbody>`+rows.map(c=>{const gone=me.seen.includes(c)||mine.includes(c),sol=!gone&&!no.has(c)&&(others.every(j=>me.notes[nk(c,j)]===2)||open.length===1);return`<tr class="${gone||no.has(c)?'gone':sol?'sol':''}"><th>${CARDS[c].s}${sol?' ★':''}</th>${cols.map(j=>{const v=mine.includes(c)?(j===ME?1:2):j===ME?2:me.notes[nk(c,j)]||0;return`<td><button data-n="${c}:${j}" aria-label="${CARDS[c].n}, ${nameOf(j)}">${MARK[v]}</button></td>`}).join('')}</tr>`}).join('')+'</tbody></table>'}
 const u=ui(html+`</div><button ${back?'data-back':'data-a="close"'} data-first>${back?'BACK TO THE CARDS':'CLOSE'}</button>`);if(back)u.querySelector('[data-back]').onclick=back;u.querySelector('.cols').onclick=e=>{const b=e.target.closest('button');if(!b)return;const [c,j]=b.dataset.n.split(':').map(Number);if(j===ME||mine.includes(c)||me.seen.includes(c))return;const v=((me.notes[b.dataset.n]||0)+1)%4;me.notes[b.dataset.n]=v;b.textContent=MARK[v];beep(500,.03);if(guest())doIt('mark',[b.dataset.n,v])}}
$('bNotes').onclick=()=>{if(G&&G.P.length){audio();notebook()}};
$('bMenu').onclick=()=>{if($('ui').hidden){paused=!net;ui(`<h2>${net?'MENU':'PAUSED'}</h2><div class="col"><button data-a="close">RESUME</button>${!net&&G&&G.duo&&!G.over?'<button data-a="invite">LET FRIEND BACK IN</button>':''}<button data-a="quit" class="alt">${net?'LEAVE THE TABLE':'QUIT TO TITLE'}</button></div>`)}};
$('bSnd').onclick=()=>{snd=!snd;store.set('ma-snd',snd);$('bSnd').textContent=snd?'SOUND':'MUTED';audio()};$('bSnd').textContent=snd?'SOUND':'MUTED';
const doc=document;
if(!doc.documentElement.requestFullscreen)$('bFull').hidden=true;
doc.addEventListener('fullscreenchange',()=>{$('bFull').hidden=!!doc.fullscreenElement;layout()});
$('bFull').onclick=async()=>{try{await doc.documentElement.requestFullscreen()}catch(e){}};

/* ---------- the board ---------- */
function boardBg(){return art('board',GW*TS,GH*TS,(q,f)=>{for(let y=0;y<GH;y++)for(let x=0;x<GW;x++){f((x+y)%2?'#c9a46a':'#b8925a',x*TS,y*TS,TS,TS);f('#00000022',x*TS,y*TS+TS-1,TS,1);f('#00000022',x*TS+TS-1,y*TS,1,TS);f('#ffffff20',x*TS+1,y*TS+1,TS-3,1)}
 ROOMS.forEach((r,i)=>{const b=RECT[i],X=b.x*TS,Y=b.y*TS,W=b.w*TS,H=b.h*TS;f('#0d0718',X,Y,W,H);f(r.col,X+2,Y+2,W-4,H-4);
  if(i===5||i===4)for(let y=2;y<H-6;y+=8)for(let x=2+((y/8|0)%2)*8;x<W-8;x+=16)f('#ffffff14',X+x,Y+y,8,8);else if(i===2)for(let k=0;k<70;k++)f('#ffffff18',X+3+(k*37)%(W-7),Y+3+(k*23)%(H-7),2,1);else for(let y=6;y<H-3;y+=6)f('#00000028',X+2,Y+y,W-4,1);
  if(i===1){f('#ffffff20',X+20,Y+12,40,24)}if(i===4)for(const x of [4,66]){f('#111',X+x,Y+4,10,16);f('#57e6d9',X+x+2,Y+6,6,5)}if(i===0||i===3)for(let x=4;x<W-6;x+=3)f(['#ff4d6d','#57e6d9','#ffcc4d','#8ae85a'][x%4],X+x,Y+3,2,5);if(i===8){f('#5a2a12',X+20,Y+14,40,22);f('#1f9a6a',X+23,Y+17,34,16)}if(i===6)for(let k=0;k<26;k++)f('#fff',X+4+(k*29)%(W-8),Y+4+(k*13)%(H-8));
  q.font="6px 'Press Start 2P',monospace";q.textAlign='center';q.fillStyle='#000';q.fillText(r.n,X+W/2+1,Y+H-4+1);q.fillStyle='#f7ecd2';q.fillText(r.n,X+W/2,Y+H-4);
  if(PASS[i]!==undefined){const px=X+(i%3?W-12:3),py=Y+H-22;f('#111',px,py,9,9);for(let k=0;k<3;k++)f('#888',px+1+k*2,py+2+k*2,7-k*2,1)}});
 DOORS.forEach((ds,i)=>{for(const d of ds){const [ix,iy]=inward(i,d),X=(d[0]+ix)/2*TS+8,Y=(d[1]+iy)/2*TS+8;if(d[1]===iy){f('#ffcc4d',X-2,Y-6,4,12);f('#5a3410',X-1,Y-4,2,8)}else{f('#ffcc4d',X-6,Y-2,12,4);f('#5a3410',X-4,Y-1,8,2)}}})})}
let T=0,aim=null;
const PIPS=[[],[4],[0,8],[0,4,8],[0,2,6,8]];
function draw(dt){g.imageSmoothingEnabled=false;g.drawImage(boardBg(),0,0);if(!G)return;const two=guest();
 /* candlelight and storm */
 for(let k=0;k<9;k++){const b=RECT[k];g.fillStyle=`rgba(255,200,90,${.035+.025*Math.sin(T*5+k*2)})`;g.beginPath();g.arc((b.x+2.5)*TS,(b.y+1.2)*TS,26,0,7);g.fill()}
 for(const c of G.clues)if(c.on){const b=Math.sin(T*4+c.x)*1.5;g.fillStyle='#57e6d9';g.fillRect(c.x*TS+3,c.y*TS+3+b,10,10);g.fillStyle='#0d0718';g.font="7px 'Press Start 2P',monospace";g.textAlign='center';g.fillText('?',c.x*TS+8,c.y*TS+12+b)}
 if(G.can&&G.turn===ME){const a=.35+.25*Math.sin(T*6);for(const k in G.can.tiles){const [x,y]=k.split(',').map(Number);g.fillStyle=`rgba(87,230,217,${a})`;g.fillRect(x*TS+2,y*TS+2,TS-4,TS-4)}
  for(const ri in G.can.rooms){const b=RECT[ri];g.strokeStyle=`rgba(87,230,217,${a+.4})`;g.lineWidth=3;g.strokeRect(b.x*TS+2,b.y*TS+2,b.w*TS-4,b.h*TS-4)}
  /* the way there, for the square under the pointer or the key cursor */
  if(aim){const [x,y]=aim,ri=inRoom(x,y),to=ri>=0?G.can.rooms[ri]:G.can.tiles[x+','+y];if(to){g.fillStyle='#f7ecd2';for(const [px,py] of to.path)g.fillRect(px*TS+6,py*TS+6,4,4)}g.strokeStyle=to?'#f7ecd2':'#ff4d6d';g.lineWidth=1;g.strokeRect(x*TS+.5,y*TS+.5,TS-1,TS-1)}}
 for(const w of G.wpn){g.drawImage(weaponArt(w.i),Math.round(w.vx*TS),Math.round(w.vy*TS),13,13)}
 if(two)for(const p of G.P){const k=Math.min(1,dt*18);p.rx+=(p.vx-p.rx)*k;p.ry+=(p.vy-p.ry)*k}
 const folk=[...G.spare.map(s=>({sus:s.sus,vx:s.vx,vy:s.vy,dim:true})),...G.P.map((p,i)=>({sus:p.sus,vx:two?p.rx:p.vx,vy:two?p.ry:p.vy,me:i===ME,act:i===G.turn,mv:p.moving,out:p.out}))].sort((a,b)=>a.vy-b.vy);
 for(const p of folk){const x=Math.round(p.vx*TS),y=Math.round(p.vy*TS)-4+(p.mv?-Math.abs(Math.sin(T*18))*3:Math.sin(T*3+p.sus)>.6?-1:0);
  if(p.act){g.strokeStyle='#ffcc4d';g.lineWidth=2;g.beginPath();g.ellipse(x+8,y+17,9+Math.sin(T*6),4,0,0,7);g.stroke()}
  g.globalAlpha=p.dim?.6:p.out?.4:1;g.drawImage(person(p.sus,p.mv?(T*9|0)%2:0),x,y);g.globalAlpha=1;
  if(p.me){g.fillStyle='#ffcc4d';const yy=y-4+Math.sin(T*5)*1.5;g.fillRect(x+5,yy-2,6,2);g.fillRect(x+7,yy,2,2)}}
 for(const f of G.fx){f.t-=dt;f.x+=f.vx*dt;f.y+=f.vy*dt;if(f.text){g.font=`${f.s||8}px 'Press Start 2P',monospace`;g.textAlign='center';g.fillStyle='#000';g.fillText(f.text,f.x+1,f.y+1);g.fillStyle=f.col;g.fillText(f.text,f.x,f.y)}else{g.fillStyle=f.col;g.fillRect(f.x|0,f.y|0,2,2)}}G.fx=G.fx.filter(f=>f.t>0);
 const nt=G.night||0;
 /* lightning */
 if(nt>0){g.strokeStyle='#bcd8ff55';g.lineWidth=1;for(let i=0;i<40;i++){const x=(i*47+T*90)%(GW*TS),y=(i*83+T*260)%(GH*TS);g.beginPath();g.moveTo(x,y);g.lineTo(x-2,y+7);g.stroke()}}
 const l=(T+nt*2)%9;if(l<.12||l>.22&&l<.28){g.fillStyle='#ffffff44';g.fillRect(0,0,cv.width,cv.height)}
 const v=g.createRadialGradient(152,104,60,152,104,200);v.addColorStop(0,'#0000');v.addColorStop(1,nt>1?'#000a':'#0006');g.fillStyle=v;g.fillRect(0,0,cv.width,cv.height);
 /* the two dice tumble in the middle of the manor */
 if(G.rolling)G.dice.forEach((n,i)=>{const x=122+i*36,y=90+Math.sin(T*22+i*2)*5;g.fillStyle='#000';g.fillRect(x+3,y+3,24,24);g.fillStyle='#f7ecd2';g.fillRect(x,y,24,24);g.fillStyle='#22102e';for(const k of PIPS[n])g.fillRect(x+3+(k%3)*7,y+3+(k/3|0)*7,4,4)})}

/* ---------- pointer and keys ---------- */
const cell=e=>{const b=cv.getBoundingClientRect();return[Math.floor((e.clientX-b.left)/b.width*GW),Math.floor((e.clientY-b.top)/b.height*GH)]};
const moving=()=>G&&G.turn===ME&&G.phase==='move'&&$('ui').hidden;
cv.onpointerdown=e=>{if(moving()){aim=cell(e);doIt('move',aim)}};
cv.onpointermove=e=>{if(e.pointerType==='mouse')aim=cell(e)};
const ARROW={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
addEventListener('keydown',e=>{if(document.getElementById('duo')||e.metaKey||e.ctrlKey||e.altKey)return;const typing=e.target.tagName==='INPUT';
 if(!$('ui').hidden){const u=$('ui');
  if(e.key==='Escape'){const b=u.querySelector('[data-back],[data-a="close"],[data-a="menu"],[data-a="skip"]');if(b){e.preventDefault();b.click()}return}
  if(typing)return;
  const list=[...u.querySelectorAll('button:not(:disabled)')];if(!list.length)return;
  if(ARROW[e.key]){e.preventDefault();const at=list.indexOf(document.activeElement),step=ARROW[e.key][0]+ARROW[e.key][1];list[at<0?0:(at+step+list.length)%list.length].focus()}
  else if((e.key==='Enter'||e.key===' ')&&!list.includes(document.activeElement)){e.preventDefault();(u.querySelector('[data-first]')||list[0]).click()}
  return}
 const k=e.key.toLowerCase(),hit={r:'bRoll',q:'bAsk',n:'bNotes',a:'bAccuse',l:'bLens',e:'bEnd',p:'passbtn'}[k];
 if(hit){const b=$(hit);if(b&&!b.disabled){e.preventDefault();b.click()}return}
 if((k==='m'||k==='escape')&&!$('bMenu').hidden){e.preventDefault();$('bMenu').click();return}
 if(!moving())return;
 if(ARROW[e.key]){e.preventDefault();const p=G.P[ME],d=p.room>=0?DOORS[p.room][0]:[p.x,p.y];if(!aim)aim=[d[0],d[1]];aim=[Math.max(0,Math.min(GW-1,aim[0]+ARROW[e.key][0])),Math.max(0,Math.min(GH-1,aim[1]+ARROW[e.key][1]))]}
 else if((e.key==='Enter'||e.key===' ')&&aim){e.preventDefault();doIt('move',aim)}});

/* ---------- shell ---------- */
function layout(){const rw=innerWidth,rh=innerHeight,root=$('root');root.classList.toggle('short',rh<430);
 const st=getComputedStyle($('game')),pad=parseFloat(st.paddingLeft)+parseFloat(st.paddingRight),bw=Math.max(160,Math.floor(Math.min(rw-196-pad,rh*GW/GH)));$('boardwrap').style.width=bw+'px';cv.style.width=bw+'px';cv.style.height=Math.floor(bw*GH/GW)+'px'}
addEventListener('resize',layout);
let last=performance.now();
function frame(now){const dt=Math.min(.1,(now-last)/1000);last=now;T+=dt;draw(dt);drawScene();drawTitle();requestAnimationFrame(frame)}
/* the room names are painted once: paint them again when the pixel font has arrived */
document.fonts?.load("6px 'Press Start 2P'").then(()=>delete cache.board);
layout();title();requestAnimationFrame(frame);
/* the studio's cabinet tab arrives after this and takes room from the board */
addEventListener('load',layout);
