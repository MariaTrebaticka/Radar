# ERP: overené polia a plán zápisov

Ovládanie webu koderia.org, bez externého API a priameho zásahu do ERP databázy. Polia boli pozorované; úspešné uloženie cez automatizáciu zatiaľ nebolo testované.

1. Partners: fulltext firmy, výsledky porovnať podľa IČO a domény (názov je fuzzy). Ak chýba, plus vedľa Reload.
2. Firma: Name, Branch zo zoznamu, Category C – Other, Street name and number, City, Legal ID (IČO), Description jednou vetou, Save. Country sa odvíja od City. Description je rich-text editor.
3. People & Activity: vybrať riadok HQ (rozbalenie šípkou nestačí), Add Employee. Create new person alebo priradiť existujúcu; Name, Surname, Position Name, Email, Finish. Pred založením overiť existujúcu osobu.
4. Add Email → New Client/Contact. Dialóg Create Meeting minutes: Participants obsahuje Máriu, vyhľadať príjemcu podľa priezviska a vybrať existujúcu osobu. Enter môže založiť novú osobu, preto ho nepoužiť naslepo. Category Sales, Type New Client/Contact, Form Email. Subject nechať prázdny. WHAT WAS DISCUSSED: presný skutočne odoslaný text. Finish.

Automatické otvorenie dialógu cez Add Email nebolo spoľahlivo overené, používateľka ho otvorila osobne. Uloženie ani odoslanie nebolo vykonané. Po výpadku alebo neistom výsledku zápisu najprv skontrolovať ERP, nikdy slepo neopakovať.
