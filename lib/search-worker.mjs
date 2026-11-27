import {validateRecord} from '../domain.mjs';
import {SEARCH_LIMIT,MAX_PAGES,MAX_DURATION,searchQueries,companyDomain,candidateURL,googleRedirect,duplicateOf,validateAssessment} from './search-rules.mjs';
import {BrowserAttention} from './browser-search.mjs';
export function createSearchHandler({store,browser,assess}){return async(params,{signal,id,checkpoint,report})=>{
 const state=checkpoint?structuredClone(checkpoint):{query:params.query,category:params.category,limit:SEARCH_LIMIT,queries:searchQueries(params.query,params.category),queryIndex:0,pending:[],seen:[],recordIds:[],checked:0,duplicates:0,rejected:0,errors:0,events:[],elapsedMs:0};
 const started=Date.now();const baseElapsed=state.elapsedMs||0;state.waiting=false;state.reason='';
 const update=message=>{state.message=message;state.elapsedMs=baseElapsed+Date.now()-started;report(structuredClone(state));};
 const event=(url,outcome,reason)=>{state.events.push({url,outcome,reason,at:new Date().toISOString()});};
 try{
  while(state.recordIds.length<SEARCH_LIMIT&&state.checked<MAX_PAGES){
   signal.throwIfAborted();if(baseElapsed+Date.now()-started>=MAX_DURATION){state.reason='Dosiahnutý časový limit 12 minút.';break;}
   if(!state.pending.length){if(state.queryIndex>=state.queries.length){state.reason='Vyčerpané tri vyhľadávacie dopyty.';break;}update(`Hľadám zdroje · dopyt ${state.queryIndex+1}/${state.queries.length}`);state.pending=await browser.search(state.queries[state.queryIndex],signal);state.queryIndex++;update('Výsledky vyhľadávania načítané.');}
   if(!state.pending.length)continue;
   const candidate=state.pending[0];const domain=googleRedirect(candidate.url)?'':companyDomain(candidate.url);const identity=domain||candidate.url;
   if((!candidateURL(candidate.url)&&!googleRedirect(candidate.url))||state.seen.includes(identity)){state.pending.shift();continue;}
   if(duplicateOf(store.records(),{domain})){state.pending.shift();state.seen.push(domain);state.duplicates++;event(candidate.url,'duplicate','Firma už je v lokálnej databáze.');update('Preskakujem existujúcu firmu: '+domain);continue;}
   update('Čítam web: '+(domain||candidate.title||'výsledok Google'));
   try{
    const page=await browser.read(candidate.url,signal);signal.throwIfAborted();state.checked++;
    const finalDomain=companyDomain(page.url);
    if(state.seen.includes(finalDomain)||!candidateURL(page.url)||duplicateOf(store.records(),{domain:finalDomain})){state.duplicates++;event(page.url,'duplicate','Cieľová doména je v DB alebo nejde o firemný web.');}
    else{
     state.seen.push(finalDomain);
     update('Lokálna AI vyhodnocuje: '+finalDomain);
     const remaining=MAX_DURATION-(baseElapsed+Date.now()-started);
     if(remaining<=0){state.reason='Dosiahnutý časový limit 12 minút.';break;}
     const assessment=await assess(page,params,{signal:AbortSignal.any([signal,AbortSignal.timeout(remaining)])});signal.throwIfAborted();
     if(baseElapsed+Date.now()-started>=MAX_DURATION){state.reason='Dosiahnutý časový limit 12 minút.';break;}
     const check=validateAssessment(assessment,page);
     if(!check.valid){state.rejected++;event(page.url,'rejected',check.reason);}
     else if(duplicateOf(store.records(),{domain:finalDomain,ico:check.value.ico})){state.duplicates++;event(page.url,'duplicate','Rovnaké IČO alebo doména už existuje.');}
     else{
      const record=validateRecord({...check.value,domain:finalDomain,category:params.category,caseId:'data',source:check.value.source||page.url,sourceDate:new Date().toISOString().slice(0,10),emailVerified:false});
      record.research={jobId:id,query:params.query,readMethod:page.readMethod||'browser',assessment:'AI kandidát — vyžaduje kontrolu',checkedAt:new Date().toISOString()};
      record.audit=[{at:new Date().toISOString(),action:'Automaticky nájdený kandidát; zdroj a citácia uložené, kontakt neoverený'}];
      signal.throwIfAborted();store.save(record);state.recordIds.push(record.id);event(page.url,'saved',record.company);state.seen.push(finalDomain);
     }
    }
   }catch(e){if(signal.aborted)throw e;if(e instanceof BrowserAttention)throw e;state.errors++;event(candidate.url,'error',e.message);}
   state.pending.shift();state.seen.push(identity);update(`Uložené ${state.recordIds.length}/${SEARCH_LIMIT} · preverené ${state.checked} · duplicity ${state.duplicates}`);
  }
  if(state.recordIds.length===SEARCH_LIMIT)state.reason='Uložených 10 nových kandidátov.';
  else if(state.checked>=MAX_PAGES)state.reason='Dosiahnutý limit 30 kontrolovaných stránok.';
  update(`Hotovo: ${state.recordIds.length}/${SEARCH_LIMIT} nových kandidátov. ${state.reason}`);return state;
 }catch(e){if(e instanceof BrowserAttention){state.waiting=true;state.reason=e.message;update(e.message);return state;}throw e;}
};}
