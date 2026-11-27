import http from 'node:http';
import https from 'node:https';
import {lookup} from 'node:dns/promises';
import {load} from '../runtime/browser-worker/node_modules/cheerio/dist/esm/index.js';
import {publicIP,safeAddress,BrowserAttention} from './browser-search.mjs';
const compact=s=>String(s||'').replace(/\s+/g,' ').trim();
export function parseCompanyHtml(html,url){
 const $=load(html);const title=compact($('title').text());const siteName=compact($('meta[property="og:site_name"]').attr('content'));
 const organizations=[];function walk(v,depth=0){if(!v||depth>5)return;if(Array.isArray(v)){v.slice(0,30).forEach(x=>walk(x,depth+1));return;}if(typeof v!=='object')return;if(/Organization|Corporation|LocalBusiness/.test(String(v['@type']||''))&&typeof v.name==='string')organizations.push(compact(v.name));if(v['@graph'])walk(v['@graph'],depth+1);if(v.publisher)walk(v.publisher,depth+1);}
 $('script[type="application/ld+json"]').each((_,el)=>{try{walk(JSON.parse($(el).text()));}catch{}});
 const contactUrl=$('a[href]').map((_,el)=>{try{const u=new URL($(el).attr('href'),url);return /kontakt|contact/i.test($(el).text())&&u.hostname===new URL(url).hostname&&!/mailto:|tel:/.test(u.protocol)?u.href:null;}catch{return null;}}).get().find(x=>x!==url)||'';
 const headings=$('h1').map((_,e)=>compact($(e).text())).get();
 $('script,style,noscript,svg,nav,form,iframe,[hidden],[aria-hidden="true"]').remove();
 $('br').replaceWith('\n');$('p,div,section,li,h1,h2,h3,h4,address,footer,article').append('\n');
 const text=$('body').text().split(/\n+/).map(compact).filter(Boolean).join('\n').slice(0,60000);
 return {url,title,siteName,contactUrl,companyNames:[...new Set([...organizations,siteName,...title.split(/\s[|–—-]\s/),...headings])].filter(x=>x.length>=3&&x.length<=100&&!/^(home|úvod|kontakt|o nás|služby|kariéra)$/i.test(x)).slice(0,10),text,readMethod:'html'};
}
async function download(url,signal){
 await safeAddress(url);signal.throwIfAborted();
 return new Promise((resolve,reject)=>{
  const client=url.startsWith('https:')?https:http;
  const req=client.get(url,{signal,headers:{'User-Agent':'KoderiaRadar/0.3 (public company research)','Accept':'text/html,application/xhtml+xml','Accept-Encoding':'identity'},lookup:(hostname,options,callback)=>{
   lookup(hostname,{all:true}).then(ips=>{if(!ips.length||ips.some(x=>!publicIP(x.address)))throw Error('Nepovolená cieľová adresa.');const chosen=ips.find(x=>x.family===4)||ips[0];if(options.all)callback(null,[chosen]);else callback(null,chosen.address,chosen.family);}).catch(callback);
  }},res=>{
   if([301,302,303,307,308].includes(res.statusCode)){res.resume();resolve({redirect:res.headers.location});return;}
   if(res.statusCode!==200){res.resume();reject(Error('Web vrátil HTTP '+res.statusCode));return;}
   if(!/text\/html|application\/xhtml\+xml/i.test(res.headers['content-type']||'')){res.resume();reject(Error('Zdroj nie je HTML stránka.'));return;}
   let size=0;const chunks=[];res.on('data',chunk=>{size+=chunk.length;if(size>2_000_000){req.destroy(Error('Stránka prekročila limit 2 MB.'));return;}chunks.push(chunk);});res.on('error',reject);res.on('end',()=>resolve({html:Buffer.concat(chunks).toString('utf8')}));
  });req.setTimeout(12000,()=>req.destroy(Error('Web neodpovedal do 12 sekúnd.')));req.on('error',reject);
 });
}
export async function readHtml(url,signal){const timed=AbortSignal.any([signal,AbortSignal.timeout(15000)]);let current=url;for(let n=0;n<6;n++){const response=await download(current,timed);if(response.redirect){current=new URL(response.redirect,current).href;continue;}const result=parseCompanyHtml(response.html,current);if(/verify you are human|unusual traffic|captcha|just a moment/i.test(result.title+' '+result.text.slice(0,600)))throw new BrowserAttention('Web vyžaduje overenie v prehliadači.');if(result.text.length<450||/enable javascript|zapněte javascript|povoľte javascript/i.test(result.text.slice(0,1000)))throw Error('Stránka potrebuje JavaScript.');return result;}throw Error('Príliš veľa presmerovaní.');}
export function hybridReader(browser){return {search:(q,s)=>browser.search(q,s),read:async(url,signal)=>{
 let page;try{page=await readHtml(url,signal);}catch(e){signal.throwIfAborted();if(/nie je HTML|limit 2 MB|Nepovolená|Súkromné/.test(e.message))throw e;page={...await browser.read(url,signal),readMethod:'browser'};}
 if(page.contactUrl){try{const contact=await readHtml(page.contactUrl,signal);if(new URL(contact.url).hostname===new URL(page.url).hostname)page.contact={url:contact.url,text:contact.text.slice(0,8000)};}catch{signal.throwIfAborted();}}
 return page;
}};}
