const base='http://127.0.0.1:4318';
const state=await fetch(base+'/local/state').then(r=>r.json());
const post=async(path,body)=>{const response=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json','Origin':base,'X-Radar-Token':state.token},body:JSON.stringify(body)});const result=await response.json();if(!response.ok)throw Error(result.error);return result;};
const old=state.records.find(r=>r.domain==='tgs.cz');if(!old)throw Error('TGS záznam chýba.');
const saved=await post('/local/records',{...old,
 company:'TGS nástroje-stroje-technologické služby spol. s r.o.',ico:'64833500',city:'Mýto',sector:'Strojárstvo a priemyselné technológie',
 person:'Jan Kořínek',role:'Technický riaditeľ',email:'jan.korinek@tgs.cz',contactSource:'https://tgs.cz/kontakty',emailSource:'https://tgs.cz/kontakty',emailVerified:true,
 evidence:'TGS v článku z 19. 6. 2024 opisuje digitalizáciu skladu a objednávok a ďalšie plánované kroky automatizácie.',
 hypothesis:'Overiť dnešné priority a prípadnú potrebu prepojenia prevádzkových dát a reportingu; starší článok nepotvrdzuje otvorený projekt.',
 budget:'Investície do informačného systému sú historickým signálom; aktuálny rozpočet nepotvrdený.',
 erpNote:'Asistovaná kontrola ERP cez pripojený konektor 27. 11. 2026: názov „TGS“ bez zhody. Nejde o úplnú kontrolu všetkých aliasov podľa IČO. Firma nebola založená.',
 notes:'Kontakt a funkcia doložené oficiálnou stránkou 27. 11. 2026; doručiteľnosť schránky netestovaná. Lusha pri tomto kontakte nebola použitá, verejný zdroj už adresu poskytuje. Historický signál z roku 2024 musí potvrdiť príjemca. Kontrola ERP podľa názvu TGS nenašla zhodu; IČO treba preveriť pred založením.',
 subject:'TGS: nadviazanie na digitalizáciu prevádzky',
 body:'Dobrý deň, pán Kořínek,\n\nzaujal ma váš článok z roku 2024 o digitalizácii logistiky v TGS. Rada by som si overila, ktoré témy automatizácie sú pre vás aktuálne dnes.\n\nV Koderii sme pre e-commerce klienta spojili údaje zo Shopify, marketingu a ERP do spoločného reportingu s kontrolami kvality dát. Ak teraz riešite prepojenie prevádzkových dát alebo nadväzujúcich systémov, mohli by sme spoločne posúdiť konkrétnu oblasť spolupráce.\n\nMali by ste priestor na krátky 15-minútový rozhovor?\n\nĎakujem a prajem pekný deň.\nMária Trebatická\nSales Consultant | Koderia\n\nReferencia: https://koderia.sk/en/case-studies/data-warehouse-migration'
});
for(const domain of ['praktickalogistika.cz','czech-logistics.eu','businessinfo.cz']){
 const r=state.records.find(r=>r.domain===domain);if(r&&r.status!=='sent'&&r.status!=='rejected')await post(`/local/records/${r.id}/reject`,{revision:r.revision});
}
console.log(JSON.stringify({saved:saved.company,contact:saved.person,status:saved.status,erp:saved.erpNote,excludedPortals:3}));
