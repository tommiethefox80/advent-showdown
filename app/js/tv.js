// ===== The Advent Calendar Showdown =====
const COLORS=['#d62839','#1f8a7a','#d97a1e','#6f5bd6'];
const EMOJIS=['🦌','🧝','⛄','🐧','🎅','🤶','🍪','🎄','🌟','🔔','🐻','🦊'];
// Age decides where a player starts and the hardest level they can reach
const AGE_FROM_TIER={kid:8,teen:14,adult:35};
function startLevel(age){age=+age||30;return age<=8?1:age<=13?2:3}
function maxLevel(age){age=+age||30;return age<=8?2:age<=12?3:4}
// Difficulty levels: points for a right answer, points lost for a wrong one
const LV={1:{name:'Easy',pool:'easy',win:10,lose:0},2:{name:'Medium',pool:'medium',win:15,lose:5},3:{name:'Hard',pool:'hard',win:20,lose:10},4:{name:'Fiendish',pool:'expert',win:30,lose:20}};
const GOAL=300;

// ---------- state ----------
const pid=()=>Math.random().toString(36).slice(2,10);
function newPlayer(name,age){return{id:pid(),name,age,lvl:startLevel(age),streak:0}}
function defaultState(){return{teams:[
 {name:'Team Reindeer',emoji:'🦌',score:0,pIdx:0,players:[newPlayer('Player 1',40),newPlayer('Player 2',8)]},
 {name:'Team Elves',emoji:'🧝',score:0,pIdx:0,players:[newPlayer('Player 3',38),newPlayer('Player 4',14)]}],
 family:'',turnTeam:0,played:{},used:[],usedF:[],usedC:[],doors:null}}
function load(){try{const s=JSON.parse(localStorage.getItem('acs-v1'));if(s&&Array.isArray(s.teams)&&s.teams.length>=2)return s}catch(e){}return null}
function save(){try{localStorage.setItem('acs-v1',JSON.stringify(S))}catch(e){}}
let S=load()||defaultState();
['used','usedF','usedC','usedR'].forEach(k=>{if(!Array.isArray(S[k]))S[k]=[]});if(!S.played)S.played={};
S.teams.forEach(t=>{if(!t.id)t.id=pid()});
S.teams.forEach(t=>t.players.forEach(p=>{if(!p.id)p.id=pid();if(!p.age)p.age=AGE_FROM_TIER[p.tier]||30;if(!p.lvl)p.lvl=startLevel(p.age);p.lvl=Math.min(p.lvl,maxLevel(p.age));if(typeof p.streak!=='number')p.streak=0}));

// ---------- helpers ----------
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const shuffle=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const col=i=>COLORS[i%COLORS.length];
let SCR=0,keyH=null;
// ---------- No host mode: everything is multiple choice and the game moves itself along ----------
const NH=()=>!!S.nohost;
const pick3=(pool,a)=>shuffle([...new Set(pool.map(String))].filter(x=>x&&x!==String(a))).slice(0,3);
const optsBox=(opts,id)=>`<div class="opts nhopts" id="${id||'nho'}">${opts.map((t,i)=>`<div class="opt" id="${id||'nho'}${i}"><span class="lt">${'ABCD'[i]}</span><span>${esc(t)}</span></div>`).join('')}</div>`;
// A buzzing team picks from options on its phones; no answer in time counts as wrong
function mcBuzz(o){const tok=SCR;let open=true;const id=o.id||'nho';
 const fin=(i)=>{if(!open||tok!==SCR)return;open=false;clearTimeout(t);clearChoice();const ok=i>=0&&o.opts[i]===String(o.a);
  if(i>=0){const el=$('#'+id+i);if(el)el.classList.add(ok?'right':'wrong')}if(ok)o.right();else o.wrong(i)};
 setChoice(o.ti,o.opts,fin,o.dis||[],o.q,{hint:(o.p?o.p.name+', tap':'Tap')+' your answer!'+(o.hint?' '+o.hint:'')});
 const t=setTimeout(()=>fin(-1),(o.secs||10)*1000);return fin}
// Buttons that move the game on press themselves after a countdown
const AUTO_DELAY={rgo:12,nx:7,cont:6,go:7,apply:7,hubgo:20,lockbets:60};let AUTO=null;
setInterval(()=>{if(!NH()||!S.started){AUTO=null;return}
 const b=Object.keys(AUTO_DELAY).map(k=>document.querySelector('#main #'+k)).find(x=>x&&!x.disabled&&x.offsetParent);
 if(!b){AUTO=null;return}if(!AUTO||AUTO.el!==b)AUTO={el:b,t:Date.now()+AUTO_DELAY[b.id]*1000};
 const left=Math.ceil((AUTO.t-Date.now())/1000);b.dataset.auto=left>0?left:'';if(left<=0){AUTO=null;b.click()}},250);
function newScreen(){SCR++;keyH=null;PUB.focus=null;PUB.q='';PUB.sketch=null;if(typeof CHOICE!=='undefined'){CHOICE=null;PUB.choice=null}window.scrollTo(0,0);return SCR}
document.addEventListener('keydown',e=>{if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;if(keyH)keyH(e)});
const enterKey=fn=>e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();fn()}};
function teamTag(i){const t=S.teams[i];return `<span class="ttag" style="--c:${col(i)}">${t.emoji} ${esc(t.name)}</span>`}
function head(title){return `<div class="rhead"><h2>${title}</h2><button class="ghost sm" onclick="toHub()">☰ Rounds</button></div>`}
function lvlBadge(p){if(!p||!p.lvl)return '';return `<span class="tier">age ${esc(p.age)}</span> <span class="tier lv${p.lvl}">${LV[p.lvl].name}${p.streak>0?' '+'🔥'.repeat(Math.min(p.streak,3)):''}</span>`}
function spotlight(ti,p,msg){const t=S.teams[ti];return `<div class="spot" style="--c:${col(ti)}"><span class="spemo">${t.emoji}</span><div><div class="spname">${esc(p.name)} ${lvlBadge(p)}</div><div class="spteam">${esc(t.name)}${msg?' · '+msg:''}</div></div></div>`}
function currentTurn(){const ti=S.turnTeam%S.teams.length,t=S.teams[ti];return{ti,t,p:t.players[t.pIdx%t.players.length]}}
function advance(){const t=S.teams[S.turnTeam%S.teams.length];t.pIdx++;S.turnTeam=(S.turnTeam+1)%S.teams.length;save();renderTrack()}
function award(ti,pts){if(!pts)return;S.teams[ti].score+=pts;logAward(ti,pts);save();renderTrack();scorePop(ti,pts);pushRemote();pushPub();leadCheck()}
// ---------- stats for the awards ceremony ----------
function stats(){if(!S.stats)S.stats={p:{},steals:{},best:null};return S.stats}
function statP(p,ok){if(!p||!p.id)return;const st=stats();const x=st.p[p.id]||(st.p[p.id]={r:0,w:0});ok?x.r++:x.w++;save()}
function statSteal(ti){const t=S.teams[ti];if(!t)return;const st=stats();st.steals[t.id]=(st.steals[t.id]||0)+1;save()}
// ---------- lead changes ----------
let LEADER=null;
function leaderNow(){const m=Math.max(...S.teams.map(t=>t.score));const top=S.teams.filter(t=>t.score===m);return top.length===1&&m>0?S.teams.indexOf(top[0]):-1}
function leadCheck(){const L=leaderNow();if(L<0||S.teams.length<2)return;
 if(LEADER!==null&&L!==LEADER){const t=S.teams[L];setTimeout(()=>{if(leaderNow()!==L)return;band('👑 '+t.emoji+' '+t.name+' take the lead!','','#ca8a04',2000);SFX.up()},2100)}
 LEADER=L}
function splash(text,color,big){if(!big)return band(text,'',color||'#ffd166');$('#splash').innerHTML=`<div style="--sc:${color||'#ffd166'}">${text}</div>`}
// Right/wrong: a coloured band across the top of the TV plus a glow round the edge. It never sits over the question.
let BANDT=null;
function band(text,sub,color,ms){const b=$('#band');if(!b)return;clearTimeout(BANDT);
 b.innerHTML=`<div class="bandin" style="--bc:${color}"><b>${text}</b>${sub?`<span>${sub}</span>`:''}</div>`;b.className='on';
 BANDT=setTimeout(()=>{b.className=''},ms||1700)}
function verdict(ok,sub,fast){const c=ok?'#22c55e':'#ef4444';band(ok?'✅ RIGHT!':'❌ WRONG!',sub||'',c,fast?1000:1900);
 const g=$('#glow');if(g){g.style.setProperty('--gc',c);g.className='';void g.offsetWidth;g.className='on'}}
function pickQ(lvl){const k=(LV[lvl]||LV[2]).pool,pool=Q[k]||Q.medium;let av=pool.filter(x=>!S.used.includes(x[0]));
 if(!av.length){S.used=S.used.filter(u=>!pool.some(x=>x[0]===u));av=pool}
 const x=av[Math.floor(Math.random()*av.length)];S.used.push(x[0]);save();return{q:x[0],a:x[1],opts:shuffle(x.slice(1))}}
// adaptive difficulty: 2 right in a row = level up, 2 wrong in a row = level down
function adapt(p,ok){if(!p)return null;
 if(ok){p.streak=Math.max(p.streak,0)+1;if(p.streak>=2&&p.lvl<maxLevel(p.age)){p.lvl++;p.streak=0;save();return'up'}}
 else{p.streak=Math.min(p.streak,0)-1;if(p.streak<=-2&&p.lvl>1){p.lvl--;p.streak=0;save();return'down'}}
 save();return null}
function info(top,emo,html,after,rtitle,tapTeam){newScreen();$('#main').innerHTML=`${top}<div class="info"><div class="bigemo">${emo}</div><div class="infotext">${html}</div><button class="big" id="cont">Continue ➜</button></div>`;
 const go=()=>{keyH=null;after()};$('#cont').onclick=go;keyH=enterKey(go);
 remote({title:rtitle||'',sub:$('.infotext').textContent,buttons:[{id:'cont',label:'Continue ➜',kind:'go',fn:go}]});
 if(tapTeam!=null)setChoice(tapTeam,['Next ➜'],()=>after(),[],rtitle||'',{kind:'go',hint:'Tap when you\'re ready'})}

// ---------- realtime (TV side) ----------
let LASTERR='',RC={rv:0},RCFN={},RTC=null,CODE='',HKEY='',HOSTON=false;const JOINED=new Set();
const cut=(s,n)=>{s=String(s??'');return s.length>n?s.slice(0,n-1)+'…':s};
// Host remote: what the host phone shows (title, private answer, buttons)
function remote(d){RC={rv:(RC.rv||0)+1,title:cut(d.title,200),sub:cut(d.sub,200),secret:cut(d.secret,200),buttons:(d.buttons||[]).slice(0,40).map(b=>({id:b.id,l:cut(b.label,70),k:b.kind||'',c:b.color||''}))};
 RCFN={};(d.buttons||[]).forEach(b=>{if(b.fn)RCFN[b.id]=b.fn});pushRemote()}
function pushRemote(){if(!RTC)return;RTC.send('h','state',{...RC,teams:S.teams.map((t,i)=>({n:cut(t.name,24),e:t.emoji,s:t.score,c:col(i)})),turn:S.turnTeam%S.teams.length,muted,undo:undoLabel()})}
function onAct(d){if(!d||typeof d.id!=='string')return;ac();
 if(d.id==='g:hub')return toHub();
 if(d.id==='g:undo')return undoLast();
 if(d.id==='g:end')return askEndGame();
 if(d.id==='g:pen')return penaltyFlow();
 if(d.id==='g:mute'){toggleMute();return pushRemote()}
 const m=/^g:adj:(\d):(-?\d+)$/.exec(d.id);if(m){const i=+m[1];if(S.teams[i])award(i,+m[2]);return}
 if(d.rv!==RC.rv)return;const f=RCFN[d.id];if(f)f()}

// Public state: what every phone sees (round, buzzer phase, scores, roster)
let PUB={focus:null,q:'',answer:null,wager:null,choice:null,phase:'lobby',round:'',qid:0,armAt:0,maxAge:0,frozen:[],locked:[],who:null,msg:'',flash:null},PUBLAST='',FLASHK=0;
function pubData(){return{...PUB,now:Date.now(),teams:S.teams.map((t,i)=>({id:t.id,n:cut(t.name,24),e:t.emoji,s:t.score,c:col(i)})),
 roster:S.teams.flatMap((t,ti)=>t.players.filter(p=>p.name).map(p=>({id:p.id,n:cut(p.name,20),t:ti,a:p.age})))}}
function pushPub(force){if(!RTC)return;const d=pubData();const k=JSON.stringify({...d,now:0});if(!force&&k===PUBLAST)return;PUBLAST=k;RTC.send('pub','state',d)}
// focus: {team, title, text, big} shown on that team's phones (other teams see whose turn it is)
function focus(team,title,text,big){pub({focus:{team,title:cut(title,80),text:cut(text,200),big:!!big}})}
function pub(patch){Object.assign(PUB,patch);pushPub()}
function pflash(ti,pts,pid,ok,fast){PUB.flash={k:++FLASHK,ti,pts,pid:pid||null,ok:ok==null?pts>0:!!ok,fast:!!fast};pushPub()}
// A shared team phone uses the id 'T:<team id>' and buzzes for the whole team (no age head start)
function playerById(id){if(typeof id==='string'&&id.startsWith('T:')){const ti=S.teams.findIndex(t=>'T:'+t.id===id);return ti<0?null:{p:{id,name:S.teams[ti].name,age:99,shared:true},ti}}for(let ti=0;ti<S.teams.length;ti++){const p=S.teams[ti].players.find(x=>x.id===id);if(p)return{p,ti}}return null}

// Big "+20 Team Reindeer" pop-up on the TV whenever points change (stacked if several land at once)
function scorePop(ti,pts){const t=S.teams[ti];if(!t)return;
 const lane=document.querySelectorAll('#track .lane')[ti];
 if(lane&&$('#track').style.display!=='none'){const el=document.createElement('div');el.className='lpop '+(pts>0?'up':'down');el.textContent=(pts>0?'+':'−')+Math.abs(pts);
  lane.classList.remove('hit-up','hit-down');void lane.offsetWidth;lane.classList.add(pts>0?'hit-up':'hit-down');lane.appendChild(el);setTimeout(()=>el.remove(),1800);return}
 const box=$('#pops');if(!box)return;const el=document.createElement('div');el.className='pop '+(pts>0?'up':'down');el.style.setProperty('--c',col(ti));
 el.innerHTML=`<span class="pe">${t.emoji}</span><span class="pn">${esc(t.name)}</span><b>${pts>0?'+':'−'}${Math.abs(pts)}</b>`;
 box.appendChild(el);setTimeout(()=>el.remove(),1800)}
// ---------- undo: every host tap that changes scores is one undoable step ----------
let LEDGER=[],OPENG=null;
function logAward(ti,pts){if(!OPENG){OPENG={changes:[]};LEDGER.push(OPENG);if(LEDGER.length>40)LEDGER.shift();setTimeout(()=>{OPENG=null;pushRemote()},0)}OPENG.changes.push({ti,pts})}
function undoLabel(){const g=LEDGER[LEDGER.length-1];if(!g)return '';return g.changes.map(c=>S.teams[c.ti]?S.teams[c.ti].emoji+' '+(c.pts>0?'+':'')+c.pts:'').join('  ')}
function undoLast(){const g=LEDGER.pop();OPENG=null;if(!g)return pushRemote();
 g.changes.forEach(c=>{if(S.teams[c.ti])S.teams[c.ti].score-=c.pts});save();renderTrack();pushPub();splash('↩ Undone','#8ecae6');pushRemote()}

// ---------- multiple choice on the phones ----------
// While options are on screen, the answering team's phones show A–D buttons
let CHOICE=null,CQ=0;
// x: {kind:'abcd'|'grid'|'go', hint, pass:'label'} — grid = door numbers, go = action buttons, pass = extra button sent as -1
function setChoice(team,opts,fn,dis,q,x){x=x||{};CQ++;CHOICE={qid:CQ,team,fn,n:opts.length,pass:!!x.pass,done:[],teams:x.teams||null};
 pub({choice:{qid:CQ,team,q:cut(q||'',200),opts:opts.map(o=>cut(o,90)),dis:dis||[],kind:x.kind||'abcd',hint:x.hint||'',pass:x.pass||'',done:[],teams:x.teams||null}})}
function clearChoice(){if(!CHOICE&&!PUB.choice)return;CHOICE=null;pub({choice:null})}
function onPick(d){if(!d||!CHOICE||d.qid!==CHOICE.qid)return;const r=playerById(d.pid);if(!r)return;
 if(CHOICE.team===-1){const i=Number(d.i);if(!(i>=0&&i<CHOICE.n)||CHOICE.done.includes(r.ti)||(CHOICE.teams&&!CHOICE.teams.includes(r.ti)))return;CHOICE.done.push(r.ti);pub({choice:{...PUB.choice,done:CHOICE.done.slice()}});ac();CHOICE.fn(i,r.ti);return}
 if(r.ti!==CHOICE.team)return;
 const i=Number(d.i);if(!(i>=0&&i<CHOICE.n)&&!(i===-1&&CHOICE.pass))return;const f=CHOICE.fn;CHOICE=null;ac();f(i)}

// ---------- buzzers ----------
// Younger players' buzzers switch on early
const HEAD=a=>a<=8?1500:a<=12?750:0;
let BZ=null,QID=0;
// o: {onWin(p,ti), allowed(p,ti), maxAge, frozen:[team idx]}
// Buzzers go live 1.5 s after arming for adults; younger players get their head start inside that window
function armBuzzers(o){QID++;BZ={qid:QID,armAt:Date.now()+(o.instant?0:1500),allowed:o.allowed||(()=>true),open:true,cands:[],timer:null,onWin:o.onWin,lock:{}};
 pub({phase:'armed',qid:QID,armAt:BZ.armAt,who:null,maxAge:o.maxAge||0,frozen:o.frozen||[],locked:[]})}
function disarm(phase){if(BZ){BZ.open=false;clearTimeout(BZ.timer)}pub({phase:phase||'wait',who:phase==='answering'?PUB.who:null})}
function lockPlayer(pid,ms){if(!BZ)return;BZ.lock[pid]=Date.now()+ms;const upd=()=>{if(!BZ)return;PUB.locked=Object.keys(BZ.lock).filter(k=>BZ.lock[k]>Date.now());pushPub()};upd();setTimeout(upd,ms+50)}
function onBuzz(d){if(!d||!BZ||!BZ.open||d.qid!==BZ.qid)return;const r=playerById(d.pid);if(!r)return;const{p,ti}=r;
 if(!BZ.allowed(p,ti))return;if((BZ.lock[p.id]||0)>Date.now())return;
 const t=Number(d.t)||Date.now();
 if(t<BZ.armAt-HEAD(p.age)-150){BZ.lock[p.id]=Date.now()+1000;RTC&&RTC.send('pub','early',{pid:p.id});return}
 if(BZ.cands.some(c=>c.p===p))return;BZ.cands.push({p,ti,t:Math.max(t,BZ.armAt-HEAD(p.age))});
 if(!BZ.timer){const b=BZ;b.timer=setTimeout(()=>{if(!b.open||BZ!==b)return;b.open=false;const w=b.cands.sort((x,y)=>x.t-y.t)[0];winBuzz(w.p,w.ti)},300)}}
function winBuzz(p,ti){ac();SFX.buzz();pub({phase:'answering',who:p.id});BZ.onWin(p,ti)}
// Host fallback: a team without a phone buzzes by shouting, host taps it in
function hostBuzz(ti){if(!BZ||!BZ.open)return;const t=S.teams[ti];const p=t.players.find(x=>x.name&&BZ.allowed(x,ti));if(!p)return;BZ.open=false;clearTimeout(BZ.timer);winBuzz(p,ti)}
function hostBuzzButtons(skip){return S.teams.map((t,i)=>skip&&skip.has(i)?null:{id:'hb'+i,label:'🔔 '+t.emoji+' '+t.name+' buzzed (no phone)',kind:'',color:col(i),fn:()=>hostBuzz(i)}).filter(Boolean)}
document.addEventListener('keydown',e=>{if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;if(BZ&&BZ.open){const i='1234'.indexOf(e.key);if(i>=0&&i<S.teams.length){e.stopImmediatePropagation();hostBuzz(i)}}},true);

