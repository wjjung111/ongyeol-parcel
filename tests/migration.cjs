const assert = require('node:assert/strict');
const {plan}=require('../migration.js');
const root='tojigeonmul-', list=root+'list', body=root+'case:', memo=root+'memo:', bak=root+'bak:', trash=root+'trash';
const target=new Map();
const data=(id,value)=>JSON.stringify({ov:{ov_caseNo:id},LANDS:[{면적:value}],_curId:id});
const row=(id,updated)=>({id,label:id,updated});
function run(source,options){
  const result=plan(target,source,(_,v)=>v,options);
  result.add.forEach((v,k)=>target.set(k,v));
  return result.stats;
}
const local={[list]:JSON.stringify(Array.from({length:65},(_,i)=>row('case'+i,1000+i)))};
for(let i=0;i<65;i++)local[body+'case'+i]=data('case'+i,i);
local[memo+'case0']=JSON.stringify([{id:1,content:'local'}]);
local[bak+'case0']=JSON.stringify([{t:10,data:JSON.parse(data('case0',999))}]);
local[trash]=JSON.stringify([{id:'removed',t:10000,raw:data('removed',25)}]);
local[root+'v0.2']=JSON.stringify({ov:{ov_caseNo:''},LANDS:[{면적:123}],_curId:null});
local[memo+'_temp']=JSON.stringify([{id:1,content:'draft memo'}]);
local['arap-gh-token']='must not migrate';
assert.equal(run(local,{preferNewer:true}).created,65);
assert.equal(JSON.parse(target.get(list)).length,65);
assert.equal(target.get('parcel-draft'),local[root+'v0.2']);
assert.equal(target.get(memo+'_studio_temp'),local[memo+'_temp']);
assert.equal(target.has('arap-gh-token'),false);
assert.deepEqual(JSON.parse(target.get(bak+'case0')),[{...JSON.parse(local[bak+'case0'])[0],pinned:true}]);
assert.equal(target.get(trash),local[trash]);

const cloud={
 [list]:JSON.stringify([row('case0',2000),row('cloud-only',2001),row('removed',9000)]),
 [body+'case0']:data('case0',44),[body+'cloud-only']:data('cloud-only',99),[body+'removed']:data('removed',25),
 [memo+'case0']:JSON.stringify([{id:2,content:'cloud'}])
};
const result=run(cloud,{preferNewer:true});
assert.equal(result.created,1);assert.equal(result.updated,1);assert.equal(result.archived,1);assert.equal(result.missing,0);
assert.equal(JSON.parse(target.get(list)).length,66);
assert.equal(target.get(body+'case0'),cloud[body+'case0']);
assert.equal(JSON.parse(target.get(bak+'case0')).length,2);
assert.equal(JSON.parse(target.get(memo+'case0')).length,2);
assert.equal(target.has(body+'removed'),false);
assert.equal(run(cloud,{preferNewer:true}).created,0);
assert.equal(JSON.parse(target.get(bak+'case0')).length,2);

const older={[list]:JSON.stringify([row('case0',300)]),[body+'case0']:data('case0',5)};
assert.equal(run(older,{preferNewer:true}).updated,0);
assert.equal(target.get(body+'case0'),cloud[body+'case0']);
assert.equal(JSON.parse(target.get(bak+'case0')).length,3);
assert.equal(run({[list]:JSON.stringify([row('missing',100)])}).missing,1);
assert.equal(run({[body+'bad']:'not json'}).invalid,1);
console.log('Migration: 65 local records, cloud-only record, history, memo, trash, draft and conflicts passed.');
