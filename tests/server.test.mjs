import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
test('A second server on the same port cannot interrupt existing jobs',{timeout:20000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-server-'));let first,second,db;
 try{
  const args={cwd:root,env:{...process.env,PORT:'0',RADAR_DATA_DIR:dir},stdio:['ignore','pipe','pipe']};
  // Use an isolated fixed high port so that both processes attempt the same listener.
  args.env.PORT=String(44000+Math.floor(Math.random()*10000));
  first=spawn(process.execPath,['server.mjs'],args);
  await new Promise((resolve,reject)=>{first.stdout.once('data',resolve);first.once('exit',code=>reject(Error('Server failed to start: '+code)));first.once('error',reject);});
  db=new DatabaseSync(path.join(dir,'radar.sqlite'));
  db.prepare('INSERT INTO jobs VALUES (?,?,?,?,?,?,?,?)').run('probe','generate','running','2026-01-01','2026-01-01','{}',null,null);
  second=spawn(process.execPath,['server.mjs'],args);const [code]=await once(second,'exit');assert.notEqual(code,0);
  assert.equal(db.prepare("SELECT status FROM jobs WHERE id='probe'").get().status,'running');
 }finally{db?.close();if(second?.exitCode===null){second.kill('SIGKILL');await once(second,'exit');}if(first?.exitCode===null){first.kill('SIGTERM');await once(first,'exit');}fs.rmSync(dir,{recursive:true,force:true});}
});
