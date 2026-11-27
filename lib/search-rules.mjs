import tldts from '../runtime/browser-worker/node_modules/tldts/dist/index.cjs.min.js';
const {getDomain}=tldts;
export const SEARCH_LIMIT=10;
export const MAX_PAGES=30;
export const MAX_DURATION=12*60*1000;
const excluded=new Set(['google.com','google.cz','youtube.com','facebook.com','linkedin.com','instagram.com','wikipedia.org','jobs.cz','prace.cz','startupjobs.cz','firmy.cz','idnes.cz','novinky.cz','seznam.cz','lupa.cz','czechcrunch.cz','justice.cz','kurzy.cz','ekonom.cz','zcu.cz','businessinfo.cz','praktickalogistika.cz','czech-logistics.eu']);
export function companyDomain(value){try{const u=new URL(value.includes('://')?value:'https://'+value);return getDomain(u.hostname,{allowPrivateDomains:true})||u.hostname.replace(/^www\./,'').toLowerCase();}catch{return '';}}
export function candidateURL(value){try{const u=new URL(value);if(!['http:','https:'].includes(u.protocol)||u.username||u.password||!u.hostname.includes('.')||excluded.has(companyDomain(value))||/\.(pdf|zip|jpg|png|docx?)$/i.test(u.pathname))return null;u.hash='';return u.href;}catch{return null;}}
export function searchQueries(query,category){const q=query.trim();const focus={sw:'firma digitalizace software',team:'firma vývoj produkt projekt',bs:'firma kariéra vývojář Java React'}[category];if(!focus||q.length<3||q.length>250)throw Error('Vyberte kategóriu a zadajte 3 až 250 znakov.');return [...new Set([`${q} Česká republika společnost`,`${q} site:cz ${category==='sw'?'o nás kontakt':'kariéra vývoj'}`,`${q} Česko ${focus}`])];}
export function duplicateOf(records,{domain,ico}){const d=companyDomain(domain);return records.find(r=>(ico&&r.ico===ico)||(d&&companyDomain(r.domain)===d));}
export function validIco(value){if(!/^\d{8}$/.test(value))return false;const sum=[...value.slice(0,7)].reduce((n,x,i)=>n+Number(x)*(8-i),0);return Number(value[7])===(11-sum%11)%10;}
const norm=s=>String(s||'').normalize('NFKC').replace(/\s+/g,' ').trim().toLowerCase();
export function validateAssessment(a,page){
 const corpus=norm(page.text+' '+(page.contact?.text||'')+' '+page.title+' '+(page.siteName||'')+' '+page.url+' '+(page.companyNames||[]).join(' '));
 if(a?.isCompany!==true||a?.relevant!==true)return {valid:false,reason:String(a?.reason||'Stránka nezodpovedá zadaniu.').slice(0,400)};
 for(const field of ['company','evidence','czechEvidence','hypothesis'])if(typeof a[field]!=='string'||!a[field].trim()||a[field].length>1200)return {valid:false,reason:'AI vrátila neúplné hodnotenie.'};
 if(a.company.length>160||!corpus.includes(norm(a.company)))return {valid:false,reason:'Názov firmy sa nepodarilo doložiť v zdroji.'};
 if(/praha|prague|brno|ostrava|plzeň|česká republika|czech republic/i.test(a.evidence)&&!/logist|doprav|přeprav|poskyt|provoz|výrob|vyvíj|vývoj|softwar|služb|řešení|sklad|technolog|produkt|zákazník|klient|hledáme|nabíz|nabíz|obchod|finan|pojišt|bank|automat|integr/i.test(a.evidence))return {valid:false,reason:'Samotná adresa nestačí ako podklad obchodnej príležitosti.'};
 if(a.evidence.length<15||!corpus.includes(norm(a.evidence)))return {valid:false,reason:'Obchodný signál nie je doložený citáciou zo stránky.'};
 if(a.czechEvidence.length<4||!corpus.includes(norm(a.czechEvidence))||!/česk|czech|praha|prague|brno|ostrava|plzeň|olomouc|liberec|pardubic|hradec|budějovic|zlí[nn]|ičo/i.test(a.czechEvidence))return {valid:false,reason:'Chýba doložená väzba na český trh.'};
 const matches=[...(page.text+' '+(page.contact?.text||'')).matchAll(/I[ČC]O\s*[:.]?\s*(\d[\d\s]{6,12}\d)/gi)].map(m=>m[1].replace(/\s/g,''));
 const icos=[...new Set(matches.filter(validIco))];
 return {valid:true,value:{company:a.company.trim(),evidence:a.evidence.trim(),hypothesis:a.hypothesis.trim(),ico:icos.length===1?icos[0]:'',source:[page.url,page.contact?.url].includes(a.evidenceSource)?a.evidenceSource:page.url,notes:`Kandidát z automatického prieskumu; obchodnú vhodnosť overiť. Český trh — zdroj: ${a.czechEvidence.trim()} (${[page.url,page.contact?.url].includes(a.czechSource)?a.czechSource:page.url}). Kontakt ani rozpočet zatiaľ neoverené.`}};
}

export function googleRedirect(value){try{const u=new URL(value);return u.protocol==='https:'&&['www.google.com','www.google.cz'].includes(u.hostname)&&u.pathname==='/goto'&&!!u.searchParams.get('url');}catch{return false;}}
