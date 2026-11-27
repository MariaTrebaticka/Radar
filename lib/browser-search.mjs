import fs from 'node:fs';
import path from 'node:path';
import {lookup} from 'node:dns/promises';
import {isIP} from 'node:net';
import {chromium} from '../runtime/browser-worker/node_modules/playwright-core/index.mjs';
import {candidateURL,googleRedirect} from './search-rules.mjs';
export class BrowserAttention extends Error{}
export function sameSearch(a,b){try{const x=new URL(a),y=new URL(b);return x.origin===y.origin&&x.pathname==='/search'&&y.pathname==='/search'&&x.searchParams.get('q')===y.searchParams.get('q');}catch{return false;}}
export function publicIP(ip){if(isIP(ip)===4){const [a,b]=ip.split('.').map(Number);return !(a===0||a===10||a===127||a===169&&b===254||a===172&&b>=16&&b<=31||a===192&&b===168||a===100&&b>=64&&b<=127||a>=224);}return isIP(ip)===6&&/^2|^3/.test(ip);}
export async function safeAddress(value){const u=new URL(value);if(!['https:','http:'].includes(u.protocol)||u.username||u.password||(u.port&&!['80','443'].includes(u.port)))throw Error('Nepovolená webová adresa.');const host=u.hostname.replace(/^\[|\]$/g,'');const ips=isIP(host)?[{address:host}]:await lookup(host,{all:true});if(!ips.length||ips.some(x=>!publicIP(x.address)))throw Error('Súkromné a lokálne adresy sa pri prieskume neotvárajú.');return u.href;}
export class BrowserSearch{
 constructor(directory){this.directory=directory;this.context=null;this.page=null;}
 async ready(){if(this.context&&this.page&&!this.page.isClosed())return;fs.mkdirSync(this.directory,{recursive:true,mode:0o700});this.context=await chromium.launchPersistentContext(this.directory,{channel:'chrome',headless:false,viewport:{width:1200,height:800},acceptDownloads:false});this.context.on('close',()=>{this.context=null;this.page=null;});
  await this.context.route('**/*',async route=>{try{const req=route.request();if(!['document','script','stylesheet','xhr','fetch','image'].includes(req.resourceType()))return await route.abort();await safeAddress(req.url());await route.continue();}catch{await route.abort();}});
  this.page=this.context.pages()[0]||await this.context.newPage();this.page.setDefaultTimeout(15000);
 }
 async visit(url,signal){signal.throwIfAborted();await safeAddress(url);await this.ready();const page=this.page;const abort=()=>page.close().catch(()=>{});signal.addEventListener('abort',abort,{once:true});try{if(page.url()!==url&&!sameSearch(page.url(),url))await page.goto(url,{waitUntil:'domcontentloaded',timeout:25000});signal.throwIfAborted();return page;}finally{signal.removeEventListener('abort',abort);}}
 async challenge(page){const text=(await page.locator('body').innerText({timeout:10000})).slice(0,14000);if(/consent\.google|\/sorry\//.test(page.url())||/unusual traffic|neobvykl[áýou]+ prevádz|neobvykl[ýou]+ provoz|before you continue to google|než budete pokračovat|pred pokračovaním|verify you are human|ověřte.*člověk|overte.*človek/i.test(text))throw new BrowserAttention('Google alebo web vyžaduje tvoju reakciu. Dokonči overenie/súhlas v okne Chrome pre Radar Vyhľadávanie potom automaticky pokračuje.');return text;}
 async canContinue(query){
  const page=this.page;if(!page||page.isClosed())return false;
  try{await this.challenge(page);
   // Only resume when search results exist; no repeated navigation or CAPTCHA retries.
   const u=new URL(page.url());if(!/(^|\.)google\.(com|cz)$/.test(u.hostname)||u.pathname!=='/search'||query&&u.searchParams.get('q')!==query)return false;
   return await page.locator('a[href]').evaluateAll(nodes=>nodes.some(a=>{if(!a.getClientRects().length||!a.querySelector('h3,[role=heading]'))return false;try{const u=new URL(a.href);return /^https?:$/.test(u.protocol)&&(!/(^|\.)google\./.test(u.hostname)||['/url','/goto'].includes(u.pathname));}catch{return false;}}));
  }catch{return false;}
 }
 async search(query,signal){const url='https://www.google.com/search?'+new URLSearchParams({q:query,hl:'cs',gl:'cz',num:'10'});const page=await this.visit(url,signal);await this.challenge(page);await page.locator('a[href]').first().waitFor({state:'visible',timeout:10000}).catch(()=>{});await this.challenge(page);
  const links=await page.locator('a[href]').evaluateAll(nodes=>nodes.filter(a=>a.getClientRects().length&&a.innerText.trim().length>3).map(a=>({url:a.href,title:(a.querySelector('h3,[role=heading]')?.innerText||a.innerText).trim().slice(0,200)})));
  const results=[];for(const link of links){let raw=link.url;try{const u=new URL(raw);if(/(^|\.)google\./.test(u.hostname)&&u.pathname==='/url')raw=u.searchParams.get('q')||u.searchParams.get('url')||raw;}catch{}const url=candidateURL(raw)||(googleRedirect(raw)?raw:null);if(url&&!results.some(r=>r.url===url))results.push({url,title:link.title});}
  if(!results.length){const excerpt=(await page.locator('body').innerText()).slice(0,600);if(/did not match any documents|žádné dokumenty|nenašli žiadne výsledky/i.test(excerpt))return [];throw new BrowserAttention('Google nevrátil čitateľné odkazy na firmy. Stránka: '+await page.title()+'. Skontroluj okno Chrome a pokračuj, prípadne zmeň parametre.');}return results.slice(0,15);
 }
 async read(url,signal){const page=await this.visit(url,signal);await this.challenge(page);const result=await page.evaluate(()=>{const title=document.title;const siteName=document.querySelector('meta[property="og:site_name"]')?.content||'';const text=document.body.innerText.replace(/\s+/g,' ').trim();return {title,siteName,text:text.slice(0,8500)+' '+text.slice(-1800),url:location.href};});signal.throwIfAborted();return result;}
 async close(){await this.context?.close();}
}
