window.__pt = (function(){
  const N = 96, Sx = Settle, W = () => Proxima.W;
  const B = (bx,by) => [48+5*bx+1, 48+5*by+1];
  const buildable = (w,x,y) => Sx.inb(x,y) && Sx.buildable(w,x,y);
  function usable(w,bx,by){ const [x0,y0]=B(bx,by); for(let j=0;j<4;j++)for(let i=0;i<4;i++){const x=x0+i,y=y0+j; if(!Sx.inb(x,y)) return false; const t=y*N+x; if(!Sx.buildable(w,x,y)||w.stc[t]||w.zb[t]||w.zone[t]||w.road[t]) return false;} return true; }
  function domed(w,bx,by){ const [x0,y0]=B(bx,by); let n=0; for(let j=0;j<4;j++)for(let i=0;i<4;i++) if(w.dome[(y0+j)*N+x0+i]) n++; return n>=10; }
  const cnt = (w,t) => w.st.filter(s=>!s.gone&&s.type===t).length;
  const Rs = { 'First Landing': 5 }; const api = { log: [] }; Object.defineProperty(api,'R',{get(){const n=W().name;return Rs[n]||(n==='First Landing'?2:1)},set(v){Rs[W().name]=v}});
  api.stats = function(){ const w=W(),S=Proxima.S; return {name:w.name,year:S.year,month:w.month,funds:Math.round(S.colony.bank.funds),pop:Math.round(w.pop),beds:Math.round(w.beds),jobs:Math.round(w.jobs),workers:Math.round(w.workers),food:+w.foodRatio.toFixed(2),power:+w.power.ratio.toFixed(2),happy:+(w.happy||0).toFixed(2),roads:w.nRoad,R:api.R,dem:Array.from(w.demand).map(x=>+x.toFixed(2))}; };
  api.segs = function(R){ // only the stretches of each grid line that are still missing, per tool
    const w=W(),a=48-5*R,b=48+5*R,out=[],arr={road:w.road,pow:w.pow,pipe:w.pipe};
    for(const tool of ['road','pow','pipe']) for(let k=-R;k<=R;k++){ const c=48+5*k;
      for(const dir of ['h','v']){ let lo=-1,hi=-1; for(let u=a;u<=b;u++){ const x=dir==='h'?u:c,y=dir==='h'?c:u; if(!Sx.inb(x,y)||!Sx.canLine) {} if(!arr[tool][y*N+x]&&Sx.canLine(w,tool,x,y).ok){ if(lo<0)lo=u; hi=u; } }
        if(lo>=0) out.push(dir==='h'?{tool,x1:lo,y1:c,x2:hi,y2:c}:{tool,x1:c,y1:lo,x2:c,y2:hi}); } }
    return out; };
  api.ring = function(R){ // lines of the grid out to radius R (tiles 5R), one drag per line
    const a=48-5*R,b=48+5*R,out=[];
    for(let k=-R;k<=R;k++){ out.push({k:'h',y:48+5*k,x1:a,x2:b}); out.push({k:'v',x:48+5*k,y1:a,y2:b}); }
    return out;
  };
  api.plan = function(opts){
    opts = opts||{}; const w=W(), S=Proxima.S, open=w.env.open, funds=S.colony.bank.funds, I=[];
    const R=api.R, free=[];
    for(let by=-R;by<R;by++)for(let bx=-R;bx<R;bx++) if(usable(w,bx,by)) free.push([bx,by,Math.hypot(bx+.5,by+.5)]);
    free.sort((a,b)=>a[2]-b[2]);
    const used=new Set(); const take=(pred)=>{ for(const f of free){ const key=f[0]+','+f[1]; if(used.has(key)||(pred&&!pred(f))) continue; used.add(key); return f; } return null; };
    const grid = free.length<3 && R<9;
    if(grid){ const Rn=R+1,a=48-5*Rn,b=48+5*Rn; let c=0; for(let k=-Rn;k<=Rn;k++)for(let u=a;u<=b;u++){ for(const [x,y] of [[u,48+5*k],[48+5*k,u]]){ const t=y*N+x; if(!w.road[t]) c+=3; if(!w.pow[t]) c+=1; if(!w.pipe[t]) c+=1; } }
      if(funds<c+150) return {intents:I,why:'saving for grid '+Rn+' ('+c+' cr)'};
      api.R=Rn; I.push({t:'grid',R:Rn,segs:api.segs(Rn)}); return {intents:I,why:'grid to '+Rn+' ('+c+' cr)'}; }
    const dem=Array.from(w.demand), pop=w.pop;
    const place=(type)=>{ const f=take(); if(!f) return false; const [x,y]=B(f[0],f[1]); const sw=Sx.STRUCT[type].w; I.push({t:type,x:x+Math.floor(sw/2),y:y+Math.floor(sw/2)}); return true; };
    let spent=0; const can=(c)=>funds-spent>=c;
    if(w.power.dem>0 && w.power.sup<w.power.dem*1.25+6 && can(650)) { if(place('reactor')) spent+=600; }
    if(w.waterN.dem>0 && w.waterN.sup<w.waterN.dem*1.25+20 && can(300)) { if(place('water')) spent+=260; }
    if(!open && w.domes.length && w.airN.dem>0 && w.airN.sup<w.airN.dem*1.15+20 && can(360)) { if(place('oxygen')) spent+=320; }
    if(I.length) return {intents:I,why:'utilities'};
    const need=(type,per)=>cnt(w,type)<Math.ceil(pop/per);
    if(pop>7000&&need('clinic',18000)&&can(250)&&place('clinic')) spent+=130;
    if(pop>9000&&need('school',22000)&&can(280)&&place('school')) spent+=150;
    if(pop>12000&&need('rescue',28000)&&can(280)&&place('rescue')) spent+=140;
    if(pop>8000&&w.env.rad>0.25&&cnt(w,'shelter')<Math.floor(pop/9000)&&can(220)&&place('shelter')) spent+=110;
    if(funds<60) return {intents:I,why:'poor'};
    const dd=dem.slice(); if(w.foodRatio<1.1) dd[2]=Math.max(dd[2],0.5);
    const order=[1,2,3,5,4].map(z=>[z,dd[z]]).sort((a,b)=>b[1]-a[1]);
    let painted=0;
    for(const [z,dz] of order){
      if(dz<0.12||painted>=2) continue;
      const living=(z===1||z===4||z===5);
      if(living&&!open&&!free.some(f=>!used.has(f[0]+','+f[1])&&domed(w,f[0],f[1]))){
        // dome on any tile (grid points and block middles) covering most free blocks
        let best=null,bs=0; for(let cy=48-5*R;cy<=48+5*R;cy+=2)for(let cx=48-5*R;cx<=48+5*R;cx+=2){ let sc=0; for(const f of free) if(Math.hypot(48+5*f[0]+3-cx,48+5*f[1]+3-cy)<6.5) sc++; if(sc>bs&&Sx.canPlace(w,'dome',cx,cy).ok){bs=sc;best=[cx,cy];} }
        if(best&&bs>=2&&can(1000)){ I.push({t:'dome',x:best[0],y:best[1]}); spent+=900; painted++; }
        else if(!best||bs<2){ if(R<9&&!api.noGrow){ const Rn=R+1; api.R=Rn; return {intents:[{t:'grid',R:Rn,segs:api.segs(Rn)}],why:'no room for a dome: grid '+Rn,grid:true}; } }
        continue;
      }
      const f = take(ff=> !living||open||domed(w,ff[0],ff[1]));
      if(f){ const [x,y]=B(f[0],f[1]); I.push({t:'z'+z,x1:x,y1:y,x2:x+3,y2:y+3}); painted++; }
    }
    return {intents:I,why:'zones '+order.map(o=>o[0]+':'+o[1].toFixed(2)).join(' ')};
  };
  return api;
})();