// Clock sync: phones ask, the TV answers in batches (NTP-style)
let SYNCQ=[],SYNCT=null;
function onSync(d){if(!d||typeof d.id!=='string')return;SYNCQ.push({id:d.id.slice(0,24),r:Date.now()});
 if(!SYNCT)SYNCT=setTimeout(()=>{SYNCT=null;RTC&&RTC.send('pub','syncr',{s:Date.now(),r:SYNCQ.splice(0,60)})},40)}

function showCode(){const el=$('#rcode');if(!el)return;
 if(!RTC){el.innerHTML='📵 Can\'t reach the buzzer service'+(LASTERR?': '+esc(LASTERR):'')+' · retrying…';return}
 el.innerHTML=`${S.nohost?'🤖 <b>No host</b> · ':''}📱 Game code <b>${CODE}</b> · ${RTC.connected?`<span class="ok">online</span>`:`<span class="bad">reconnecting…</span>`} · ${JOINED.size} phone${JOINED.size===1?'':'s'} · host ${HOSTON?'✓':'–'}`}
async function connectTV(){let saved={};try{saved=JSON.parse(localStorage.getItem('acs-conn')||'{}')}catch(e){}
 try{RTC=await RT.connect({role:'tv',code:saved.code,key:saved.key})}
 catch(e){try{RTC=await RT.connect({role:'tv'})}catch(e2){console.warn(e2);LASTERR=e2.detail||e2.message||'';showCode();setTimeout(connectTV,5000);return}}
 CODE=RTC.code;HKEY=RTC.key;try{localStorage.setItem('acs-conn',JSON.stringify({code:CODE,key:HKEY}))}catch(e){}
 RTC.on('act',(d,m)=>{if(m.kind==='h')onAct(d)});
 RTC.on('hhello',(d,m)=>{if(m.kind==='h'){HOSTON=true;showCode();pushRemote();refreshLobby()}});
 RTC.on('hello',(d,m)=>{if(m.kind==='in'){if(d&&d.pid&&playerById(d.pid)){JOINED.add(d.pid);showCode();refreshLobby()}pushPub(true)}});
 RTC.on('buzz',(d,m)=>{if(m.kind==='in')onBuzz(d)});
 RTC.on('bye',(d,m)=>{if(m.kind==='in'&&d&&d.pid){JOINED.delete(d.pid);showCode();refreshLobby()}});
 RTC.on('hbye',(d,m)=>{if(m.kind==='h'){HOSTON=false;showCode();refreshLobby()}});
 RTC.on('sync',(d,m)=>{if(m.kind==='in')onSync(d)});
 RTC.on('pick',(d,m)=>{if(m.kind==='in')onPick(d)});
 RTC.on('bet',(d,m)=>{if(m.kind==='in')onBet(d,false)});
 RTC.on('answer',(d,m)=>{if(m.kind==='in')onAnswer(d)});
 RTC.on('betlock',(d,m)=>{if(m.kind==='in')onBet(d,true)});
 RTC.on('sketch',(d,m)=>{if(m.kind==='in')onSketch(d)});
 RTC.on('skvote',(d,m)=>{if(m.kind==='in')onSkVote(d)});
 RTC.on('galreq',(d,m)=>{if(m.kind==='in')sendGallery()});
 RTC.onStatus(()=>showCode());RTC.onOpen(()=>{pushPub(true);pushRemote();RTC.send('pub','whois',{});RTC.send('h','whois',{})});
 setInterval(()=>{pushPub(true);pushRemote()},30000);showCode();refreshLobby();pushPub(true);pushRemote()}
function playURL(hash){const base=location.origin+location.pathname.replace(/[^/]*$/,'')+'play.html'+(RT.dev?'?dev=1':'');return base+'#'+hash}
function qrSvg(text){try{const q=qrcode(0,'M');q.addData(text);q.make();return q.createSvgTag({cellSize:6,margin:2,scalable:true})}catch(e){return ''}}
// One team's QR code at a time, so nobody scans the wrong team's code
let QRSHOW=null;
function lobbyHTML(){if(!RTC)return `<div class="lobbywrap" id="lobby"><div class="center">📶 Connecting to the buzzer service…</div></div>`;
 const t=QRSHOW!=null?S.teams[QRSHOW]:null;if(QRSHOW!=null&&!t)QRSHOW=null;
 const chips=(tt,ti)=>tt.players.filter(p=>p.name).map(p=>`<span class="jchip ${JOINED.has(p.id)?'on':''}" style="--c:${col(ti)}">${JOINED.has(p.id)?'✓':'…'} ${esc(p.name)}</span>`).join('')+(JOINED.has('T:'+tt.id)?`<span class="jchip on" style="--c:${col(ti)}">✓ team phone</span>`:'');
 return `<div class="lobbywrap" id="lobby"><h3 class="center">📱 Get your buzzer: one team at a time</h3>
 <div class="teamtabs">${S.teams.map((tt,ti)=>`<button class="teamtab ${QRSHOW===ti?'on':''}" style="--c:${col(ti)}" onclick="showTeamQR(${ti})"><b>${tt.emoji} ${esc(tt.name)}</b><span>${QRSHOW===ti?'showing code':'tap to show code'}</span><div class="joined">${chips(tt,ti)}</div></button>`).join('')}</div>
 ${t?`<div class="bigqr" style="--c:${col(QRSHOW)}"><div class="qr">${qrSvg(playURL('c='+CODE+'&t='+t.id))}</div><div><div class="bqt">${t.emoji} ${esc(t.name)}</div><p>Only <b>${esc(t.name)}</b> scan this code now.</p><button class="ghost sm" onclick="showTeamQR(null)">Hide code</button></div></div>`
  :`<p class="center">Or type the game code <span class="codechip">${CODE}</span> at <b>${esc(location.host)}/play</b> and pick your team.</p>`}
 <p class="center"><button class="ghost sm" onclick="toggleHostQR()">🎩 Host: show the host QR</button> ${HOSTON?'<span class="ok">Host connected ✓</span>':''}</p><div id="hostqr" class="center"></div></div>`}
function showTeamQR(ti){QRSHOW=ti;refreshLobby();if(typeof setupRemote==='function')setupRemote()}
function refreshLobby(){const el=$('#lobby');if(el)el.outerHTML=lobbyHTML()}
function toggleHostQR(){const el=$('#hostqr');if(!el)return;if(el.innerHTML){el.innerHTML='';return}
 el.innerHTML=`<div class="hostqr"><div class="qr small">${qrSvg(playURL('h='+CODE+'.'+HKEY))}</div><div>Scan with the <b>host's</b> phone only.<br>It shows the answers.<br><button class="ghost sm" onclick="toggleHostQR()">Hide</button></div></div>`}

// ---------- sound ----------
let AC=null,muted=false;
function ac(){if(!AC){try{AC=new(window.AudioContext||window.webkitAudioContext)()}catch(e){}}if(AC&&AC.state==='suspended')AC.resume().catch(()=>{});return AC}
function tone(f,t0,d,type='triangle',v=.18){const a=ac();if(!a||muted)return;const o=a.createOscillator(),g=a.createGain();o.type=type;o.frequency.value=f;const t=a.currentTime+t0;g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g);g.connect(a.destination);o.start(t);o.stop(t+d+.05)}
function noise(d,v){const a=ac();if(!a||muted)return;const b=a.createBuffer(1,a.sampleRate*d,a.sampleRate),ch=b.getChannelData(0);for(let i=0;i<ch.length;i++)ch[i]=(Math.random()*2-1)*Math.pow(1-i/ch.length,2);const s=a.createBufferSource(),g=a.createGain(),f=a.createBiquadFilter();f.type='lowpass';f.frequency.value=1800;g.gain.value=v;s.buffer=b;s.connect(f);f.connect(g);g.connect(a.destination);s.start()}
// A wrong answer blows a raspberry: a wobbling low sawtooth through a resonant filter, plus a little breath
function fart(){const a=ac();if(!a||muted)return;const t=a.currentTime,d=.5+Math.random()*.4;
 const o=a.createOscillator(),g=a.createGain(),f=a.createBiquadFilter(),lfo=a.createOscillator(),lg=a.createGain();
 o.type='sawtooth';o.frequency.setValueAtTime(90+Math.random()*35,t);o.frequency.exponentialRampToValueAtTime(48+Math.random()*10,t+d);
 lfo.type='sine';lfo.frequency.setValueAtTime(14+Math.random()*12,t);lg.gain.value=22;lfo.connect(lg);lg.connect(o.frequency);
 f.type='lowpass';f.frequency.value=600+Math.random()*300;f.Q.value=7;
 g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.55,t+.03);g.gain.setValueAtTime(.5,t+d*.65);g.gain.exponentialRampToValueAtTime(.001,t+d);
 o.connect(f);f.connect(g);g.connect(a.destination);o.start(t);lfo.start(t);o.stop(t+d+.05);lfo.stop(t+d+.05);noise(d*.7,.12)}
const SFX={
 right(){[523,659,784,1047].forEach((f,i)=>tone(f,i*.08,.3))},
 wrong(){fart()},
 oldWrong(){tone(196,0,.35,'sawtooth',.12);tone(147,.18,.45,'sawtooth',.12)},
 bang(){noise(.9,.9);tone(80,0,.5,'sine',.4)},
 door(){tone(880,0,.08,'square',.06);tone(1320,.07,.12,'square',.05)},
 buzz(){tone(330,0,.45,'square',.12)},
 up(){[392,523,659,784,1047,1319].forEach((f,i)=>tone(f,i*.06,.2,'square',.07))},
 down(){[659,523,392].forEach((f,i)=>tone(f,i*.1,.25,'triangle',.12))},
 grinch(){[392,370,349,330,311].forEach((f,i)=>tone(f,i*.12,.2,'sawtooth',.1))},
 tick(){tone(1500,0,.03,'square',.04)},
 jingle(){const n=[659,659,659,659,659,659,659,784,523,587,659],d=[.2,.2,.4,.2,.2,.4,.2,.2,.3,.1,.6];let t=0;n.forEach((f,i)=>{tone(f,t,d[i]+.1,'triangle',.15);t+=d[i]})},
 fanfare(){[523,659,784,1047,784,1047].forEach((f,i)=>tone(f,i*.14,.35,'square',.08))}};
function toggleMute(){muted=!muted;$('#muteBtn').textContent=muted?'🔇':'🔊'}
$('#muteBtn').onclick=toggleMute;
$('#fsBtn').onclick=()=>{try{document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen().catch(()=>{})}catch(e){}};

// ---------- snow ----------
(()=>{const sn=$('#snow');for(let i=0;i<45;i++){const f=document.createElement('div');f.className='flake';f.textContent=Math.random()<.5?'❄':'•';f.style.left=Math.random()*100+'vw';f.style.fontSize=(.5+Math.random()*1.2)+'em';f.style.animationDuration=(8+Math.random()*12)+'s';f.style.animationDelay=(-Math.random()*20)+'s';f.style.opacity=.3+Math.random()*.6;sn.appendChild(f)}})();

// ---------- scoreboard ----------
function renderTrack(show){const tr=$('#track');if(show===false){tr.style.display='none';document.body.classList.remove('withbar');fitSoon();return}
 if(show===true){tr.style.display='';document.body.classList.add('withbar')}
 const act=S.turnTeam%S.teams.length,top=Math.max(GOAL,...S.teams.map(t=>t.score));
 tr.innerHTML=`<div class="sbhead">🎅 Race to ${GOAL}</div>`+S.teams.map((t,i)=>{const pct=Math.max(0,Math.min(t.score,top))/top;
  const lead=leaderNow()===i;return `<div class="lane ${i===act?'active':''} ${lead?'leader':''}" style="--c:${col(i)}"><div class="lname">${lead?'👑 ':''}${t.emoji} ${esc(t.name)}</div><div class="lscore">${t.score}</div><div class="road"><div class="fill" style="width:${(pct*100).toFixed(1)}%"></div></div><div class="adj"><button onclick="award(${i},-5)" title="Take 5 points">−5</button><button onclick="award(${i},5)" title="Give 5 points">+5</button></div></div>`}).join('');fitSoon()}
// ---------- fit the TV screen: shrink the round's content until nothing needs scrolling ----------
let FITQ=0;
function fitSoon(){if(FITQ)return;FITQ=requestAnimationFrame(()=>{FITQ=0;fitMain()})}
function fitMain(){const m=$('#main');if(!m||document.body.classList.contains('remote-mode'))return;
 let f=1;m.style.fontSize='';m.style.overflowY='';
 while(m.scrollHeight>m.clientHeight+2&&f>0.5){f=Math.round((f-0.05)*100)/100;m.style.fontSize=f+'em'}
 if(m.scrollHeight>m.clientHeight+2)m.style.overflowY='auto'}
addEventListener('resize',fitSoon);
addEventListener('DOMContentLoaded',()=>{const m=$('#main');if(m)new MutationObserver(fitSoon).observe(m,{childList:true,subtree:true,characterData:true});m.addEventListener('toggle',fitSoon,true)});

// ---------- multiple-choice question ----------
// o: {top,q,ti,pl,win,lose,stealPts,steal,auto,after,rtitle}
function askMC(o){const tok=SCR,n=S.teams.length,main=$('#main'),ci=o.q.opts.indexOf(o.q.a);
 const stakes=`Worth <b>+${o.win}</b>${o.lose?` · wrong answer <b>−${o.lose}</b>`:''}`;
 main.innerHTML=`${o.top}<div class="qcard"><div class="stakes">${stakes}</div><div class="qtext">${esc(o.q.q)}</div><div class="opts">${o.q.opts.map((t,i)=>`<button class="opt"><span class="lt">${'ABCD'[i]}</span><span>${esc(t)}</span></button>`).join('')}</div><div class="qmsg" id="qmsg"></div><div class="qfoot" id="qfoot"></div></div>`;
 const btns=[...main.querySelectorAll('.opt')];let phase='main',who=o.ti,over=false,sq=[];
 const pname=o.pl?o.pl.name+' · ':'';
 const sendOpts=sub=>remote({title:o.q.q,sub,secret:'Answer: '+o.q.a,buttons:[...btns.map((b,i)=>b.disabled?null:{id:'o'+i,label:'ABCD'[i]+'  '+o.q.opts[i],kind:i===ci?'opt right':'opt',fn:()=>choose(i)}).filter(Boolean),...(phase==='steal'?[{id:'pass'+who,label:'🤷 They pass',kind:'',fn:()=>choose(-1)}]:[])]});
 const end=res=>{over=true;keyH=null;clearChoice();btns.forEach(b=>b.disabled=true);btns[ci].classList.add('right');
  if(o.auto){remote({title:o.q.q,sub:res.correct?'Correct!':'The answer was '+o.q.a,buttons:[]});setTimeout(()=>{if(tok===SCR)o.after(res)},res.correct?(res.lv?1300:800):1500);return}
  const go=()=>{keyH=null;o.after(res)};$('#qfoot').innerHTML=`<button class="big green" id="cont">Continue ➜</button>`;$('#cont').onclick=go;keyH=enterKey(go);
  remote({title:o.q.q,sub:$('#qmsg').textContent,buttons:[{id:'cont',label:'Continue ➜',kind:'go',fn:go}]})};
 const levelMsg=lv=>{if(lv==='up'){setTimeout(()=>{SFX.up();if(!o.auto)splash('⬆️ LEVEL UP!','#7c3aed')},o.auto?0:2000);return ` ${esc(o.pl.name)} moves up to <b>${LV[o.pl.lvl].name}</b>!`}
  if(lv==='down'){SFX.down();return ` ${esc(o.pl.name)} drops to <b>${LV[o.pl.lvl].name}</b>.`}return ''};
 const tname=k=>S.teams[k].emoji+' '+S.teams[k].name;
 const choose=i=>{if(over)return;if(i===-1){if(phase!=='steal')return;ac();SFX.wrong();pflash(who,0,null,false);return missed(`${teamTag(who)} passed. `)}
  if(!btns[i]||btns[i].disabled)return;ac();
  if(i===ci){const main1=phase==='main',pts=main1?o.win:o.stealPts;award(who,pts);SFX.right();pflash(who,pts,null,true,o.auto);verdict(true,(main1?'':'Stolen! ')+tname(who)+' +'+pts,o.auto);
   const lv=main1?adapt(o.pl,true):null;if(main1)statP(o.pl,true);else statSteal(who);
   $('#qmsg').innerHTML=`${teamTag(who)} +${pts} points.${levelMsg(lv)}`;end({correct:true,by:who,stolen:!main1,lv})}
  else{btns[i].classList.add('wrong');btns[i].disabled=true;SFX.wrong();
   if(phase==='main'){const lv=adapt(o.pl,false);statP(o.pl,false);if(o.lose)award(o.ti,-o.lose);pflash(o.ti,-(o.lose||0),null,false,o.auto);
    const lost=o.lose?`${teamTag(o.ti)} loses ${o.lose}. `:'';
    if(o.steal&&n>1){sq=shuffle(S.teams.map((_,k)=>k).filter(k=>k!==o.ti));phase='steal';verdict(false,'🎲 '+tname(sq[0])+' can steal!');stealTo(lost+levelMsg(lv))}
    else{verdict(false,'It was '+o.q.a,o.auto);$('#qmsg').innerHTML=`${lost}The answer was <b>${esc(o.q.a)}</b>.${levelMsg(lv)}`;end({correct:false,lv})}}
   else{pflash(who,0,null,false);missed(`${teamTag(who)} missed too. `)}}};
 // A steal missed or passed: on to the next team, or show the answer
 const missed=pre=>{if(sq.length&&btns.filter(b=>!b.disabled).length>1){verdict(false,'🎲 '+tname(sq[0])+' can steal!');stealTo(pre)}
  else{verdict(false,'It was '+o.q.a);$('#qmsg').innerHTML=`${pre}No steal! The answer was <b>${esc(o.q.a)}</b>`;end({correct:false})}};
 // Hand the question to the next team in the steal queue
 const stealTo=pre=>{clearChoice();who=sq.shift();
  $('#qmsg').innerHTML=`${pre}${teamTag(who)} can steal it for ${o.stealPts} points!${sq.length?` <small>(then ${sq.map(teamTag).join(', ')})</small>`:''}`;
  sendOpts('STEAL! '+S.teams[who].name+' for '+o.stealPts);setChoice(who,o.q.opts,i=>choose(i),btns.map((b,k)=>b.disabled?k:-1).filter(k=>k>=0),o.q.q,{hint:'STEAL for '+o.stealPts+' points! Tap your answer',pass:'🤷 No idea, pass it on'})};
 btns.forEach((b,i)=>b.onclick=()=>choose(i));
 setChoice(o.ti,o.q.opts,i=>choose(i),[],o.q.q);
 keyH=e=>{const k=e.key.toLowerCase();let i='1234'.indexOf(k);if(i<0)i='abcd'.indexOf(k);if(i>=0&&k.length===1)choose(i)};
 sendOpts(pname+S.teams[o.ti].name+' · +'+o.win+(o.lose?' / −'+o.lose:''))}

