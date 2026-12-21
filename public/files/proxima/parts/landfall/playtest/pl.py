# pl.py: SCRIPT helpers for the human-paced run. Every action is a real CDP input (mouse, wheel, key) through driver5.js; state is read-only.
import json,urllib.request,time,sys
BASE='/Users/vico/Documents/elvec1o/Proxima/game/parts/landfall/playtest/rL/'
def c(o,to=600):
    return json.loads(urllib.request.urlopen(urllib.request.Request('http://localhost:9391',data=json.dumps(o).encode()),timeout=to).read())
def ev(js): return c({'cmd':'eval','js':js}).get('r')
def btn(text,i=0,wait=300): return c({'cmd':'bclick','text':text,'i':i,'wait':wait}).get('r')
def key(k,code=None,vk=None):
    o={'cmd':'key','key':k}
    if code: o['code']=code
    if vk: o['vk']=vk
    return c(o)
def speed(n): return key(str(n),'Digit'+str(n),48+n)
def tdrag(x1,y1,x2,y2,steps=10): return c({'cmd':'tdrag','x1':x1+0.5,'y1':y1+0.5,'x2':x2+0.5,'y2':y2+0.5,'steps':steps})
def tclick(x,y,wait=250): return c({'cmd':'tclick','x':x+0.5,'y':y+0.5,'wait':wait})
def shot(n): return c({'cmd':'shot','file':BASE+n+'.png'}).get('r')
def logs(): return c({'cmd':'logs'}).get('r')
def sleep(s): time.sleep(s)
ST="""(function(){const P=Proxima,S=P.S,K=S.colony,W=P.W;const t=s=>document.getElementById(s)?document.getElementById(s).innerText:'';
return JSON.stringify({year:S.year,mode:document.getElementById('town').offsetParent?'town':'planet',town:W&&W.name,pop:Math.round(K.pop),funds:Math.round(K.bank.funds),towns:K.settlements.filter(x=>!x.lost).length,lost:K.settlements.filter(x=>x.lost).length,land:Math.round((K.colonised||0)*100),morale:Math.round(K.morale),speed:[...document.querySelectorAll('#speeds button')].findIndex(b=>b.classList.contains('on')),now:t('now').slice(0,260),next:t('ms-text'),banner:t('banner').slice(0,120),sheet:!document.getElementById('modal').hidden?document.getElementById('modal').innerText.slice(0,160):null,toast:document.getElementById('toast').hidden?null:document.getElementById('toast').textContent,rev:document.getElementById('revstrip').hidden?null:document.getElementById('rev-text').textContent})})()"""
def st():
    r=ev(ST)
    try: return json.loads(r)
    except Exception: return r
def pr(): print(json.dumps(st(),indent=0))

def run(sp=3, secs=20, stop_year=None):
    """press the game's own speed key, then only wait; stop early when the game pauses itself, a sheet opens or the year is reached"""
    s=st()
    if s['speed']!=sp: speed(sp)
    t0=time.time(); seen=set(); last=None
    while time.time()-t0<secs:
        time.sleep(1.5); s=st(); 
        for k in ('toast','rev'):
            if s[k] and s[k] not in seen: seen.add(s[k]); print('  [%s] y%d %s'%(k,s['year'],s[k]))
        if s['sheet']: print('SHEET', s['sheet'][:100]); break
        if s['speed']==0: print('PAUSED at y%d'%s['year']); break
        if stop_year and s['year']>=stop_year: break
    s=st(); print('y%d pop %d funds %d towns %d land %d%% morale %d speed %d | NOW: %s'%(s['year'],s['pop'],s['funds'],s['towns'],s['land'],s['morale'],s['speed'],s['now'][:150]))
    return s

def go(name):
    """real click on the 'Go there' button of the director line that names the town, else on the globe list row"""
    if st()['mode']!='planet': btn('planet',wait=1500); time.sleep(1)
    js="""(function(n){const bs=[...document.querySelectorAll('button')].filter(b=>b.offsetParent&&/go there/i.test(b.innerText));for(const b of bs){let p=b.parentElement;for(let k=0;k<3&&p;k++,p=p.parentElement){if(p.innerText.includes(n)&&p.innerText.length<400){b.scrollIntoView({block:'nearest'});const r=b.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]}}}return null})(%s)"""%json.dumps(name)
    r=ev(js)
    if not r: return 'NO BUTTON'
    c({'cmd':'click','x':r[0],'y':r[1],'wait':3000}); time.sleep(1); return st()['town']

