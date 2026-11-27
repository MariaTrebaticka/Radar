import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {csv} from '../domain.mjs';

export class Store {
 constructor(directory,initial=[]){
  this.directory=directory;fs.mkdirSync(directory,{recursive:true,mode:0o700});
  this.db=new DatabaseSync(path.join(directory,'radar.sqlite'));
  fs.chmodSync(path.join(directory,'radar.sqlite'),0o600);
  this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
   CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY, domain TEXT NOT NULL UNIQUE, ico TEXT, revision INTEGER NOT NULL, payload TEXT NOT NULL);
   CREATE UNIQUE INDEX IF NOT EXISTS records_ico ON records(ico) WHERE ico IS NOT NULL AND ico<>'';
   CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY,kind TEXT NOT NULL,status TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,payload TEXT NOT NULL,result TEXT,error TEXT);
   CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY,value TEXT NOT NULL);`);
  if(!this.db.prepare("SELECT 1 FROM meta WHERE key='initialized'").get()){
   const legacy=path.join(directory,'radar.json');const records=fs.existsSync(legacy)?JSON.parse(fs.readFileSync(legacy,'utf8')).records:initial;
   this.transaction(()=>{for(const r of records)this.write(r);this.db.prepare('INSERT INTO meta VALUES (?,?)').run('initialized',new Date().toISOString());});
  }
  this.db.prepare("UPDATE jobs SET status='interrupted',error='Aplikácia sa prerušila. Úloha sa neopakuje automaticky.',updated_at=? WHERE status IN ('queued','running','waiting')").run(new Date().toISOString());
  this.export();
 }
 transaction(fn){this.db.exec('BEGIN IMMEDIATE');try{const r=fn();this.db.exec('COMMIT');return r;}catch(e){this.db.exec('ROLLBACK');throw e;}}
 records(){return this.db.prepare('SELECT payload FROM records ORDER BY rowid').all().map(r=>JSON.parse(r.payload));}
 get(id){const row=this.db.prepare('SELECT payload FROM records WHERE id=?').get(id);return row?JSON.parse(row.payload):null;}
 write(r){this.db.prepare('INSERT INTO records VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET domain=excluded.domain,ico=excluded.ico,revision=excluded.revision,payload=excluded.payload').run(r.id,r.domain,r.ico||null,r.revision,JSON.stringify(r));}
 save(record,expected){this.transaction(()=>{const old=this.get(record.id);if(old&&old.revision!==expected)throw Object.assign(Error('Záznam sa zmenil. Obnovte stránku.'),{status:409});try{this.write(record);}catch(e){if(String(e.message).includes('UNIQUE'))throw Error('Firma s touto doménou alebo IČO už existuje.');throw e;}});this.export();return record;}
 export(){const p=path.join(this.directory,'prilezitosti.csv');fs.writeFileSync(p+'.tmp',csv(this.records()),{mode:0o600});fs.renameSync(p+'.tmp',p);}
 createJob(kind,payload){const id=randomUUID(),now=new Date().toISOString();this.db.prepare('INSERT INTO jobs VALUES (?,?,?,?,?,?,?,?)').run(id,kind,'queued',now,now,JSON.stringify(payload),null,null);return this.job(id);}
 job(id){const r=this.db.prepare('SELECT * FROM jobs WHERE id=?').get(id);return r?{...r,payload:JSON.parse(r.payload),result:r.result?JSON.parse(r.result):null}:null;}
 jobs(){return this.db.prepare('SELECT id FROM jobs ORDER BY created_at DESC LIMIT 50').all().map(r=>this.job(r.id));}
 updateJob(id,status,result=null,error=null){this.db.prepare('UPDATE jobs SET status=?,result=?,error=?,updated_at=? WHERE id=?').run(status,result===null?null:JSON.stringify(result),error,new Date().toISOString(),id);return this.job(id);}
 close(){this.db.close();}
}