// ---------- open question (host reveals + judges) ----------
function askOpen(o){const main=$('#main'),n=S.teams.length,sp=Math.max(5,Math.round(o.points/2));focus(o.ti,'Your question: answer out loud',o.q);
 main.innerHTML=`${o.top}<div class="qcard"><div class="stakes">Worth <b>+${o.points}</b>${n>1?` · a miss can be stolen for ${sp}`:''}</div><div class="qtext">${esc(o.q)}</div><div class="panel" id="op"></div></div>`;
 const sq=shuffle(S.teams.map((_,k)=>k).filter(k=>k!==o.ti));let who=o.ti,main1=true;const tn=k=>S.teams[k].emoji+' '+S.teams[k].name;
 const reveal=(msg)=>{SFX.door();$('#op').innerHTML=`<div class="answer">${esc(o.a)}</div><div>${msg}</div><div class="row"><button class="big green" id="cont">Continue ➜</button></div>`;
  pub({msg:'Answer: '+o.a});$('#cont').onclick=o.after;keyH=enterKey(o.after);
  remote({title:o.q,sub:'Answer showing on the TV',buttons:[{id:'cont',label:'Continue ➜',kind:'go',fn:o.after}]})};
 const ask=()=>{const pts=main1?o.points:sp;
  $('#op').innerHTML=main1?`<div>${teamTag(who)}, answer out loud!</div>`:`<div>${teamTag(who)} can steal it for ${pts} points!${sq.length?` <small>(then ${sq.map(teamTag).join(', ')})</small>`:''}</div>`;
  if(!main1)focus(who,'Steal!',o.q);
  const yes=()=>{award(who,pts);SFX.right();pflash(who,pts,null,true);if(!main1)statSteal(who);verdict(true,(main1?'':'Stolen! ')+tn(who)+' +'+pts);reveal(`${teamTag(who)} +${pts}`)};
  const no=()=>{SFX.wrong();pflash(who,0,null,false);if(sq.length){main1=false;who=sq.shift();verdict(false,'🎲 '+tn(who)+' can steal!');ask()}else{verdict(false,'It was '+o.a);reveal(n>1?'Nobody got it!':'Not this time!')}};
  keyH=e=>{if(e.key==='y')yes();if(e.key==='n')no()};
  remote({title:o.q,sub:(main1?'':'STEAL! ')+S.teams[who].name+' answering. Were they right?',secret:'Answer: '+o.a,buttons:[{id:'y'+who,label:'✔ Right (+'+pts+')',kind:'go',fn:yes},{id:'n'+who,label:sq.length?'✘ Wrong, pass to '+S.teams[sq[0]].name:'✘ Wrong, show the answer',kind:'bad',fn:no}]})};
 ask()}

// ---------- hub ----------
const ROUNDS=[
 {id:'intro',emo:'🎵',name:'Name That Intro',buzz:true,desc:'The first seconds of a song. Buzz to name the title and artist, with a bonus for the year.',go:()=>startIntro()},
 {id:'bell',emo:'🔔',name:'Ring the Bell',buzz:true,desc:'General knowledge on the phone buzzers. Fastest finger answers.',go:()=>startBell()},
 {id:'doors',emo:'🚪',name:'Advent Doors',desc:'Pick a door: questions, presents, Grinches and swaps. Wrong answers can be stolen!',go:()=>startDoors()},
 {id:'frosty',emo:'❄️',name:'Frosty Reveal',buzz:true,desc:'An emoji clue slowly defrosts. Buzz in early for more points.',go:()=>startFrosty()},
 {id:'code',emo:'🔐',name:'Code Breaker',desc:'Read the nonsense out loud and crack the real phrase. 60 seconds per team!',go:()=>startCode()},
 {id:'riddle',emo:'🧩',name:'Riddle Me This',buzz:true,desc:'Three clues, one at a time. Buzz on the first clue for 30 points, the last for 10.',go:()=>startRiddle()},
 {id:'family',emo:'👨‍👩‍👧',name:'Family Secrets',desc:'Your own questions about the family. Add them in team setup.',go:()=>startFamily()},
 {id:'cracker',emo:'🧨',name:'Cracker Pass',desc:'Pass the cracker round your team, answering fast, before it goes BANG.',go:()=>startCracker()},
 {id:'lightning',emo:'⚡',name:'Lightning Buzz',buzz:true,desc:'90 seconds of rapid-fire buzzer questions.',go:()=>startLightning()},
 {id:'sketch',emo:'🎨',name:'Sketch It',desc:'Everyone draws the same mystery thing on their phone, then votes for the best.',go:()=>startSketch()},
 {id:'final',emo:'🎅',name:"Santa's Wager",desc:'The final! Bet your points on one last question.',go:()=>startFinal()}];
let RSNAP=null;
// Coming back to the rounds after a round shows that round's results first
function toHub(){if(RSNAP){const r=RSNAP;RSNAP=null;const gain=S.teams.map((t,i)=>t.score-(r.sc[t.id]||0));if(gain.some(g=>g))return roundSummary(r,gain)}hubScreen()}
function nextRound(){return ROUNDS.find(r=>!S.played[r.id]&&r.id!=='final')||(!S.played.final?ROUNDS.find(r=>r.id==='final'):null)}
function leadLine(){const r=S.teams.map((t,i)=>({t,i})).sort((a,b)=>b.t.score-a.t.score);if(r.length<2)return '';
 const d=r[0].t.score-r[1].t.score;return d===0?'🤝 Neck and neck at the top!':`👑 ${teamTag(r[0].i)} lead by <b>${d}</b>`}
function roundSummary(r,gain){newScreen();renderTrack(true);const max=Math.max(1,...gain.map(Math.abs));
 const bi=gain.indexOf(Math.max(...gain)),st=stats();if(gain[bi]>0&&(!st.best||gain[bi]>st.best.pts)){st.best={tid:S.teams[bi].id,pts:gain[bi],round:r.name};save()}
 const rows=S.teams.map((t,i)=>({t,i,g:gain[i]})).sort((a,b)=>b.g-a.g);const nx=nextRound();
 $('#main').innerHTML=`${head(r.emo+' '+r.name)}<div class="info"><h2 class="htitle">Round results</h2><div class="rsum">${rows.map((x,k)=>`<div class="rsrow" style="--c:${col(x.i)}"><span class="rsname">${k===0&&x.g>0?'🌟 ':''}${x.t.emoji} ${esc(x.t.name)}</span><div class="rsbar"><i data-w="${Math.max(0,x.g)/max*100}"></i></div><b class="rsg ${x.g<0?'neg':''}" data-v="${x.g}">0</b><span class="rstot">total ${x.t.score}</span></div>`).join('')}</div>
 <div class="infotext">${leadLine()}</div>${nx?`<div class="sub">Up next: <b>${nx.emo} ${nx.name}</b></div>`:''}
 <div class="row center"><button class="ghost" id="hub">☰ Rounds</button>${nx?`<button class="big green" id="nx">▶ ${esc(nx.name)}</button>`:''}</div></div>`;
 SFX.fanfare();
 requestAnimationFrame(()=>{document.querySelectorAll('.rsbar i').forEach(b=>b.style.width=b.dataset.w+'%');
  document.querySelectorAll('.rsg').forEach(el=>{const v=+el.dataset.v,t0=performance.now();const f=()=>{const k=Math.min(1,(performance.now()-t0)/1200),n=Math.round(v*k);el.textContent=(n>0?'+':'')+n;if(k<1&&el.isConnected)requestAnimationFrame(f)};f()})});
 const goNext=()=>roundIntro(nx);$('#hub').onclick=hubScreen;if(nx){$('#nx').onclick=goNext;keyH=enterKey(goNext)}else keyH=enterKey(hubScreen);
 const lead=S.teams.map((t,i)=>({t,i})).sort((a,b)=>b.t.score-a.t.score)[0];
 pub({phase:'wait',round:'',who:null,msg:'Round over! '+r.name+' results are on the TV'});
 remote({title:'Round results: '+r.name,sub:rows.map(x=>x.t.name+' '+(x.g>0?'+':'')+x.g).join(' · '),buttons:[...(nx?[{id:'nx',label:'▶ Next: '+nx.name,kind:'go',fn:goNext}]:[]),{id:'hub',label:'☰ Rounds',kind:'',fn:hubScreen}]})}
function hubScreen(){newScreen();renderTrack(true);Music.stop();if(BZ)BZ.open=false;pub({phase:'wait',round:'',who:null,msg:'Next round coming up…'});const {ti,p}=currentTurn();
 $('#main').innerHTML=`<h1 class="title">The Advent Calendar Showdown</h1><div class="sub">Choose the next round</div>
 <div class="center">${spotlight(ti,p,'next up')}</div>
 <div class="rounds">${ROUNDS.map((r,k)=>`<button class="rcard ${nextRound()===r?'next':''}" data-k="${k}">${nextRound()===r?'<span class="nxt">UP NEXT</span>':''}${S.played[r.id]?'<span class="done">✔ played</span>':''}${r.buzz?'<span class="bz">📱 buzzers</span>':''}<div class="re">${r.emo}</div><b>${k+1}. ${r.name}</b><span>${r.desc}</span></button>`).join('')}</div>
 <div class="foot"><button class="ghost" onclick="howTo(0)">📖 How to play</button><button class="ghost" onclick="renderSetup()">📱 Join codes, teams &amp; players</button><button class="ghost" onclick="renderMusic()">🎵 Music</button><button class="ghost" onclick="askReset()">🔄 New game</button></div><div id="rs" class="center" style="margin-top:.6em"></div>`;
 document.querySelectorAll('.rcard').forEach(b=>b.onclick=()=>roundIntro(ROUNDS[+b.dataset.k]));
 if(NH()){const left=ROUNDS.filter(r=>!S.played[r.id]),nx=nextRound();
  if(nx){$('#rs').innerHTML=`<button class="big green" id="hubgo">▶ ${esc(nx.name)}</button><div class="sub">or ${teamTag(ti)} picks a round on their phones</div>`;$('#hubgo').onclick=()=>roundIntro(nx);
   setChoice(ti,left.map(r=>r.emo+' '+r.name),k=>roundIntro(left[k]),[],'Pick the next round!',{kind:'list',hint:p.name+', your team chooses'})}}
 document.querySelector('.spot').style.margin='.2em auto 0';
 remote({title:'Choose the next round',sub:'Next up: '+p.name+' ('+S.teams[ti].name+')',buttons:[{id:'howto',label:'📖 Show how to play on the TV',kind:'',fn:()=>howTo(0)},...ROUNDS.map((r,k)=>({id:'r:'+r.id,label:(k+1)+'. '+r.emo+' '+r.name+(S.played[r.id]?' ✔':''),kind:'round',fn:()=>roundIntro(r)})),{id:'setup',label:'✏️ Teams & phones (on TV)',kind:'',fn:renderSetup},{id:'reset',label:'🔄 New game…',kind:'',fn:()=>{askReset();remote({title:'Start a new game?',sub:'All scores go back to zero.',buttons:[{id:'yes',label:'Yes, reset scores',kind:'bad',fn:resetGame},{id:'no',label:'Cancel',kind:'',fn:toHub}]})}}]})}
// ---------- How to play (slides) and round rules ----------
const HOWTO=[
 {e:'🎄',t:'Welcome to the Showdown!',b:['Teams race their sleighs to Santa\'s house. Every point moves you closer.','The team with the most points after the final round wins.','The host runs the game and has the answers on their phone, so no peeking!']},
 {e:'📱',t:'Your phone is your buzzer',b:['Scan <b>your own team\'s</b> QR code and tap your name.','Keep the page open, with your phone unlocked.','When there are A–D options on the TV, the answering team can tap their answer on the phone.']},
 {e:'🔔',t:'How to buzz',b:['Buzzers switch on with a chime. Buzz too early and you\'re frozen for a second.','The fastest finger answers out loud. Your team gets one go per question.','Players aged 12 and under get a head start.']},
 {e:'⭐',t:'Points and levels',b:['Questions are matched to your age.','Two right in a row and you move up a level: harder questions, more points.','Wrong answers can cost points, but never for players aged 8 and under.']},
 {e:'🎅',t:'The final: Santa\'s Wager',b:['You see the category first, then secretly bet your points on your phone.','Type your team\'s answer on your phone. Right wins the bet, wrong loses it.','Teams on fewer than 50 points can still bet 50, so nobody is out of it.']},
 {e:'🤫',t:'House rules',b:['No searching for answers. Get caught and your team misses the next question.','Once you start answering, that\'s your answer.','The host\'s decision is final… mostly!']}];
let HT=0;
function howTo(k){HT=Math.max(0,Math.min(HOWTO.length-1,k||0));newScreen();renderTrack(false);const h=HOWTO[HT],last=HT===HOWTO.length-1;
 pub({phase:'wait',round:'How to play',msg:h.t});
 $('#main').innerHTML=`${head('📖 How to play')}<div class="howto"><div class="bigemo">${h.e}</div><h2 class="htitle">${h.t}</h2><ul class="hlist">${h.b.map(x=>`<li>${x}</li>`).join('')}</ul>
 <div class="dots">${HOWTO.map((_,i)=>`<i class="${i===HT?'on':''}"></i>`).join('')}</div>
 <div class="row center"><button class="ghost" id="hb" ${HT?'':'disabled'}>◀ Back</button> <button class="big green" id="hn">${last?'Let\'s play! ➜':'Next ➜'}</button></div></div>`;
 const next=()=>last?toHub():howTo(HT+1),back=()=>howTo(HT-1);
 $('#hn').onclick=next;$('#hb').onclick=back;keyH=e=>{if(e.key==='ArrowRight'||e.key===' '||e.key==='Enter'){e.preventDefault();next()}if(e.key==='ArrowLeft')back()};
 remote({title:'📖 How to play · '+(HT+1)+' of '+HOWTO.length,sub:h.t,buttons:[{id:'hn'+HT,label:last?'Let\'s play! ➜':'Next ➜',kind:'go',fn:next},...(HT?[{id:'hb'+HT,label:'◀ Back',kind:'',fn:back}]:[]),{id:'hx',label:'Skip to the rounds',kind:'',fn:toHub}]})}
const ROUND_RULES={
 sketch:['A drawing challenge appears on the TV, like <b>Draw a dog with a bone</b>. Everyone draws it on their phone before the <b>60 seconds</b> run out.','Then all the drawings appear on the TV with no names. Vote for your favourite on your phone. You can\'t vote for your own team!','Every vote is <b>+5</b> for the artist\'s team, and the drawing with the most votes wins <b>+20</b> for Best in show.'],
 intro:['The start of a song plays: 3 seconds, then 6, then 10.','Buzz when you know it: name the <b>title</b> (+10) and <b>artist</b> (+10), and your team can guess the <b>year</b> for a bonus.','Anything you miss, the other teams can steal in turn for 5 each.'],
 bell:['The question appears with no options. Buzz and answer for <b>+20</b>.','Nobody buzzing? After 8 seconds four options appear, worth +10, and you can tap your answer on your phone.','Wrong answer: your team is frozen out of that question.'],
 doors:['Take turns picking a door from 1 to 24.','Behind each one: a question for your level, a present, a Grinch or a score swap!','Get it wrong and the other teams can steal in turn. You can tap your answer on your phone.'],
 frosty:['An emoji clue for a Christmas film or song slowly unfreezes.','Buzz early for up to 30 points. It drops to 5 as it clears.','Wrong guess: your team is frozen out of that clue.'],
 code:['Each team gets 60 seconds.','One player reads the nonsense out loud, fast. The rest of the team shouts what it really says.','+10 for every one you crack. Other teams: no helping!'],
 riddle:['"What am I?" Three clues, from hardest to easiest.','Buzz on clue 1 for 30 points, clue 2 for 20, clue 3 for 10.','Wrong guess: your team is frozen out of that riddle.'],
 family:['Questions about your own family!','Take turns. Each right answer is +10, and the other teams can steal a miss in turn.'],
 cracker:['Pass the cracker round your team, answering quick questions in turn on your phone.','It goes BANG at a random moment. Whoever is holding it costs the team 10 points!'],
 lightning:['90 seconds of rapid-fire questions, buzzers on the whole time.','Right +10, wrong −5 and a 3-second freeze.'],
 final:['First you see the category, then secretly bet on your phone.','Then the question. Type your team\'s answer on your phone.','Right wins your bet, wrong loses it. Then we crown the winner!']};
const TURN_ROUNDS=['doors','family','code','cracker'];
// Roll for who goes first: the names flick past on the TV, then land on a random team
function diceRoll(el,first,done){const n=S.teams.length;let k=0,steps=12+Math.floor(Math.random()*n);const tok=SCR;
 const tick=()=>{if(tok!==SCR||!el.isConnected)return;const i=steps<=0?first:(k++)%n;el.innerHTML=`🎲 ${teamTag(i)}${steps<=0?' goes first!':''}`;
  if(steps-->0){tone(500+Math.random()*400,0,.04,'square',.04);setTimeout(tick,70+ (12-Math.min(12,steps))*12)}else{el.classList.add('landed');SFX.door&&SFX.door();done&&done()}};tick()}
function roundIntro(r){newScreen();renderTrack(true);const rules=ROUND_RULES[r.id]||[];const turns=TURN_ROUNDS.includes(r.id)&&S.teams.length>1;
 const first=Math.floor(Math.random()*S.teams.length);
 pub({phase:'wait',round:r.name,who:null,msg:'Next round: '+r.name});
 $('#main').innerHTML=`${head(r.emo+' '+r.name)}<div class="howto"><div class="bigemo">${r.emo}</div><h2 class="htitle">How this round works</h2><ul class="hlist">${rules.map(x=>`<li>${x}</li>`).join('')}</ul>${turns?'<div class="dice" id="dice"></div>':''}
 <div class="row center"><button class="ghost" onclick="toHub()">◀ Rounds</button> <button class="big green" id="rgo">▶ Start the round</button></div></div>`;
 const go=()=>{keyH=null;if(turns){S.turnTeam=first;save();renderTrack()}RSNAP=r.id==='final'?null:{name:r.name,emo:r.emo,sc:Object.fromEntries(S.teams.map(t=>[t.id,t.score]))};r.go()};$('#rgo').onclick=go;keyH=enterKey(go);
 if(turns)diceRoll($('#dice'),first,()=>{S.turnTeam=first;renderTrack()});
 remote({title:r.emo+' '+r.name,sub:'The rules are on the TV',buttons:[{id:'rgo',label:'▶ Start the round',kind:'go',fn:go},{id:'rback',label:'◀ Rounds',kind:'',fn:toHub}]})}
function askReset(){$('#rs').innerHTML=`Reset all scores and start again? <button class="ghost" onclick="resetGame()">Yes, reset</button> <button class="ghost" onclick="toHub()">Cancel</button>`}
function resetGame(){LEDGER=[];FI=null;IN=null;RSNAP=null;LEADER=null;S.stats=null;S.teams.forEach(t=>{t.score=0;t.pIdx=0;t.players.forEach(p=>{p.lvl=startLevel(p.age);p.streak=0})});S.turnTeam=0;S.played={};S.doors=null;save();renderTrack();toHub();splash('New game!','#7fffb2');pub({msg:'New game! Scores reset to 0',awards:null});pushPub(true);pushRemote()}

