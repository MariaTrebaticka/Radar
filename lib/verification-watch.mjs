// Observe readiness only: never solve a challenge or reload the user's page.
export function verificationWatch({store,queue,ready,now=Date.now,limit=30*60*1000}){
 let busy=false;const attempts=new Map();
 return async()=>{
  if(busy||queue.current)return;busy=true;
  try{
   const jobs=store.jobs().filter(j=>j.kind==='search'&&j.status==='waiting');
   for(const id of attempts.keys())if(!store.jobs().some(j=>j.id===id&&['waiting','queued','running'].includes(j.status)))attempts.delete(id);
   for(const job of jobs){
    const key=JSON.stringify([job.result?.queryIndex,job.result?.checked,job.result?.pending?.[0]?.url]);
    const previous=attempts.get(job.id);const entry=previous?.key===key?previous:{key,started:now(),resumed:false};attempts.set(job.id,entry);
    if(entry.resumed||now()-entry.started>limit)continue;
    if(await ready(job)&&store.job(job.id)?.status==='waiting'&&!queue.current){entry.resumed=true;queue.resume(job.id);}
   }
  }finally{busy=false;}
 };
}
