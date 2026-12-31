"use strict";
/* Two phones, one stage. Each device drives its own car and tells the other where it is;
   the host also runs the four computer rivals and keeps the result. */
let D=null;
const SLOTS=[[11,0],[11,-42],[11,42],[6,0]],HUMAN=26,CUTOFF=30;
const duelSend=m=>{if(D&&D.link)D.link.send(m)};
const friendCar=()=>CARS[D&&D.peerCar!=null?D.peerCar:1];

function duelOpen(){duelLeave(false);const me={};D=me;
 me.duo=EvDuo.open({title:'TWO PHONES RACE',
  up(link,isHost){if(D!==me)return;Object.assign(me,{link,host:!!isHost,car:null,peerCar:null,race:0,track:null});duelLobby()},
  data:duelData,
  lost(){duelLeave(true)},
  back(){D=null;menu()}})}

function duelLeave(toMenu){const d=D;D=null;if(d&&d.duo)d.duo.close();if(toMenu){gen++;S=null;pick={kind:'champ'};menu()}}

const duelWait=(title,text)=>{quiet();ui(`<h2>${title}</h2><p class="blink" id="wait">${text}</p>${btn('duo-leave','LEAVE','dim')}`,'solid')};

/* the host chooses the track, then each side chooses a car */
function duelLobby(){D.car=D.peerCar=null;D.track=null;pick={kind:'duel',li:0,si:0};gen++;S=null;
 if(D.host)tracks();else duelWait('CONNECTED','Your friend is choosing the track…')}

function duelTrack(li,si){D.track={li,si};pick={kind:'duel',li,si};D.car=D.peerCar=null;duelSend({t:'track',li,si});carScreen()}

function duelCar(i){carIx=i;D.car=i;duelSend({t:'car',i});if(D.host&&D.peerCar!=null)duelGo();else duelWait('READY','Waiting for your friend…')}

function duelGo(){D.race++;duelSend({t:'go',race:D.race,li:D.track.li,si:D.track.si,car:D.car});duelStart()}

function duelStart(){pick={kind:'duel',li:D.track.li,si:D.track.si};Object.assign(D,{got:null,ended:false,sent:0});gen++;startStage()}

/* builds the grid: four rivals, then your friend */
function duelField(st,ref,km,dist){
 const at=(s,lat)=>{const q=st.pts[s];return{x:q.x-Math.sin(q.h)*lat,y:q.y+Math.cos(q.h)*lat,h:q.h}};
 const car=(o,s,lat,extra)=>Object.assign({n:o.n,c:o.c,t:o.t,vl:0,mv:0,yaw:0,wz:0,shock:0,s,lat,latT:lat,v:0,steer:0,done:0,think:R(),boost:0,ahead:true,near:0},at(s,lat),extra);
 const field=OPP.slice(0,4).map((o,k)=>{const t=ref*(DIFF[opt.diff]+o.f)*(1+(R()-.5)*.04),[s,lat]=SLOTS[k];return car(o,s,lat,{base:dist/t*km*1.03,mean:k<2,remote:!D.host,num:String(k+1)})});
 const f=friendCar(),lat=D.host?HUMAN:-HUMAN;
 field.push(car({n:'FRIEND',c:f.body,t:f.trim},1,lat,{base:200,remote:true,friend:true,num:'2'}));
 return{opp:field,me:at(1,-lat)}}

/* a car that lives on the other device: run it forward from its last report and ease toward that */
function duelMove(o,dt){const q=o.net;if(!q)return;const age=Math.min(.3,(performance.now()-q.at)/1000),k=Math.min(1,dt*14),
  tx=q.x+q.vx*age,ty=q.y+q.vy*age;
 if(Math.hypot(tx-o.x,ty-o.y)>160){o.x=tx;o.y=ty;o.h=q.h}else{o.x+=(tx-o.x)*k;o.y+=(ty-o.y)*k;o.h+=wrap(q.h-o.h)*k}
 const v=Math.hypot(q.vx,q.vy);o.v=v;o.s=clamp(q.s+v*age/STEP,0,S.st.N-2);o.lat=q.lat;o.steer=q.steer;if(q.done)o.done=q.done;
 if(q.boost&&R()<.5)puff(o.x-Math.cos(o.h)*24,o.y-Math.sin(o.h)*24,'#ff9f1c',1,20)}

const r1=v=>Math.round(v*10)/10,r3=v=>Math.round(v*1000)/1000;
function duelMine(){const p=S.st.pts[S.idx],lat=(S.x-p.x)*-Math.sin(p.h)+(S.y-p.y)*Math.cos(p.h);
 return[r1(S.x),r1(S.y),r3(S.h),r1(S.vx),r1(S.vy),S.idx,r1(lat),r3(S.steer),S.done?r3(D.mine):0,S.boost>0?1:0]}