// ---------- setup ----------
function renderSetup(){newScreen();renderTrack(false);pub({phase:'lobby',round:'',who:null,msg:'Waiting for the game to start…'});
 $('#main').innerHTML=`<h1 class="title">The Advent Calendar Showdown</h1><div class="sub">Name your teams and players and give everyone their age: it sets how hard their questions are. Then everyone joins on their phone.</div>
 ${lobbyHTML()}
 <div class="teams">${S.teams.map((t,i)=>`<div class="tcard" style="--c:${col(i)}"><div class="thead"><button class="emo" onclick="cycleEmo(${i})" title="Change emoji">${t.emoji}</button><input value="${esc(t.name)}" placeholder="Team name" oninput="S.teams[${i}].name=this.value;save()" onchange="pushPub()">${S.teams.length>2?`<button class="x" onclick="delTeam(${i})" title="Remove team">✕</button>`:''}</div>
 ${t.players.map((p,j)=>`<div class="prow"><input value="${esc(p.name)}" placeholder="Player name" oninput="S.teams[${i}].players[${j}].name=this.value;save()" onchange="pushPub();refreshLobby()"><input class="agein" type="number" min="1" max="110" inputmode="numeric" placeholder="Age" value="${esc(p.age)}" title="Age" onchange="setAge(${i},${j},this.value,this)"><span class="lvhint">${LV[p.lvl].name}</span><button class="x" onclick="delPlayer(${i},${j})" title="Remove player">✕</button></div>`).join('')}
 <button class="ghost sm" onclick="addPlayer(${i})">+ Add player</button></div>`).join('')}</div>
 <div class="center">${S.teams.length<4?'<button class="ghost" onclick="addTeam()">+ Add team</button>':''}</div>
 <details class="fam" ${S.family?'open':''}><summary>👨‍👩‍👧 Family Secrets questions (optional)</summary>
 <p>One question per line, then a <b>|</b> and the answer. For multiple choice, add wrong answers after more <b>|</b> marks.</p>
 <textarea id="famText" placeholder="Who fell asleep during last year's Christmas film? | Grandad&#10;Who has the loudest sneeze? | Uncle Dave | Mum | Auntie Sue | Grandma" oninput="S.family=this.value;save()">${esc(S.family)}</textarea></details>
 <div class="err" id="err"></div><div class="center"><button class="ghost" onclick="renderMusic()">🎵 Music for Name That Intro</button> <button class="big" onclick="startGame()">🎄 Start the game</button><button class="big ghost" onclick="startGame();setTimeout(()=>roundIntro(ROUNDS.find(r=>r.id==='sketch')),60)">🎨 Just play Sketch It</button></div>
 <label class="nhtoggle"><input type="checkbox" ${S.sk18?'checked':''} onchange="S.sk18=this.checked;save();renderSetup()"> <b>🔞 Cheeky Sketch It drawings</b><span>${S.sk18&&!allAdults()?'⚠️ Switched off for now: everyone needs to be 18 or over. Check the ages above.':'Adults only: rude (but not too rude) things to draw. Only used when every player is 18 or over.'}</span></label>
 <label class="nhtoggle"><input type="checkbox" ${S.nohost?'checked':''} onchange="S.nohost=this.checked;save();renderTrack()"> <b>🤖 No host mode</b><span>Nobody needs to run the game: every answer is multiple choice on the phones and the game moves itself along.</span></label>`;
 setupRemote()}
function setupRemote(){remote({title:'Setting up',sub:'Show one team\'s QR code at a time on the TV, then start.',buttons:[...S.teams.map((t,i)=>({id:'qr'+i+'_'+QRSHOW,label:(QRSHOW===i?'✅ ':'📱 ')+'Show '+t.name+'\'s code',kind:'',color:col(i),fn:()=>showTeamQR(i)})),{id:'qrh'+QRSHOW,label:'Hide codes',kind:'',fn:()=>showTeamQR(null)},{id:'start',label:'🎄 Start the game',kind:'go',fn:startGame}]})}
function setAge(i,j,v,el){const p=S.teams[i].players[j];v=Math.max(1,Math.min(110,parseInt(v,10)||0));if(!v)return;p.age=v;p.lvl=startLevel(v);p.streak=0;save();pushPub();if(el&&el.nextElementSibling)el.nextElementSibling.textContent=LV[p.lvl].name}
function cycleEmo(i){const t=S.teams[i];t.emoji=EMOJIS[(EMOJIS.indexOf(t.emoji)+1)%EMOJIS.length];save();renderSetup()}
function addTeam(){const i=S.teams.length;S.teams.push({id:pid(),name:['Team Reindeer','Team Elves','Team Snowmen','Team Penguins'][i]||'Team '+(i+1),emoji:EMOJIS[i+2],score:0,pIdx:0,players:[newPlayer('',30)]});save();renderSetup()}
function delTeam(i){S.teams.splice(i,1);S.turnTeam=0;save();renderSetup()}
function addPlayer(i){S.teams[i].players.push(newPlayer('',30));save();renderSetup();const ins=document.querySelectorAll('.tcard')[i].querySelectorAll('.prow input:not(.agein)');ins[ins.length-1].focus()}
function delPlayer(i,j){S.teams[i].players.splice(j,1);save();renderSetup()}
function startGame(){S.teams.forEach(t=>{t.players=t.players.filter(p=>p.name.trim());t.name=t.name.trim()||'Team';if(typeof t.score!=='number')t.score=0;if(typeof t.pIdx!=='number')t.pIdx=0});
 const noAge=S.teams.flatMap(t=>t.players).find(p=>!(+p.age>0));if(noAge){renderSetup();$('#err').textContent=`Please give ${noAge.name} an age.`;return}
 const bad=S.teams.find(t=>!t.players.length);if(bad){renderSetup();$('#err').textContent=`${bad.name} needs at least one named player.`;return}
 S.turnTeam=Math.floor(Math.random()*S.teams.length);S.started=true;save();ac();SFX.jingle();startChoice();setTimeout(()=>band('🎲 '+S.teams[S.turnTeam].emoji+' '+S.teams[S.turnTeam].name+' starts!','','#7c3aed',2500),600)}
function startChoice(){if(NH())return toHub();newScreen();renderTrack(true);pub({phase:'wait',round:'',who:null,msg:'The game is about to start!'});
 $('#main').innerHTML=`<div class="info"><div class="bigemo">🎄</div><h1 class="title">Let's play!</h1><p class="sub">Want a quick run-through of how the game works first?</p><div class="row center"><button class="big green" onclick="howTo(0)">📖 Show how to play</button> <button class="ghost" onclick="toHub()">Skip to the rounds ➜</button></div></div>`;
 remote({title:"Let's play!",sub:'Show the instructions on the TV first?',buttons:[{id:'ht',label:'📖 Show how to play',kind:'go',fn:()=>howTo(0)},{id:'skip',label:'Skip to the rounds ➜',kind:'',fn:toHub}]})}

// ---------- music setup (Name That Intro) ----------
async function refreshMusicTable(){const box=$('#mlist');if(!box)return;const songs=await Music.list();const used=songs.filter(s=>s.use).length;
 box.innerHTML=`<p class="center"><b>${used}</b> of ${songs.length} songs ticked for the round (it uses up to 10, shuffled).</p>
 <table class="mtable"><thead><tr><th>Use</th><th></th><th>Title</th><th>Artist</th><th>Year</th><th title="Seconds to skip at the start">Start (s)</th><th></th><th></th></tr></thead><tbody>
 ${songs.map(s=>`<tr data-id="${s.id}"><td><input type="checkbox" data-f="use" ${s.use?'checked':''}></td><td title="${s.deezerId?'Deezer preview':'Your file'}">${s.deezerId?'🎧':'💾'}</td><td><input data-f="title" value="${esc(s.title)}"></td><td><input data-f="artist" value="${esc(s.artist)}"></td><td><input data-f="year" type="number" class="yr ${s.year?'':'missing'}" value="${s.year||''}"></td><td><input data-f="start" type="number" min="0" step="0.5" class="st" value="${s.start||0}"></td><td><button class="ghost sm" data-play>▶ 3s</button></td><td><button class="x" data-del title="Remove">✕</button></td></tr>`).join('')}
 </tbody></table>${songs.length?'':'<p class="center">No songs yet.</p>'}`;
 document.querySelectorAll('.mtable tr[data-id]').forEach(tr=>{const id=tr.dataset.id;
  tr.querySelectorAll('[data-f]').forEach(inp=>inp.onchange=()=>{const f=inp.dataset.f;let v=inp.type==='checkbox'?inp.checked:inp.value;if(f==='year')v=parseInt(v,10)||null;if(f==='start')v=Math.max(0,parseFloat(v)||0);Music.update(id,{[f]:v});if(f==='year')inp.classList.toggle('missing',!v)});
  tr.querySelector('[data-play]').onclick=async()=>{ac();const s=(await Music.list()).find(x=>x.id===id);if(s)Music.play(s,s.start||0,3).catch(()=>{})};
  tr.querySelector('[data-del]').onclick=async()=>{await Music.remove(id);refreshMusicTable()}});
}
async function renderMusic(){newScreen();renderTrack(false);
 $('#main').innerHTML=`${head('🎵 Music for Name That Intro')}
 <div class="sub">Find songs on Deezer, or add your own MP3 or M4A files, or both. Check the years: songs from compilations often carry the compilation's year.</div>
 <div class="dz"><h3>🎧 Find songs on Deezer</h3><form id="dzf" class="dzrow"><input id="dzq" placeholder="Song and artist, e.g. Last Christmas Wham" autocomplete="off"><button class="big green" type="submit">Search</button></form><div id="dzres"></div>
 <p class="attrib">Song previews from Deezer. Each is a 30-second clip chosen by Deezer, often from the middle of the song rather than the very start. Deezer search works on the live site, not in ?dev=1 mode.</p></div>
 <div class="plbar">Your list is saved in this browser and stays between games. To move it to another laptop or address: <button class="ghost sm" id="plsave">⬇️ Save playlist to a file</button> <label class="ghost sm"><input type="file" id="plload" accept=".json,application/json" hidden>⬆️ Load a playlist file</label> <span id="plmsg"></span></div>
 <div class="drop" id="drop">💾 Your own files: drop them here, or <label class="ghost sm"><input type="file" id="mf" multiple accept="audio/*,.mp3,.m4a" hidden>choose files</label> <label class="ghost sm"><input type="file" id="md" webkitdirectory multiple hidden>choose a folder</label> (they play the real intro and stay on this computer)<div id="mstatus"></div></div>
 <div id="mlist"></div>
 <div class="center" style="margin-top:1em"><button class="big green" onclick="toHub()">Done</button></div>`;
 const addFiles=async fl=>{$('#mstatus').textContent='Reading tags…';const n=await Music.add(fl);$('#mstatus').textContent=n+' songs added';refreshMusicTable()};
 $('#mf').onchange=e=>addFiles(e.target.files);$('#md').onchange=e=>addFiles(e.target.files);
 const dr=$('#drop');dr.ondragover=e=>{e.preventDefault();dr.classList.add('over')};dr.ondragleave=()=>dr.classList.remove('over');dr.ondrop=e=>{e.preventDefault();dr.classList.remove('over');addFiles(e.dataTransfer.files)};
 const have=new Set((await Music.list()).filter(s=>s.deezerId).map(s=>s.deezerId));
 $('#plsave').onclick=async()=>{const blob=new Blob([await Music.exportJSON()],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='showdown-playlist.json';document.body.appendChild(a);a.click();a.remove();$('#plmsg').textContent='Saved (Deezer songs and your edits; your own files need adding again on another laptop).'};
 $('#plload').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const n=await Music.importJSON(await f.text());$('#plmsg').textContent=n+' songs loaded';refreshMusicTable()}catch(err){$('#plmsg').textContent='That file isn\'t a Showdown playlist.'}};
 $('#dzf').onsubmit=async e=>{e.preventDefault();const q=$('#dzq').value.trim();if(q.length<2)return;const box=$('#dzres');box.innerHTML='Searching…';
  let res;try{res=await Music.searchDeezer(q)}catch(err){box.innerHTML='<p class="bad">Deezer search isn\'t available here. It needs the live site (the /api function).</p>';return}
  if(!res.length){box.innerHTML='<p>No matches. Try the song and artist together.</p>';return}
  box.innerHTML=`<div class="dzlist">${res.map((r,k)=>`<div class="dzitem"><button class="ghost sm" data-k="${k}" data-pv>▶</button><div class="dzt"><b>${esc(r.title)}</b><br><small>${esc(r.artist)}${r.album?' · '+esc(r.album):''}</small></div><button class="ghost sm" data-k="${k}" data-add ${have.has(r.id)?'disabled':''}>${have.has(r.id)?'✓ Added':'+ Add'}</button></div>`).join('')}</div>`;
  box.querySelectorAll('[data-pv]').forEach(b=>b.onclick=()=>{ac();Music.playUrl(res[+b.dataset.k].preview,0,5).catch(()=>{})});
  box.querySelectorAll('[data-add]').forEach(b=>b.onclick=async()=>{b.disabled=true;b.textContent='Adding…';const ok=await Music.addDeezer(res[+b.dataset.k]);have.add(res[+b.dataset.k].id);b.textContent=ok?'✓ Added':'Already added';
   refreshMusicTable()})};
 refreshMusicTable();
 remote({title:'Music setup',sub:'Add music on the TV laptop.',buttons:[{id:'done',label:'Done',kind:'go',fn:toHub}]})}

// ---------- round: Advent Doors ----------
const DOOR_ICON={q:'❓',double:'✨',bonus:'🎁',grinch:'😈',swap:'🔄'};
function startDoors(){if(!S.doors||S.doors.every(d=>d.open)){const types=shuffle([...Array(16).fill('q'),'double','double','double','bonus','bonus','grinch','grinch','swap']);
 S.doors=shuffle([...Array(24)].map((_,i)=>i+1)).map((n,i)=>({n,type:types[i],open:false}));save()}renderDoors()}
function renderDoors(){newScreen();const {ti,p}=currentTurn();focus(ti,p.name+', pick a door!','Choose a door number from 1 to 24 on the TV');const left=S.doors.filter(d=>!d.open).length;
 if(!left){S.played.doors=true;save();return info(head('Advent Doors'),'🎄','All 24 doors are open!',toHub,'Advent Doors')}
 $('#main').innerHTML=`${head('Advent Doors')}${spotlight(ti,p,'pick a door!')}<div class="doors">${S.doors.map((d,i)=>`<button class="door ${d.open?'open':''}" ${d.open?'disabled':''} onclick="openDoor(${i})">${d.open?DOOR_ICON[d.type]:d.n}</button>`).join('')}</div>
 <div class="center" style="margin-top:.8em"><button class="ghost sm" onclick="endDoors()">End this round</button></div>`;
 const doorBtns=S.doors.map((d,i)=>({d,i})).filter(x=>!x.d.open).sort((a,b)=>a.d.n-b.d.n).map(x=>({id:'d'+x.d.n,label:String(x.d.n),kind:'door',fn:()=>openDoor(x.i)}));
 remote({title:'Advent Doors',sub:p.name+' ('+S.teams[ti].name+') picks a door',buttons:[...doorBtns,{id:'end',label:'End this round',kind:'',fn:endDoors}]});
 // The team picks its door on its phones
 const shut=S.doors.map((d,i)=>({d,i})).filter(x=>!x.d.open).sort((a,b)=>a.d.n-b.d.n);
 setChoice(ti,shut.map(x=>String(x.d.n)),k=>openDoor(shut[k].i),[],'🚪 Advent Doors',{kind:'grid',hint:p.name+', pick a door!'});
 if(NH()){const tok=SCR;setTimeout(()=>{if(tok===SCR){const x=shut[Math.floor(Math.random()*shut.length)];openDoor(x.i)}},30000)}}
function endDoors(){S.played.doors=true;save();toHub()}
function openDoor(i){const d=S.doors[i];if(!d||d.open)return;d.open=true;save();ac();SFX.door();newScreen();
 const {ti,t,p}=currentTurn();const top=`${head('Advent Doors · Door '+d.n)}${spotlight(ti,p)}`,L=LV[p.lvl];
 const next=()=>{advance();renderDoors()};const rt='Door '+d.n;
 if(d.type==='q')askMC({top,q:pickQ(p.lvl),ti,pl:p,win:L.win,lose:L.lose,stealPts:Math.round(L.win/2),steal:true,after:next});
 else if(d.type==='double'){splash('Double points!');askMC({top:top+'<div class="bank center">✨ Double points door! ✨</div>',q:pickQ(p.lvl),ti,pl:p,win:L.win*2,lose:L.lose*2,stealPts:L.win,steal:true,after:next})}
 else if(d.type==='bonus'){award(ti,15);SFX.right();info(top,'🎁',`A present! ${teamTag(ti)} gets 15 free points`,next,rt,ti)}
 else if(d.type==='grinch'){award(ti,-15);SFX.grinch();splash("GRINCH'D!",'#7ddc3a',1);info(top,'😈',`The Grinch stole 15 points from ${teamTag(ti)}!`,next,rt,ti)}
 else{const others=S.teams.map((_,k)=>k).filter(k=>k!==ti);let tg=others.reduce((a,b)=>S.teams[b].score>S.teams[a].score?b:a);
  if(S.teams[tg].score<=t.score)tg=others.reduce((a,b)=>S.teams[b].score<S.teams[a].score?b:a);
  const a=t.score;t.score=S.teams[tg].score;S.teams[tg].score=a;save();renderTrack();SFX.fanfare();splash('SWAP!','#8ecae6',1);
  info(top,'🔄',`${teamTag(ti)} swaps scores with ${teamTag(tg)}!`,next,rt,ti)}}

// ---------- round: Code Breaker ----------
let CB=null;
const turnOrder=()=>{const f=S.turnTeam%S.teams.length;return [f,...shuffle(S.teams.map((_,k)=>k).filter(k=>k!==f))]};
function startCode(){CB={order:turnOrder(),k:0};codeIntro()}
function codeIntro(){newScreen();const ti=CB.order[CB.k],team=S.teams[ti];focus(ti,'Your team is up next!','Code Breaker: 60 seconds. The codes appear here too, so your reader can read from the phone.');const rd=team.players[team.pIdx%team.players.length];
 $('#main').innerHTML=`${head('Code Breaker')}<div class="info"><div class="bigemo">🔐</div><div class="infotext">${teamTag(ti)} it's your turn!</div>
 <p style="font-size:1.2em"><b>${esc(rd.name)}</b> reads each code out loud. Read it quickly and the words start to sound like something else!<br>The rest of ${esc(team.name)} shouts out the real phrase. You have <b>60 seconds</b> and the codes get harder as you go${+rd.age<=11?': <b>+10</b>, then <b>+15</b>, then <b>+20</b>':': Medium <b>+15</b>, Hard <b>+20</b>, then Fiendish <b>+25</b>. Skipping costs <b>5</b>'}.<br>Other teams: no helping!</p>
 <button class="big" id="go">🔓 Start the clock</button></div>`;
 $('#go').onclick=codeRun;keyH=enterKey(codeRun);
 remote({title:'Code Breaker',sub:S.teams[ti].name+' · '+rd.name+' reads',buttons:[{id:'go',label:'🔓 Start the clock',kind:'go',fn:codeRun}]});
 setChoice(ti,['🔓 Start the clock'],()=>codeRun(),[],'Code Breaker · '+rd.name+' reads the codes from this phone',{kind:'go',hint:'Ready when you are'})}
// Code difficulty: by how many words the real phrase has (1–2 easy, 3 medium, 4+ hard)
const codeTier=c=>{if(c[2])return c[2];const w=c[1].split(/\s+/).length;return w<=2?1:w<=3?2:3};
const CODE_PTS={1:10,2:15,3:20,4:25},CODE_NAME={1:'Easy',2:'Medium',3:'Hard',4:'Fiendish'};
// Each team's 60 seconds starts easy and gets harder: 2 easy, then 3 medium, then hard
// Grown-up readers: 1 medium, 2 hard, then fiendish. Readers aged 11 and under: 2 easy, 3 medium, then hard.
function nextCode(n,kid){const want=kid?(n<2?1:n<5?2:3):(n<1?2:n<3?3:4);let av=CODES.filter(c=>!S.usedC.includes(c[0]));if(!av.length){S.usedC=[];av=CODES}
 let pool=av.filter(c=>codeTier(c)===want);if(!pool.length)pool=av.filter(c=>codeTier(c)>=Math.min(want,3));if(!pool.length)pool=av.filter(c=>codeTier(c)>=2);if(!pool.length)pool=av;
 const c=pool[Math.floor(Math.random()*pool.length)];S.usedC.push(c[0]);save();return c}
