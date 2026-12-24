// Legacy histories may be unordered (Android imports). Count each card once per day.
export function daily(p,index,now=Date.now()){
 const start=new Date(now);start.setHours(0,0,0,0)
 const earlier=new Set(),today=new Set()
 for(const e of p.events){
   if(e.t>now||!index.has(e.id))continue
   if(e.t<+start)earlier.add(e.id)
   else today.add(e.id)
 }
 let fresh=0
 for(const id of today)if(!earlier.has(id))fresh++
 return {fresh,review:today.size-fresh,today}
}
export function reviewGoal(p){
 return Number.isInteger(p.reviewGoal)&&p.reviewGoal>=0&&p.reviewGoal<=100?p.reviewGoal:20
}
export function plan(p,counts,fresh,due){
 const n=fresh.slice(0,Math.max(0,p.goal-counts.fresh))
 const r=due.filter(c=>!counts.today.has(c.id)).slice(0,Math.max(0,reviewGoal(p)-counts.review))
 // Alternate so even a short session can include both.
 return Array.from({length:Math.max(n.length,r.length)},(_,i)=>[r[i],n[i]]).flat().filter(Boolean)
}
export const round=p=>Number.isSafeInteger(p.pass)&&p.pass>0?p.pass:1
export const covered=(p,c)=>round(p)===1?!!p.rows[c.id]?.reps:p.visited?.[c.id]===true
export function advance(p,cards){
 if(!cards.length||!cards.every(c=>covered(p,c)))return false
 p.pass=round(p)+1;p.visited={}
 return true
}
export function mastery(r){
 if(!r?.reps)return '미학습'
 if(r.miss)return '다시 보기'
 if(r.state==='REVIEW'&&r.reps>=2&&r.s>=21)return '숙련'
 return r.state==='REVIEW'?'복습 중':'익히는 중'
}
export const weak=r=>!!r?.miss||!!r?.wrong&&r.wrong/r.reps>=.3
export function enqueueRetry(s,id){
 if(s.mode==='listen'||s.wrong.includes(id))return
 s.wrong.push(id)
 if(!s.ids.includes(id,s.i+1))s.ids.splice(s.i+4,0,id)
}
export function dayGroups(cards,p){
 const groups=new Map()
 for(const c of cards){
   if(!groups.has(c.day))groups.set(c.day,{day:c.day,total:0,done:0,weak:0})
   const g=groups.get(c.day)
   g.total++
   if(covered(p,c))g.done++
   if(weak(p.rows[c.id]))g.weak++
 }
 return [...groups.values()]
}