def town_by_marker(name):
    """planet view: click the globe marker whose label reads name (labels come from the page; the click is a real mouse click)"""
    if st()['mode']!='planet': btn('planet',wait=1500); time.sleep(1.2)
    r=ev("""(function(n){const g=window.Proxima&&Proxima.LS?null:null;const lab=[...document.querySelectorAll('.glabel,.mark,.gmark,[class*=label]')].find(e=>e.innerText&&e.innerText.trim().toUpperCase()===n.toUpperCase());if(!lab)return null;const b=lab.getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2+14]})(%s)"""%json.dumps(name))
    if not r: return 'NOLABEL'
    c({'cmd':'click','x':r[0],'y':r[1],'wait':2500}); time.sleep(1); return st()['town']

def town(i):
    """planet panel: real click on the i-th settlement row (opens that town)"""
    if st()['mode']!='planet': btn('planet',wait=1200); time.sleep(1)
    r=ev("(function(i){const b=document.querySelector('#setlist button[data-i=\"'+i+'\"]');if(!b)return null;b.scrollIntoView({block:'nearest'});const r=b.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})(%d)"%i)
    if not r: return None
    c({'cmd':'click','x':r[0],'y':r[1],'wait':1800}); return st()['town']

def fix():
    """press Show me, then the repair crew button if the town has one"""
    btn('show me',0,wait=1200); time.sleep(0.6); return btn('send a repair crew',0,wait=700)

def found_best():
    """planet panel: Show me (the Director's best site), then click the dashed ring twice (select, land); returns the new town name"""
    btn('close',wait=500)
    if st()['mode']!='planet': btn('planet',wait=1500); time.sleep(1)
    n0=st()['towns']; btn('show me',0,wait=1500); time.sleep(1)
    xy=ev("(function(){const p=Proxima.LS&&Proxima.G;return null})()")
    return n0
def starter_recipe():
    """the opening that kept a new town alive in the playtest: farms, jobs, homes, the oxygen plant's power line, a reactor"""
    key('f','KeyF',70); tdrag(44,44,47,47,steps=5); tdrag(49,44,52,47,steps=5)
    key('h','KeyH',72); tdrag(52,49,52,52,steps=4)
    key('i','KeyI',73); tdrag(43,41,52,42,steps=6)
    key('c','KeyC',67); tdrag(41,43,42,52,steps=6)
    key('t','KeyT',84); tdrag(50,53,53,53,steps=4)
    key('Escape','Escape',27)
    btn('fission',wait=300); tclick(56,50,wait=500); key('Escape','Escape',27)

PARCELS_JS = """(function(){const W=Proxima.W,N=96;const free=(x,y)=>{const t=y*N+x;return !W.road[t]&&!W.zone[t]&&!W.stc[t]&&!W.pow[t]&&!W.pipe[t]&&W.dome[t]};
const nr=(x,y)=>{for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){const xx=x+dx,yy=y+dy;if(xx>=0&&yy>=0&&xx<N&&yy<N&&W.road[yy*N+xx])return true}return false};
const seen=new Set(),out=[];for(let y=0;y<N;y++)for(let x=0;x<N;x++){const i=y*N+x;if(seen.has(i)||!free(x,y)||!nr(x,y))continue;let x1=x;while(x1+1<N&&free(x1+1,y)&&nr(x1+1,y)&&!seen.has(y*N+x1+1))x1++;let y1=y;ok:while(y1+1<N){for(let xx=x;xx<=x1;xx++)if(!free(xx,y1+1)||!nr(xx,y1+1))break ok;y1++}for(let yy=y;yy<=y1;yy++)for(let xx=x;xx<=x1;xx++)seen.add(yy*N+xx);if((x1-x+1)*(y1-y+1)>=4)out.push([x,y,x1,y1,(x1-x+1)*(y1-y+1)])}return out.sort((a,b)=>b[4]-a[4])})()"""
def fill_town(maxp=6):
    """real drags: housing on the biggest free parcels, every third one industry (jobs)"""
    ps=ev(PARCELS_JS) or []; n=0
    for k,(x0,y0,x1,y1,a) in enumerate(ps[:maxp]):
        key('i' if k%3==2 else 'h','KeyI' if k%3==2 else 'KeyH',73 if k%3==2 else 72); tdrag(x0,y0,x1,y1,steps=4); n+=a
    key('Escape','Escape',27); return n,len(ps)