function codeRun(){const tok=newScreen(),ti=CB.order[CB.k],team=S.teams[ti],DUR=60000,t0=performance.now();let got=0,seen=0,score=0,cur=null,done=false,lastSec=60;
 const rdr=team.players[team.pIdx%team.players.length],kid=!!(rdr&&+rdr.age<=11),SKIP=kid?0:5;
 $('#main').innerHTML=`${head('Code Breaker')}<div class="crow"><div>${teamTag(ti)} <span class="bank" id="cgot">Cracked: 0</span></div><div class="clock" id="clock">60</div></div>
 <div class="tbar"><i id="tbar"></i></div><div class="ctier" id="ctier"></div><div class="codecard" id="ccard"></div><div id="copts"></div><div class="panel"><div id="cans" class="answer" style="min-height:1.3em"></div>
 <div class="row">${NH()?'':'<button class="big green" id="cy">✔ Cracked it!</button>'}<button class="big" id="cs">⏭ Skip${SKIP?' (−'+SKIP+')':''}</button></div></div>`;
 const show=()=>{cur=nextCode(seen++,kid);const tr=codeTier(cur);$('#ctier').innerHTML=`<span class="tierb t${tr}">${CODE_NAME[tr]} · +${CODE_PTS[tr]}</span>`;focus(ti,'Read this out loud!',cur[0],true);$('#ccard').innerHTML=esc(cur[0]);$('#ccard').classList.remove('pop');void $('#ccard').offsetWidth;$('#ccard').classList.add('pop');
  if(NH()){const tr=codeTier(cur);const pool=CODES.filter(c=>c!==cur&&codeTier(c)===tr).map(c=>c[1]);const opts=shuffle([cur[1],...pick3(pool.length>=3?pool:CODES.map(c=>c[1]),cur[1])]);
   $('#copts').innerHTML=optsBox(opts,'co');setChoice(ti,opts,i=>{if(done)return;if(opts[i]===cur[1])yes();else skip()},[],cur[0],{hint:'Read it out loud, then tap the real phrase'})}
  remote({title:'🔐 '+cur[0],sub:team.name+' · cracked '+got,secret:'Answer: '+cur[1],buttons:[{id:'y'+got+'_'+cur[0].length,label:'✔ Cracked it! (+'+CODE_PTS[codeTier(cur)]+')',kind:'go',fn:yes},{id:'s'+cur[0],label:'⏭ Skip'+(SKIP?' (−'+SKIP+')':''),kind:'',fn:skip}]})};
 const flash=t=>{$('#cans').textContent=t;setTimeout(()=>{if(tok===SCR&&$('#cans')&&$('#cans').textContent===t)$('#cans').textContent=''},1400)};
 const yes=()=>{if(done)return;got++;const v=CODE_PTS[codeTier(cur)];score+=v;award(ti,v);SFX.right();verdict(true,'+'+v,true);flash('✔ '+cur[1]);$('#cgot').textContent='Cracked: '+got;show()};
 const skip=()=>{if(done)return;SFX.wrong();if(SKIP){award(ti,-SKIP);score-=SKIP}band('⏭ SKIPPED'+(SKIP?' −'+SKIP:''),'It was: '+cur[1],'#64748b',1000);flash('⏭ It was: '+cur[1]);show()};
 if($('#cy'))$('#cy').onclick=yes;$('#cs').onclick=skip;keyH=e=>{const k=e.key.toLowerCase();if(k==='y'||k==='enter')yes();if(k==='s'||k==='n')skip()};
 show();
 const loop=()=>{if(tok!==SCR||done)return;const el=performance.now()-t0,left=Math.max(0,DUR-el),sec=Math.ceil(left/1000);
  $('#tbar').style.width=(left/DUR*100)+'%';$('#clock').textContent=sec;if(sec!==lastSec){lastSec=sec;if(sec<=10)SFX.tick();$('#clock').classList.toggle('hurry',sec<=10)}
  if(left<=0)return finish();requestAnimationFrame(loop)};requestAnimationFrame(loop);
 const finish=()=>{done=true;keyH=null;SFX.bang();splash("TIME'S UP!",'#ff6b6b',1);team.pIdx++;save();CB.k++;const last=CB.k>=CB.order.length;if(last){S.played.code=true;save()}
  newScreen();$('#main').innerHTML=`${head('Code Breaker')}<div class="info"><div class="bigemo">⏰</div><div class="infotext">${teamTag(ti)} cracked ${got} code${got===1?'':'s'}: ${score>=0?'+':''}${score}</div>
  <p style="font-size:1.3em">The last one was <b>${esc(cur[0])}</b> = <b>${esc(cur[1])}</b></p><button class="big" id="cont">${last?'Back to rounds':'Next team ➜'}</button></div>`;
  const go=last?toHub:codeIntro;$('#cont').onclick=go;keyH=enterKey(go);
  remote({title:"Time's up!",sub:team.name+' cracked '+got,buttons:[{id:'cont',label:last?'Back to rounds':'Next team ➜',kind:'go',fn:go}]})}}

// ---------- round: Cracker Pass ----------
let CR=null;
function startCracker(){CR={order:turnOrder(),k:0};crackerIntro()}
function crackerHTML(cls,spd){return `<div class="cracker ${cls||''}" style="--spd:${spd||.5}s"><i class="end l"></i><i class="body"></i><i class="end r"></i></div>`}
function crackerIntro(){newScreen();const ti=CR.order[CR.k];focus(ti,'Your team is up next!','Cracker Pass: answer on this phone, quick, before it goes BANG!');
 $('#main').innerHTML=`${head('Cracker Pass')}<div class="info">${crackerHTML('idle')}<div class="infotext">${teamTag(ti)} it's your turn!</div>
 <p>Take turns answering as fast as you can. Harder questions are worth more.<br>The cracker could go off at any moment. Whoever is holding it when it goes <b>BANG</b> costs the team <b>10 points</b>.</p>
 <button class="big" id="go">🎉 Start!</button></div>`;
 $('#go').onclick=crackerRun;keyH=enterKey(crackerRun);
 remote({title:'Cracker Pass',sub:S.teams[ti].name+' get ready',buttons:[{id:'go',label:'🎉 Start!',kind:'go',fn:crackerRun}]});
 setChoice(ti,['🎉 Start!'],()=>crackerRun(),[],'Cracker Pass',{kind:'go',hint:'Ready when you are'})}
function crackerRun(){const tok=newScreen(),ti=CR.order[CR.k],team=S.teams[ti],fuse=22000+Math.random()*23000,t0=performance.now();
 let holder=team.pIdx,banked=0,done=false;
 const spd=()=>Math.max(.07,.6-.55*((performance.now()-t0)/fuse));
 const iv=setInterval(()=>{if(tok!==SCR||done){clearInterval(iv);return}const c=document.querySelector('.cracker');if(c)c.style.setProperty('--spd',spd()+'s');if(Math.random()<.35)tone(1200+Math.random()*800,0,.03,'square',.03)},450);
 const next=()=>{if(done||tok!==SCR)return;const p=team.players[holder%team.players.length],w=Math.round(LV[p.lvl].win/2);
  askMC({top:`${head('Cracker Pass')}<div class="crow">${spotlight(ti,p,'holding the cracker!')}${crackerHTML('mini',spd())}<div class="bank">This turn: +${banked}</div></div>`,q:pickQ(p.lvl),ti,pl:p,win:w,lose:0,steal:false,auto:true,
   after:r=>{if(done)return;if(r.correct)banked+=w;holder++;next()}})};
 next();
 setTimeout(()=>{if(tok!==SCR)return;done=true;clearInterval(iv);keyH=null;const p=team.players[holder%team.players.length];award(ti,-10);SFX.bang();splash('BANG!','#ff4d4d',1);
  team.pIdx=holder+1;save();CR.k++;const last=CR.k>=CR.order.length;if(last){S.played.cracker=true;save()}
  newScreen();$('#main').innerHTML=`${head('Cracker Pass')}<div class="info"><div class="bigemo">💥</div><div class="infotext">${esc(p.name)} was holding the cracker! −10</div>
  <p style="font-size:1.3em">${teamTag(ti)} answered for <b>+${banked}</b> this turn, so <b>${banked-10>=0?'+':''}${banked-10}</b> overall.</p>
  <button class="big" id="cont">${last?'Back to rounds':'Next team ➜'}</button></div>`;
  const go=last?toHub:crackerIntro;$('#cont').onclick=go;keyH=enterKey(go);
  remote({title:'BANG! 💥',sub:p.name+' was holding it',buttons:[{id:'cont',label:last?'Back to rounds':'Next team ➜',kind:'go',fn:go}]})},fuse)}

// ---------- shared bits for buzzer rounds ----------
function phaseTimer(ms,onEnd,onTick){let left=ms,last=performance.now(),run=true,done=false;const tok=SCR;
 const loop=()=>{if(done||tok!==SCR)return;const now=performance.now();if(run)left-=now-last;last=now;onTick&&onTick(Math.max(0,left));if(left<=0){done=true;onEnd();return}requestAnimationFrame(loop)};
 requestAnimationFrame(loop);return{pause(){run=false},resume(){run=true;last=performance.now()},stop(){done=true}}}
function winnerHTML(p,ti,extra){return `<div class="winner" style="--c:${col(ti)}"><span class="wemo">${S.teams[ti].emoji}</span><div><div class="wname">${esc(p.name)}</div><div>${esc(p.shared?'Shared team phone':S.teams[ti].name)}${extra?' · '+extra:''}</div></div><div class="wclock" id="wclock">5</div></div>`}
function answerClock(sec){const tok=SCR;let n=sec;const iv=setInterval(()=>{const el=$('#wclock');if(tok!==SCR||!el){clearInterval(iv);return}n--;if(n<=0){el.textContent='⏰';clearInterval(iv)}else{el.textContent=n;if(n<=3)SFX.tick()}},1000)}
const chime=()=>[1568,2093,2637].forEach((f,i)=>tone(f,i*.09,.5,'sine',.12));
// Teams that can't buzz: frozen ones, plus (for Little Elves) teams with nobody young enough
function canBuzzTeams(frozen,allowed){return S.teams.map((t,ti)=>ti).filter(ti=>!frozen.has(ti)&&S.teams[ti].players.some(p=>p.name&&allowed(p,ti)))}

// ---------- round: Name That Intro ----------
let IN=null;
async function startIntro(){const songs=(await Music.list()).filter(s=>s.use);
 if(!songs.length)return info(head('🎵 Name That Intro'),'🎵','No music yet. Add your songs in <b>🎵 Music</b> first.',renderMusic,'Name That Intro');
 IN={list:shuffle(songs).slice(0,10),k:0};introReady()}
const songLine=s=>`${s.title||'?'} — ${s.artist||'?'}${s.year?' ('+s.year+')':''}`;
function introReady(){newScreen();const s=IN.list[IN.k];pub({round:'Name That Intro',phase:'wait',who:null,msg:'Song '+(IN.k+1)+' coming up… get ready to buzz!'});
 $('#main').innerHTML=`${head('🎵 Name That Intro')}<div class="sub">Song ${IN.k+1} of ${IN.list.length}. Buzz as soon as you know it: name the <b>title</b> and <b>artist</b>, then your team can guess the <b>year</b> for a bonus.</div>
 <div class="info"><div class="bigemo">🎵</div><div class="infotext">3 seconds… then 6… then 10</div><button class="big" id="go">▶ Play the intro</button></div>`;
 $('#go').onclick=introPlay;keyH=enterKey(introPlay);
 remote({title:'Song '+(IN.k+1)+' of '+IN.list.length,sub:'The TV plays the intro',secret:songLine(s),buttons:[{id:'go',label:'▶ Play the intro',kind:'go',fn:introPlay},{id:'skip',label:'Skip this song',kind:'',fn:introNext}]})}
function introPlay(){newScreen();keyH=null;const s=IN.list[IN.k],stages=[3,6,10],n=S.teams.length;let st=0,waitT=null,done=false;const tok=SCR;
 $('#main').innerHTML=`${head('🎵 Name That Intro')}<div class="sub">Song ${IN.k+1} of ${IN.list.length}</div>
 <div class="eq" id="eq">${'<i></i>'.repeat(9)}</div><div class="infotext center" id="istage"></div><div class="panel" id="ip"></div>${s.deezerId?'<p class="attrib center">Song preview from Deezer</p>':''}`;
 const playStage=()=>{if(done||tok!==SCR)return;$('#istage').textContent=stages[st]+' seconds…';$('#eq').classList.add('on');
  Music.play(s,s.start||0,stages[st]).catch(err=>{$('#ip').innerHTML=err&&err.name==='NotAllowedError'?'🔇 The browser blocked the sound. Click anywhere on the TV screen once, then press ↺ Play it again.':'⚠️ This song wouldn\'t load. Use Skip on the host phone.'});
  setTimeout(()=>{if(tok===SCR&&!done)$('#eq').classList.remove('on')},stages[st]*1000);
  waitT=setTimeout(()=>{st++;if(st<stages.length)playStage();else{$('#istage').textContent='Last chance to buzz!';waitT=setTimeout(()=>{if(!done){done=true;disarm('reveal');introReveal(null,null,0)}},8000)}},stages[st]*1000+1800)};
 const onWin=(p,ti)=>{if(done)return;done=true;clearTimeout(waitT);Music.stop();$('#eq').classList.remove('on');(NH()?introMC:introJudge)(p,ti)};
 armBuzzers({onWin});playStage();
 remote({title:'🎵 Playing song '+(IN.k+1),sub:'Buzzers are live',secret:songLine(s),buttons:[...hostBuzzButtons(),{id:'replay',label:'↺ Play it again',kind:'',fn:()=>{clearTimeout(waitT);st=0;playStage()}},{id:'none',label:'Nobody knows – reveal',kind:'',fn:()=>{done=true;clearTimeout(waitT);Music.stop();disarm('reveal');introReveal(null,null,0)}},{id:'skip2',label:'Skip this song',kind:'',fn:()=>{done=true;clearTimeout(waitT);Music.stop();disarm('wait');introNext()}}]})}
// Answer card on the TV: each part shows its value once it's been won (or at the reveal), with ✔/✘ marks
function introCard(s,shown,m,extra){const mk=v=>v===true||v==='exact'||v==='close'?'<i class="am ok">✔</i>':v===false||v==='no'?'<i class="am no">✘</i>':'<i class="am"></i>';
 const row=(l,val,v,pts)=>`<div class="arow"><span class="al">${l}</span><b class="${val?'':'hid'}">${val?esc(val):'?'}</b>${mk(v)}<span class="ap">${pts||''}</span></div>`;
 return `<div class="acard">${row('Title',shown.t?s.title:'',m.t,m.t===true?'+10':'')}${row('Artist',shown.a?s.artist:'',m.a,m.a===true?'+10':'')}${row('Year',shown.y?(s.year||'?'):'',m.y,m.y==='exact'?'+5':m.y==='close'?'+2':'')}${extra||''}</div>`}
// Famous Christmas songs, used as wrong answers when the playlist is short
const XMAS_SONGS=[['Last Christmas','Wham!'],['Fairytale of New York','The Pogues'],['Merry Xmas Everybody','Slade'],['All I Want for Christmas Is You','Mariah Carey'],['Driving Home for Christmas','Chris Rea'],['Step into Christmas','Elton John'],['Wonderful Christmastime','Paul McCartney'],['Do They Know It\'s Christmas?','Band Aid'],['I Wish It Could Be Christmas Everyday','Wizzard'],['Santa Claus Is Comin\' to Town','Bruce Springsteen'],['Rockin\' Around the Christmas Tree','Brenda Lee'],['Jingle Bell Rock','Bobby Helms'],['Mistletoe and Wine','Cliff Richard'],['Stay Another Day','East 17'],['Merry Christmas Everyone','Shakin\' Stevens'],['It\'s Beginning to Look a Lot Like Christmas','Michael Bublé'],['Last Christmas','Taylor Swift'],['Underneath the Tree','Kelly Clarkson']];
// No host: the buzzing team picks the song (+20), then the year (+5). A miss passes round the other teams for 10.
function introMC(p,ti){const s=IN.list[IN.k],lab=(t,a)=>t+' – '+a,ans=lab(s.title,s.artist);
 const opts=shuffle([ans,...pick3([...IN.list.filter(x=>x!==s).map(x=>lab(x.title,x.artist)),...shuffle(XMAS_SONGS).map(x=>lab(x[0],x[1]))],ans)]);
 const m={t:null,a:null,y:null},order=[ti,...shuffle(S.teams.map((_,k)=>k).filter(k=>k!==ti))],dis=[],steals=[];let k=0;
 $('#istage').textContent='';$('#eq').style.display='none';
 const ask=()=>{const t=order[k];$('#ip').innerHTML=(k?`<div class="infotext">🎲 ${teamTag(t)} can steal it for 10!</div>`:winnerHTML(p,ti,'which song is it?'))+optsBox(opts,'io');dis.forEach(i=>$('#io'+i).classList.add('wrong'));answerClock(10);
  if(k)focus(t,'Steal!','Which song is it?');
  mcBuzz({ti:t,p:k?null:p,q:'Which song is this?',opts,a:ans,dis,id:'io',right:()=>{const pts=k?10:20;award(t,pts);pflash(t,pts,k?null:p.id,true);SFX.right();
    if(k){statSteal(t);steals.push({sti:t,sp:pts});verdict(true,'Stolen! '+S.teams[t].emoji+' +'+pts);m.t=false;m.a=false;m.y='no';return setTimeout(()=>introReveal(m,ti,p.age>8?-5:0,{steals}),1500)}
    statP(p,true);m.t=true;m.a=true;verdict(true,p.name+' · '+S.teams[ti].emoji+' +20');setTimeout(()=>yearQ(),1400)},
   wrong:i=>{SFX.wrong();if(i>=0)dis.push(i);
    if(!k){statP(p,false);if(p.age>8)award(ti,-5);pflash(ti,p.age>8?-5:0,p.id,false)}else pflash(t,0,null,false);
    k++;if(k<order.length&&dis.length<3){verdict(false,'🎲 '+S.teams[order[k]].emoji+' '+S.teams[order[k]].name+' can steal!');setTimeout(ask,900)}
    else{verdict(false,'It was '+s.title);m.t=false;m.a=false;m.y='no';setTimeout(()=>introReveal(m,ti,p.age>8?-5:0,{steals}),1200)}}})};
 const yearQ=()=>{const y=+s.year;if(!y){m.y='no';return introReveal(m,ti,20)}
  const ys=shuffle([y,...shuffle([-4,-3,-2,-1,1,2,3,4,5,-5]).slice(0,3).map(d=>y+d)]).map(String);
  $('#ip').innerHTML=`<div class="infotext">Bonus! ${teamTag(ti)}, what year is it from? <b>+5</b></div>`+optsBox(ys,'yo');answerClock(10);
  mcBuzz({ti,p,q:'Bonus: what year is '+s.title+' from?',opts:ys,a:String(y),id:'yo',right:()=>{award(ti,5);pflash(ti,5,p.id,true);SFX.right();verdict(true,'Year right! +5');m.y='exact';setTimeout(()=>introReveal(m,ti,25),1200)},
   wrong:()=>{SFX.wrong();verdict(false,'It was '+y);m.y='no';setTimeout(()=>introReveal(m,ti,20),1200)}})};
 ask()}
function introJudge(p,ti){const s=IN.list[IN.k];const m={t:null,a:null,y:null};
 $('#istage').textContent='';$('#eq').classList.remove('on');$('#eq').style.display='none';
 $('#ip').innerHTML=`${winnerHTML(p,ti,'title, artist… and the year?')}<div id="icard"></div>`;answerClock(8);
 const draw=()=>{$('#icard').innerHTML=introCard(s,{},m);
  const all=m.t!==null&&m.a!==null&&m.y!==null;
  remote({title:p.name+' ('+S.teams[ti].name+') buzzed',sub:'Mark each part, then Confirm to show it on the TV',secret:songLine(s),buttons:[
   {id:'t1'+m.t,label:(m.t===true?'✅ ':'')+'Title right',kind:'half',fn:()=>{m.t=true;draw()}},{id:'t0'+m.t,label:(m.t===false?'❌ ':'')+'Title wrong',kind:'half',fn:()=>{m.t=false;draw()}},
   {id:'a1'+m.a,label:(m.a===true?'✅ ':'')+'Artist right',kind:'half',fn:()=>{m.a=true;draw()}},{id:'a0'+m.a,label:(m.a===false?'❌ ':'')+'Artist wrong',kind:'half',fn:()=>{m.a=false;draw()}},
   {id:'ye'+m.y,label:(m.y==='exact'?'✅ ':'')+'Year exact (+5)',kind:'',fn:()=>{m.y='exact';draw()}},
   {id:'yc'+m.y,label:(m.y==='close'?'✅ ':'')+'Year within 2 (+2)',kind:'',fn:()=>{m.y='close';draw()}},
   {id:'yn'+m.y,label:(m.y==='no'?'❌ ':'')+'Year wrong / no guess',kind:'',fn:()=>{m.y='no';draw()}},
   ...(all?[{id:'ok',label:'Confirm ➜',kind:'go',fn:confirm}]:[])]})};
 const confirm=()=>{let pts=(m.t?10:0)+(m.a?10:0)+(m.y==='exact'?5:m.y==='close'?2:0);
  if(!pts&&p.age>8)pts=-5;if(pts)award(ti,pts);pflash(ti,pts,p.id,pts>0);statP(p,pts>0);if(pts>0)SFX.right();else SFX.wrong();
  const parts=[m.t&&'title',m.a&&'artist',m.y==='exact'&&'year',m.y==='close'&&'nearly the year'].filter(Boolean);
  verdict(pts>0,parts.length?S.teams[ti].emoji+' Got the '+parts.join(' + ')+' · '+(pts>0?'+':'')+pts:S.teams[ti].emoji+' '+S.teams[ti].name+(pts?' '+pts:''));
  const miss=[!m.t&&'title',!m.a&&'artist'].filter(Boolean);
  const q=shuffle(S.teams.map((_,i)=>i).filter(i=>i!==ti));
  if(miss.length&&q.length)introSteal(q,miss,m,ti,pts,[],{});else introReveal(m,ti,pts)};
 draw()}
