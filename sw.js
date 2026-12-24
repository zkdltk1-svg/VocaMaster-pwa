const prefix='vm-'+self.registration.scope+'-',cache=prefix+'13'
const paths=['./','./app.mjs','./progress.mjs','./engine.mjs','./sentence.mjs','./speech.mjs','./exam.mjs','./grammar.mjs','./data.mjs','./sync.mjs','./style.css','./books.svg','./manifest.webmanifest','./192.png','./512.png'].map(path=>new URL(path,self.registration.scope).href)
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const target=await caches.open(cache)
 await Promise.all(paths.map(async url=>{
   const r=await fetch(url,{cache:'no-store',redirect:'error'})
   if(!r.ok)throw Error('Offline cache incomplete')
   await target.put(url,r)
 }))
 await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==cache)await caches.delete(k)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url)
 if(url.pathname.startsWith('/api/'))return
 if(e.request.method==='GET'&&paths.includes(e.request.url))
   e.respondWith(caches.open(cache).then(async c=>await c.match(e.request)||fetch(e.request)))
})
