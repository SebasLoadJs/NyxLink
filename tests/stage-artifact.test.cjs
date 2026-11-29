const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createHash}=require('node:crypto');
const {verifyStageArtifact}=require('../scripts/verify-stage-artifact.cjs');
test('staging verifies source, exact version, channel and archive digest',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'nyxlink-stage-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const sha='a'.repeat(40),version='5.4.0-dev.1',filename='nyxlink-'+version+'.tgz';
 const manifest={name:'nyxlink',version,private:false,publishConfig:{registry:'https://registry.npmjs.org/',access:'public',tag:'dev'}};
 const bytes=Buffer.from('fixture archive'),sha256=createHash('sha256').update(bytes).digest('hex');
 const report={sourceRevision:sha,version,channel:'dev',filename,sha256,checks:['fixture']};
 const write=r=>fs.writeFileSync(path.join(dir,'integrity.json'),JSON.stringify(r));
 fs.writeFileSync(path.join(dir,filename),bytes);write(report);
 assert.deepEqual(verifyStageArtifact(dir,sha,'true',version,manifest),{version,sha256});
 assert.deepEqual(verifyStageArtifact(dir,sha,'false','',manifest),{version,sha256});
 assert.throws(()=>verifyStageArtifact(dir,sha,'true','wrong',manifest),/Confirm/);
 assert.throws(()=>verifyStageArtifact(dir,sha,'true',version,{...manifest,version:'5.4.0',publishConfig:{...manifest.publishConfig,tag:'latest'}}),/Only development/);
 for(const change of [{sourceRevision:'b'.repeat(40)},{filename:'../escape.tgz'},{channel:'next'},{sha256:'0'.repeat(64)},{checks:[]}]){
  write({...report,...change});assert.throws(()=>verifyStageArtifact(dir,sha,'true',version,manifest));
 }
 write(report);fs.writeFileSync(path.join(dir,filename),'changed');
 assert.throws(()=>verifyStageArtifact(dir,sha,'true',version,manifest),/integrity mismatch/);
});