function introSteal(q,miss,m,ti,pts,steals,stolen){const s=IN.list[IN.k];const sti=q[0];const got={};miss.forEach(k=>got[k]=null);if(steals.length)setTimeout(()=>band('🎲 STEAL!',S.teams[sti].emoji+' '+S.teams[sti].name+' has a go','#f97316',1500),1000);else setTimeout(()=>band('🎲 STEAL!',S.teams[sti].emoji+' '+S.teams[sti].name+' has a go','#f97316',1500),1900);
 // Show the parts already won (by the buzzing team or earlier steals); keep the missed ones hidden
 const shown={t:m.t||stolen.title,a:m.a||stolen.artist,y:true};
 const left=q.length>1?`<div class="infotext small">If they miss, it passes to ${q.slice(1).map(teamTag).join(', ')}</div>`:'';
 const sofar=steals.filter(x=>x.sp).map(x=>` · ${teamTag(x.sti)} stole +${x.sp}`).join('');
 $('#ip').innerHTML=`<div class="infotext">${teamTag(ti)} ${pts>=0?'+':''}${pts}${sofar}</div>${introCard(s,shown,m)}<div class="infotext">${teamTag(sti)} can steal the <b>${miss.join(' and ')}</b> for 5 points each!</div>${left}`;
 pub({msg:'STEAL: '+S.teams[sti].name+' can name the '+miss.join(' and ')});
 focus(sti,'Steal!','Can you name the '+miss.join(' and ')+'? Shout it out!');
 const done=()=>{const sp=miss.filter(k=>got[k]).length*5;if(sp){award(sti,sp);pflash(sti,sp,null,true);statSteal(sti);SFX.right();verdict(true,'Stolen! '+S.teams[sti].emoji+' +'+sp)}else{SFX.wrong();pflash(sti,0,null,false);verdict(false,S.teams[sti].emoji+' '+S.teams[sti].name+' missed',true)}
  miss.forEach(k=>{if(got[k])stolen[k]=true});const all=steals.concat({sti,sp});const rest=miss.filter(k=>!got[k]);
  if(rest.length&&q.length>1)introSteal(q.slice(1),rest,m,ti,pts,all,stolen);else introReveal(m,ti,pts,{steals:all})};
 const draw=()=>{const all=miss.every(k=>got[k]!==null);
  remote({title:'STEAL: '+S.teams[sti].name,sub:'Can they name the '+miss.join(' and ')+'?'+(q.length>1?' A miss passes to '+S.teams[q[1]].name+'.':''),secret:songLine(s),buttons:[...miss.flatMap(k=>[{id:k+'1'+got[k],label:(got[k]===true?'✅ ':'')+k+' right',kind:'half',fn:()=>{got[k]=true;draw()}},{id:k+'0'+got[k],label:(got[k]===false?'❌ ':'')+k+' wrong',kind:'half',fn:()=>{got[k]=false;draw()}}]),
   ...(all?[{id:'ok',label:'Confirm ➜',kind:'go',fn:done}]:[{id:'pass',label:q.length>1?'No idea, pass to '+S.teams[q[1]].name+' ➜':'No idea, show the answer ➜',kind:'',fn:()=>{miss.forEach(k=>got[k]=false);done()}}])]})};
 draw()}
function introReveal(m,ti,pts,st){disarm('reveal');const s=IN.list[IN.k];const last=IN.k+1>=IN.list.length;m=m||{t:null,a:null,y:null};
 $('#istage').textContent='';$('#eq').classList.remove('on');$('#eq').style.display='none';
 pub({msg:songLine(s)});SFX.door();
 const summary=ti==null?'<div class="infotext">Nobody got it this time.</div>':`<div class="infotext">${teamTag(ti)} ${pts>=0?'+':''}${pts}${st&&st.steals?st.steals.filter(x=>x.sp).map(x=>` · ${teamTag(x.sti)} stole +${x.sp}`).join(''):''}</div>`;
 $('#ip').innerHTML=`${summary}${introCard(s,{t:true,a:true,y:true},m)}<div class="row"><button class="big green" id="nx">${last?'Back to rounds':'Next song ➜'}</button></div>`;
 Music.play(s,s.deezerId?Math.min((s.start||0)+12,15):(s.start||0)+45,14).catch(()=>{});
 $('#nx').onclick=introNext;keyH=enterKey(introNext);
 remote({title:songLine(s),sub:'Answer showing on the TV',buttons:[{id:'nx',label:last?'Back to rounds':'Next song ➜',kind:'go',fn:introNext}]})}
function introNext(){Music.stop();IN.k++;if(IN.k>=IN.list.length){S.played.intro=true;save();toHub()}else introReady()}

// ---------- round: Ring the Bell ----------
// 2 = medium, 3 = hard, e = Little Elves (easy, 11 and under), g = Golden Bauble (hard, double)
const BELL_PLAN=[2,2,3,'e',2,3,2,'e',3,2,3,'g'];
let BELL=null;
function startBell(){BELL={k:0};bellQ()}
function bellQ(){newScreen();const tok=SCR,k=BELL.k,kind=BELL_PLAN[k],elves=kind==='e',golden=kind==='g',lvl=elves?1:golden?3:kind,mult=golden?2:1;
 const q=pickQ(lvl),ci=q.opts.indexOf(q.a),frozen=new Set();let optsShown=false,tm=null,fin=false;
 const allowed=(p,ti)=>!frozen.has(ti)&&(!elves||p.age<=11);
 const win=()=>(optsShown?10:20)*mult,lose=()=>(optsShown?5:10)*mult;
 pub({round:'Ring the Bell',phase:'wait',who:null,msg:'Listen to the question…'});
 $('#main').innerHTML=`${head('🔔 Ring the Bell')}<div class="sub">Question ${k+1} of ${BELL_PLAN.length}${elves?' · <b class="elves">🧝 Little Elves question: players aged 11 and under only</b>':''}${golden?' · <b class="golden">✨ Golden Bauble: double points</b>':''}</div>
 <div class="qcard"><div class="stakes" id="bst"></div><div class="qtext" id="bq">${q.q.split(' ').map(w=>`<span class="w">${esc(w)}</span>`).join(' ')}</div>
 <div class="opts hidden" id="bopts">${q.opts.map((t,i)=>`<div class="opt" id="bo${i}"><span class="lt">${'ABCD'[i]}</span><span>${esc(t)}</span></div>`).join('')}</div>
 <div class="tbar"><i id="btbar" style="width:100%"></i></div><div class="panel" id="bp"></div></div>`;
 const stakes=()=>{$('#bst').innerHTML=`Right <b>+${win()}</b> · wrong <b>−${lose()}</b> (no penalty for 8 and under)${optsShown?' · options showing':''}`};stakes();
 const words=[...document.querySelectorAll('#bq .w')];let wi=0;
 const rd=setInterval(()=>{if(tok!==SCR){clearInterval(rd);return}if(wi<words.length)words[wi++].classList.add('on');else{clearInterval(rd);arm()}},230);
 remote({title:q.q,sub:'Read it out. Buzzers switch on when the words finish.',secret:'Answer: '+q.a,buttons:[{id:'arm',label:'Skip to buzzers',kind:'go',fn:()=>{clearInterval(rd);words.forEach(w=>w.classList.add('on'));arm()}},{id:'skipq',label:'Skip this question',kind:'',fn:bellNext}]});
 let armed=false;
 function arm(){if(armed||fin)return;armed=true;chime();PUB.q=q.q;$('#bp').innerHTML='<div class="infotext">🔔 Buzzers on!</div>';rearm();
  tm=phaseTimer(8000,()=>{if(!optsShown)showOpts();else reveal(null)},l=>{const b=$('#btbar');if(b)b.style.width=(l/8000*100)+'%'})}
 function rearm(){armBuzzers({allowed,onWin,maxAge:elves?11:0,frozen:[...frozen]});
  remote({title:q.q,sub:'Buzzers are live'+(frozen.size?' · frozen: '+[...frozen].map(i=>S.teams[i].name).join(', '):''),secret:'Answer: '+q.a,buttons:[...hostBuzzButtons(frozen),{id:'none',label:'Nobody knows – reveal',kind:'',fn:()=>reveal(null)}]})}
 function showOpts(){optsShown=true;$('#bopts').classList.remove('hidden');SFX.door();stakes();pub({msg:'Options on the TV, half points now'});
  tm=phaseTimer(8000,()=>reveal(null),l=>{const b=$('#btbar');if(b)b.style.width=(l/8000*100)+'%'})}
 function onWin(p,ti){if(fin)return;tm&&tm.pause();$('#bp').innerHTML=winnerHTML(p,ti,NH()||optsShown?'tap your answer on your phone'+(NH()?'':', or say it'):'');answerClock(NH()?10:5);
  const right=()=>{clearChoice();const pts=win();award(ti,pts);pflash(ti,pts,p.id,true);SFX.right();statP(p,true);verdict(true,p.name+' · '+S.teams[ti].emoji+' +'+pts);reveal(ti)};
  const wrong=()=>{clearChoice();const pen=p.age<=8?0:lose();if(pen)award(ti,-pen);pflash(ti,-pen,p.id,false);SFX.wrong();statP(p,false);verdict(false,S.teams[ti].emoji+' '+S.teams[ti].name+' frozen out'+(pen?' · −'+pen:''));frozen.add(ti);
   if(!canBuzzTeams(frozen,(pp,tt)=>!elves||pp.age<=11).length)return reveal(null);
   $('#bp').innerHTML=`<div class="infotext">❄️ ${teamTag(ti)} is frozen out. Anyone else?</div>`;rearm();tm&&tm.resume()};
  if(NH()){mcBuzz({ti,p,q:q.q,opts:q.opts,a:q.a,id:'bo',right,wrong:i=>wrong()});if(!optsShown){$('#bopts').classList.remove('hidden')}return}
  if(optsShown)setChoice(ti,q.opts,i=>{if(fin)return;if(i===ci)right();else{$('#bo'+i).classList.add('wrong');wrong()}},[],q.q);
  remote({title:p.name+' ('+S.teams[ti].name+') buzzed',sub:q.q,secret:'Answer: '+q.a,buttons:[{id:'y',label:'✔ Right (+'+win()+')',kind:'go',fn:right},{id:'n',label:'✘ Wrong',kind:'bad',fn:wrong}]})}
 function reveal(){if(fin)return;fin=true;clearChoice();tm&&tm.stop();clearInterval(rd);disarm('reveal');pub({msg:'Answer: '+q.a});
  words.forEach(w=>w.classList.add('on'));$('#bopts').classList.remove('hidden');$('#bo'+ci).classList.add('right');
  const last=BELL.k+1>=BELL_PLAN.length;
  $('#bp').innerHTML=`<div class="answer">${esc(q.a)}</div><div class="row"><button class="big green" id="nx">${last?'Back to rounds':'Next question ➜'}</button></div>`;
  $('#nx').onclick=bellNext;keyH=enterKey(bellNext);
  remote({title:'Answer: '+q.a,sub:'Question '+(k+1)+' of '+BELL_PLAN.length,buttons:[{id:'nx',label:last?'Back to rounds':'Next question ➜',kind:'go',fn:bellNext}]})}}
function bellNext(){BELL.k++;if(BELL.k>=BELL_PLAN.length){S.played.bell=true;save();toHub()}else bellQ()}

// ---------- round: Frosty Reveal (phone buzzers) ----------
let FR=null;
function startFrosty(){let pool=FROSTY.filter(f=>!S.usedF.includes(f.a));if(pool.length<6){S.usedF=[];pool=FROSTY}
 FR={items:shuffle(pool).slice(0,6),k:0};frostyItem()}
function frostyItem(){const tok=newScreen(),it=FR.items[FR.k],n=S.teams.length,DUR=25000;S.usedF.push(it.a);save();
 let el=0,last=performance.now(),run=true,fin=false;const locked=new Set();
 pub({round:'Frosty Reveal',who:null,msg:'Buzz when you know the film or song!'});
 $('#main').innerHTML=`${head('❄️ Frosty Reveal')}<div class="sub">Guess the Christmas film or song! Clue ${FR.k+1} of ${FR.items.length}</div>
 <div class="frost" id="frost" style="filter:blur(28px)">${it.c}</div><div class="fpts" id="fpts">30 points</div>
 <div class="buzzers">${S.teams.map((t,i)=>`<button class="buzzer" style="--c:${col(i)}" id="bz${i}">${t.emoji} ${esc(t.name)}<small>no phone? key ${i+1}</small></button>`).join('')}</div>
 <div class="panel" id="fp"></div>`;
 const fr=$('#frost'),fp=$('#fpts');const pts=()=>Math.max(5,Math.round((30-25*Math.min(el/DUR,1))/5)*5);
 const loop=ts=>{if(tok!==SCR||fin)return;if(run)el+=ts-last;last=ts;const p=Math.min(el/DUR,1);fr.style.filter=`blur(${(1-p)*28}px)`;fp.textContent=pts()+' points';requestAnimationFrame(loop)};
 requestAnimationFrame(loop);
 const waiting=()=>{armBuzzers({allowed:(p,ti)=>!locked.has(ti),frozen:[...locked],onWin:buzz});
  $('#fp').innerHTML=`${locked.size?'<div>Frozen out: '+[...locked].map(teamTag).join(' ')+'</div>':''}<div class="row"><button class="ghost sm" id="giveup">Nobody knows – reveal it</button></div>`;$('#giveup').onclick=()=>reveal(null);
  remote({title:'❄️ Frosty Reveal · clue '+(FR.k+1),sub:'Phone buzzers are live',secret:'Answer: '+it.a,buttons:[...hostBuzzButtons(locked),{id:'giveup',label:'Nobody knows – reveal',kind:'',fn:()=>reveal(null)}]})};
 const reveal=winner=>{if(fin)return;fin=true;run=false;disarm('reveal');pub({msg:'It was: '+it.a});fr.style.filter='none';const lastI=FR.k+1>=FR.items.length;
  $('#fp').innerHTML=`<div class="answer">${esc(it.a)}</div>${winner==null?'<div>No points this time.</div>':''}<div class="row"><button class="big green" id="nx">${lastI?'Back to rounds':'Next clue ➜'}</button></div>`;
  S.teams.forEach((_,i)=>$('#bz'+i).disabled=true);
  const go=()=>{FR.k++;if(FR.k>=FR.items.length){S.played.frosty=true;save();toHub()}else frostyItem()};$('#nx').onclick=go;keyH=enterKey(go);
  remote({title:it.a,sub:winner==null?'No points this time':S.teams[winner].name+' got it!',buttons:[{id:'nx',label:lastI?'Back to rounds':'Next clue ➜',kind:'go',fn:go}]})};
 function buzz(p,i){if(fin)return;run=false;const v=pts();
  const right=()=>{award(i,v);pflash(i,v,p.id,true);SFX.right();statP(p,true);verdict(true,p.name+' · '+S.teams[i].emoji+' +'+v);reveal(i)};
  const wrong=()=>{SFX.wrong();pflash(i,0,p.id,false);statP(p,false);verdict(false,S.teams[i].emoji+' '+S.teams[i].name+' frozen out');locked.add(i);$('#bz'+i).disabled=true;if(locked.size>=n)return reveal(null);run=true;waiting()};
  if(NH()){const opts=shuffle([it.a,...pick3(FROSTY.map(f=>f.a),it.a)]);$('#fp').innerHTML=winnerHTML(p,i,'for '+v+' points')+optsBox(opts,'fo');answerClock(10);return mcBuzz({ti:i,p,q:'Which film or song is it? '+it.c,opts,a:it.a,id:'fo',right,wrong:()=>wrong()})}
  $('#fp').innerHTML=`${winnerHTML(p,i,'for '+v+' points')}`;answerClock(5);
  remote({title:p.name+' ('+S.teams[i].name+') buzzed for '+v,sub:'Are they right?',secret:'Answer: '+it.a,buttons:[{id:'fy',label:'✔ Right',kind:'go',fn:right},{id:'fn',label:'✘ Wrong',kind:'bad',fn:wrong}]})}
 S.teams.forEach((_,i)=>$('#bz'+i).onclick=()=>hostBuzz(i));
 waiting()}

// ---------- round: Riddle Me This ----------
let RD=null;
function startRiddle(){let pool=RIDDLES.filter(r=>!S.usedR.includes(r.a));if(pool.length<8){S.usedR=[];pool=RIDDLES}
 RD={items:shuffle(pool).slice(0,8),k:0};riddleItem()}