const duelBot=o=>[r1(o.x),r1(o.y),r3(o.h),r1(Math.cos(o.h)*o.v),r1(Math.sin(o.h)*o.v),r1(o.s),r1(o.lat),r3(o.steer),o.done?r3(o.done):0,o.boost>0?1:0];
const duelRead=a=>({x:a[0],y:a[1],h:a[2],vx:a[3],vy:a[4],s:a[5],lat:a[6],steer:a[7],done:a[8],boost:a[9],at:performance.now()});

/* called every step of a two-phone race */
function duelTick(){const now=performance.now();if(now-D.sent>60){D.sent=now;const m={t:'s',race:D.race,me:duelMine()};if(D.host)m.ai=S.opp.filter(o=>!o.friend).map(duelBot);duelSend(m)}
 if(!D.host||D.ended)return;
 const f=S.opp.find(o=>o.friend),mine=S.done,theirs=f.done>0;
 if((mine&&theirs)||(mine&&S.after>CUTOFF)||(theirs&&!mine&&S.time-f.done>CUTOFF))duelFinish(f)}

/* how long a car still on the road would take to get home */
function duelFinish(f){D.ended=true;const end=S.st.checks[2],left=(s,v)=>Math.max(.05,(end-s)*STEP/v),now=S.time+S.after;
 const list=[['HOST',S.done?D.mine:now+left(S.idx,200)],['GUEST',f.done||now+left(f.s,180)],...S.opp.filter(o=>!o.friend).map(o=>[o.n,o.done||now+left(o.s,o.base*.9)])].sort((a,b)=>a[1]-b[1]);
 duelSend({t:'end',race:D.race,list});duelResult(list)}

function duelResult(list){D.ended=true;const me=D.host?'HOST':'GUEST',times=list.map(([n,t])=>[n===me?'YOU':n==='HOST'||n==='GUEST'?'FRIEND':n,t]),
  pos=times.findIndex(t=>t[0]==='YOU')+1,beat=pos<times.findIndex(t=>t[0]==='FRIEND')+1;
 quiet();mode='result';
 const rec=S&&S.newRec?'<p class="rec">★ NEW TRACK RECORD ★</p>':'';
 show('podium',times.map(t=>t[0]),pos===1?'YOU WIN!':'YOU FINISHED '+ordinal(pos),`<p class="hi">${beat?'You beat your friend':'Your friend beat you'}</p>`+rec,
  [chips(times,gapf(times)),`<div class="row late">${D.host?btn('duo-again','NEXT RACE ▶'):'<p class="hi" id="wait">Your friend picks the next race…</p>'}${btn('duo-leave','LEAVE','dim')}</div>`])}

function duelData(m){if(!D||!D.link||!m||typeof m!=='object')return;
 const car=i=>Number.isInteger(i)&&i>=0&&i<CARS.length,track=(a,b)=>Number.isInteger(a)&&Number.isInteger(b)&&!!LANDS[a]&&b>=0&&b<3;
 if(m.t==='track'&&!D.host&&track(m.li,m.si)){D.track={li:m.li,si:m.si};D.peerCar=null;D.car=null;pick={kind:'duel',li:m.li,si:m.si};gen++;S=null;quiet();carScreen()}
 else if(m.t==='car'&&car(m.i)){D.peerCar=m.i;if(D.host&&D.car!=null&&D.track&&(!S||D.ended))duelGo()}
 else if(m.t==='go'&&!D.host&&track(m.li,m.si)&&car(m.car)&&D.car!=null){D.race=m.race;D.track={li:m.li,si:m.si};D.peerCar=m.car;duelStart()}
 else if(m.t==='s'&&S&&S.kind==='duel'&&m.race===D.race&&Array.isArray(m.me)){const f=S.opp.find(o=>o.friend);f.net=duelRead(m.me);
  if(!D.host&&Array.isArray(m.ai))S.opp.filter(o=>!o.friend).forEach((o,i)=>{if(m.ai[i])o.net=duelRead(m.ai[i])})}
 else if(m.t==='end'&&!D.host&&m.race===D.race&&S&&!D.ended&&Array.isArray(m.list))duelResult(m.list.filter(r=>Array.isArray(r)&&(r[0]==='HOST'||r[0]==='GUEST'||OPP.some(o=>o.n===r[0]))&&Number.isFinite(r[1])))}
