import test from 'node:test';
import assert from 'node:assert/strict';
import {verificationWatch} from '../lib/verification-watch.mjs';
import {sameSearch} from '../lib/browser-search.mjs';
test('verification waits, resumes once, and does not loop on unreadable results',async()=>{
 const job={id:'a',kind:'search',status:'waiting'};let ready=false,count=0;
 const store={jobs:()=>[job],job:()=>job};
 const queue={current:null,resume:()=>{count++;job.status='queued';}};
 const tick=verificationWatch({store,queue,ready:async()=>ready});
 await tick();assert.equal(count,0);ready=true;await Promise.all([tick(),tick()]);assert.equal(count,1);
 job.status='waiting';await tick();assert.equal(count,1);
 job.status='cancelled';await tick();assert.equal(count,1);
});
test('watch expires and cancellation during readiness prevents resume',async()=>{
 let time=0,count=0;const job={id:'b',kind:'search',status:'waiting'};
 const store={jobs:()=>[job],job:()=>job},queue={current:null,resume:()=>count++};
 const tick=verificationWatch({store,queue,now:()=>time,limit:10,ready:async()=>false});
 await tick();time=11;await tick();assert.equal(count,0);
 const cancelled=verificationWatch({store,queue,ready:async()=>{job.status='cancelled';return true;}});
 await cancelled();assert.equal(count,0);
});
test('verified Google query survives tracking parameters but not a new query',()=>{
 assert.equal(sameSearch('https://www.google.com/search?q=logistika&sei=123','https://www.google.com/search?q=logistika&hl=cs'),true);
 assert.equal(sameSearch('https://www.google.com/search?q=other','https://www.google.com/search?q=logistika'),false);
 assert.equal(sameSearch('https://www.google.com/sorry/?q=logistika','https://www.google.com/search?q=logistika'),false);
});