function riddleItem(){newScreen();const it=RD.items[RD.k],n=S.teams.length,frozen=new Set();let shown=0,tm=null,fin=false;S.usedR.push(it.a);save();
 const pts=()=>[30,20,10][Math.max(0,shown-1)];
 pub({round:'Riddle Me This',phase:'wait',who:null,msg:'Listen to the riddle…'});
 $('#main').innerHTML=`${head('🧩 Riddle Me This')}<div class="sub">Riddle ${RD.k+1} of ${RD.items.length}. What am I?</div>
 <div class="qcard"><div class="stakes" id="rst"></div><div class="riddle">${it.c.map((l,i)=>`<div class="rline" id="rl${i}"><span class="rn">${i+1}</span>${esc(l)}</div>`).join('')}</div>
 <div class="tbar"><i id="rtbar" style="width:100%"></i></div><div class="panel" id="rp"></div></div>`;
 const hostRemote=()=>remote({title:'🧩 Riddle '+(RD.k+1)+' · clue '+shown+' of 3',sub:it.c[shown-1]+' · worth '+pts(),secret:'Answer: '+it.a,buttons:[...hostBuzzButtons(frozen),...(shown<3?[{id:'nc'+shown,label:'Show the next clue',kind:'go',fn:showNext}]:[]),{id:'none',label:'Nobody knows – reveal',kind:'',fn:()=>reveal(null)}]});
 const rearm=()=>armBuzzers({allowed:(p,ti)=>!frozen.has(ti),frozen:[...frozen],onWin});
 function showNext(){if(fin)return;if(shown>=3)return reveal(null);$('#rl'+shown).classList.add('on');shown++;PUB.q=it.c.slice(0,shown).join(' / ');SFX.door();
  $('#rst').innerHTML=`Clue ${shown} of 3 · right answer <b>+${pts()}</b> · wrong <b>−5</b> (no penalty for 8 and under)`;pub({msg:'Clue '+shown+' of 3: buzz if you know it!'});
  tm&&tm.stop();tm=phaseTimer(12000,showNext,l=>{const b=$('#rtbar');if(b)b.style.width=(l/12000*100)+'%'});hostRemote()}
 function onWin(p,ti){if(fin)return;tm&&tm.pause();const v=pts();$('#rp').innerHTML=winnerHTML(p,ti,'for '+v+' points');answerClock(NH()?10:5);
  const right=()=>{award(ti,v);pflash(ti,v,p.id,true);SFX.right();statP(p,true);verdict(true,p.name+' · '+S.teams[ti].emoji+' +'+v);reveal(ti)};
  const wrong=()=>{const pen=p.age<=8?0:5;if(pen)award(ti,-pen);pflash(ti,-pen,p.id,false);SFX.wrong();statP(p,false);verdict(false,S.teams[ti].emoji+' '+S.teams[ti].name+' frozen out'+(pen?' · −'+pen:''));frozen.add(ti);
   if(frozen.size>=n)return reveal(null);$('#rp').innerHTML=`<div class="infotext">❄️ ${teamTag(ti)} is frozen out of this riddle.</div>`;rearm();tm&&tm.resume();hostRemote()};
  if(NH()){const opts=shuffle([it.a,...pick3(RIDDLES.map(r=>r.a),it.a)]);$('#rp').insertAdjacentHTML('beforeend',optsBox(opts,'ro'));return mcBuzz({ti,p,q:'What am I? '+it.c.slice(0,shown).join(' / '),opts,a:it.a,id:'ro',right,wrong:()=>wrong()})}
  remote({title:p.name+' ('+S.teams[ti].name+') buzzed for '+v,sub:'What am I?',secret:'Answer: '+it.a,buttons:[{id:'y',label:'✔ Right (+'+v+')',kind:'go',fn:right},{id:'n',label:'✘ Wrong',kind:'bad',fn:wrong}]})}
 function reveal(){if(fin)return;fin=true;tm&&tm.stop();disarm('reveal');pub({msg:'It was: '+it.a});it.c.forEach((_,i)=>$('#rl'+i).classList.add('on'));
  const last=RD.k+1>=RD.items.length;
  $('#rp').innerHTML=`<div class="answer">${esc(it.a)}</div><div class="row"><button class="big green" id="nx">${last?'Back to rounds':'Next riddle ➜'}</button></div>`;
  const go=()=>{RD.k++;if(RD.k>=RD.items.length){S.played.riddle=true;save();toHub()}else riddleItem()};$('#nx').onclick=go;keyH=enterKey(go);
  remote({title:'It was: '+it.a,sub:'Riddle '+(RD.k+1)+' of '+RD.items.length,buttons:[{id:'nx',label:last?'Back to rounds':'Next riddle ➜',kind:'go',fn:go}]})}
 showNext();rearm()}

// ---------- round: Lightning Buzz ----------
function startLightning(){newScreen();pub({round:'Lightning Buzz',phase:'wait',who:null,msg:'90 seconds of rapid fire. Get ready!'});
 $('#main').innerHTML=`${head('⚡ Lightning Buzz')}<div class="info"><div class="bigemo">⚡</div><div class="infotext">90 seconds. Buzz any time.<br>Right <b>+10</b> · wrong <b>−5</b> and a 3-second freeze</div><button class="big" id="go">⚡ Go!</button></div>`;
 $('#go').onclick=lightningRun;keyH=enterKey(lightningRun);
 remote({title:'Lightning Buzz',sub:'90 seconds, buzzers on the whole time',buttons:[{id:'go',label:'⚡ Start the 90 seconds',kind:'go',fn:lightningRun}]})}
function lightningRun(){const tok=newScreen();keyH=null;let q=null,qt=null,over=false,count=0;
 $('#main').innerHTML=`${head('⚡ Lightning Buzz')}<div class="crow"><div class="bank" id="lcount">Questions: 0</div><div class="clock" id="lclock">90</div></div><div class="tbar"><i id="ltbar" style="width:100%"></i></div>
 <div class="qcard"><div class="qtext" id="lq"></div><div class="panel" id="lp"></div></div>`;
 const main=phaseTimer(90000,end,l=>{const c=$('#lclock');if(c){const s=Math.ceil(l/1000);if(c.textContent!==String(s)){c.textContent=s;if(s<=10)SFX.tick();c.classList.toggle('hurry',s<=10)}}const b=$('#ltbar');if(b)b.style.width=(l/90000*100)+'%'});
 function nextQ(){if(over||tok!==SCR)return;qt&&qt.stop();q=pickQ(Math.random()<.5?1:2);PUB.q=q.q;count++;$('#lcount').textContent='Questions: '+count;$('#lq').textContent=q.q;$('#lp').innerHTML='';SFX.door();
  armBuzzers({onWin});qt=phaseTimer(10000,()=>{$('#lp').innerHTML=`<div>It was <b>${esc(q.a)}</b></div>`;setTimeout(nextQ,1200)});hostRemote()}
 function hostRemote(){remote({title:q.q,sub:'Lightning Buzz · buzzers live',secret:'Answer: '+q.a,buttons:[...hostBuzzButtons(),{id:'sk'+count,label:'Skip question',kind:'',fn:nextQ}]})}
 function onWin(p,ti){if(over)return;main.pause();qt.pause();$('#lp').innerHTML=winnerHTML(p,ti)+(NH()?optsBox(q.opts,'lo'):'');answerClock(NH()?7:4);
  const right=()=>{award(ti,10);pflash(ti,10,p.id,true,true);SFX.right();statP(p,true);verdict(true,p.name+' +10',true);$('#lp').innerHTML=`<div class="answer">✔ ${esc(q.a)}</div>`;pub({msg:'✔ '+q.a});remote({title:'✔ '+q.a,sub:'Next question coming…',buttons:[]});setTimeout(()=>{if(over)return;main.resume();nextQ()},1500)};
  const wrong=()=>{const pen=p.age<=8?0:5;if(pen)award(ti,-pen);pflash(ti,-pen,p.id,false,true);SFX.wrong();statP(p,false);verdict(false,p.name+' frozen 3s',true);$('#lp').innerHTML=`<div>❄️ ${esc(p.name)} is frozen for 3 seconds</div>`;
   armBuzzers({onWin});lockPlayer(p.id,3000);main.resume();qt.resume();hostRemote()};
  if(NH())return mcBuzz({ti,p,q:q.q,opts:q.opts,a:q.a,id:'lo',secs:7,right,wrong:()=>wrong()});
  remote({title:p.name+' ('+S.teams[ti].name+') buzzed',sub:q.q,secret:'Answer: '+q.a,buttons:[{id:'y',label:'✔ Right (+10)',kind:'go',fn:right},{id:'n',label:'✘ Wrong',kind:'bad',fn:wrong}]})}
 function end(){over=true;qt&&qt.stop();disarm('reveal');SFX.bang();splash("TIME'S UP!",'#ff6b6b',1);S.played.lightning=true;save();
  setTimeout(()=>info(head('⚡ Lightning Buzz'),'⏰',`Time's up! ${count} questions in 90 seconds.`,toHub,'Lightning Buzz'),1200)}
 nextQ()}

// ---------- tie-break: Closest Wins ----------
function closest(tied){if(NH())return closestMC(tied);newScreen();const cq=CLOSEST[Math.floor(Math.random()*CLOSEST.length)];pub({round:'Tie-break',phase:'wait',who:null,msg:'Tie-break! Write down a number.'});
 $('#main').innerHTML=`${head('⚖️ Tie-break: Closest Wins')}<div class="sub">${tied.map(teamTag).join(' ')} are level! Each team writes down one number. Closest wins.</div>
 <div class="qcard"><div class="qtext">${esc(cq.q)}</div><div class="panel" id="cp"><button class="big" id="rev">Reveal the answer</button></div></div>`;
 const rev=()=>{SFX.door();$('#cp').innerHTML=`<div class="answer">${cq.a}</div><div>Host: tap the team that was closest.</div><div class="row">${tied.map(i=>`<button class="big" style="background:${col(i)}" onclick="closestWin(${i})">${S.teams[i].emoji} ${esc(S.teams[i].name)}</button>`).join('')}</div>`;
  remote({title:'Answer: '+cq.a,sub:'Which team was closest?',buttons:tied.map(i=>({id:'cw'+i,label:S.teams[i].emoji+' '+S.teams[i].name+' was closest',kind:'go',color:col(i),fn:()=>closestWin(i)}))})};
 $('#rev').onclick=rev;keyH=enterKey(rev);
 remote({title:cq.q,sub:'Tie-break: each team writes a number',secret:'Answer: '+cq.a,buttons:[{id:'rev',label:'Reveal the answer on TV',kind:'go',fn:rev}]})}
function closestMC(tied){newScreen();const cq=CLOSEST[Math.floor(Math.random()*CLOSEST.length)],a=cq.a;
 const spread=[...new Set([-3,-2,-1,1,2,3].map(k=>Math.round(a+k*Math.max(1,a*.06))))].filter(x=>x!==a&&x>0);const opts=shuffle([a,...shuffle(spread).slice(0,3)]).map(String);
 pub({round:'Tie-break',phase:'wait',who:null,msg:'Tie-break! Fastest right answer wins'});
 $('#main').innerHTML=`${head('⚖️ Tie-break')}<div class="sub">${tied.map(teamTag).join(' ')} are level! First team to tap the right answer wins.</div><div class="qcard"><div class="qtext">${esc(cq.q)}</div>${optsBox(opts,'xo')}<div class="panel" id="cp"></div></div>`;
 const tok=SCR;let over=false;const wrongs=new Set();
 setChoice(-1,opts,(i,t)=>{if(over||tok!==SCR)return;if(opts[i]===String(a)){over=true;clearChoice();$('#xo'+i).classList.add('right');verdict(true,S.teams[t].emoji+' '+S.teams[t].name+' win the tie-break!');setTimeout(()=>closestWin(t),2200)}
  else{wrongs.add(t);pflash(t,0,null,false);if(tied.every(x=>wrongs.has(x))){over=true;clearChoice();verdict(false,'Nobody got it! Another one…');setTimeout(()=>closestMC(tied),2500)}}},[],cq.q,{hint:'Tie-break: fastest right answer wins!',teams:tied})}
function closestWin(i){award(i,1);winner()}

// ---------- round: Family Secrets ----------
let FA=null;
function startFamily(){const list=(S.family||'').split('\n').map(l=>l.split('|').map(s=>s.trim())).filter(p=>p.length>=2&&p[0]&&p[1]);
 if(!list.length)return info(head('Family Secrets'),'👨‍👩‍👧','No family questions yet. Add some in <b>Edit teams &amp; players</b>.',toHub,'Family Secrets');
 FA={list:shuffle(list),k:0};familyNext()}
function familyNext(){if(FA.k>=FA.list.length){S.played.family=true;save();return info(head('Family Secrets'),'🤫','That\'s all the family secrets!',toHub,'Family Secrets')}
 newScreen();const x=FA.list[FA.k++],{ti,p}=currentTurn();const top=`${head('Family Secrets')}${spotlight(ti,p)}`;const after=()=>{advance();familyNext()};
 if(x.length>=3)askMC({top,q:{q:x[0],a:x[1],opts:shuffle(x.slice(1,5))},ti,pl:null,win:10,lose:0,stealPts:5,steal:true,after});
 else if(NH()){const w=pick3(FA.list.filter(y=>y!==x).map(y=>y[1]),x[1]);if(w.length<3)return familyNext();askMC({top,q:{q:x[0],a:x[1],opts:shuffle([x[1],...w])},ti,pl:null,win:10,lose:0,stealPts:5,steal:true,after})}
 else askOpen({top,q:x[0],a:x[1],ti,points:10,after})}

// ---------- final: Santa's Wager ----------
let FI=null;
// ---------- 🎨 Sketch It ----------
let SKR=null;const SK_DRAW=60,SK_VOTE=30;
const allAdults=()=>S.teams.every(t=>t.players.every(p=>+p.age>=18));
const sk18=()=>!!S.sk18&&allAdults();
function startSketch(){SKR={n:0,max:3};sketchNext()}
function sketchNext(){if(SKR.n>=SKR.max)return sketchEnd();SKR.n++;
 S.usedSk=(S.usedSk||[]).filter(x=>typeof x==='string');
 // Cheeky prompts most of the time when adults-only is on, otherwise the family ones
 const pool=sk18()&&Math.random()<.7?SKETCHES_18:SKETCHES;let av=pool.filter(x=>!S.usedSk.includes(x.d));
 if(!av.length){S.usedSk=S.usedSk.filter(d=>!pool.some(x=>x.d===d));av=pool.slice()}
 const pk=av[Math.floor(Math.random()*av.length)];S.usedSk.push(pk.d);save();
 SKR.cur={id:Math.floor(Math.random()*1e9),d:pk.d,a:pk.a||'',got:{},votes:{},items:null,stage:'draw'};sketchDraw()}
const skHead=()=>head(`🎨 Sketch It · ${SKR.n} of ${SKR.max}`);
function skExpected(){return [...JOINED].filter(pid=>playerById(pid))}
function sketchDraw(){const tok=newScreen();renderTrack(true);const c=SKR.cur;c.stage='draw';c.endAt=Date.now()+SK_DRAW*1000;
 $('#main').innerHTML=`${skHead()}<div class="qcard skq"><div class="sub">Everyone draw this on your phone!${sk18()?' 🔞':''}</div><div class="qtext">${esc(c.d)}</div>
  <div class="sktimer"><b id="skt">${SK_DRAW}</b><span>seconds</span></div><div class="infotext" id="skin"></div></div>
  <div class="row center"><button class="ghost" id="skend">⏩ Finish drawing now</button></div>`;
 pub({phase:'wait',round:'Sketch It',who:null,msg:'Draw: '+c.d,sketch:{id:c.id,stage:'draw',d:c.d,endAt:c.endAt}});
 SFX.jingle&&SFX.jingle();skCount();
 const fin=()=>{if(tok!==SCR||c.stage!=='draw')return;sketchCollect()};$('#skend').onclick=fin;
 const tick=()=>{if(tok!==SCR||c.stage!=='draw')return;const left=Math.max(0,Math.ceil((c.endAt-Date.now())/1000));const el=$('#skt');if(el){el.textContent=left;el.classList.toggle('low',left<=10)}
  if(left<=5&&left>0&&left!==c.lastBeep){c.lastBeep=left;tone(660,0,.08,'square',.06)}
  if(left<=0)return fin();setTimeout(tick,250)};tick();
 remote({title:'🎨 Sketch It',sub:c.d,buttons:[{id:'skend',label:'⏩ Finish drawing now',kind:'',fn:fin}]})}
function skCount(){const c=SKR&&SKR.cur;if(!c)return;const n=Object.keys(c.got).length,e=skExpected().length;
 const el=$('#skin');if(el)el.textContent=`${n} of ${Math.max(n,e)} drawings in`;
 if(c.stage==='draw'&&e>0&&n>=e)setTimeout(()=>{if(SKR&&SKR.cur===c&&c.stage==='draw')sketchCollect()},600)}
function onSketch(d){const c=SKR&&SKR.cur;if(!c||!d||d.id!==c.id||(c.stage!=='draw'&&c.stage!=='collect'))return;const r=playerById(d.pid);if(!r)return;
 const st=SK_.clean(d.s);if(!st.length)return;c.got[d.pid]={pid:d.pid,ti:r.ti,name:r.p.name,s:st};SFX.door&&SFX.door();skCount()}
function sketchCollect(){const c=SKR.cur;c.stage='collect';pub({sketch:{id:c.id,stage:'collect',d:c.d}});
 const el=$('#skin');if(el)el.textContent='Pencils down! Collecting the drawings…';const tok=SCR;setTimeout(()=>{if(tok===SCR)sketchGallery()},2500)}
let GALSENT=0;
function sendGallery(){const c=SKR&&SKR.cur;if(!RTC||!c||!c.items||c.stage!=='vote'||Date.now()-GALSENT<3000)return;GALSENT=Date.now();
 RTC.send('pub','gallery',{id:c.id,items:c.items.map(x=>({k:x.k,t:x.ti,s:x.s}))})}
// Fit the drawings into the space left on the TV
function layoutGallery(){const g=$('#skgal');if(!g)return;const n=g.children.length||1,W=g.clientWidth,H=Math.max(120,$('#main').clientHeight-g.offsetTop-90);let best=0,bc=1;
 for(let cols=1;cols<=n;cols++){const rows=Math.ceil(n/cols),sz=Math.min((W-(cols-1)*14)/cols,(H-(rows-1)*14)/rows-34);if(sz>best){best=sz;bc=cols}}
 g.style.setProperty('--cols',bc);g.style.setProperty('--tile',Math.floor(Math.max(80,best))+'px')}
addEventListener('resize',()=>layoutGallery());
function galleryHTML(items,show){return `<div class="skgal" id="skgal">${items.map(x=>`<div class="sktile ${show&&x.best?'best':''}" style="--c:${show?col(x.ti):'rgba(255,255,255,.25)'}"><canvas width="400" height="400" data-k="${x.k}"></canvas><div class="skcap">${show?`${x.best?'👑 ':''}<b>${esc(x.name)}</b> ${S.teams[x.ti]?S.teams[x.ti].emoji:''} · ❤️ ${x.v}`:`<b>#${x.k}</b>`}</div></div>`).join('')}</div>`}
function paintGallery(items,ms){layoutGallery();items.forEach((x,i)=>{const cv=document.querySelector(`#skgal canvas[data-k="${x.k}"]`);if(cv){if(ms)setTimeout(()=>SK_.replay(cv,x.s,ms),i*250);else SK_.draw(cv.getContext('2d'),x.s,cv.width)}})}
function sketchGallery(){const tok=newScreen();const c=SKR.cur;
 const items=shuffle(Object.values(c.got)).map((g,i)=>({...g,k:i+1,v:0}));c.items=items;
 if(!items.length){c.stage='done';return info(skHead(),'🎨','No drawings came in! Make sure everyone has joined on their phone.',()=>sketchNext(),'Sketch It')}
 c.stage='vote';c.voteEnd=Date.now()+SK_VOTE*1000;GALSENT=0;
 $('#main').innerHTML=`${skHead()}<div class="skbar"><span>${esc(c.d)}</span><b>Vote for your favourite on your phone!</b><span><b id="skt">${SK_VOTE}</b>s · <span id="skvn">0 votes</span></span></div>${galleryHTML(items,false)}
  <div class="row center"><button class="ghost" id="skclose">⏩ Close voting</button></div>`;
 requestAnimationFrame(()=>paintGallery(items,2500));
 pub({sketch:{id:c.id,stage:'vote',d:c.d,endAt:c.voteEnd,n:items.length},msg:'Vote for your favourite drawing!'});sendGallery();SFX.fanfare&&SFX.fanfare();
 const fin=()=>{if(tok!==SCR||c.stage!=='vote')return;sketchResults()};$('#skclose').onclick=fin;
 const tick=()=>{if(tok!==SCR||c.stage!=='vote')return;const left=Math.max(0,Math.ceil((c.voteEnd-Date.now())/1000));const el=$('#skt');if(el)el.textContent=left;if(left<=0)return fin();setTimeout(tick,250)};tick();
 remote({title:'🎨 Voting',sub:c.d,buttons:[{id:'skclose',label:'⏩ Close voting',kind:'',fn:fin}]})}
// Who can vote: joined phones with at least one drawing from another team to pick
function skVoters(){const c=SKR.cur;return skExpected().filter(pid=>{const r=playerById(pid);return r&&c.items.some(x=>x.ti!==r.ti)})}
function onSkVote(d){const c=SKR&&SKR.cur;if(!c||c.stage!=='vote'||!d||d.id!==c.id)return;const r=playerById(d.pid);if(!r||c.votes[d.pid])return;
 const it=c.items.find(x=>x.k===Number(d.k));if(!it||it.ti===r.ti)return;c.votes[d.pid]=it.k;tone(880,0,.06,'triangle',.08);
 const n=Object.keys(c.votes).length,e=skVoters().length;const el=$('#skvn');if(el)el.textContent=`${n} of ${Math.max(n,e)} voted`;
 if(e>0&&n>=e)setTimeout(()=>{if(SKR&&SKR.cur===c&&c.stage==='vote')sketchResults()},900)}
