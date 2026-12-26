import {daily,plan,reviewGoal,round,covered,advance,mastery,weak,enqueueRetry,dayGroups} from './progress.mjs'
import {schedule,choices,shuffle,dueOrder} from './engine.mjs'
import {buildCloze,canCloze,highlightExample} from './sentence.mjs'
import {ACCENTS,RATES,loadSpeechPrefs,saveSpeechPrefs,resolveAccent,pickVoice,koreanSpeechRate,buildKoreanMeaningText,buildKoreanTranslationText,buildAutoListenQueue,evaluateDictation,hintPattern,pronunciationScore,speechRecognitionCtor} from './speech.mjs'
import {EXAM_PRESETS,EXAM_KINDS,generateExam,gradeExam,formatClock,recordExamHistory} from './exam.mjs'
import {SAMPLE_GRAMMAR_PACK,normalizeGrammarPack,readGrammarPack,grammarPackId,emptyGrammarProgress,buildGrammarChoicePrompt,buildWordLookup,findLinkedCards,findSentencesForCard} from './grammar.mjs'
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
 sentence:'M4 6H20M4 12H14M4 18H18M17 12L21 16L17 20',
 mic:'M12 3A3 3 0 0 1 15 6V12A3 3 0 0 1 9 12V6A3 3 0 0 1 12 3ZM19 10V12A7 7 0 0 1 5 12V10M12 19V22M8 22H16',
 exam:'M12 7V12L15 14M12 22A9 9 0 1 1 12 4A9 9 0 0 1 12 22ZM9 2H15'
}
const icon=(k,on=false)=>`<svg viewBox="0 0 24 24" fill="none" class="${on?'gold':''}" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`
const btn=(act,label,cls='soft',arg='')=>`<button type="button" data-act="${act}" data-id="${esc(arg)}" class="${cls}">${label}</button>`
const ib=(act,k,title,id='',on=false)=>`<button type="button" aria-label="${title}" title="${title}" data-act="${act}" data-id="${esc(id)}" class="icon">${icon(k,on)}</button>`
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
const tabs={home:'홈',study:'학습',exam:'모의시험',vocab:'단어장',stats:'통계'}
const modes={en:'영어 → 뜻',delay:'지연 객관식',ko:'뜻 → 영어',cloze:'예문 빈칸',dictation:'받아쓰기',audio:'듣기 → 뜻',spell:'듣기 → 영어',flash:'플래시카드',listen:'자동 듣기'}
const sources={remaining:'이번 회독 미완료',weak:'취약 단어',new:'새 단어',review:'복습할 단어',wrong:'오답 노트',star:'즐겨찾기',all:'전체 단어',random:'무작위'}
const levels={basic:'기초',core:'핵심빈출',score_800:'800점',score_900:'900점',idiom:'이디엄'}
let db,cards,index,p,real,packId=null,sync=null,page='home',timer,notify,seq=0,editRev=0,playing=false,install,locked=false
let speechPrefs=loadSpeechPrefs(),speechTurn=0,recog=null,pronState=null,dictationFeedback=null
const examCfg={presetId:'mini',day:'',tier:'',applyFsrs:true}
let activeExam=null,examResult=null,examHistory=[],examTimer=null
const examKey=()=>real?'exams:'+packId:'exams:demo'
let grammarPack=SAMPLE_GRAMMAR_PACK,grammarReal=false,grammarId='sample',gp=emptyGrammarProgress(),wordLookup=new Map()
let grammarImages={},grammarUrls=new Map(),activeFormulaId=''
const grammarCfg={unit:'1',formula:''}
let grammarSession=null
const grammarProgKey=()=>grammarReal?'grammarProg:'+grammarId:'grammarProg:sample'
function clearGrammarUrls(){for(const u of grammarUrls.values())URL.revokeObjectURL(u);grammarUrls.clear()}
function grammarImgUrl(rel){
 if(!rel||!grammarImages?.[rel])return ''
 if(!grammarUrls.has(rel))grammarUrls.set(rel,URL.createObjectURL(grammarImages[rel]))
 return grammarUrls.get(rel)
}
const cfg={src:'new',mode:'en',day:'',tier:'',count:10}
const filter={find:'',day:'',tier:'',src:'all',sort:'day',hide:'',max:50}
const THEME_KEY='vm-theme'
let themePref=(()=>{try{const v=localStorage.getItem(THEME_KEY);return ['auto','light','dark'].includes(v)?v:'auto'}catch{return 'auto'}})()
function applyTheme(next=themePref){
 themePref=['auto','light','dark'].includes(next)?next:'auto'
 try{localStorage.setItem(THEME_KEY,themePref)}catch{}
 if(themePref==='auto')document.documentElement.removeAttribute('data-theme')
 else document.documentElement.dataset.theme=themePref
 const isDark=themePref==='dark'||(themePref==='auto'&&window.matchMedia?.('(prefers-color-scheme: dark)').matches)
 document.querySelector('meta[name="theme-color"]')?.setAttribute('content',isDark?'#162422':'#146453')
}
applyTheme(themePref)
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
const slowAudio=c=>btn('soundSlow','0.7x','soft chip',c.id)
const exampleAudio=c=>ib('soundExample','sound','예문 듣기',c.id)
const meaningAudio=c=>buildKoreanMeaningText(c)?ib('soundMeaning','sound','단어 뜻 한국어 듣기',c.id):''
const translationAudio=c=>buildKoreanTranslationText(c)?ib('soundTranslation','sound','예문 뜻 한국어 듣기',c.id):''
const pronBtn=c=>speechRecognitionCtor(window)?ib('pronCheck','mic','발음 따라 말하기 체크',c.id):''
const star=c=>ib('star','star',p.stars[c.id]?'즐겨찾기 해제':'즐겨찾기 추가',c.id,p.stars[c.id])
const dayName=d=>+d?'DAY '+String(d).padStart(2,'0'):'부록'
function renderHighlightedExample(c){
 return highlightExample(c.example,c.en).map(part=>part.type==='hit'?`<mark class="cloze-hit">${esc(part.value)}</mark>`:esc(part.value)).join('')
}
function detail(c){
 const pr=pronState&&pronState.id===c.id?pronState:null
 const prHtml=pr?`<div class="pron-res ${pr.listening?'':' '+(pr.passed?'ok':'bad')}">${pr.listening?'듣고 있어요… 영어로 말해 보세요':`인식: "${esc(pr.bestTranscript||'—')}" · 유사도 ${pr.score}% (${pr.passed?'통과':'다시 시도'})`}</div>`:''
 const linkedSentences=findSentencesForCard(c,grammarPack,3)
 const linkedHtml=linkedSentences.length?`<div class="linked-box"><small><b>연계 구문 예문 (${esc(grammarPack.book_title)})</b></small>${linkedSentences.map(s=>`<div class="linked-item"><div class="between"><small class="tag">공식 ${esc(s.formula||'-')} · #${s.num}</small>${ib('soundGrammarText','sound','구문 예문 듣기',s.id)}</div><p>${highlightExample(s.en,c.en).map(part=>part.type==='hit'?`<mark class="cloze-hit">${esc(part.value)}</mark>`:esc(part.value)).join('')}</p><small>${esc(s.ko)}</small></div>`).join('')}</div>`:''
 return `<div class="stack"><div class="between"><strong class="word">${esc(c.en)}</strong><div class="row">${audio(c)}${slowAudio(c)}${pronBtn(c)}${star(c)}</div></div>
 ${prHtml}
 <div><small class="state">${mastery(row(c))} · 응답 ${row(c)?.reps||0}회 · 오답 ${row(c)?.wrong||0}회</small><small>${esc(c.ipa)} ${esc(c.pos)}</small><div class="meaning-head"><div><h3>${esc(c.ko)}</h3>${c.extra?.length?`<p class="extra-ko">${esc(c.extra.join(' · '))}</p>`:''}</div>${meaningAudio(c)}</div></div>
 ${(c.example||c.translation)?`<div class="example">${c.example?`<div class="example-head"><p>${renderHighlightedExample(c)}</p>${exampleAudio(c)}</div>`:''}${c.translation?`<div class="example-head example-ko"><p class="muted">${esc(c.translation)}</p>${translationAudio(c)}</div>`:''}</div>`:''}
 ${linkedHtml}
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
 ${tile('cloze','sentence','예문 빈칸',cards.filter(canCloze).length.toLocaleString()+'개 문장',4)}${tile('dictation','mic','받아쓰기','발음 듣고 타이핑',3)}</div>
 <div class="pair">${btn('flash',icon('cards')+'플래시카드','outline')}${btn('listen',icon('listen')+'자동 듣기','outline')}</div>
 <div class="pair">${btn('exam',icon('exam')+'토익 모의시험','soft')}${btn('weak','취약 단어 · '+pool({src:'weak'}).length+'개','outline')}</div>
 ${journey()}</div>
 <div class="stack">
 <section class="card stack"><div class="between"><h2>구문·어법 연계학습</h2><span class="tag">${grammarPack.sentences.length}문장</span></div>
 <small><b>${esc(grammarPack.book_title)}</b> · 어법 2지선다 ${grammarPack.sentences.filter(s=>s.choice).length}문항 · 단어장 크로스링크</small>
 <div class="row">${btn('grammar','구문 학습 열기','primary')}${btn('grammarPack','구문 팩 불러오기','outline')}</div></section>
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
 ${cfg.mode==='delay'?'<small>영어 단어를 보고 뜻을 떠올려 보세요. 3초 뒤에 한국어 보기가 나타납니다.</small>':''}
 ${cfg.mode==='flash'?'<small>10장씩 뜻을 확인한 뒤 객관식으로 테스트합니다. 틀린 단어만 모두 맞힐 때까지 반복합니다.</small>':''}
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
 <section class="card"><h2>최근 7일 학습 단어</h2><div class="chart">${days.map((d,i)=>`<div>${totals[i]}<div class="bar" style="height:${3+totals[i]*110/Math.max(1,...totals)}px"></div><small>${+d.slice(-2)}일</small></div>`).join('')}</div></section>
 ${examHistory.length?`<section class="card stack"><h2>최근 토익 모의시험</h2>${examHistory.slice(0,5).map(h=>`<div class="between"><span><b>${esc(h.label)}</b> <small>${new Date(h.t).toLocaleDateString('ko-KR')}</small></span><span><b>${h.accuracy}%</b> (${h.correct}/${h.total}) · 예상 ${h.estimatedScore}점</span></div>`).join('')}</section>`:''}</div>`
}
function stopExamTimer(){clearInterval(examTimer);examTimer=null}
function startExamTimer(){
 stopExamTimer()
 examTimer=setInterval(()=>{
   if(!activeExam||activeExam.submitted||page!=='examRun'){stopExamTimer();return}
   const left=Math.max(0,Math.ceil((activeExam.deadlineAt-Date.now())/1000))
   const el=$('#examClock')
   if(el){el.textContent=formatClock(left);el.classList.toggle('bad',left<=60)}
   if(left<=0){stopExamTimer();submitExam(true).catch(fail)}
 },500)
}
async function submitExam(auto=false){
 if(!activeExam||activeExam.submitted)return
 stopExamTimer()
 activeExam.submitted=true
 const now=Date.now()
 const res=gradeExam(activeExam,index,now)
 examResult=res
 if(activeExam.applyFsrs){
   for(const item of res.items){
     const c=index.get(item.id)
     if(!c)continue
     const g=item.ok?3:1
     if(round(p)>1){p.visited??={};p.visited[c.id]=true}
     p.rows[c.id]=schedule(row(c),g,now)
     p.events.push({t:now,id:c.id,ok:item.ok})
   }
   await save(false)
 }
 examHistory=recordExamHistory(examHistory,res)
 await db.put({[examKey()]:examHistory})
 page='examResult';render();window.scrollTo(0,0)
 if(auto)message('제한 시간이 종료되어 자동으로 채점되었습니다.')
}
function examSetupView(){
 const matching=cards.filter(c=>(!examCfg.day||String(c.day)===examCfg.day)&&(!examCfg.tier||c.tier===examCfg.tier))
 const presetCards=Object.values(EXAM_PRESETS).map(pr=>btn('examPreset',`<div class="stack" style="gap:4px"><b>${pr.label}</b><small>${pr.desc}</small></div>`,examCfg.presetId===pr.id?'tile soft':'tile outline',pr.id)).join('')
 return `<div class="stack narrow"><h1>토익 실전 모의시험</h1>
 <small>Part 5 예문 빈칸과 영어·뜻 문제를 제한 시간 안에 풀고 유형·분류별 취약점을 분석합니다.</small>
 <div class="stack">${presetCards}</div>
 <div class="card stack">${range(examCfg)}
 <label class="row" style="font-weight:500"><input type="checkbox" id="examFsrs" style="width:auto;min-height:auto" ${examCfg.applyFsrs?'checked':''}> 채점 결과를 복습 일정(FSRS)에 반영</label>
 <small>출제 가능 단어 ${matching.length.toLocaleString()}개 (최대 ${Math.min(matching.length,EXAM_PRESETS[examCfg.presetId].count)}문항 출제)</small>
 <button type="button" class="primary" data-act="examStart" ${matching.length>=2?'':'disabled'}>${matching.length>=2?EXAM_PRESETS[examCfg.presetId].label+' 시작':'단어가 2개 이상 필요합니다'}</button></div>
 ${examHistory.length?`<section class="card stack"><h3>최근 모의시험 기록</h3>${examHistory.slice(0,5).map(h=>`<div class="between"><span><b>${esc(h.label)}</b> <small>${new Date(h.t).toLocaleDateString('ko-KR')}</small></span><span>${h.correct}/${h.total} (${h.accuracy}%) · 예상 ${h.estimatedScore}점</span></div>`).join('')}</section>`:''}</div>`
}
function examRunView(){
 const ex=activeExam
 if(!ex)return examSetupView()
 const q=ex.questions[ex.index],c=index.get(q.id)
 const left=Math.max(0,Math.ceil((ex.deadlineAt-Date.now())/1000))
 const answered=ex.questions.filter(x=>x.pick!==null).length
 const en=q.kind==='cloze'||q.kind==='ko'
 let promptHtml
 if(q.kind==='cloze'){
   const cl=buildCloze(c)
   promptHtml=cl.matched
     ? `<p class="cloze-sent">${cl.parts.map(part=>part.type==='blank'?'<span class="cloze-blank">______</span>':esc(part.value)).join('')}</p>`
     : `<span class="word">${esc(c.ko)}</span>`
 }else{
   promptHtml=`<div class="center"><span class="word">${esc(q.kind==='ko'?c.ko:c.en)}</span></div>`
 }
 const omr=ex.questions.map((x,i)=>btn('examJump',String(i+1),'omr-btn'+(i===ex.index?' current':'')+(x.pick!==null?' answered':''),String(i))).join('')
 return `<div class="narrow stack study">
 <div class="between">${btn('examCancel','중단','outline chip')}<span id="examClock" class="tag ${left<=60?'bad':''}">${formatClock(left)}</span><small>${answered} / ${ex.total} 응답</small>${btn('examSubmit','제출','primary chip')}</div>
 <div class="progress wide"><i style="width:${answered*100/ex.total}%"></i></div>
 <div class="card stack"><div class="between"><span class="tag">${EXAM_KINDS[q.kind]}</span><small>문항 ${ex.index+1} / ${ex.total}</small></div>${promptHtml}</div>
 ${q.options.map((id,i)=>btn('examPick',`<b>${i+1}</b>${esc(en?index.get(id).en:index.get(id).ko)}`,q.pick===id?'option soft':'outline option',id)).join('')}
 <div class="row">${btn('examPrev','이전','outline')}${btn('examNext',ex.index===ex.total-1?'제출하기':'다음 문항','primary')}</div>
 <div class="card stack"><small>OMR 답안지 (번호를 눌러 이동)</small><div class="omr">${omr}</div></div></div>`
}
function examResultView(){
 const r=examResult
 if(!r)return examSetupView()
 const bar=(label,ok,tot)=>{const pct=tot?Math.round(ok*100/tot):0;return `<div class="stack" style="gap:4px"><div class="between"><small><b>${esc(label)}</b></small><small>${ok} / ${tot} (${pct}%)</small></div>${track(ok,tot)}</div>`}
 const kindBars=Object.entries(r.byKind).map(([k,v])=>bar(EXAM_KINDS[k]||k,v.correct,v.total)).join('')
 const tierBars=Object.entries(r.byTier).map(([k,v])=>bar(levels[k]||k,v.correct,v.total)).join('')
 const wrongItems=r.items.filter(x=>!x.ok)
 return `<div class="narrow stack">
 <div class="between"><h1>모의시험 성적표</h1>${btn('exam','다시 보기','outline chip')}</div>
 <section class="card hero"><div class="between"><h2>${esc(r.label)}</h2><span class="tag">${formatClock(r.elapsedSec)} 소요</span></div>
 <div class="big">${r.accuracy}<span>%</span></div>
 <small>정답 <b>${r.correctCount} / ${r.total}</b> · 예상 토익 어휘 환산 <b>${r.estimatedScore}점</b> (참고치)</small>
 <div class="row">${r.wrongIds.length?btn('examReviewWrong','오답 '+r.wrongIds.length+'개 바로 복습','primary'):''}${btn('exam','새 모의시험','outline')}</div></section>
 <section class="card stack"><h3>유형별 정답률</h3>${kindBars}</section>
 <section class="card stack"><h3>분류별 정답률</h3>${tierBars}</section>
 ${wrongItems.length?`<section class="card stack"><h3>오답 해설 (${wrongItems.length}문항)</h3>${wrongItems.map(item=>{
   const c=index.get(item.id),picked=item.pick?index.get(item.pick):null
   return `<details class="exam-wrong"><summary><b>${esc(c.en)}</b> · ${esc(c.ko)} <small class="bad">${picked?'내 선택: '+esc(item.kind==='en'?picked.ko:picked.en):'미응답'}</small></summary><div style="margin-top:10px">${detail(c)}</div></details>`
 }).join('')}</section>`:'<section class="card center"><h3 class="ok">전 문항 정답입니다!</h3></section>'}</div>`
}
const current=()=>index.get(p.session.ids[p.session.i])
function flashBatch(s,start){
 const list=Array.from({length:Math.min(10,s.ids.length-start)},(_,i)=>start+i)
 s.batch={list,miss:[],quiz:false,retry:false}
 s.i=start
}
function flashNext(s,move=false){
 const b=s.batch,pos=b.list.indexOf(s.i),end=Math.min(s.ids.length,Math.floor(s.i/10)*10+10)
 if(pos+1<b.list.length){
   if(move)s.i=b.list[pos+1]
   return b.quiz?'다음 문제':'다음 카드'
 }
 if(!b.quiz){
   if(move){b.quiz=true;shuffle(b.list);s.i=b.list[0]}
   return '객관식 시작'
 }
 if(b.miss.length){
   const count=b.miss.length
   if(move){s.batch={list:b.miss,miss:[],quiz:false,retry:true};s.i=b.miss[0]}
   return '오답 '+count+'장 다시 보기'
 }
 if(move){
   if(end<s.ids.length)flashBatch(s,end)
   else s.i=end
 }
 return end<s.ids.length?'다음 묶음 학습':'학습 결과 보기'
}
function prepare(){
 const s=p.session
 delete s.pick;s.answer=null;s.open=false;s.options=[];dictationFeedback=null;pronState=null
 if(s.batch?.quiz||!['flash','listen','dictation'].includes(s.mode)){
   s.options=choices(current(),cards,new Set(s.history.flat()),!!s.batch||s.mode==='delay')
   s.history.push(s.options.filter(k=>k!==current().id))
   s.history=s.history.slice(-5)
 }
}
async function begin(a,mode){
 if(!a.length)return message('학습할 단어가 없습니다.')
 if(p.session&&!confirm('진행 중인 학습을 마치고 새로 시작할까요? 채점 기록은 유지됩니다.'))return
 p.session={mode,ids:a.map(c=>c.id),i:0,history:[],wrong:[]}
 if(mode==='flash')flashBatch(p.session,0)
 prepare();touchSession(p,Date.now());await save(true);go('run');playPrompt()
}
function speechControlsBar(){
 const accOpts=Object.entries(ACCENTS).map(([k,v])=>`<option value="${k}" ${speechPrefs.accent===k?'selected':''}>${v}</option>`).join('')
 const rateOpts=RATES.map(r=>`<option value="${r}" ${speechPrefs.rate===r?'selected':''}>${r}x</option>`).join('')
 const repOpts=[1,2,3].map(n=>`<option value="${n}" ${speechPrefs.repeat===n?'selected':''}>${n}회 반복</option>`).join('')
 return `<div class="card speech-bar stack"><div class="pair"><label>발음 억양<select data-speech="accent">${accOpts}</select></label><label>속도<select data-speech="rate">${rateOpts}</select></label></div>
 <div class="pair"><label>단어 반복<select data-speech="repeat">${repOpts}</select></label><label>예문 듣기<select data-speech="includeExample"><option value="1" ${speechPrefs.includeExample?'selected':''}>포함</option><option value="0" ${!speechPrefs.includeExample?'selected':''}>단어·뜻만</option></select></label></div></div>`
}
function renderDictationDiff(fb){
 if(!fb)return ''
 const spans=fb.chars.map(c=>`<span class="${c.ok?'ok':'bad'}">${esc(c.actual||'·')}</span>`).join('')
 return `<div class="card stack"><small>내 입력 · ${fb.user?`<span class="dict-diff">${spans}</span>`:'(미입력)'}</small><small>정답 · <b>${esc(fb.expected)}</b></small></div>`
}
function study(){
 const s=p.session,c=current(),heard=['spell','audio','dictation'].includes(s.mode),clozeMode=s.mode==='cloze',dictMode=s.mode==='dictation',en=['ko','spell','cloze'].includes(s.mode)
 const b=s.batch
 const head=`<div class="between">${ib('home','close','홈으로')}<b>${b?(b.retry?'오답 ':'')+(b.quiz?'객관식':'카드 학습'):s.wrong.includes(c.id)&&s.ids.indexOf(c.id)<s.i?'오답 재도전':modes[s.mode]}</b><small>${b? (b.list.indexOf(s.i)+1)+' / '+b.list.length:(s.i+1)+' / '+s.ids.length}</small>${star(c)}</div>
 <div class="progress wide"><i style="width:${b?(b.list.indexOf(s.i)+1)*100/b.list.length:(s.i+1)*100/s.ids.length}%"></i></div>${b?`<small>${Math.floor(s.i/10)+1} / ${Math.ceil(s.ids.length/10)} 묶음 · ${b.quiz?'영어 → 뜻':'뜻을 확인하고 다음 카드로 넘기세요'}</small>`:''}${readablePrompt(s)?`<button type="button" data-act="autoRead" aria-label="문제 자동 읽기" aria-pressed="${voiceEnabled(s)}" class="${voiceEnabled(s)?'primary':'soft'}" style="justify-self:end;align-self:flex-end;width:auto;min-height:40px;padding:6px 14px;font-size:14px">문제 자동 읽기 ${voiceEnabled(s)?'ON':'OFF'}</button>`:''}`
 let body
 const info=`<section class="card">${detail(c)}</section>`
 if(s.mode==='listen')body=info+speechControlsBar()+`<div class="row">${btn('prev','이전')+btn('toggle',playing?'일시정지':'재생','primary')+btn('next',s.i===s.ids.length-1?'종료':'다음')}</div><small>화면을 켠 상태에서 재생하세요. 기기에 영어와 한국어 음성이 필요합니다.</small>`
 else if(s.answer){
   const ok=s.answer>=2
   body=`<h2 class="${ok?'ok':'bad'} center">${ok?'정답이에요':'다시 기억해 봐요'}</h2>${dictMode?renderDictationDiff(dictationFeedback):''}${info}
   ${s.options.length?`<details class="card"><summary>${s.pick==='?'?'모르겠음':esc('내 선택 · '+(en?index.get(s.pick).en:index.get(s.pick).ko))} · 보기 해설</summary>${s.options.map(id=>`<p class="${id===c.id?'ok':id===s.pick?'bad':''}">${esc(index.get(id).en)} · ${esc(index.get(id).ko)}</p>`).join('')}</details>`:''}
   ${btn('next',b?flashNext(s):s.i===s.ids.length-1?'학습 결과 보기':'다음 단어','primary')}`
 }else if(dictMode){
   const hintBox=s.open?`<div class="cloze-hint"><b>${esc(hintPattern(c.en))}</b><br>${esc(c.ko)}</div>`:`<div class="row" style="margin-top:10px;justify-content:center">${btn('showHint','첫 글자·뜻 힌트','soft')}</div>`
   body=`<div class="card center stack"><div class="row" style="justify-content:center">${btn('sound',icon('sound')+' 다시 듣기','soft',c.id)}${btn('soundSlow','0.7x 느리게','outline',c.id)}</div><small>${esc(ACCENTS[speechPrefs.accent])} · ${speechPrefs.rate}x</small>${hintBox}</div>
   <form id="dictationForm" class="stack"><input id="dictationInput" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="들은 영단어를 입력하세요" aria-label="영단어 받아쓰기 입력">
   <div class="row">${btn('checkDictation','정답 확인','primary')}${btn('giveUpDictation','모르겠음','outline')}</div></form>
   ${btn('fallback','소리가 안 들리면 카드로 전환','muted')}`
 }else if(!s.options.length){
   if(b?.quiz||s.mode==='delay')body='<p>서로 다른 뜻의 보기가 부족합니다. 단어를 더 포함한 단어장으로 학습해 주세요.</p>'+btn('home','홈으로')
   else if(b&&s.open)body=info+btn('next',flashNext(s),'primary')
   else body=s.open?info+`<div class="pair">${['모름','어려움','기억함','쉬움'].map((v,i)=>btn('grade',v,i===0?'bad':'soft',i+1)).join('')}</div>`:
   `<div class="card center"><h2 class="word">${esc(c.en)}</h2><div class="row" style="justify-content:center">${audio(c)}${slowAudio(c)}</div></div>${btn('show','뜻 확인하기','primary')}`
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
   body=`<div class="card center">${heard?`<div class="row" style="justify-content:center">${btn('sound',icon('sound')+' 다시 듣기','soft',c.id)}${btn('soundSlow','0.7x','outline',c.id)}</div>`:`<span class="word">${esc(en?c.ko:c.en)}</span> ${en?meaningAudio(c):audio(c)}`}</div>`+
   (waitingForChoices(s)?`<div class="center" role="status">뜻을 떠올려 보세요 · <b>${recall.seconds}초</b> 후 보기 표시</div>`:
   [...s.options,'?'].map((id,i)=>btn('pick',`<b>${i+1}</b>${id==='?'?'모르겠음':esc(en?index.get(id).en:index.get(id).ko)}`,'outline option',id)).join(''))+
   (heard?btn('fallback','소리가 안 들리면 카드로 전환','muted'):'')
 }
 return `<div class="narrow stack study">${head+body}<small class="kbd-hint">단축키 · 1~4 선택 · Space/Enter 다음·뜻 보기 · R 발음 · M 뜻 · E 예문 · T 예문 뜻 · H 힌트 · S 즐겨찾기</small></div>`
}
function grammarFormulaById(fid){
 return grammarPack.formulas.find(f=>f.id===fid)||null
}
function grammarFilteredSentences(){
 return grammarPack.sentences.filter(s=>(!grammarCfg.unit||String(s.unit)===String(grammarCfg.unit))&&(!grammarCfg.formula||s.formula===grammarCfg.formula))
}
function grammarHubView(){
 const units=grammarPack.units||[]
 const selectedUnit=grammarCfg.unit||String(units[0]?.unit||1)
 const list=grammarPack.sentences.filter(s=>String(s.unit)===selectedUnit)
 const choiceAll=grammarPack.sentences.filter(s=>s.choice)
 const doneCount=grammarPack.sentences.filter(s=>gp.rows[s.id]?.reps).length
 const hasImgs=Object.keys(grammarImages||{}).length>0
 const unitTabs=units.map(u=>btn('grammarUnitTab',`Unit ${u.unit}`,String(u.unit)===selectedUnit?'chip primary':'chip outline',String(u.unit))).join('')
 const curUnitObj=units.find(u=>String(u.unit)===selectedUnit)
 const formulasInUnit=grammarPack.formulas.filter(f=>String(f.unit)===selectedUnit)
 const formulaCards=formulasInUnit.map(f=>{
   const sents=grammarPack.sentences.filter(s=>s.formula===f.id)
   const choicesCnt=sents.filter(s=>s.choice).length
   const done=sents.filter(s=>gp.rows[s.id]?.reps).length
   return `<button type="button" class="card formula-item" data-act="grammarOpenFormula" data-id="${esc(f.id)}">
   <div class="between" style="width:100%"><span class="tag">공식 ${esc(f.id)}</span><small>${done} / ${sents.length}문장${choicesCnt?' · 어법 '+choicesCnt:''}</small></div>
   <h3>${esc(f.title)}</h3>
   ${f.pattern?`<div class="formula-pat">${esc(f.pattern)}</div>`:''}
   ${f.meaning?`<small>${esc(f.meaning)}</small>`:''}</button>`
 }).join('')
 return `<div class="narrow stack">
 <div class="between"><h1>구문·어법 학습</h1>${btn('home','홈으로','outline chip')}</div>
 <section class="card stack"><div class="between"><div><h3>${esc(grammarPack.book_title)}</h3><small>완료 ${doneCount} / ${grammarPack.sentences.length}문장${hasImgs?' · 교재 원판 구문분석 포함':' · 체험 구문 팩'}</small></div>${btn('grammarPack',icon('upload')+'구문 팩 (.zip/.json)','outline chip')}</div>
 ${track(doneCount,grammarPack.sentences.length)}
 <div class="pair">${btn('grammarStartAllChoice','전체 어법 2지선다 ('+choiceAll.length+')','primary')}${btn('grammarStartUnitRead','Unit '+selectedUnit+' 직독직해 ('+list.length+')','soft')}</div></section>
 <div class="unit-tabs">${unitTabs}</div>
 <div class="between"><h2>Unit ${esc(selectedUnit)} · ${esc(curUnitObj?.title||'')}</h2><small>${formulasInUnit.length}개 공식 · 눌러서 개념표 보기</small></div>
 <div class="stack">${formulaCards}</div></div>`
}
function grammarLessonView(){
 const f=grammarFormulaById(activeFormulaId)||grammarPack.formulas[0]
 if(!f)return grammarHubView()
 const sents=grammarPack.sentences.filter(s=>s.formula===f.id)
 const choicesCnt=sents.filter(s=>s.choice).length
 const gImg=grammarImgUrl(f.grammar_img)
 const fImg=grammarImgUrl(f.formula_img)
 const sentRows=sents.map(s=>{
   const done=Boolean(gp.rows[s.id]?.reps)
   const ansImg=grammarImgUrl(s.ans_img)
   return `<details class="exam-wrong"><summary><span class="tag ${done?'ok':'muted'}">#${s.num}</span> ${esc(s.en)}</summary>
   <div class="stack" style="margin-top:10px">
   ${ansImg?`<img class="book-crop" src="${ansImg}" alt="구문 분석 #${s.num}" loading="lazy">`:`<p><b>해석</b> · ${esc(s.ko)}</p>`}
   ${s.explain?`<div class="explain-box"><small><b>상세 해설</b></small><p>${esc(s.explain)}</p></div>`:''}
   <div class="row">${btn('soundGrammarText',icon('sound')+' 문장 듣기','soft chip',s.id)}${btn('soundGrammarSlow','0.7x','outline chip',s.id)}</div>
   ${s.voca?.length?`<div class="voca-chips">${s.voca.map(v=>`<span class="voca-chip"><b>${esc(v.en)}</b> ${esc(v.ko)}</span>`).join('')}</div>`:''}</div></details>`
 }).join('')
 return `<div class="narrow stack">
 <div class="between">${btn('grammar','← Unit 목록','outline chip')}<span class="tag">Unit ${f.unit} · 공식 ${esc(f.id)}</span></div>
 <h1>${esc(f.title)}</h1>
 <section class="card stack">
 <div class="formula-box stack" style="gap:4px"><div class="formula-pat">${esc(f.pattern||f.title)}</div><p>${esc(f.meaning||'')}</p>${f.grammar_notes?.length?`<small><b>핵심 포인트</b> · ${esc(f.grammar_notes.join(' '))}</small>`:''}</div>
 ${gImg?`<div class="stack" style="gap:6px"><small><b>교재 그래머 개념 정리</b></small><img class="book-crop" src="${gImg}" alt="그래머 ${esc(f.id)} 개념표"></div>`:''}
 ${fImg?`<div class="stack" style="gap:6px"><small><b>해석공식 도식</b></small><img class="book-crop" src="${fImg}" alt="해석공식 ${esc(f.id)} 도식"></div>`:''}
 <div class="pair">${choicesCnt?btn('grammarFormulaChoice','어법 2지선다 ('+choicesCnt+'문항)','primary',f.id):''}${btn('grammarFormulaRead','직독직해 훈련 ('+sents.length+'문장)',choicesCnt?'soft':'primary',f.id)}</div>
 </section>
 <section class="card stack"><h3>이 공식의 기출 문장 (${sents.length}개 · 눌러서 구문분석 보기)</h3>${sentRows}</section></div>`
}
function grammarRunView(){
 const gs=grammarSession
 if(!gs)return grammarHubView()
 const s=grammarPack.sentences.find(x=>x.id===gs.ids[gs.i])
 if(!s)return grammarHubView()
 const f=grammarFormulaById(s.formula)
 const fImg=grammarImgUrl(f?.formula_img)
 const ansImg=grammarImgUrl(s.ans_img)
 const linked=findLinkedCards(s,cards,wordLookup)
 const linkedHtml=linked.length?`<div class="stack" style="gap:6px"><small><b>내 VocaMaster 단어장 연계 (${linked.length}개)</b></small><div class="link-chips">${linked.slice(0,8).map(c=>btn('detail',`${esc(c.en)} <small>${dayName(c.day)} · ${mastery(row(c))}</small>`,'soft chip',c.id)).join('')}</div></div>`:''
 const vocaHtml=s.voca?.length?`<div class="voca-chips">${s.voca.map(v=>`<span class="voca-chip"><b>${esc(v.en)}</b> ${esc(v.ko)}</span>`).join('')}</div>`:''
 const backAct=gs.returnTo==='lesson'?'grammarBackLesson':'grammar'
 const head=`<div class="between">${btn(backAct,'목록으로','outline chip')}<b>${gs.mode==='choice'?'어법 2지선다':'직독직해 훈련'}</b><small>${gs.i+1} / ${gs.ids.length}</small></div>
 <div class="progress wide"><i style="width:${(gs.i+1)*100/gs.ids.length}%"></i></div>`
 let body
 if(gs.mode==='choice'&&!gs.answered){
   const pr=buildGrammarChoicePrompt(s)
   const sentHtml=pr.matched
     ? `<p class="cloze-sent">${pr.parts.map(part=>part.type==='blank'?'<span class="cloze-blank">[ 선택 ]</span>':esc(part.value)).join('')}</p>`
     : `<p class="cloze-sent">${esc(s.en)}</p>`
   body=`<div class="card stack"><div class="between"><span class="tag">Unit ${s.unit}${s.formula?' · 공식 '+esc(s.formula):''}</span><small>#${s.num} ${esc(s.source)}</small></div>${sentHtml}
   ${gs.hintLevel>=1&&vocaHtml?`<div class="cloze-hint">${vocaHtml}</div>`:''}
   ${gs.hintLevel>=2&&f?`<div class="formula-box">${fImg?`<img class="book-crop" src="${fImg}" alt="해석공식 힌트">`:`<div class="formula-pat">${esc(f.pattern||f.title)}</div><small>${esc(f.grammar_notes?.join(' ')||f.meaning)}</small>`}</div>`:''}
   <div class="row">${gs.hintLevel<1&&vocaHtml?btn('grammarHint','VOCA 힌트','soft chip'):''}${gs.hintLevel<2&&f?btn('grammarHintFormula','공식 힌트','outline chip'):''}</div></div>
   <div class="pair">${s.choice.options.map((opt,i)=>btn('grammarPick',`<b>${i+1}</b> ${esc(opt)}`,'outline option',opt)).join('')}</div>`
 }else if(gs.mode==='read'&&gs.hintLevel<3){
   body=`<div class="card stack"><div class="between"><span class="tag">Unit ${s.unit}${s.formula?' · 공식 '+esc(s.formula):''}</span><div class="row">${ib('soundGrammarText','sound','문장 듣기',s.id)}${btn('soundGrammarSlow','0.7x','soft chip',s.id)}</div></div>
   <p class="cloze-sent">${esc(s.en)}</p>
   ${gs.hintLevel>=1&&vocaHtml?`<div class="cloze-hint">${vocaHtml}</div>`:''}
   ${gs.hintLevel>=2&&f?`<div class="formula-box stack" style="gap:6px">${fImg?`<img class="book-crop" src="${fImg}" alt="해석공식 도식">`:''}<div class="formula-pat">${esc(f.pattern||f.title)}</div><small>${esc(f.meaning||'')}</small></div>`:''}</div>
   <div class="row">${gs.hintLevel<1&&vocaHtml?btn('grammarHint','1. VOCA 힌트','soft'):''}${gs.hintLevel<2&&f?btn('grammarHintFormula','2. 해석공식 도식','outline'):''}</div>
   ${btn('grammarReveal','3. 구문 분석 · 정답 해석 보기','primary')}`
 }else{
   const okBanner=gs.mode==='choice'?`<h2 class="${gs.ok?'ok':'bad'} center">${gs.ok?'정답이에요':'다시 확인해 봐요 · 정답: '+esc(s.choice.answer)}</h2>`:''
   const highlighted=s.choice
     ? highlightExample(s.en,s.choice.answer).map(part=>part.type==='hit'?`<mark class="cloze-hit">${esc(part.value)}</mark>`:esc(part.value)).join('')
     : esc(s.en)
   body=`${okBanner}<section class="card stack"><div class="between"><span class="tag">Unit ${s.unit}${s.formula?' · 공식 '+esc(s.formula):''}</span><div class="row">${ib('soundGrammarText','sound','문장 듣기',s.id)}${btn('soundGrammarSlow','0.7x','soft chip',s.id)}</div></div>
   ${ansImg?`<div class="stack" style="gap:6px"><small><b>교재 구문 분석 (S · V · O · 수식) & 해석</b></small><img class="book-crop" src="${ansImg}" alt="구문 분석 #${s.num}"></div>`:`<p class="cloze-sent">${highlighted}</p><p><b>해석</b> · ${esc(s.ko||'해석 없음')}</p>`}
   ${s.explain?`<div class="explain-box"><small><b>이 문장 상세 해설</b></small><p>${esc(s.explain)}</p></div>`:''}
   ${f?`<div class="formula-box stack" style="gap:4px"><small><b>적용 공식 · 공식 ${esc(f.id)} (${esc(f.title)})</b></small><div class="formula-pat">${esc(f.pattern||'')}</div><small>${esc(f.grammar_notes?.join(' ')||f.meaning||'')}</small></div>`:''}
   ${vocaHtml}${linkedHtml}</section>
   ${gs.mode==='read'&&!gs.answered?`<div class="pair">${['모름','어려움','기억함','쉬움'].map((v,i)=>btn('grammarGrade',v,i===0?'bad':'soft',String(i+1))).join('')}</div>`:btn('grammarNext',gs.i===gs.ids.length-1?'구문 학습 완료':'다음 문장','primary')}`
 }
 return `<div class="narrow stack study">${head+body}</div>`
}
let recall=null
function waitingForChoices(s){
 return s?.mode==='delay'&&!s.answer&&recall?.seconds>0
}
function updateRecall(){
 const s=page==='run'?p.session:null
 if(s?.mode!=='delay'||s.answer||!s.options.length){
   clearTimeout(recall?.timer)
   recall=null
   return
 }
 // Keep the deadline across voice toggles, bookmarks and session copies.
 const key=JSON.stringify([s.i,s.ids[s.i]])
 if(recall?.key===key)return
 clearTimeout(recall?.timer)
 const state=recall={key,seconds:3,end:performance.now()+3000}
 function tick(){
   if(recall!==state)return
   const left=state.end-performance.now()
   state.seconds=Math.max(0,Math.ceil(left/1000))
   if(state.seconds)state.timer=setTimeout(tick,left-(state.seconds-1)*1000)
   render()
 }
 state.timer=setTimeout(tick,1000)
}
function render(){
 updateRecall()
 document.body.classList.toggle('focus',page==='run'||page==='examRun'||page==='grammarRun')
 $('nav').innerHTML=Object.entries(tabs).map(([k,v])=>btn(k,icon(k)+v,page===k||(k==='exam'&&page==='examResult')||(k==='study'&&(page==='grammar'||page==='grammarLesson'||page==='grammarRun'))?'on':'')).join('')
 $('#gear').innerHTML=icon('gear')
 main.innerHTML=({home,study:setup,exam:examSetupView,examRun:examRunView,examResult:examResultView,grammar:grammarHubView,grammarLesson:grammarLessonView,grammarRun:grammarRunView,stats,vocab,run:study})[page]()
 if(page==='vocab')listing()
}
function stop(){
 ++seq;clearTimeout(timer);playing=false;window.speechSynthesis?.cancel()
 if(recog){try{recog.abort()}catch{}recog=null}
}
function go(to){stop();if(to!=='examRun')stopExamTimer();pronState=null;page=to;render();window.scrollTo(0,0)}
function speakText(txt,lang,rate=speechPrefs.rate){
 stop()
 if(!txt)return
 if(!window.speechSynthesis)return message('이 브라우저는 음성 재생을 지원하지 않습니다.')
 const targetLang=lang||resolveAccent(speechPrefs.accent,speechTurn++)
 const id=seq,u=new SpeechSynthesisUtterance(txt)
 u.lang=targetLang;u.rate=rate
 const voice=pickVoice(speechSynthesis.getVoices(),targetLang)
 if(voice)u.voice=voice
 u.onerror=()=>{if(seq===id){stop();render();message('음성을 재생하지 못했습니다. 기기의 음성을 확인해 주세요.')}}
 speechSynthesis.speak(u)
}
function speak(c,auto=false,rateOverride=null){
 stop()
 if(!c)return
 if(!window.speechSynthesis)return message('이 브라우저는 음성 재생을 지원하지 않습니다.')
 const id=seq
 const parts=auto
   ? buildAutoListenQueue(c,speechPrefs,p.session?.i??speechTurn++)
   : [{text:c.en,lang:resolveAccent(speechPrefs.accent,speechTurn++),rate:rateOverride??speechPrefs.rate}]
 if(auto){playing=true;render()}
 function run(){
   if(seq!==id)return
   if(!parts.length){if(auto)timer=setTimeout(()=>action('next').catch(fail),1100);return}
   const item=parts.shift(),u=new SpeechSynthesisUtterance(item.text)
   u.lang=item.lang;u.rate=item.rate
   const voice=pickVoice(speechSynthesis.getVoices(),item.lang)
   if(voice)u.voice=voice
   u.onend=run;u.onerror=()=>{if(seq===id){stop();render();message('음성을 재생하지 못했습니다. 기기의 음성을 확인해 주세요.')}}
   speechSynthesis.speak(u)
 }
 run()
}
function startPronCheck(c){
 const SR=speechRecognitionCtor(window)
 if(!SR||!c)return message('이 브라우저는 음성 인식을 지원하지 않습니다.')
 stop()
 pronState={id:c.id,listening:true}
 render();if(modal.open)dialog(dayName(c.day),detail(c))
 const r=new SR()
 recog=r
 r.lang=resolveAccent(speechPrefs.accent,0)
 r.interimResults=false;r.maxAlternatives=3
 r.onresult=e=>{
   const transcripts=Array.from(e.results[0]||[],alt=>alt.transcript)
   const res=pronunciationScore(transcripts,c.en)
   pronState={id:c.id,listening:false,...res}
   recog=null;render();if(modal.open)dialog(dayName(c.day),detail(c))
 }
 r.onerror=()=>{
   pronState=null;recog=null;render();if(modal.open)dialog(dayName(c.day),detail(c))
   message('마이크 권한 또는 음성 인식을 확인해 주세요.')
 }
 r.onend=()=>{if(recog===r)recog=null}
 try{r.start()}catch{pronState=null;recog=null;message('음성 인식을 시작할 수 없습니다.')}
}
const autoReadKey='vm.autoReadPrompt'
let autoRead=null
try{const pref=localStorage.getItem(autoReadKey);if(pref!==null)autoRead=pref==='on'}catch{}
function voiceEnabled(s){return autoRead??(s?.mode==='delay')}
function readablePrompt(s){
 return s&&!s.answer&&!s.open&&['en','ko','flash','delay'].includes(s.mode)
}
function readPrompt(){
 const s=p.session
 if(!voiceEnabled(s)||!readablePrompt(s))return
 const c=current()
 if(s.mode==='ko'&&s.options.length)speakText(buildKoreanMeaningText(c),'ko-KR',koreanSpeechRate(speechPrefs))
 else speak(c)
}
function resumeStudy(){
 go('run')
 readPrompt()
}
function playPrompt(){
 const m=p.session.mode
 readPrompt()
 if(['audio','spell','listen','dictation'].includes(m))speak(current(),m==='listen')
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
 const themeOpts=[['auto','시스템 자동'],['light','라이트 모드'],['dark','다크 모드']].map(([v,l])=>`<option value="${v}" ${themePref===v?'selected':''}>${l}</option>`).join('')
 dialog('설정',`<label>화면 테마<select id="themeSelect">${themeOpts}</select></label>
 <label>하루 새 단어 목표<input required type="number" min="1" max="100" id="goal" value="${p.goal}"></label>
 <label>하루 복습 목표 (0은 자율)<input required type="number" min="0" max="100" id="reviewGoal" value="${reviewGoal(p)}"></label>
 <small>오늘 처음 배운 단어는 새 단어로, 이전에 배운 단어는 복습으로 하루 한 번씩 셉니다. 오답은 같은 세션에서 한 번 더 출제합니다.</small>
 ${btn('goal','목표 저장')+btn('pack','데이터팩 불러오기','outline')+btn('grammarPack','구문·어법 팩 불러오기','outline')}
 <small>텍스트가 포함된 ZIP 또는 text_entries.json을 선택하세요. 파일은 기기에 저장됩니다.</small>
 <div class="sync-box stack"><h3>듣기·발음 설정</h3>${speechControlsBar()}</div>
 <div id="syncBox" class="sync-box stack">${syncSection()}</div>
 ${btn('export','웹 학습 기록 내보내기','outline')+btn('import','Android 또는 웹 기록 가져오기','outline')}
 <small>자동 동기화를 연결하지 않으면 기기마다 기록이 따로 저장됩니다. 사이트 데이터를 지우기 전에 백업하세요. 음성 재생은 기기 설정에 따라 온라인 음성을 사용할 수 있습니다.</small>
 ${install?btn('install','홈 화면에 설치'):''}
 <small>브라우저 메뉴 또는 공유에서 ‘홈 화면에 추가’를 선택할 수 있습니다.</small>`)
}
function chooseGrammarPack(){
 const input=document.createElement('input')
 input.type='file';input.accept='.zip,.json'
 input.onchange=async()=>{
  const f=input.files[0]
  if(!f||locked)return
  locked=true
  try{
    message('구문 팩을 불러오고 있어요…')
    const {pack:next,images:nextImgs}=await readGrammarPack(f)
    const nextId=await grammarPackId(next)
    const imgCount=Object.keys(nextImgs||{}).length
    if(!confirm(`"${next.book_title}" (${next.sentences.length}문장, 어법 ${next.sentences.filter(s=>s.choice).length}문항${imgCount?', 구문분석 이미지 '+imgCount+'장':''})을 불러올까요? 기존 단어장은 그대로 유지됩니다.`))return
    clearGrammarUrls()
    await db.put({grammarPack:next,grammarImages:nextImgs||{}})
    grammarPack=next;grammarImages=nextImgs||{};grammarReal=true;grammarId=nextId
    gp=await db.get(grammarProgKey())||emptyGrammarProgress()
    grammarCfg.unit=String(next.units[0]?.unit||1);grammarCfg.formula='';activeFormulaId=''
    go('grammar');message('구문·어법 팩을 불러왔습니다.')
  }catch(e){message(e.message)}finally{locked=false}
 }
 input.click()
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
      wordLookup=buildWordLookup(cards)
      packId=nextId
      examHistory=await db.get(examKey())||[]
      cfg.day=cfg.tier=filter.tier=filter.day=examCfg.day=examCfg.tier=''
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
 case 'grammarPack':modal.close();stop();chooseGrammarPack();break
 case 'grammar':go('grammar');break
 case 'grammarUnitTab':grammarCfg.unit=id;render();break
 case 'grammarOpenFormula':activeFormulaId=id;go('grammarLesson');break
 case 'grammarBackLesson':go('grammarLesson');break
 case 'grammarStartAllChoice':case 'grammarStartUnitRead':case 'grammarFormulaChoice':case 'grammarFormulaRead':{
   const isChoice=a.includes('Choice')
   const list=a.includes('Formula')
     ? grammarPack.sentences.filter(s=>s.formula===id&&(!isChoice||s.choice))
     : a==='grammarStartAllChoice'
       ? grammarPack.sentences.filter(s=>s.choice)
       : grammarPack.sentences.filter(s=>String(s.unit)===String(grammarCfg.unit||1))
   if(!list.length)return message(isChoice?'선택한 범위에 어법 2지선다 문항이 없습니다.':'학습할 구문 문장이 없습니다.')
   grammarSession={mode:isChoice?'choice':'read',ids:list.map(s=>s.id),i:0,hintLevel:0,answered:false,ok:false,returnTo:a.includes('Formula')?'lesson':'hub'}
   go('grammarRun');break
 }
 case 'grammarHint':if(grammarSession){grammarSession.hintLevel=Math.max(grammarSession.hintLevel,1);render()}break
 case 'grammarHintFormula':if(grammarSession){grammarSession.hintLevel=Math.max(grammarSession.hintLevel,2);render()}break
 case 'grammarReveal':if(grammarSession){grammarSession.hintLevel=3;render()}break
 case 'grammarPick':{
   if(!grammarSession||grammarSession.answered)return
   const s=grammarPack.sentences.find(x=>x.id===grammarSession.ids[grammarSession.i])
   if(!s?.choice)return
   const ok=id===s.choice.answer,t=Date.now()
   grammarSession.answered=true;grammarSession.ok=ok;grammarSession.hintLevel=3
   gp.rows[s.id]=schedule(gp.rows[s.id],ok?3:1,t)
   gp.events.push({t,id:s.id,ok})
   await db.put({[grammarProgKey()]:gp})
   render();break
 }
 case 'grammarGrade':{
   if(!grammarSession||grammarSession.answered)return
   const s=grammarPack.sentences.find(x=>x.id===grammarSession.ids[grammarSession.i])
   if(!s)return
   const g=Number(id)||3,t=Date.now()
   grammarSession.answered=true;grammarSession.ok=g>=2
   gp.rows[s.id]=schedule(gp.rows[s.id],g,t)
   gp.events.push({t,id:s.id,ok:g>=2})
   await db.put({[grammarProgKey()]:gp})
   if(grammarSession.i>=grammarSession.ids.length-1){grammarSession=null;go('grammar');message('구문 학습을 완료했습니다!')}
   else{grammarSession.i++;grammarSession.hintLevel=0;grammarSession.answered=false;grammarSession.ok=false;render();window.scrollTo(0,0)}
   break
 }
 case 'grammarNext':{
   if(!grammarSession)return
   if(grammarSession.i>=grammarSession.ids.length-1){grammarSession=null;go('grammar');message('구문 학습을 완료했습니다!')}
   else{grammarSession.i++;grammarSession.hintLevel=0;grammarSession.answered=false;grammarSession.ok=false;render();window.scrollTo(0,0)}
   break
 }
 case 'soundGrammarText':{
   const s=grammarPack.sentences.find(x=>x.id===id)
   if(s)speakText(s.en)
   break
 }
 case 'soundGrammarSlow':{
   const s=grammarPack.sentences.find(x=>x.id===id)
   if(s)speakText(s.en,null,0.7)
   break
 }
 case 'export':{
   const link=document.createElement('a')
   link.href=URL.createObjectURL(new Blob([await backup(p)],{type:'application/json'}))
   link.download='VocaMaster-web-'+date(Date.now())+'.json';link.click()
   setTimeout(()=>URL.revokeObjectURL(link.href),30000);break
 }
 case 'install':await install.prompt();install=null;settings();break
 case 'quick':{
   if(s)return resumeStudy()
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
   if(a==='continuePass'&&s)return resumeStudy()
   const [day,tier='']=String(id||'').split('|')
   Object.assign(cfg,{day,tier,mode:'en',src:['dayAll','chooseTier'].includes(a)?'all':'remaining',count:a==='continuePass'?p.goal:99999})
   if(a==='chooseTier')return go('study')
   return begin(pool(cfg).slice(0,cfg.count),'en')
 }
 case 'resume':resumeStudy();break
 case 'weak':case 'flash':case 'review':case 'wrong':case 'listen':case 'cloze':case 'dictation':
   Object.assign(cfg,{count:10,day:'',tier:'',src:['flash','listen','cloze','dictation'].includes(a)?'all':a,mode:['flash','listen','cloze','dictation'].includes(a)?a:'en'})
   go('study');break
 case 'examPreset':examCfg.presetId=id;render();break
 case 'examStart':{
   const ex=generateExam(cards,{presetId:examCfg.presetId,day:examCfg.day,tier:examCfg.tier,applyFsrs:examCfg.applyFsrs})
   if(!ex)return message('출제할 단어가 없습니다.')
   activeExam=ex;examResult=null;page='examRun';render();window.scrollTo(0,0);startExamTimer();break
 }
 case 'examPick':{
   if(!activeExam||activeExam.submitted)return
   activeExam.questions[activeExam.index].pick=id
   render();break
 }
 case 'examJump':{
   if(!activeExam||activeExam.submitted)return
   activeExam.index=Math.max(0,Math.min(activeExam.total-1,Number(id)||0))
   render();window.scrollTo(0,0);break
 }
 case 'examPrev':{
   if(!activeExam||activeExam.submitted)return
   activeExam.index=Math.max(0,activeExam.index-1);render();window.scrollTo(0,0);break
 }
 case 'examNext':{
   if(!activeExam||activeExam.submitted)return
   if(activeExam.index>=activeExam.total-1){await action('examSubmit');return}
   activeExam.index++;render();window.scrollTo(0,0);break
 }
 case 'examCancel':{
   if(confirm('진행 중인 모의시험을 중단할까요?')){stopExamTimer();activeExam=null;go('exam')}
   break
 }
 case 'examSubmit':{
   if(!activeExam||activeExam.submitted)return
   const unanswered=activeExam.questions.filter(x=>x.pick===null).length
   if(unanswered&&!confirm(`아직 풀지 않은 문항이 ${unanswered}개 있습니다. 지금 제출할까요?`))return
   await submitExam(false);break
 }
 case 'examReviewWrong':{
   if(!examResult?.wrongIds?.length)return
   const wrongCards=examResult.wrongIds.map(wid=>index.get(wid)).filter(Boolean)
   return begin(wrongCards,'en')
 }
 case 'start':return begin(pool(cfg).slice(0,+cfg.count),cfg.mode)
 case 'detail':pronState=null;dialog(dayName(index.get(id).day),detail(index.get(id)));break
 case 'autoRead':
   autoRead=!voiceEnabled(s)
   try{localStorage.setItem(autoReadKey,autoRead?'on':'off')}catch{}
   if(autoRead)readPrompt()
   else stop()
   render()
   break
 case 'sound':if(playing){stop();render()}speak(index.get(id));break
 case 'soundSlow':if(playing){stop();render()}speak(index.get(id),false,0.7);break
 case 'soundExample':if(playing){stop();render()}speakText(index.get(id)?.example);break
 case 'soundMeaning':if(playing){stop();render()}speakText(buildKoreanMeaningText(index.get(id)),'ko-KR',koreanSpeechRate(speechPrefs));break
 case 'soundTranslation':if(playing){stop();render()}speakText(buildKoreanTranslationText(index.get(id)),'ko-KR',koreanSpeechRate(speechPrefs));break
 case 'pronCheck':startPronCheck(index.get(id));break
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
 case 'checkDictation':case 'giveUpDictation':{
   if(!s||s.answer||s.mode!=='dictation')return
   stop()
   const c=current(),raw=a==='giveUpDictation'?'':($('#dictationInput')?.value||'')
   const fb=evaluateDictation(raw,c.en)
   dictationFeedback=fb
   const g=fb.ok?3:1,t=Date.now()
   s.answer=g;s.pick=undefined
   if(g===1)enqueueRetry(s,c.id)
   if(round(p)>1){p.visited??={};p.visited[c.id]=true}
   p.rows[c.id]=schedule(row(c),g,t);p.events.push({t,id:c.id,ok:g!==1})
   touchSession(p,t)
   await save(true);render();scrollTo(0,0);break
 }
 case 'pick':case 'grade':{
   if(!s||s.answer||waitingForChoices(s)||s.batch&&(!s.batch.quiz||a!=='pick'))return
   stop()
   const c=current(),g=a==='grade'?+id:id===c.id?3:1,t=Date.now()
   s.answer=g;s.pick=a==='pick'?id:undefined
   if(g===1&&s.batch){
     s.batch.miss.push(s.i)
     if(!s.wrong.includes(c.id))s.wrong.push(c.id)
   }else if(g===1)enqueueRetry(s,c.id)
   if(round(p)>1){p.visited??={};p.visited[c.id]=true}
   p.rows[c.id]=schedule(row(c),g,t);p.events.push({t,id:c.id,ok:g!==1})
   touchSession(p,t)
   await save(true);render();scrollTo(0,0);break
 }
 case 'prev':case 'next':{
   if(!s)return
   const auto=playing
   stop()
   if(s.batch){
     if(s.batch.quiz?!s.answer:!s.open)return
     flashNext(s,true)
   }else s.i=Math.max(0,s.i+(a==='prev'?-1:1))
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
document.addEventListener('submit',async e=>{
 if(e.target.id!=='dictationForm')return
 e.preventDefault()
 if(locked||!db)return
 locked=true
 try{await action('checkDictation')}
 catch(err){fail(err)}
 finally{locked=false}
})
document.addEventListener('change',e=>{
 if(e.target.dataset.speech){
   const k=e.target.dataset.speech
   const val=k==='includeExample'?e.target.value==='1':k==='accent'?e.target.value:Number(e.target.value)
   speechPrefs=saveSpeechPrefs({...speechPrefs,[k]:val})
   if(page==='run'&&p.session?.mode==='listen'&&playing)speak(current(),true)
   else if(page==='run'&&p.session?.mode==='dictation')render()
   return
 }
 if(e.target.id==='themeSelect'){applyTheme(e.target.value);return}
 if(e.target.id==='examFsrs'){examCfg.applyFsrs=e.target.checked;return}
 if(e.target.dataset.k==='gUnit'){grammarCfg.unit=e.target.value;grammarCfg.formula='';render();return}
 if(e.target.dataset.k==='gFormula'){grammarCfg.formula=e.target.value;render();return}
 if(e.target.dataset.k){
   const q=page==='vocab'?filter:page==='exam'?examCfg:cfg
   q[e.target.dataset.k]=e.target.value;filter.max=50;render()
 }
})
document.addEventListener('input',e=>{
 if(e.target.id==='search'){filter.find=e.target.value;filter.max=50;listing()}
})
document.addEventListener('keydown',async e=>{
 if(locked||!db||modal.open||e.ctrlKey||e.metaKey||e.altKey)return
 const tag=e.target?.tagName
 if(tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT'||e.target?.isContentEditable)return
 const k=e.key.toLowerCase()
 if(page==='run'&&p?.session){
   const s=p.session,c=current()
   let act=null,arg=''
   if(s.answer){
     if(e.key==='Enter'||e.key===' '){act='next'}
   }else if(s.mode==='flash'&&!s.batch?.quiz){
     if(!s.open&&(e.key===' '||e.key==='Enter')){act='show'}
     else if(s.batch&&s.open&&(e.key===' '||e.key==='Enter'))act='next'
     else if(!s.batch&&s.open&&['1','2','3','4'].includes(k)){act='grade';arg=k}
   }else if(s.options.length&&!waitingForChoices(s)){
     if(['1','2','3','4'].includes(k)&&s.options[Number(k)-1]){act='pick';arg=s.options[Number(k)-1]}
     else if(k==='5'||k==='0'){act='pick';arg='?'}
   }
   if(!act){
     const meaningVisible=Boolean(s.answer||s.mode==='listen'||(s.mode==='flash'&&s.open)||s.mode==='ko')
     const detailVisible=Boolean(s.answer||s.mode==='listen'||(s.mode==='flash'&&s.open))
     if(k==='r'){act='sound';arg=c.id}
     else if(k==='m'&&meaningVisible&&buildKoreanMeaningText(c)){act='soundMeaning';arg=c.id}
     else if(k==='e'&&c.example){act='soundExample';arg=c.id}
     else if(k==='t'&&detailVisible&&buildKoreanTranslationText(c)){act='soundTranslation';arg=c.id}
     else if(k==='h'&&!s.answer&&!s.open&&['cloze','dictation'].includes(s.mode)){act='showHint'}
     else if(k==='s'){act='star';arg=c.id}
   }
   if(act){
     e.preventDefault();locked=true
     try{await action(act,arg)}catch(err){fail(err)}finally{locked=false}
   }
 }else if(page==='examRun'&&activeExam&&!activeExam.submitted){
   const q=activeExam.questions[activeExam.index]
   let act=null,arg=''
   if(['1','2','3','4'].includes(k)&&q.options[Number(k)-1]){act='examPick';arg=q.options[Number(k)-1]}
   else if(e.key==='ArrowLeft'){act='examPrev'}
   else if(e.key==='ArrowRight'){act='examNext'}
   if(act){
     e.preventDefault();locked=true
     try{await action(act,arg)}catch(err){fail(err)}finally{locked=false}
   }
 }
})
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();install=e})
window.addEventListener('pagehide',()=>{stop();stopExamTimer()})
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
 wordLookup=buildWordLookup(cards)
 const savedGrammar=await db.get('grammarPack')
 if(savedGrammar){
   try{
     grammarPack=normalizeGrammarPack(savedGrammar);grammarReal=true
     grammarId=await grammarPackId(grammarPack)
     grammarImages=await db.get('grammarImages')||{}
     grammarCfg.unit=String(grammarPack.units[0]?.unit||1)
   }catch{grammarPack=SAMPLE_GRAMMAR_PACK;grammarImages={};grammarReal=false;grammarId='sample'}
 }
 gp=await db.get(grammarProgKey())||emptyGrammarProgress()
 if(real)packId=await packIdFor(cards)
 p=await db.get(key())
 if(real&&!p){
   const legacy=await db.get('book')
   p=await db.update(key(),cur=>cur||legacy||empty())
 }
 p??=empty()
 examHistory=await db.get(examKey())||[]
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
