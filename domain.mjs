import {cases,categories} from './catalog.mjs';
import {randomUUID} from 'node:crypto';
export function cleanUrl(value){if(!value)return '';try{const u=new URL(value);if(!['http:','https:'].includes(u.protocol))throw Error();return u.href;}catch{throw Error('Zdroj musí byť platná http/https adresa.');}}
export function domainOf(value){try{const u=new URL(value.includes('://')?value:'https://'+value);return u.hostname.toLowerCase().replace(/^www\./,'');}catch{throw Error('Zadajte platnú doménu spoločnosti.');}}
export function validateRecord(input,previous){
 const fields=['company','domain','ico','city','sector','person','role','contactSource','email','emailSource','evidence','source','sourceDate','hypothesis','budget','caseId','subject','body','notes','erpNote'];
 const out={}; for(const f of fields){out[f]=String(input[f]??'').trim();if(out[f].length>20000)throw Error('Príliš dlhý text.');}
 if(!out.company||!out.domain)throw Error('Vyplňte spoločnosť a doménu.');
 out.domain=domainOf(out.domain); if(!out.domain.includes('.'))throw Error('Neplatná doména.');
 if(out.ico&&!/^\d{8}$/.test(out.ico))throw Error('České IČO musí mať 8 číslic.');
 for(const f of ['source','contactSource','emailSource'])out[f]=cleanUrl(out[f]);
 if(out.email&&!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(out.email))throw Error('Neplatný e-mail.');
 if(!categories[input.category])throw Error('Neplatná kategória.');
 out.category=input.category;out.emailVerified=input.emailVerified===true;
 if(out.emailVerified&&(!out.email||!out.emailSource||!out.person||!out.contactSource))throw Error('Na overenie e-mailu doplňte osobu a zdroje kontaktu aj adresy.');
 out.id=previous?.id??randomUUID();out.revision=(previous?.revision??0)+1;
 out.status='draft';out.erp='unchecked';out.audit=previous?.audit??[];
 if(previous){out.erp=previous.erp;out.audit=[...out.audit,{at:new Date().toISOString(),action:'Úprava záznamu; predchádzajúce schválenie zrušené'}];}
 if(previous&&(previous.domain!==out.domain||previous.ico!==out.ico||previous.company!==out.company)&&input.erpNote===previous.erpNote)out.erpNote='';
 return out;
}
export function approvalProblems(r){return [!r.person&&'chýba rozhodovateľ',!r.role&&'chýba funkcia',!r.contactSource&&'chýba zdroj kontaktu',(!r.email||!r.emailVerified||!r.emailSource)&&'e-mail nie je overený',(!r.source||!r.evidence)&&'chýba zdroj obchodného signálu',(!r.subject||!r.body)&&'chýba text e-mailu'].filter(Boolean);}
export function generate(r){
 const c=cases.find(c=>c.id===r.caseId);if(!c?.pitch)throw Error('Vyberte doloženú referenciu alebo demo Pulse.');
 if(!r.evidence||!r.hypothesis)throw Error('Najprv doplňte signál a hypotézu príležitosti.');
 const offer={sw:'Radi by sme s vami preverili možnosť dodania konkrétneho softvérového riešenia vrátane analýzy, vývoja a integrácie.',team:'Vieme zostaviť tím viacerých špecialistov a prevziať jasne ohraničenú časť projektu v spolupráci s vaším interným tímom.',bs:'Vieme preveriť dostupnosť vhodného IT špecialistu na dočasné posilnenie vášho tímu podľa potrebnej technológie a seniority.'}[r.category];
 return {subject:`${r.company}: ${r.category==='sw'?'priestor pre softvérovú spoluprácu':r.category==='team'?'tím pre konkrétnu časť vášho projektu':'posilnenie vývojových kapacít'}`,body:`Dobrý deň,\n\npri príprave oslovenia vašej spoločnosti ma zaujalo: ${r.evidence}\n\nNapadla mi možnosť spolupráce, ktorú by som si s vami rada overila: ${r.hypothesis}\n\n${offer} ${c.pitch}\n\nMá zmysel dohodnúť si krátky, približne 15-minútový rozhovor a overiť, či je táto téma pre vás aktuálna?\n\nĎakujem a prajem príjemný deň.\nMária Trebatická\nSales Consultant | Koderia\n\n${c.url?'Referencia: '+c.url:''}`.trim()};
}
export function csv(records){const columns={company:'Spoločnosť',domain:'Doména',ico:'IČO',category:'Kategória',evidence:'Obchodný signál',hypothesis:'Príležitosť — hypotéza',budget:'Finančný potenciál',person:'Rozhodovateľ',role:'Funkcia',email:'E-mail',emailVerified:'E-mail doložený zdrojom',contactSource:'Zdroj osoby',emailSource:'Zdroj e-mailu',source:'Zdroj signálu',sourceDate:'Dátum kontroly',subject:'Predmet',body:'Návrh e-mailu',status:'Stav',erp:'ERP stav',erpNote:'Podrobnosti kontroly ERP',notes:'Poznámky'};const cell=v=>'"'+String(v??'').replace(/^[=+@\-\t\r]/,"'$&").replaceAll('"','""')+'"';return '\ufeff'+[Object.values(columns),...records.map(r=>Object.keys(columns).map(k=>k==='category'?categories[r[k]]:r[k]))].map(row=>row.map(cell).join(';')).join('\r\n');}
