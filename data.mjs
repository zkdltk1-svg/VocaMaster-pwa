const limit=48*1024*1024, decoder=new TextDecoder('utf-8',{fatal:true})
function check(ok,msg='파일 형식이 올바르지 않습니다.'){if(!ok)throw Error(msg)}
async function digest(bytes){
  const hash=await crypto.subtle.digest('SHA-256',bytes)
  return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')
}
// Read only metadata from the ZIP central directory. Never inflate the image set.
async function unzip(file){
  const read=async(start,len)=>{
    check(start>=0&&start+len<=file.size)
    return new DataView(await file.slice(start,start+len).arrayBuffer())
  }
  const tail=await read(Math.max(0,file.size-65557),Math.min(file.size,65557))
  let i=tail.byteLength-22
  while(i>=0&&tail.getUint32(i,true)!==0x06054b50)i--
  check(i>=0,'ZIP 파일을 확인해 주세요.')
  const n=tail.getUint16(i+10,true),len=tail.getUint32(i+12,true)
  check(len<16*1024*1024&&n<65535)
  const dir=await read(tail.getUint32(i+16,true),len), entries=new Map()
  let p=0
  for(let j=0;j<n;j++){
    check(dir.getUint32(p,true)===0x02014b50)
    const size=dir.getUint16(p+28,true)
    const name=decoder.decode(new Uint8Array(dir.buffer,p+46,size))
    check(!entries.has(name));entries.set(name,p)
    p+=46+size+dir.getUint16(p+30,true)+dir.getUint16(p+32,true)
  }
  async function json(name,hash){
    const p=entries.get(name)
    check(p!==undefined,name+' 파일이 없습니다.')
    const method=dir.getUint16(p+10,true),length=dir.getUint32(p+20,true),raw=dir.getUint32(p+24,true)
    check([0,8].includes(method)&&length<=limit&&raw<=limit&&!(dir.getUint16(p+8,true)&1))
    const off=dir.getUint32(p+42,true),h=await read(off,30)
    check(h.getUint32(0,true)===0x04034b50)
    const start=off+30+h.getUint16(26,true)+h.getUint16(28,true)
    let stream=file.slice(start,start+length).stream()
    if(method===8)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'))
    const reader=stream.getReader(),bytes=new Uint8Array(raw)
    let at=0
    for(;;){
      const {done,value}=await reader.read()
      if(done)break
      check(at+value.length<=raw);bytes.set(value,at);at+=value.length
    }
    check(at===raw)
    if(hash)check(await digest(bytes)===hash.toLowerCase(),name+' 무결성 검사 실패')
    return JSON.parse(decoder.decode(bytes))
  }
  const b=await json('pack_bundle.json')
  check(b.schema_version===1&&b.text_entries_sha256&&b.image_crops_manifest_sha256,'텍스트가 포함된 VocaMaster 팩을 선택하세요.')
  return [await json('text_entries.json',b.text_entries_sha256),await json('image_crops_manifest.json',b.image_crops_manifest_sha256)]
}
export const tiers=['basic','core','score_800','score_900','idiom']
// Keep the entire ID for Android interoperability. The optional book prefix
// may include numbers, so only the last three segments describe a card.
export function organize(cards){
  for(const c of cards){
    const [section,tier]=c.id.split(':').slice(-3)
    const day=/^day(\d+)$/i.exec(section)
    check((day||section==='appendix')&&tiers.includes(tier),'인식할 수 없는 학습 범위입니다.')
    c.day=day?Number(day[1]):0
    c.tier=tier
    c.rank=tiers.indexOf(tier)
  }
  return cards.sort((a,b)=>(a.day||99)-(b.day||99)||a.rank-b.rank||a.id.localeCompare(b.id))
}
export async function readPack(f){
  let text,images
  if(/\.zip$/i.test(f.name))[text,images]=await unzip(f)
  else {check(f.size<limit);text=JSON.parse(await f.text())}
  check(text.schema_version===1&&text.entries&&(!images||images.entries))
  const cards=[]
  for(const [id,x] of Object.entries(text.entries)){
    if(x.text_quiz_eligible!==true||images&&images.entries[id]?.image_card_eligible!==true)continue
    check(/^[\w:.-]{1,180}$/.test(id)&&!Object.hasOwn(Object.prototype,id))
    const str=k=>typeof x[k]==='string'?x[k].trim():''
    const en=str('headword'),ko=str('core_meaning_ko')
    if(!en||!ko)continue
    cards.push({id,en,ko,
      pos:str('pos'),ipa:str('ipa'),example:str('example_en'),translation:str('example_ko'),
      extra:Array.isArray(x.extra_meanings_ko)?x.extra_meanings_ko.filter(v=>typeof v==='string'):[]})
  }
  check(cards.length>0,'학습 가능한 텍스트가 없습니다.')
  return organize(cards)
}
export const empty=()=>({rows:{},stars:{},events:[],notes:{},goal:10,session:null})
export async function restore(f,ids){
  check(f.size<=limit)
  const raw=(await f.text()).trim(), x=JSON.parse(raw)
  if(x.format==='VocaMaster-web-1'){
    const v=x.progress
    check(await digest(new TextEncoder().encode(JSON.stringify(v)))===x.digest,'백업 무결성 검사 실패')
    check(v.rows&&v.stars&&Array.isArray(v.events)&&Number.isInteger(v.goal)&&v.goal>0&&v.goal<=100)
    const keys=[...Object.keys(v.rows),...Object.keys(v.stars),...v.events.map(e=>e.id)]
    check(keys.every(id=>ids.has(id)),'같은 데이터팩을 먼저 열어 주세요.')
    for(const r of Object.values(v.rows))check([r.last,r.due,r.s,r.d,r.reps,r.wrong].every(Number.isFinite))
    if(v.pass!==undefined)check(Number.isSafeInteger(v.pass)&&v.pass>=1)
    if(v.reviewGoal!==undefined)check(Number.isInteger(v.reviewGoal)&&v.reviewGoal>=0&&v.reviewGoal<=100)
    if(v.visited!==undefined)check(v.visited&&typeof v.visited==='object'&&!Array.isArray(v.visited)&&Object.values(v.visited).every(flag=>flag===true))
    check(v.events.every(e=>Number.isFinite(e.t)&&Math.abs(e.t)<=8640000000000000))
    return {...v,session:null}
  }
  check(x.schemaVersion===1&&Array.isArray(x.schedules)&&Array.isArray(x.events)&&Array.isArray(x.bookmarks))
  // Android exports canonical sorted JSON. Preserve the decimal representation of doubles.
  const body=raw.replace(/,"sha256":"[a-fA-F0-9]{64}"(?=})/,'')
  check(body!==raw&&await digest(new TextEncoder().encode(body))===x.sha256.toLowerCase(),'Android 원본 백업의 무결성을 확인할 수 없습니다.')
  const v=empty(), map=new Map()
  for(const r of x.schedules){
    const id=r.stableEntryId
    if(!ids.has(id))continue
    check(!v.rows[id]&&[r.stability,r.difficulty,r.dueEpochMs,r.reps,r.totalWrong].every(Number.isFinite))
    map.set(r.cardKey,id)
    v.rows[id]={state:r.state,s:r.stability,d:r.difficulty,last:r.lastReviewedEpochMs||0,
      due:r.dueEpochMs,reps:r.reps,wrong:r.totalWrong,miss:r.totalWrong>0&&!r.consecutiveCorrect,
      lapses:r.lapses,step:0}
  }
  for(const r of x.bookmarks)if(ids.has(r.stableEntryId)){
    v.stars[r.stableEntryId]=true;map.set(r.cardKey,r.stableEntryId)
  }
  for(const e of x.events){
    const id=map.get(e.cardKey)
    if(!id)continue
    v.events.push({id,t:e.reviewedAtEpochMs,ok:e.isCorrect})
    if(e.reviewedAtEpochMs===v.rows[id]?.last)v.rows[id].step=+(e.rating==='GOOD'&&v.rows[id].state==='LEARNING')
  }
  for(const a of x.notes||[])if(map.has(a.cardKey))v.notes[map.get(a.cardKey)]=a.noteText
  check(map.size,'일치하는 기록이 없습니다. 데이터팩을 먼저 열어 주세요.')
  return v
}
export async function backup(p){
  const progress={...p,session:null}
  const hash=await digest(new TextEncoder().encode(JSON.stringify(progress)))
  return JSON.stringify({format:'VocaMaster-web-1',progress,digest:hash})
}
export async function database(){
  const db=await new Promise((resolve,reject)=>{
    const r=indexedDB.open('vocamaster-study',1)
    r.onupgradeneeded=()=>r.result.createObjectStore('local')
    r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)
  })
  return {get:key=>new Promise((resolve,reject)=>{
    const r=db.transaction('local').objectStore('local').get(key)
    r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)
  }),put:values=>new Promise((resolve,reject)=>{
    const tx=db.transaction('local','readwrite')
    tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)
    for(const [k,v] of Object.entries(values))tx.objectStore('local').put(v,k)
  }),update:(key,fn)=>new Promise((resolve,reject)=>{
    const tx=db.transaction('local','readwrite'),store=tx.objectStore('local')
    let next
    tx.oncomplete=()=>resolve(next)
    tx.onabort=()=>reject(tx.error||Error('저장 트랜잭션이 중단되었습니다.'))
    tx.onerror=()=>reject(tx.error)
    const r=store.get(key)
    r.onsuccess=()=>{
      try{next=fn(r.result);store.put(next,key)}
      catch(e){try{tx.abort()}catch{}reject(e)}
    }
    r.onerror=()=>reject(r.error)
  })}
}
