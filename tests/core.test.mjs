import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {Store} from '../lib/store.mjs';
import {parseDraft} from '../lib/local-ai.mjs';
import {seed} from '../catalog.mjs';
import {approvalProblems} from '../domain.mjs';
test('SQLite preserves records, rejects duplicates and stale revisions, interrupts jobs on restart',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'radar-test-'));let db;
 try {db=new Store(dir,seed);const r=db.records()[0];
 assert.throws(()=>db.save({...r,id:'duplicate'},undefined),/existuje/);
 assert.throws(()=>db.save({...r,revision:r.revision+1},-1),/zmenil/);
 db.save({...r,notes:'persisted',revision:r.revision+1},r.revision);
 const job=db.createJob('generate',{id:r.id});db.updateJob(job.id,'running');db.close();
 db=new Store(dir);assert.equal(db.get(r.id).notes,'persisted');assert.equal(db.job(job.id).status,'interrupted');assert.ok(fs.existsSync(path.join(dir,'prilezitosti.csv')));
 }finally{db?.close();fs.rmSync(dir,{recursive:true,force:true});}
});
test('Missing verified contact blocks approval',()=>assert.ok(approvalProblems(seed[0]).length));
test('AI output must contain a valid subject and body',()=>{
 assert.deepEqual(parseDraft('<think>ignored</think>{"subject":"Test","body":"Text"}'),{subject:'Test',body:'Text'});
 assert.throws(()=>parseDraft('not json'));assert.throws(()=>parseDraft('{"subject":"","body":"Text"}'));
});
