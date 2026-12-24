import {daily,plan,reviewGoal,round,covered,advance,mastery,weak,enqueueRetry,dayGroups} from './progress.mjs'
import {schedule,choices,shuffle,dueOrder} from './engine.mjs'
import {buildCloze,canCloze,highlightExample} from './sentence.mjs'
import {organize,readPack,restore,backup,empty,database,tiers} from './data.mjs'
import {packIdFor,createSyncController,mergeProgress,sanitizeForUpload,touchStar,touchGoal,touchReviewGoal,touchSession,stampAll} from './sync.mjs'
const $=s=>document.querySelector(s), main=$('main'), modal=$('dialog')
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;').replaceAll('>','&gt;')
const paths={
 home:'M3 10 12 3 21 10V21H15V14H9V21H3Z',
 study:'M2 5Q7 3 12 6Q17 3 22 5V19Q17 17 12 20Q7 17 2 19ZM12 6V20',
 vocab:'M6 3H20V21H6Q3 21 3 18V6Q3 3 6 3ZM3 18Q3 15 6 15H20M9 3V10L12 8L15 10V3',
 stats:'M4 20V13H8V20ZM10 20V4H14V20ZM16 20V9H20V20Z',
 gear:'M9 4 10 2H14L15 4 18 5 20 5 22 9 20 11V13L22 15 20 19H18L15 20 14 22H10L9 20 6 19H4L2 15 4 13V11L2 9 4 5H6ZM16 12A4 4 0 1 1 8 12A4 4 0 1 1 16 12',
 star:'M12 2 15 8 22 9 17 14 18 21 12 18 6 21 7 14 2 9 9 8Z',
 sound:'M3 9H7L12 5V19L7 15H3ZM16 9Q19 12 16 15M19 6Q25 12 19 18',
 listen:'M3 16V12A9 9 0 0 1 21 12V16M3 14H7V21H5Q3 21 3 19ZM21 14H17V21H19Q21 21 21 19Z',
 play:'M6 4 20 12 6 20Z',close:'M6 6 18 18M18 6 6 18',
 wrong:'M5 3H19V21H5ZM9 9 15 15M15 9 9 15',
 review:'M4 7A9 9 0 1 1 3 15M3 3V9H9M12 7V12L15 14',
 upload:'M3 15V21H21V15M12 16V3M6 9L12 3 18 9',
 cards:'M4 7 2 19 16 22 17 19M8 3H22V17H8ZM12 8H18M12 12H16',
 sentence:'M4 6H20M4 12H14M4 18H18M17 12L21 16L17 20'
}
const icon=(k,on=false)=>`<svg viewBox="0 0 24 24" fill="none" class="${on?'gold':''}" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`
const btn=(act,label,cls='soft',arg='')=>`<button data-act="${act}" data-id="${esc(arg)}" class="${cls}">${label}</button>`
const ib=(act,k,title,id='',on=false)=>`<button aria-label="${title}" data-act="${act}" data-id="${esc(id)}" class="icon">${icon(k,on)}</button>`
const sample=`prepare|준비하다|Please prepare the report by Friday.|금요일까지 보고서를 준비해 주세요.
attend|참석하다|Will you attend the meeting?|회의에 참석하실 건가요?
confirm|확인하다|Please confirm your address.|주소를 확인해 주세요.
deliver|배달하다|We deliver packages daily.|저희는 매일 소포를 배달합니다.
improve|개선하다|We aim to improve our service.|저희는 서비스를 개선하고자 합니다.
request|요청하다|You can request a refund.|환불을 요청할 수 있습니다.
afford|감당할 수 있다|We can afford a larger office.|우리는 더 큰 사무실을 얻을 여유가 있습니다.
postpone|연기하다|They postponed the concert.|그들은 공연을 연기했습니다.
apply for|지원하다|I will apply for the position.|그 직무에 지원할 예정입니다.
look into|조사하다|We will look into the issue.|문제를 조사하겠습니다.
receipt|영수증|Keep your receipt.|영수증을 보관하세요.
deadline|마감일|The deadline is tomorrow.|마감일은 내일입니다.
appointment|약속|I have a dentist’s appointment.|치과 예약이 있습니다.
branch|지점|This branch opens at nine.|이 지점은 9시에 문을 엽니다.
equipment|장비|The equipment is ready.|장비가 준비됐습니다.
budget|예산|We stayed within our budget.|우리는 예산 내에서 지출했습니다.
invoice|청구서|I sent the invoice yesterday.|어제 청구서를 보냈습니다.
schedule|일정|Can you check the schedule?|일정을 확인해 주실 수 있나요?
benefit|혜택|Free parking is a benefit.|무료 주차는 혜택 중 하나입니다.
venue|행사장|The venue is near the station.|행사장은 역 근처에 있습니다.`.split('\n').map((line,i)=>{
 const [en,ko,example,translation]=line.split('|')
 return {id:'demo'+i,day:1+Math.floor(i/10),tier:'basic',rank:0,en,ko,example,translation,pos:i<10?'v':'n',extra:[]}
})
const tabs={home:'홈',study:'학습',vocab:'단어장',stats:'통계'}
const modes={en:'영어 → 뜻',ko:'뜻 → 영어',cloze:'예문 빈칸',audio:'듣기 → 뜻',spell:'듣기 → 영어',flash:'플래시카드',listen:'자동 듣기'}
const sources={remaining:'이번 회독 미완료',weak:'취약 단어',new:'새 단어',review:'복습할 단어',wrong:'오답 노트',star:'즐겨찾기',all:'전체 단어',random:'무작위'}
const levels={basic:'기초',core:'핵심빈출',score_800:'800점',score_900:'900점',idiom:'이디엄'}
let db,cards,index,p,real,packId=null,sync=null,page='home',timer,notify,seq=0,editRev=0,playing=false,install,locked=false
const cfg={src:'new',mode:'en',day:'',tier:'',count:10}
const filter={find:'',day:'',tier:'',src:'all',sort:'day',hide:'',max:50}
const key=()=>real?'book:'+packId:'demo'
// Only an explicit connect action can grant permission. Background writes cannot revive it.
const grantKey=()=> 'vm-sync:'+packId
let grant=null
function loadGrant(){
 grant=packId?localStorage.getItem(grantKey()):null
 return grant?{enabled:true,accountTag:grant,packId}:null
}
window.addEventListener('storage',e=>{
 if(sync&&packId&&(!e.key||e.key===grantKey()))sync.onPackChanged().catch(fail)
})
function mergeStored(local,stored,validIds,preserveLocalSession=false){
 if(!stored)return local
 return mergeProgress(local,sanitizeForUpload(stored,validIds),validIds,{preserveLocalSession}).merged
}
async function save(preserveSession=page==='run'){
 const targetKey=key(),validIds=index,snapshot=structuredClone(p),rev=++editRev
 const merged=await db.update(targetKey,stored=>mergeStored(snapshot,stored,validIds,preserveSession))
 if(editRev===rev&&key()===targetKey)p=merged
 if(real&&key()===targetKey)sync?.markDirty()
}
const localDate=new Intl.DateTimeFormat('sv-SE')
const date=t=>localDate.format(t)
const row=c=>p.rows[c.id], due=c=>row(c)?.due<=Date.now()
function pool(q){
 const t=Date.now()
 const a=cards.filter(c=>(!q.day||String(c.day)===q.day)&&(!q.tier||q.tier===c.tier)&&
  (q.mode!=='cloze'||canCloze(c))&&
  (q.src==='remaining'?!covered(p,c):q.src==='weak'?weak(row(c)):q.src==='new'?!row(c)?.reps:q.src==='review'?due(c):q.src==='wrong'?row(c)?.miss:q.src==='star'?p.stars[c.id]:true))
 if(q.src==='weak')return a.sort((c,b)=>Number(row(b).miss)-Number(row(c).miss)||row(b).wrong/row(b).reps-row(c).wrong/row(c).reps)
 return q.src==='review'?a.sort((x,y)=>dueOrder(row(x),row(y),t)):q.src==='random'?shuffle(a):a
}
function message(s){
 const el=$('#toast');clearTimeout(notify);el.textContent=s;el.hidden=false;notify=setTimeout(()=>el.hidden=true,3600)
}
const audio=c=>ib('sound','sound','영어 발음 듣기',c.id)
const exampleAudio=c=>ib('soundExample','sound','예문 듣기',c.id)
const star=c=>ib('star','star',p.stars[c.id]?'즐겨찾기 해제':'즐겨찾기 추가',c.id,p.stars[c.id])
const dayName=d=>+d?'DAY '+String(d).padStart(2,'0'):'부록'
function renderHighlightedExample(c){
 return highlightExample(c.example,c.en).map(part=>part.type==='hit'?`<mark class="cloze-hit">${esc(part.value)}</mark>`:esc(part.value)).join('')
}
function detail(c){
 return `<div class="stack"><div class="between"><strong class="word">${esc(c.en)}</strong><div class="row">${audio(c)}${star(c)}</div></div>
 <div><small class="state">${mastery(row(c))} · 응답 ${row(c)?.reps||0}회 · 오답 ${row(c)?.wrong||0}회</small><small>${esc(c.ipa)} ${esc(c.pos)}</small><h3>${esc(c.ko)}</h3>${esc(c.extra.join(' · '))}</div>
 ${c.example?`<div class="example"><div class="example-head"><p>${renderHighlightedExample(c)}</p>${exampleAudio(c)}</div><p class="muted">${esc(c.translation)}</p></div>`:''}
 ${p.notes?.[c.id]?`<p>${esc(p.notes[c.id])}</p>`:''}</div>`
}
function select(k,label,opts,q){
 return `<label>${label}<select data-k="${k}">${Object.entries(opts).sort(([a],[b])=>a===''?-1:b===''?1:a==='0'?1:b==='0'?-1:0).map(([v,x])=>`<option value="${esc(v)}" ${String(q[k])===v?'selected':''}>${esc(x)}</option>`).join('')}</select></label>`
}
function range(q){
 const days=[...new Set(cards.map(c=>c.day))]
 const tags=tiers.filter(t=>cards.some(c=>c.tier===t))
 return `<div class="pair">${select('day','학습 범위',Object.fromEntries([['','전체 DAY'],...days.map(d=>[d,dayName(d)])]),q)}
 ${select('tier','분류',{'':'전체 분류',...Object.fromEntries(tags.map(t=>[t,levels[t]]))},q)}</div>`
}
function track(n,total){
 return `<div class="progress wide"><i style="width:${Math.min(100,n*100/Math.max(total,1))}%"></i></div>`
}
function journey(){
 const groups=dayGroups(cards,p),pass=round(p)
 const done=groups.reduce((a,g)=>a+g.done,0)
 return `<section class="card stack journey">
 <div class="between"><h2>${pass}회독 진도</h2><small>${done.toLocaleString()} / ${cards.length.toLocaleString()}개</small></div>
 ${track(done,cards.length)}
 <small>한 번 이상 답한 단어를 셉니다. 녹색은 완료한 DAY입니다.</small>
 <div class="days">${groups.map(g=>btn('dayInfo',`<b>${dayName(g.day)}</b><span>${g.done===g.total?'✓ 완료':g.done+' / '+g.total}</span>`,g.done===g.total?'soft':g.done?'started':'outline',g.day)).join('')}</div>
 ${done===cards.length?btn('advance',pass+1+'회독 시작','primary'):btn('continuePass',pass+'회독 이어서 학습')}
 </section>`
}
function dayInfo(day){
 const list=cards.filter(c=>c.day===+day)
 const left=list.filter(c=>!covered(p,c)).length
 const parts=tiers.map(t=>[t,list.filter(c=>c.tier===t)]).filter(([,a])=>a.length)
 dialog(dayName(day)+' · '+round(p)+'회독',`<div class="stack">${parts.map(([t,a])=>btn('chooseTier',`<span>${levels[t]}</span><span>${a.filter(c=>covered(p,c)).length} / ${a.length}</span>`,'outline between',day+'|'+t)).join('')}</div>
 ${left?btn('dayLeft','남은 '+left+'개 이어서 학습','primary',day):''}
 ${btn('dayAll','전체 '+list.length+'개 순서대로 학습','soft',day)}
 <small>분류를 누르면 학습 방식과 분량을 선택할 수 있습니다.</small>`)
}
function home(){
 const today=new Date(),counts=daily(p,index)
 const pending=plan(p,counts,pool({src:'new'}),pool({src:'review'}))
 const nextLabel=p.session?'이어서 학습하기':pending.length?'오늘 학습 시작 · '+pending.length+'개':round(p)>1&&pool({src:'remaining'}).length?round(p)+'회독 이어서 학습':'추가 학습 선택'
 const count=pool({src:'review'}).length,wrong=pool({src:'wrong'}).length
 const c=cards[Math.floor((+today-today.getTimezoneOffset()*60000)/86400000)%cards.length]
 const tile=(a,k,b,sub,i)=>btn(a,`<span class="badge b${i}">${icon(k)}</span><span><b>${b}</b><small>${sub}</small></span>`,'tile')
 return `<div class="between top"><h1>오늘의 학습</h1><small>${today.toLocaleDateString('ko-KR',{month:'long',day:'numeric',weekday:'long'})}</small></div>
 <div class="grid"><div class="stack">
 <section class="card hero"><img class="art" src="./books.svg" alt="">
 <div class="goals">
 <div class="between"><b>새 단어</b><strong>${counts.fresh} / ${p.goal}</strong></div>${track(counts.fresh,p.goal)}
 <div class="between"><b>복습</b><strong>${counts.review} / ${reviewGoal(p)||'자율'}</strong></div>${reviewGoal(p)?track(counts.review,reviewGoal(p)):''}
 </div>
 <small>복습 대기 <b>${count}개</b> · 오늘 학습 <b>${counts.today.size}개</b></small>
 ${btn('quick',icon('play')+nextLabel,'primary')}</section>
 <h2>바로 학습</h2><div class="pair">
 ${tile('review','review','복습',count+'개 대기',0)}${tile('wrong','wrong','오답 노트',wrong+'개 다시 보기',2)}
 ${tile('cloze','sentence','예문 빈칸',cards.filter(canCloze).length.toLocaleString()+'개 문장',4)}${tile('flash','cards','플래시카드','뜻 떠올리기',1)}</div>
 <div class="pair">${btn('listen',icon('listen')+'자동 듣기','outline')}${btn('weak','취약 단어 · '+pool({src:'weak'}).length+'개','outline')}</div>
 ${journey()}</div>
 <div class="stack">
 <section class="card stack"><div class="between"><h2>오늘의 단어</h2><span class="tag">${dayName(c.day)}</span></div>${detail(c)}</section>
 <section class="card stack"><div class="between"><h3>${real?'내 데이터팩':'체험 단어장'}</h3><small>${cards.length.toLocaleString()}개</small></div>
 ${btn('pack',icon('upload')+(real?'데이터팩 업데이트':'내 데이터팩 불러오기'),'outline')}</section></div></div>`
}
function setup(){
 const n=pool(cfg).length
 return `<div class="stack narrow"><h1>학습 설정</h1>
 ${p.session?btn('resume','진행 중인 학습 이어서 하기'):''}
 <div class="card stack">${select('mode','학습 방식',modes,cfg)}
 ${select('src','학습 대상',sources,cfg)}${range(cfg)}
 ${select('count','한 번에 학습할 단어',{5:'5개',10:'10개',20:'20개',30:'30개',50:'50개',100:'100개',99999:'전체'},cfg)}
 ${cfg.src==='weak'?'<small>마지막 답이 오답이거나 누적 오답률이 30% 이상인 단어입니다.</small>':''}
 ${cfg.mode==='cloze'?'<small>예문 속 표제어 자리를 빈칸으로 가리고 문맥에 맞는 영단어를 고릅니다. 예문이 있는 단어만 출제됩니다.</small>':''}
 <small>조건에 맞는 단어 ${n.toLocaleString()}개</small>
 <button class="primary" data-act="start" ${n?'':'disabled'}>${n?Math.min(n,cfg.count)+'개 학습 시작':'조건을 변경해 주세요'}</button></div>${journey()}</div>`
}
function vocab(){
 const {random,...options}=sources
 return `<div class="stack"><h1>단어장</h1>
 <input id="search" aria-label="단어 검색" placeholder="영어 또는 뜻 검색" value="${esc(filter.find)}">
 <div class="grid">${range(filter)}<div class="pair">${select('src','상태',options,filter)}${select('sort','정렬',{day:'DAY 순',en:'ABC 순',ko:'가나다순',wrong:'오답률순'},filter)}</div></div>
 <div class="between"><b id="total"></b><div class="row">${btn('hideEn',filter.hide==='en'?'영어 표시':'영어 숨기기')+btn('hideKo',filter.hide==='ko'?'뜻 표시':'뜻 숨기기')}</div></div>
 <div class="card" id="list"></div></div>`
}
function listing(){
 const a=pool(filter).filter(c=>[c.en,c.ko,...c.extra].join(' ').toLowerCase().includes(filter.find.toLowerCase().trim()))
 const rate=c=>row(c)?.wrong/row(c)?.reps||0
 if(filter.sort==='wrong')a.sort((a,b)=>rate(b)-rate(a))
 else if(filter.sort!=='day')a.sort((a,b)=>a[filter.sort].localeCompare(b[filter.sort],'ko'))
 $('#total').textContent=a.length.toLocaleString()+'개'
 $('#list').innerHTML=a.slice(0,filter.max).map(c=>`<div class="entry row">${btn('detail',`<b><small class="state">${dayName(c.day)} · ${mastery(row(c))}</small>${filter.hide==='en'?'•••':esc(c.en)}</b><span>${filter.hide==='ko'?'•••':esc(c.ko)}</span>`,'',c.id)}${star(c)}</div>`).join('')+
 (a.length>filter.max?btn('more','더 보기','wide soft'):!a.length?'조건에 맞는 단어가 없습니다.':'')
}
function stats(){
 const days=Array.from({length:7},(_,i)=>{let d=new Date();d.setDate(d.getDate()+i-6);return date(d)})
 const week=new Map(days.map(d=>[d,new Set()]))
 for(const e of p.events)if(index.has(e.id))week.get(date(e.t))?.add(e.id)
 const totals=days.map(d=>week.get(d).size)
 const metric=(name,v)=>`<div class="card"><small>${name}</small><h2>${v}</h2></div>`
 return `<div class="stack narrow"><h1>학습 통계</h1><div class="pair">
 ${metric('학습한 단어',cards.filter(c=>row(c)?.reps).length+' / '+cards.length)}
 ${metric('누적 정답률',p.events.length?Math.round(p.events.filter(e=>e.ok).length*100/p.events.length)+'%':'—')}
 ${metric('복습 대기',pool({src:'review'}).length+'개')+metric('누적 응답',p.events.length+'회')}</div>
 <section class="card"><h2>최근 7일 학습 단어</h2><div class="chart">${days.map((d,i)=>`<div>${totals[i]}<div class="bar" style="height:${3+totals[i]*110/Math.max(1,...totals)}px"></div><small>${+d.slice(-2)}일</small></div>`).join('')}</div></section></div>`
}
const current=()=>index.get(p.session.ids[p.session.i])
function prepare(){
 const s=p.session
 s.answer=null;s.open=false;s.options=[]
 if(!['flash','listen'].includes(s.mode)){
   s.options=choices(current(),cards,new Set(s.history.flat()))
   s.history.push(s.options.filter(k=>k!==current().id))
   s.history=s.history.slice(-5)
 }
}
async function begin(a,mode){
 if(!a.length)return message('학습할 단어가 없습니다.')
 if(p.session&&!confirm('진행 중인 학습을 마치고 새로 시작할까요? 채점 기록은 유지됩니다.'))return
 p.session={mode,ids:a.map(c=>c.id),i:0,history:[],wrong:[]}
 prepare();touchSession(p,Date.now());await save(true);go('run');playPrompt()
}
function study(){
 const s=p.session,c=current(),heard=['spell','audio'].includes(s.mode),clozeMode=s.mode==='cloze',en=['ko','spell','cloze'].includes(s.mode)
 const head=`<div class="between">${ib('home','close','홈으로')}<b>${s.wrong.includes(c.id)&&s.ids.indexOf(c.id)<s.i?'오답 재도전':modes[s.mode]}</b><small>${s.i+1} / ${s.ids.length}</small>${star(c)}</div>
 <div class="progress wide"><i style="width:${(s.i+1)*100/s.ids.length}%"></i></div>`
 let body
 const info=`<section class="card">${detail(c)}</section>`
 if(s.mode==='listen')body=info+`<div class="row">${btn('prev','이전')+btn('toggle',playing?'일시정지':'재생','primary')+btn('next',s.i===s.ids.length-1?'종료':'다음')}</div><small>화면을 켠 상태에서 재생하세요. 기기에 영어와 한국어 음성이 필요합니다.</small>`
 else if(s.answer){
   const ok=s.answer>=2
   body=`<h2 class="${ok?'ok':'bad'} center">${ok?'정답이에요':'다시 기억해 봐요'}</h2>${info}
   ${s.options.length?`<details class="card"><summary>${s.pick==='?'?'모르겠음':esc('내 선택 · '+(en?index.get(s.pick).en:index.get(s.pick).ko))} · 보기 해설</summary>${s.options.map(id=>`<p class="${id===c.id?'ok':id===s.pick?'bad':''}">${esc(index.get(id).en)} · ${esc(index.get(id).ko)}</p>`).join('')}</details>`:''}
   ${btn('next',s.i===s.ids.length-1?'학습 결과 보기':'다음 단어','primary')}`
 }else if(!s.options.length){
   body=s.open?info+`<div class="pair">${['모름','어려움','기억함','쉬움'].map((v,i)=>btn('grade',v,i===0?'bad':'soft',i+1)).join('')}</div>`:
   `<div class="card center"><h2 class="word">${esc(c.en)}</h2>${audio(c)}</div>${btn('show','뜻 확인하기','primary')}`
 }else if(clozeMode){
   const cl=buildCloze(c)
   const promptHtml=cl.matched
     ? `<p class="cloze-sent">${cl.parts.map(part=>part.type==='blank'?'<span class="cloze-blank" aria-label="빈칸">______</span>':esc(part.value)).join('')}</p>`
     : `<span class="word">${esc(c.ko)}</span>`
   const hintHtml=c.translation
     ? (s.open?`<p class="cloze-hint">${esc(c.translation)}</p>`:`<div class="row" style="margin-top:10px">${btn('showHint','해석 힌트 보기','soft')}</div>`)
     : ''
   body=`<div class="card">${promptHtml}${hintHtml}</div>`+
   [...s.options,'?'].map((id,i)=>btn('pick',`<b>${i+1}</b>${id==='?'?'모르겠음':esc(index.get(id).en)}`,'outline option',id)).join('')
 }else{
   body=`<div class="card center">${heard?btn('sound',icon('sound')+' 다시 듣기','soft',c.id):`<span class="word">${esc(en?c.ko:c.en)}</span> ${en?'':audio(c)}`}</div>`+
   [...s.options,'?'].map((id,i)=>btn('pick',`<b>${i+1}</b>${id==='?'?'모르겠음':esc(en?index.get(id).en:index.get(id).ko)}`,'outline option',id)).join('')+
   (heard?btn('fallback','소리가 안 들리면 카드로 전환','muted'):'')
 }
 return `<div class="narrow stack study">${head+body}</div>`
}
function render(){
 document.body.classList.toggle('focus',page==='run')
 $('nav').innerHTML=Object.entries(tabs).map(([k,v])=>btn(k,icon(k)+v,page===k?'on':'')).join('')
 $('#gear').innerHTML=icon('gear')
 main.innerHTML=({home,study:setup,stats,vocab,run:study})[page]()
 if(page==='vocab')listing()
}
function stop(){
 ++seq;clearTimeout(timer);playing=false;window.speechSynthesis?.cancel()
}
function go(to){stop();page=to;render();window.scrollTo(0,0)}
function speakText(txt,lang='en-US'){
 stop()
 if(!txt)return
 if(!window.speechSynthesis)return message('이 브라우저는 음성 재생을 지원하지 않습니다.')
 const id=seq,u=new SpeechSynthesisUtterance(txt)
 u.lang=lang;u.rate=.92
 const vs=speechSynthesis.getVoices()
 u.voice=vs.find(v=>v.localService&&v.lang===lang)||vs.find(v=>v.lang===lang)||null
 u.onerror=()=>{if(seq===id){stop();render();message('음성을 재생하지 못했습니다. 기기의 음성을 확인해 주세요.')}}
 speechSynthesis.speak(u)
}
function speak(c,auto=false){
 stop()
 if(!window.speechSynthesis)return message('이 브라우저는 음성 재생을 지원하지 않습니다.')
 const id=seq, parts=[[c.en,'en-US']]
 if(auto){playing=true;render();parts.push([c.ko.replace(/~[의를을]?|\bSS?\b|[①-⑳]/g,' '),'ko-KR'])}
 function run(){
   if(seq!==id)return
   if(!parts.length){if(auto)timer=setTimeout(()=>action('next').catch(fail),1100);return}
   const [txt,lang]=parts.shift(),u=new SpeechSynthesisUtterance(txt)
   u.lang=lang;u.rate=.92
   const vs=speechSynthesis.getVoices()
   u.voice=vs.find(v=>v.localService&&v.lang===lang)||vs.find(v=>v.lang===lang)||null
   u.onend=run;u.onerror=()=>{if(seq===id){stop();render();message('음성을 재생하지 못했습니다. 기기의 음성을 확인해 주세요.')}}
   speechSynthesis.speak(u)
 }
 run()
}
function playPrompt(){
 const m=p.session.mode
 if(['audio','spell','listen'].includes(m))speak(current(),m==='listen')
}
function dialog(title,content){
 modal.innerHTML=`<div class="stack"><div class="between"><h2>${title}</h2>${ib('close','close','닫기')}</div>${content}</div>`
 if(!modal.open)modal.showModal()
}
function syncSection(){
 const st=sync?sync.getState():{connected:false,status:'disconnected',error:null,revision:null,lastSyncedAt:null,dirty:false,packId:null,allowed:false,real}
 if(!real)return `<div class="between"><h3>자동 동기화</h3><span class="tag muted">비활성</span></div><small>자동 동기화는 내 데이터팩을 불러온 뒤 사용할 수 있습니다.</small>`
 if(!st.allowed)return `<div class="between"><h3>자동 동기화</h3><span class="tag bad">사용 불가</span></div><small>자동 동기화는 HTTPS 또는 로컬 주소(localhost/127.0.0.1)에서만 사용할 수 있습니다.</small>`
 if(!st.connected){
   return `<div class="between"><h3>자동 동기화</h3><span class="tag muted">연결 안 됨</span></div>
   <small>같은 데이터팩을 사용하는 기기끼리 학습 기록만 자동으로 동기화합니다. 단어 데이터팩은 업로드되지 않습니다.</small>
   <small>같은 ChatGPT 계정으로 로그인한 기기마다 한 번씩 연결하세요. 기존 기록과 메모가 합쳐집니다.</small>
   ${st.error?`<small class="sync-msg bad">${esc(st.error)}</small>`:''}
   ${btn('syncConnect','자동 동기화 연결','soft')}`
 }
 const labels={
   syncing:['동기화 중…',''],
   synced:['동기화됨'+(st.lastSyncedAt?' · '+new Date(st.lastSyncedAt).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit',second:'2-digit'}):''),'ok'],
   offline:['오프라인 · 기기에 저장됨','muted'],
   auth_error:['인증 실패','bad'],
   error:['동기화 오류','bad'],
   idle:['대기 중','']
 }
 const [label,cls]=labels[st.status]||['대기 중','']
 const retry=st.status==='error'||st.status==='auth_error'
 return `<div class="between"><h3>자동 동기화</h3><span class="tag ${cls}">${esc(label)}</span></div>
 <small>데이터팩 ${esc((st.packId||'').slice(0,8))}… · 리비전 ${st.revision??0}${st.dirty?' · 저장 대기':''}</small>
 ${st.error?`<small class="sync-msg bad">${esc(st.error)}</small>`:''}
 <div class="row">${btn('syncNow',retry?'다시 시도':'지금 동기화','soft')}${btn('syncDisconnect','연결 해제','outline')}</div>`
}
function updateSyncUi(st){
 const gear=$('#gear')
 if(gear){
   gear.classList.toggle('sync-ok',Boolean(st.connected&&(st.status==='synced'||st.status==='syncing')))
   gear.classList.toggle('sync-err',Boolean(st.connected&&(st.status==='error'||st.status==='auth_error')))
   gear.title=st.connected?(st.error||'자동 동기화 연결됨'):'설정'
 }
 const box=$('#syncBox')
 if(modal.open&&box)box.innerHTML=syncSection()
}
function settings(){
 dialog('설정',`<label>하루 새 단어 목표<input required type="number" min="1" max="100" id="goal" value="${p.goal}"></label>
 <label>하루 복습 목표 (0은 자율)<input required type="number" min="0" max="100" id="reviewGoal" value="${reviewGoal(p)}"></label>
 <small>오늘 처음 배운 단어는 새 단어로, 이전에 배운 단어는 복습으로 하루 한 번씩 셉니다. 오답은 같은 세션에서 한 번 더 출제합니다.</small>
 ${btn('goal','목표 저장')+btn('pack','데이터팩 불러오기','outline')}
 <small>텍스트가 포함된 ZIP 또는 text_entries.json을 선택하세요. 파일은 기기에 저장됩니다.</small>
 <div id="syncBox" class="sync-box stack">${syncSection()}</div>
 ${btn('export','웹 학습 기록 내보내기','outline')+btn('import','Android 또는 웹 기록 가져오기','outline')}
 <small>자동 동기화를 연결하지 않으면 기기마다 기록이 따로 저장됩니다. 사이트 데이터를 지우기 전에 백업하세요. 음성 재생은 기기 설정에 따라 온라인 음성을 사용할 수 있습니다.</small>
 ${install?btn('install','홈 화면에 설치'):''}
 <small>브라우저 메뉴 또는 공유에서 ‘홈 화면에 추가’를 선택할 수 있습니다.</small>`)
}
function choose(pack){
 const input=document.createElement('input')
 input.type='file';input.accept=pack?'.zip,.json':'.json'
 input.onchange=async()=>{
  const f=input.files[0]
  if(!f||locked)return
  locked=true
  try{
    message('파일을 확인하고 있어요…')
    if(pack){
      const next=await readPack(f)
      const nextId=await packIdFor(next)
      if(!confirm(`학습 가능한 단어 ${next.length}개를 불러올까요? 기록과 이어하기는 데이터팩별로 보관됩니다.`))return
      sync.destroy()
      editRev++
      await db.put({cards:next})
      const state=await db.update('book:'+nextId,cur=>cur||empty())
      cards=next;real=true;p=state;index=new Map(cards.map(c=>[c.id,c]))
      packId=nextId
      cfg.day=cfg.tier=filter.tier=filter.day=''
      await sync?.onPackChanged()
    }else{
      const state=await restore(f,index)
      if(!confirm(`단어 ${Object.keys(state.rows).length}개, 응답 ${state.events.length}건, 즐겨찾기 ${Object.keys(state.stars).length}개로 현재 웹 기록을 교체할까요?`))return
      stampAll(state,Date.now())
      editRev++
      await db.put({[key()]:state});p=state
      if(real)sync?.markDirty()
    }
    go('home');message('불러왔습니다.')
  }catch(e){message(e.message)}finally{locked=false}
 }
 input.click()
}
async function action(a,id){
 const s=p.session
 if(Object.hasOwn(tabs,a))return go(a)
 switch(a){
 case 'close':modal.close();stop();break
 case 'settings':if(playing){stop();render()}settings();break
 case 'goal':{
   const goal=Number($('#goal').value)
   if(!goal||!Number.isInteger(goal)||goal<1||goal>100)return $('#goal').reportValidity()
   if(!$('#reviewGoal').reportValidity())return
   const rg=Number($('#reviewGoal').value),now=Date.now()
   if(goal!==p.goal)touchGoal(p,now)
   if(rg!==reviewGoal(p)||p.reviewGoal===undefined)touchReviewGoal(p,now)
   p.goal=goal;p.reviewGoal=rg;await save();modal.close();render();break
 }
 case 'syncConnect':{

   try{
     const response=await fetch('/api/account',{credentials:'same-origin',cache:'no-store',redirect:'error'})
     if(!response.ok)throw Error('ChatGPT 로그인 상태를 확인해 주세요.')
     const {tag}=await response.json()
     localStorage.setItem(grantKey(),tag)
     grant=tag
     try{
       if(!await sync.connect(tag))throw Error('연결이 취소되었습니다.')
     }catch(error){
       if(localStorage.getItem(grantKey())===tag)localStorage.removeItem(grantKey())
       throw error
     }
     message('자동 동기화가 연결되었습니다.')
   }catch(e){
     message(e.message)
   }
   updateSyncUi(sync.getState())
   break
 }
 case 'syncNow':{
   const ok=await sync.syncNow({forceGet:true})
   if(ok)message('동기화를 완료했습니다.')
   else if(sync.getState().error)message(sync.getState().error)
   updateSyncUi(sync.getState())
   break
 }
 case 'syncDisconnect':{
   if(!confirm('자동 동기화 연결을 해제할까요? 이 기기의 학습 기록은 유지됩니다.'))break
   localStorage.removeItem(grantKey())
   grant=null
   await sync.disconnect()
   message('자동 동기화 연결이 해제되었습니다.')
   updateSyncUi(sync.getState())
   break
 }
 case 'pack':case 'import':modal.close();stop();choose(a==='pack');break
 case 'export':{
   const link=document.createElement('a')
   link.href=URL.createObjectURL(new Blob([await backup(p)],{type:'application/json'}))
   link.download='VocaMaster-web-'+date(Date.now())+'.json';link.click()
   setTimeout(()=>URL.revokeObjectURL(link.href),30000);break
 }
 case 'install':await install.prompt();install=null;settings();break
 case 'quick':{
   if(s)return go('run')
   const list=plan(p,daily(p,index),pool({src:'new'}),pool({src:'review'}))
   if(!list.length){
     if(round(p)>1&&pool({src:'remaining'}).length)return begin(pool({src:'remaining'}).slice(0,p.goal),'en')
     Object.assign(cfg,{src:pool({src:'review'}).length?'review':pool({src:'remaining'}).length?'remaining':'all',mode:'en',day:'',tier:'',count:10})
     return go('study')
   }
   return begin(list,'en')
 }
 case 'advance':
   if(s)return message('진행 중인 학습을 완료한 뒤 다음 회독을 시작하세요.')
   if(confirm('기존 성적과 복습 일정을 유지하고 다음 회독을 시작할까요?')&&advance(p,cards)){await save();go('home')}
   break
 case 'dayInfo':dayInfo(id);break
 case 'dayAll':case 'dayLeft':case 'continuePass':case 'chooseTier':{
   if(modal.open)modal.close()
   if(a==='continuePass'&&s)return go('run')
   const [day,tier='']=String(id||'').split('|')
   Object.assign(cfg,{day,tier,mode:'en',src:['dayAll','chooseTier'].includes(a)?'all':'remaining',count:a==='continuePass'?p.goal:99999})
   if(a==='chooseTier')return go('study')
   return begin(pool(cfg).slice(0,cfg.count),'en')
 }
 case 'resume':go('run');break
 case 'weak':case 'flash':case 'review':case 'wrong':case 'listen':case 'cloze':
   Object.assign(cfg,{count:10,day:'',tier:'',src:['flash','listen','cloze'].includes(a)?'all':a,mode:['flash','listen','cloze'].includes(a)?a:'en'})
   go('study');break
 case 'start':return begin(pool(cfg).slice(0,+cfg.count),cfg.mode)
 case 'detail':dialog(dayName(index.get(id).day),detail(index.get(id)));break
 case 'sound':if(playing){stop();render()}speak(index.get(id));break
 case 'soundExample':if(playing){stop();render()}speakText(index.get(id)?.example,'en-US');break
 case 'toggle':if(playing){stop();render()}else speak(current(),true);break
 case 'star':{
   const on=!p.stars[id]
   if(on)p.stars[id]=true;else delete p.stars[id]
   touchStar(p,id,on,Date.now())
   await save();render();if(modal.open)dialog(dayName(index.get(id).day),detail(index.get(id)));break
 }
 case 'more':filter.max+=50;listing();break
 case 'hideEn':case 'hideKo':{
   const k=a.slice(4).toLowerCase();filter.hide=filter.hide===k?'':k;render();break
 }
 case 'fallback':stop();s.options=[];s.mode='flash';touchSession(p,Date.now());await save(true);render();break
 case 'show':case 'showHint':if(!s)return;s.open=true;touchSession(p,Date.now());await save(true);render();break
 case 'pick':case 'grade':{
   if(!s||s.answer)return
   stop()
   const c=current(),g=a==='grade'?+id:id===c.id?3:1,t=Date.now()
   s.answer=g;s.pick=a==='pick'?id:undefined
   if(g===1)enqueueRetry(s,c.id)
   if(round(p)>1){p.visited??={};p.visited[c.id]=true}
   p.rows[c.id]=schedule(row(c),g,t);p.events.push({t,id:c.id,ok:g!==1})
   touchSession(p,t)
   await save(true);render();scrollTo(0,0);break
 }
 case 'prev':case 'next':{
   if(!s)return
   const auto=playing
   stop();s.i=Math.max(0,s.i+(a==='prev'?-1:1))
   if(s.i>=s.ids.length){
     p.session=null;touchSession(p,Date.now());await save(true);go('home')
     const unique=new Set(s.ids).size
     const remaining=s.wrong.filter(id=>p.rows[id]?.miss).length
     dialog('학습 완료',`<h2>${s.mode==='listen'?unique+'개 듣기 완료':'첫 시도 '+(unique-s.wrong.length)+' / '+unique+'개 정답'}</h2>${s.wrong.length?`<p>재도전 성공 ${s.wrong.length-remaining}개 · 남은 오답 ${remaining}개</p>`:''}${remaining?btn('wrong','오답 노트 학습'):''}${btn('close','확인','primary')}`)
   }else{
     prepare();touchSession(p,Date.now());await save(true);render();scrollTo(0,0)
     if(s.mode!=='listen'||auto)playPrompt()
   }
   break
 }
 }
}
function fail(e){stop();message('저장 또는 실행 실패 · '+e.message)}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-act]')
 if(!b||locked||!db)return
 locked=true
 try{
   if(b.dataset.act==='wrong'&&modal.open)modal.close()
   await action(b.dataset.act,b.dataset.id)
 }catch(e){
   fail(e);editRev++;p=await db.get(key())||empty();go('home')
 }finally{locked=false}
})
document.addEventListener('change',e=>{
 if(e.target.dataset.k){
   const q=page==='vocab'?filter:cfg
   q[e.target.dataset.k]=e.target.value;filter.max=50;render()
 }
})
document.addEventListener('input',e=>{
 if(e.target.id==='search'){filter.find=e.target.value;filter.max=50;listing()}
})
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();install=e})
window.addEventListener('pagehide',stop)
window.addEventListener('pageshow',e=>{if(e.persisted&&db)render()})
window.addEventListener('focus',()=>sync?.onFocus())
document.addEventListener('visibilitychange',()=>sync?.onVisibilityChange())
window.addEventListener('online',()=>sync?.onOnline())
window.addEventListener('offline',()=>sync?.onOffline())
async function boot(){
 db=await database()
 const saved=await db.get('cards')
 cards=saved?organize(saved):sample;real=!!saved
 index=new Map(cards.map(c=>[c.id,c]))
 if(real)packId=await packIdFor(cards)
 p=await db.get(key())
 if(real&&!p){
   const legacy=await db.get('book')
   p=await db.update(key(),cur=>cur||legacy||empty())
 }
 p??=empty()
 sync=createSyncController({
   getPackId:()=>real?packId:null,
   getValidIds:()=>index,
   getLocal:()=>p,
   isStudyActive:()=>page==='run'||locked&&!!p.session,
   applyMerged:async merged=>{
     const targetKey=key(),validIds=index,rev=editRev,keepSession=page==='run'||locked&&!!p.session
     const saved=await db.update(targetKey,stored=>mergeStored(merged,stored,validIds,keepSession))
     if(editRev===rev&&key()===targetKey){
       p=saved
       if(page!=='run')render()
     }
   },
   loadConfig:loadGrant,
   saveConfig:async()=>{},
   fetchImpl:(url,options)=>{
     if(!grant||localStorage.getItem(grantKey())!==options.headers['X-VM-Account']){
       throw Error('이 기기에서 동기화 연결이 해제되었습니다.')
     }
     return fetch(url,options)
   },
   onStateChange:updateSyncUi
 })
 render()
 sync.init().catch(()=>{})
 if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>message('오프라인 저장 실패 · 인터넷 연결을 확인해 주세요.'))
}
boot().catch(e=>main.textContent='저장소를 열 수 없습니다. '+e.message)