function sketchResults(){newScreen();const c=SKR.cur;c.stage='done';
 c.items.forEach(x=>x.v=Object.values(c.votes).filter(k=>k===x.k).length);
 const top=Math.max(...c.items.map(x=>x.v));c.items.forEach(x=>x.best=top>0&&x.v===top);
 const gain=S.teams.map(()=>0);c.items.forEach(x=>{gain[x.ti]+=x.v*5+(x.best?20:0)});
 const st=stats();st.art=st.art||{};c.items.forEach(x=>{if(x.v)st.art[x.pid]=(st.art[x.pid]||0)+x.v});save();
 gain.forEach((g,i)=>{if(g)award(i,g)});
 const sorted=c.items.slice().sort((a,b)=>b.v-a.v||a.k-b.k),best=sorted.filter(x=>x.best);
 const more=SKR.n>=SKR.max;
 $('#main').innerHTML=`${skHead()}<div class="skbar"><span>${esc(c.d)}</span>${c.a?`<b>It was: ${esc(c.a)}!</b>`:'<b>The results!</b>'}<span>${Object.keys(c.votes).length} votes</span></div>${galleryHTML(sorted,true)}
  <div class="row center">${more?'<button class="ghost" id="skmore">🎨 One more drawing</button>':''}<button class="big green" id="nx">${more?'Finish the round ➜':'Next drawing ➜'}</button></div>`;
 requestAnimationFrame(()=>paintGallery(sorted,0));
 if(best.length){band('🎨 BEST IN SHOW',best.map(x=>x.name).join(' & ')+' +20','#ca8a04',2600);SFX.fanfare()}else band('🎨 No votes this time','','#64748b',1800);
 best.forEach(x=>pflash(x.ti,20,x.pid,true));
 const next=()=>sketchNext(),one=()=>{SKR.max++;sketchNext()};$('#nx').onclick=next;keyH=enterKey(next);if($('#skmore'))$('#skmore').onclick=one;
 pub({sketch:{id:c.id,stage:'done',d:c.d},msg:best.length?'🎨 Best in show: '+best.map(x=>x.name+' ('+S.teams[x.ti].name+')').join(' & '):'Results on the TV'});
 remote({title:'🎨 Results',sub:best.length?'Best in show: '+best.map(x=>x.name).join(' & '):'No votes',buttons:[{id:'nx',label:more?'Finish the round ➜':'Next drawing ➜',kind:'go',fn:next},...(more?[{id:'more',label:'🎨 One more drawing',kind:'',fn:one}]:[])]})}
function sketchEnd(){S.played.sketch=true;save();SKR=null;toHub()}
function startFinal(){newScreen();pub({round:"Santa's Wager",phase:'wait',who:null,msg:'The final! Write your answer on paper.'});FI={q:FINALS[Math.floor(Math.random()*FINALS.length)],w:S.teams.map(()=>0),lk:S.teams.map(()=>false),res:S.teams.map(()=>null),stage:'bet'};
 $('#main').innerHTML=`${head("Santa's Wager")}<div class="catbox">The category is<b>${esc(FI.q.cat||'Christmas')}</b></div>
 <div class="sub">How sure are you? Each team secretly bets some (or all) of its points <b>on its phone</b>. Teams on fewer than 50 can bet up to 50. Right answer wins the bet, wrong answer loses it.</div>
 <div class="wagers">${S.teams.map((t,i)=>{const mx=maxBet(i);return `<div class="wrow" style="--c:${col(i)}"><div><b>${t.emoji} ${esc(t.name)}</b><br><small>has ${t.score} points · can bet up to ${mx}</small></div><div class="wstat" id="ws${i}">🤔 Deciding…</div></div>`}).join('')}</div>
 <div class="center"><button class="big" id="lockbets" onclick="finalQ()">🔒 Lock in the bets</button></div>`;wagerStatus();wagerRemote()}
// Teams on fewer than 50 points (or below zero) may still bet up to 50
const maxBet=i=>Math.max(50,S.teams[i].score);
function setWager(i,v){const mx=maxBet(i);v=Math.max(0,Math.min(mx,Math.round(v)));FI.w[i]=v;wagerStatus()}
// The TV keeps bets secret: it only says whether each team has bet and locked in
function wagerStatus(){S.teams.forEach((_,i)=>{const el=$('#ws'+i);if(el)el.textContent=FI.lk[i]?'🔒 Locked in':FI.w[i]?'✍️ Betting…':'🤔 Deciding…'});
 pub({wager:FI&&FI.stage==='bet'?{cat:FI.q.cat||'Christmas',max:S.teams.map((_,i)=>maxBet(i)),bets:FI.w.slice(),lk:FI.lk.slice()}:null})}
function onBet(d,lock){if(!FI||FI.stage!=='bet'||!d)return;const r=playerById(d.pid);if(!r||FI.lk[r.ti])return;
 if(lock){FI.lk[r.ti]=true;SFX.door()}else setWager(r.ti,Number(d.v)||0);wagerStatus();wagerRemote();
 if(NH()&&FI.lk.every(Boolean))setTimeout(()=>{if(FI&&FI.stage==='bet')finalQ()},1200)}
function wagerRemote(){remote({title:"Santa's Wager: "+(FI.q.cat||'Christmas'),sub:'Teams bet on their phones ('+FI.lk.filter(Boolean).length+' of '+S.teams.length+' locked in). You can also set bets here.',buttons:[...S.teams.flatMap((t,i)=>[{id:'wm'+i+'_'+FI.w[i],label:t.emoji+' −10',kind:'half',color:col(i),fn:()=>{setWager(i,FI.w[i]-10);wagerRemote()}},{id:'wp'+i+'_'+FI.w[i],label:t.emoji+' +10 (bet '+FI.w[i]+')',kind:'half',color:col(i),fn:()=>{setWager(i,FI.w[i]+10);wagerRemote()}},{id:'wa'+i+'_'+FI.w[i],label:t.emoji+' ALL IN ('+maxBet(i)+')',kind:'',color:col(i),fn:()=>{setWager(i,maxBet(i));wagerRemote()}}]),{id:'lock',label:'🔒 Lock in the bets',kind:'go',fn:finalQ}]})}
function finalQ(){FI.stage='q';FI.ans=S.teams.map(()=>null);newScreen();pub({wager:null,answer:{done:FI.ans.map(Boolean)}});
 $('#main').innerHTML=`${head("Santa's Wager")}<div class="qcard"><div class="stakes">Category: <b>${esc(FI.q.cat||'Christmas')}</b></div><div class="qtext">${esc(FI.q.q)}</div><div class="sub">Each team: type your answer on your phone (or write it on paper).</div><div class="anslist" id="anslist"></div><div class="panel" id="fp"><button class="big" id="rev">Reveal answer</button></div></div>`;
 const rev=()=>{FI.stage='rev';pub({answer:null});$('#anslist').innerHTML='';SFX.door();$('#fp').innerHTML=`<div class="answer">${esc(FI.q.a)}</div><div class="judge">${S.teams.map((t,i)=>`<div class="jrow" style="--c:${col(i)}"><span><b>${t.emoji} ${esc(t.name)} · bet ${FI.w[i]}</b><br><span class="tans">${FI.ans[i]?'“'+esc(FI.ans[i])+'”':'(answer on paper)'}</span></span><span><button class="ghost" id="jy${i}" onclick="judge(${i},true)">✔ Right</button> <button class="ghost" id="jn${i}" onclick="judge(${i},false)">✘ Wrong</button></span></div>`).join('')}</div><button class="big green" id="apply" disabled onclick="applyFinal()">🏆 Crown the winner</button>`;judgeRemote()};
 $('#rev').onclick=rev;keyH=enterKey(rev);ansStatus();
 if(NH()&&FI.q.w){const opts=shuffle([FI.q.a,...FI.q.w]);FI.opts=opts;PUB.answer=null;$('#fp').innerHTML=optsBox(opts,'fo')+'<div class="sub">Every team: tap your answer on your phone. 45 seconds!</div>';$('.qcard .sub').textContent='';
  const tok=SCR;const done=()=>{if(tok!==SCR||FI.stage!=='q')return;FI.stage='rev';clearChoice();pub({answer:null});SFX.door();$('#fo'+opts.indexOf(FI.q.a)).classList.add('right');
   S.teams.forEach((_,i)=>{FI.res[i]=FI.ans[i]===FI.q.a});
   $('#fp').insertAdjacentHTML('beforeend',`<div class="judge">${S.teams.map((t,i)=>`<div class="jrow" style="--c:${col(i)}"><span><b>${t.emoji} ${esc(t.name)} · bet ${FI.w[i]}</b><br><span class="tans">${FI.ans[i]?esc(FI.ans[i]):'(no answer)'}</span></span><span class="jres">${FI.res[i]?'✅ +'+FI.w[i]:'❌ −'+FI.w[i]}</span></div>`).join('')}</div><button class="big green" id="apply" onclick="applyFinal()">🏆 Crown the winner</button>`)};
  setChoice(-1,opts,(i,t)=>{FI.ans[t]=opts[i];ansStatus();if(FI.ans.every(Boolean))setTimeout(done,800)},[],FI.q.q,{hint:'The final! Tap your team\'s answer'});
  setTimeout(done,45000)}
 remote({title:FI.q.q,sub:'Teams type their answers on their phones (or on paper)',secret:'Answer: '+FI.q.a,buttons:[{id:'rev',label:'Reveal answer on TV',kind:'go',fn:rev}]})}
function ansStatus(){const el=$('#anslist');if(el&&FI.stage==='q')el.innerHTML=S.teams.map((t,i)=>`<span class="jchip ${FI.ans[i]?'on':''}" style="--c:${col(i)}">${FI.ans[i]?'✅':'✍️'} ${esc(t.name)}</span>`).join('')}
function onAnswer(d){if(NH()||!FI||FI.stage!=='q'||!d||typeof d.text!=='string')return;const r=playerById(d.pid);if(!r||FI.ans[r.ti])return;
 const t=d.text.trim().slice(0,80);if(!t)return;FI.ans[r.ti]=t;SFX.door();ansStatus();pub({answer:{done:FI.ans.map(Boolean)}})}
function judge(i,ok){FI.res[i]=ok;$('#jy'+i).className='ghost'+(ok?' on':'');$('#jn'+i).className='ghost'+(ok?'':' off');$('#apply').disabled=FI.res.some(r=>r===null);judgeRemote()}
function judgeRemote(){const all=!FI.res.some(r=>r===null);remote({title:'Who got it right?',sub:'Answer: '+FI.q.a+' · '+S.teams.map((t,i)=>t.emoji+' '+(FI.ans&&FI.ans[i]?'“'+FI.ans[i]+'”':'(paper)')).join('  '),buttons:[...S.teams.flatMap((t,i)=>[{id:'jy'+i+'_'+FI.res[i],label:(FI.res[i]===true?'✅ ':'')+t.emoji+' Right',kind:'half',color:col(i),fn:()=>judge(i,true)},{id:'jn'+i+'_'+FI.res[i],label:(FI.res[i]===false?'❌ ':'')+t.emoji+' Wrong',kind:'half',color:col(i),fn:()=>judge(i,false)}]),...(all?[{id:'apply',label:'🏆 Crown the winner',kind:'go',fn:applyFinal}]:[])]})}
function applyFinal(){if(FI.res.some(r=>r===null))return;S.teams.forEach((t,i)=>t.score+=FI.res[i]?FI.w[i]:-FI.w[i]);S.played.final=true;save();renderTrack();winner()}
// ---------- host penalty / bonus with a reason, shown big on the TV ----------
const PEN_REASONS=['Cheating','Looking up the answer','Shouting out the answer','Helping another team','Arguing with the host','Bad sportsmanship'];
const BONUS_REASONS=['Christmas spirit','Brilliant answer','Best costume','Funniest answer','Good sportsmanship','Host\'s favourite'];
function penaltyFlow(){const prev={RC,RCFN};const back=()=>{RC={...prev.RC,rv:RC.rv+1};RCFN=prev.RCFN;pushRemote()};
 const step1=()=>remote({title:'⚖️ Penalty or bonus',sub:'Which team?',buttons:[...S.teams.map((t,i)=>({id:'pt'+i,label:t.emoji+' '+t.name,kind:'',color:col(i),fn:()=>step2(i)})),{id:'pc',label:'Cancel',kind:'',fn:back}]});
 const step2=ti=>remote({title:'⚖️ '+S.teams[ti].name,sub:'How many points?',buttons:[...[-5,-10,-20,5,10,20].map(v=>({id:'pv'+v,label:(v<0?'🚨 Take away '+(-v):'🌟 Give '+v),kind:'half',color:v<0?'#d62839':'#1f8a7a',fn:()=>step3(ti,v)})),{id:'pb',label:'◀ Back',kind:'',fn:step1}]});
 const step3=(ti,v)=>remote({title:(v<0?'🚨 ':'🌟 ')+S.teams[ti].name+' '+(v>0?'+':'')+v,sub:'Pick the reason to show on the TV',buttons:[...(v<0?PEN_REASONS:BONUS_REASONS).map((r,k)=>({id:'pr'+k,label:r,kind:'',fn:()=>{applyPenalty(ti,v,r);back()}})),{id:'pb2',label:'◀ Back',kind:'',fn:()=>step2(ti)}]});
 step1()}
function applyPenalty(ti,v,reason){const t=S.teams[ti];award(ti,v);pflash(ti,v);if(v<0)SFX.bang();else SFX.fanfare();
 pub({msg:(v<0?'🚨 Penalty: ':'🌟 Bonus: ')+t.name+' '+(v>0?'+':'')+v+' · '+reason});
 const el=$('#penalty');if(!el)return;el.innerHTML=`<div class="penbox ${v<0?'bad':'good'}" style="--c:${col(ti)}"><div class="pentitle">${v<0?'🚨 PENALTY':'🌟 BONUS'}</div><div class="penteam">${t.emoji} ${esc(t.name)} <b>${v>0?'+':'−'}${Math.abs(v)}</b></div><div class="penreason">${esc(reason)}</div></div>`;
 clearTimeout(applyPenalty.t);applyPenalty.t=setTimeout(()=>{el.innerHTML=''},4500)}
function askEndGame(){const prev={RC,RCFN};
 const cancel=()=>{RC={...prev.RC,rv:RC.rv+1};RCFN=prev.RCFN;pushRemote()};
 remote({title:'🏁 End the game?',sub:'Every screen shows the final scores. You can still go back to the rounds afterwards.',buttons:[{id:'endyes',label:'🏁 Yes, end the game',kind:'bad',fn:()=>winner(true)},{id:'endno',label:'Cancel',kind:'',fn:cancel}]})}
// Fun end-of-game awards from what happened during the game
function awards(){const st=stats(),out=[];const pl=[];S.teams.forEach((t,ti)=>t.players.forEach(p=>{const x=st.p[p.id];if(x)pl.push({p,t,r:x.r,w:x.w,n:x.r+x.w})}));
 const by=(arr,f)=>arr.slice().sort((a,b)=>f(b)-f(a))[0];
 const star=by(pl.filter(x=>x.r>0),x=>x.r*100-x.w);if(star)out.push({e:'⭐',t:'Star player',w:`${star.p.name} (${star.t.name}): ${star.r} right answer${star.r===1?'':'s'}`});
 const sharp=by(pl.filter(x=>x.n>=3&&x!==star),x=>x.r/x.n*1000+x.n);if(sharp&&sharp.r/sharp.n>=.6)out.push({e:'🎯',t:'Sharpshooter',w:`${sharp.p.name}: ${Math.round(sharp.r/sharp.n*100)}% right`});
 const th=S.teams.map(t=>({t,n:st.steals[t.id]||0})).sort((a,b)=>b.n-a.n)[0];if(th&&th.n>0)out.push({e:'🦹',t:'Master thieves',w:`${th.t.name}: ${th.n} steal${th.n===1?'':'s'}`});
 if(st.best){const t=S.teams.find(t=>t.id===st.best.tid);if(t)out.push({e:'🚀',t:'Round of the night',w:`${t.name}: +${st.best.pts} in ${st.best.round}`})}
 if(st.art){let bp=null,bv=0;for(const [pid,v] of Object.entries(st.art)){if(v>bv){const r=playerById(pid);if(r){bp=r;bv=v}}}if(bp&&bv>=2)out.push({e:'🎨',t:'Top artist',w:`${bp.p.name}: ${bv} votes for their drawings`})}
 const brave=by(pl.filter(x=>x.w>=2&&x!==star),x=>x.w);if(brave)out.push({e:'😅',t:'Bravest guesser',w:`${brave.p.name}: ${brave.w} brave wrong answers`});
 return out.slice(0,5)}
function winner(ended){newScreen();Music.stop();if(BZ)BZ.open=false;const r=S.teams.map((t,i)=>({t,i})).sort((a,b)=>b.t.score-a.t.score);const top=r.filter(x=>x.t.score===r[0].t.score);
 SFX.fanfare();setTimeout(SFX.jingle,900);const title=top.length>1?"It's a draw!":r[0].t.name+' win!';
 const aw=awards();
 $('#main').innerHTML=`<div class="info"><div class="bigemo">🏆</div><h1 class="title">${esc(title)}</h1>
 <div class="endgrid ${aw.length?'':'solo'}"><div class="podium">${r.map((x,k)=>`<div class="prank" style="--c:${col(x.i)};animation-delay:${(r.length-1-k)*.5}s"><span class="pn">${['🥇','🥈','🥉'][r.findIndex(y=>y.t.score===x.t.score)]||'🎄'} ${x.t.emoji} ${esc(x.t.name)}</span><span class="ps">${x.t.score}</span></div>`).join('')}</div>
 ${aw.length?`<div class="awards"><div class="awhead">🎖️ The Christmas awards</div>${aw.map((a,k)=>`<div class="award" style="animation-delay:${1.6+k*1.1}s"><span class="awe">${a.e}</span><div><b>${a.t}</b><span>${a.w}</span></div></div>`).join('')}</div>`:''}</div>
 <div class="foot">${top.length>1?`<button class="big" onclick="closest([${top.map(x=>x.i).join(',')}])">⚖️ Tie-break: Closest Wins</button>`:''}<button class="ghost" onclick="toHub()">☰ Back to rounds</button><button class="ghost" onclick="resetGame()">🔄 New game</button></div></div>`;
 const cs=['#ffd166','#e63946','#2a9d8f','#ffffff','#8ecae6'];for(let k=0;k<140;k++){const c=document.createElement('div');c.className='confetti';c.style.left=Math.random()*100+'vw';c.style.background=cs[k%cs.length];c.style.animationDuration=(2.5+Math.random()*3)+'s';c.style.animationDelay=Math.random()*1.5+'s';document.body.appendChild(c);setTimeout(()=>c.remove(),7500)}
 aw.forEach((a,k)=>setTimeout(()=>tone(880+k*110,0,.15,'triangle',.12),(1.6+k*1.1)*1000));
 pub({round:'',phase:'ended',who:null,choice:null,wager:null,answer:null,msg:'🏆 '+title,awards:aw.map(a=>a.e+' '+a.t+': '+a.w)});
 remote({title:'🏆 '+title,sub:top.length>1?'Level on points: play the tie-break':'Merry Christmas!',buttons:[...(top.length>1?[{id:'tb',label:'⚖️ Tie-break: Closest Wins',kind:'go',fn:()=>closest(top.map(x=>x.i))}]:[]),{id:'hub',label:'☰ Back to rounds',kind:'',fn:toHub},{id:'new',label:'🔄 New game',kind:'bad',fn:resetGame}]})}

// Turn rounds: phones just show whose go it is
const turnRound=(name,fn)=>function(...a){pub({round:name,phase:'wait',who:null,msg:'Turn round: watch the TV'});return fn.apply(this,a)};
startDoors=turnRound('Advent Doors',startDoors);startCode=turnRound('Code Breaker',startCode);startCracker=turnRound('Cracker Pass',startCracker);startFamily=turnRound('Family Secrets',startFamily);


// ---------- boot ----------
// A refresh rejoins the same game code (saved in this browser) and, once a game has started, returns to the rounds screen
if(S.started)toHub();else renderSetup();
connectTV();
