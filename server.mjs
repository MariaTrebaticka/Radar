import http from 'node:http';
import {verificationWatch} from './lib/verification-watch.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes} from 'node:crypto';
import {cases,categories,seed} from './catalog.mjs';
import {validateRecord,approvalProblems,csv} from './domain.mjs';
import {Store} from './lib/store.mjs';
import {JobQueue} from './lib/jobs.mjs';
import {aiStatus,generateLocal,assessCompany} from './lib/local-ai.mjs';
import {hybridReader} from './lib/html-reader.mjs';
import {BrowserSearch} from './lib/browser-search.mjs';
import {createSearchHandler} from './lib/search-worker.mjs';
import {searchQueries,duplicateOf} from './lib/search-rules.mjs';
const root=path.dirname(fileURLToPath(import.meta.url));
const data=process.env.RADAR_DATA_DIR||path.join(root,'data');fs.mkdirSync(data,{recursive:true,mode:0o700});
const token=randomBytes(24).toString('hex');
const port=Number(process.env.PORT||4318);
const origin=`http://127.0.0.1:${port}`;
const server=http.createServer();
await new Promise((resolve,reject)=>server.once('error',reject).listen(port,'127.0.0.1',resolve));
const store=new Store(data,seed);
const browser=new BrowserSearch(path.join(data,'browser-profile'));
const queue=new JobQueue(store,{search:createSearchHandler({store,browser:hybridReader(browser),assess:(page,params,options)=>assessCompany(root,page,params,options)}),generate:async({id,revision},{signal})=>{
 const r=store.get(id);if(!r||r.revision!==revision||r.status==='sent')throw Error('Záznam sa zmenil.');
 const draft=await generateLocal(root,r,{signal});signal.throwIfAborted();
 const updated={...r,...draft,status:'draft',revision:r.revision+1,audit:[...r.audit,{at:new Date().toISOString(),action:'Návrh vytvorený lokálnym modelom Qwen3 4B'}]};
 store.save(updated,revision);return {recordId:id};
}});
const checkVerification=verificationWatch({store,queue,ready:job=>browser.canContinue(job.result?.queries?.[job.result?.queryIndex])});
const verificationTimer=setInterval(()=>checkVerification().catch(()=>{}),2500);verificationTimer.unref();
function json(res,status,obj){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(obj));}
async function body(req){let s='';for await(const c of req){s+=c;if(s.length>1000000)throw Error('Požiadavka je príliš veľká.');}return JSON.parse(s||'{}');}
server.on('request',async(req,res)=>{try{
 if(!['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host)){json(res,403,{error:'Nepovolený hostiteľ.'});return;}
 const url=new URL(req.url,origin),p=url.pathname;
 if(req.method==='POST'){
  if(req.headers['x-radar-token']!==token||!['http://127.0.0.1:'+port,'http://localhost:'+port].includes(req.headers.origin)){json(res,403,{error:'Obnovte stránku; požiadavka nemá platné lokálne oprávnenie.'});return;}
 }
 if(p==='/local/state'&&req.method==='GET'){json(res,200,{version:'0.3.0',records:store.records(),jobs:store.jobs(),ai:aiStatus(root),cases,categories,token,integrations:{search:true,erp:false,outlook:false,lusha:false},dataPath:data});return;}
 if(p==='/local/export'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="koderia-radar.csv"','Cache-Control':'no-store'});res.end(csv(store.records()));return;}
 if(p==='/local/search'&&req.method==='POST'){const b=await body(req);if(typeof b.query!=='string')throw Error('Zadajte parametre vyhľadávania.');searchQueries(b.query,b.category);if(!aiStatus(root).ready)throw Error('Lokálna AI nie je nainštalovaná.');json(res,202,queue.enqueue('search',{query:b.query.trim(),category:b.category,limit:10}));return;}
 if(p==='/local/jobs/resume'&&req.method==='POST'){const b=await body(req);json(res,200,queue.resume(b.id));return;}
 if(p==='/local/jobs/cancel'&&req.method==='POST'){const b=await body(req);json(res,200,queue.cancel(b.id));return;}
 if(p==='/local/records'&&req.method==='POST'){const b=await body(req);const old=b.id?store.get(b.id):null;if(b.id&&!old)throw Error('Záznam neexistuje.');if(old&&b.revision!==old.revision){json(res,409,{error:'Záznam sa medzitým zmenil. Obnovte stránku.'});return;}if(old?.status==='sent')throw Error('Odoslaný záznam je uzamknutý; história musí zostať zachovaná.');const record=validateRecord(b,old);if(duplicateOf(store.records().filter(r=>r.id!==record.id),record))throw Error('Firma s touto doménou alebo IČO už existuje.');if(old?.research)record.research=old.research;store.save(record,old?.revision);json(res,200,record);return;}
 const match=p.match(/^\/local\/records\/([^/]+)\/(generate|approve|sent|reject)$/);
 if(match&&req.method==='POST'){const b=await body(req),r=store.get(match[1]);if(!r)throw Error('Záznam neexistuje.');if(b.revision!==r.revision){json(res,409,{error:'Záznam sa zmenil. Obnovte stránku.'});return;}if(r.status==='sent')throw Error('Odoslaný záznam je uzamknutý.');const action=match[2];
 if(action==='generate'){if(store.jobs().some(j=>j.kind==='generate'&&j.payload.id===r.id&&['queued','running'].includes(j.status)))throw Error('Návrh pre túto firmu sa už pripravuje.');if(!aiStatus(root).ready)throw Error('Lokálny model nie je pripravený.');json(res,202,queue.enqueue('generate',{id:r.id,revision:r.revision}));return;}
 if(action==='approve'){const missing=approvalProblems(r);if(missing.length)throw Error('Pred schválením: '+missing.join(', '));r.status='approved';}
 if(action==='reject'){r.status='rejected';}
 if(action==='sent'){if(r.status!=='approved')throw Error('Najprv schváľte aktuálny e-mail.');if(b.confirmed!==true)throw Error('Potvrďte skutočné odoslanie v Outlooku.');r.status='sent';r.sentAt=new Date().toISOString();r.sentEvidence='Ručne potvrdené Máriou; bez automatického overenia v Outlooku';}
 r.revision++;r.audit.push({at:new Date().toISOString(),action:{generate:'Vytvorený návrh zo signálu a referencie',approve:'Mária schválila aktuálny text a príjemcu',sent:'Mária ručne potvrdila odoslanie; ERP neprepojené',reject:'Vyradené z oslovovania'}[action]});store.save(r,b.revision);json(res,200,r);return;}
 if(p.startsWith('/local/')){json(res,404,{error:'Rozhranie neexistuje.'});return;}
 if(!['GET','HEAD'].includes(req.method)){json(res,405,{error:'Nepovolená metóda.'});return;}
 let relative=decodeURIComponent(p).replace(/^\/+/,''),file=path.resolve(root,'dist',relative||'index.html');const dist=path.join(root,'dist');if(!file.startsWith(dist+path.sep)){json(res,403,{error:'Nepovolená cesta.'});return;}if(!fs.existsSync(file)||fs.statSync(file).isDirectory())file=path.join(dist,'index.html');if(!fs.existsSync(file)){json(res,503,{error:'Najprv vytvorte frontend build.'});return;}
 const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png'};
 res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'",'Referrer-Policy':'no-referrer'});res.end(req.method==='HEAD'?undefined:fs.readFileSync(file));
 }catch(e){json(res,e.status||400,{error:e.message||'Operácia sa nepodarila.'});}});
console.log(`Koderia Radar: ${origin}`);

for(const event of ['SIGINT','SIGTERM'])process.on(event,async()=>{clearInterval(verificationTimer);queue.current?.controller.abort();await browser.close().catch(()=>{});server.close();process.exit(0);});
