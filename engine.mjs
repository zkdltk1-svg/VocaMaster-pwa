// Android FsrsV5Scheduler default policy (90%, steps 1/10, relearning 10).
const day=86400000, clamp=(x,min,max)=>Math.max(min,Math.min(max,x))
const initD=g=>clamp(8.1949-Math.exp(.5345*(g-1)),1,10)
const retention=(row,t)=>(1+19/81*Math.max(0,t-row.last)/day/row.s)**(-.5)
export function schedule(prev,g,t=Date.now()){
  const old=prev||{}, fresh=!old.reps, review=old.state==='REVIEW'
  t=Math.max(t,old.last||0)
  let s=fresh?[0,.40255,1.18385,3.173,15.69105][g]:clamp(old.s,.1,36500)
  const d=fresh?initD(g):clamp(old.d,1,10)
  const difficulty=fresh?d:clamp(.0046*initD(4)+.9954*(d-1.4604*(g-3)*(10-d)/9),1,10)
  if(!fresh){
    const r=retention({...old,s},t)
    if(review&&g===1) s=Math.min(s,1.9395*d**(-.11)*((s+1)**.29605-1)*Math.exp(2.2698*(1-r)))
    else if(!review||t-old.last<day) s*=Math.exp(.51655*(g-3+.6621))
    else s*=1+Math.exp(1.54575)*(11-d)*s**(-.1192)*Math.expm1(1.01925*(1-r))*(g===2?.2315:g===4?2.9898:1)
  }
  s=clamp(s,.1,36500)
  let state='REVIEW', step=0, minutes=0
  if(review&&g===1){state='RELEARNING';minutes=10}
  if(!review){
    const retry=old.state==='RELEARNING'
    if(g===1) minutes=retry?10:1
    if(g===2){step=old.step||0;minutes=fresh?5:retry||step?10:1}
    if(g===3&&!retry&&!old.step){step=1;minutes=10}
    if(minutes) state=retry?'RELEARNING':'LEARNING'
  }
  const days=clamp(Math.round(s),!review&&!fresh&&g===4?2:1,365)
  return {state,step,s,d:difficulty,last:t,due:t+(minutes?minutes*60000:days*day),
    reps:(old.reps||0)+1, wrong:(old.wrong||0)+(g===1?1:0),miss:g===1,
    lapses:(old.lapses||0)+(review&&g===1?1:0)}
}
export function dueOrder(a,b,t){
  return Number(a.state==='REVIEW')-Number(b.state==='REVIEW')||
    Math.abs(retention(a,t)-.9)-Math.abs(retention(b,t)-.9)||a.due-b.due
}
export function shuffle(a){
  for(let i=a.length-1;i>0;i--){
    let j=Math.floor(Math.random()*(i+1))
    ;[a[i],a[j]]=[a[j],a[i]]
  }
  return a
}
const norm=x=>x.toLowerCase().normalize('NFKC').replace(/[\s\p{P}~]/gu,'')
const gloss=c=>[c.ko,...c.extra].flatMap(x=>x.split(/[,·;/]/)).map(norm).filter(Boolean)
export function choices(target,pool,recent,allowPartial=false){
  const words=new Set([norm(target.en)]), meanings=new Set(gloss(target))
  const buckets=Array.from({length:12},()=>[])
  for(const c of pool){
    if(c.id===target.id)continue
    let same=c.tier===target.tier,near=Math.abs(c.rank-target.rank)<=1
    let priority=c.pos===target.pos?(same?(/\s/.test(c.en)===/\s/.test(target.en)?0:1):near?2:3):near?4:5
    if(recent.has(c.id))priority+=6
    buckets[priority].push(c)
  }
  let ids=[target.id]
  for(const b of buckets)for(const c of shuffle(b)){
    const key=norm(c.en), m=gloss(c)
    if(words.has(key)||!m.length||m.some(x=>meanings.has(x)))continue
    words.add(key);m.forEach(x=>meanings.add(x));ids.push(c.id)
    if(ids.length===4)return shuffle(ids)
  }
  return allowPartial&&ids.length>=2?shuffle(ids):[] // fallback to self-rating
}
