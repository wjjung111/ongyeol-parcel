const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const parcelMigration=require('../migration.js'), {plan,seed,history}=parcelMigration;
const list='tojigeonmul-list',body='tojigeonmul-case:',bak='tojigeonmul-bak:',memo='tojigeonmul-memo:';
const key=id=>'review:'+JSON.stringify([id,'P1']);
const doc=n=>({ov:{ov_caseNo:'A'},n}), raw=n=>JSON.stringify(doc(n));
const source=n=>({[list]:JSON.stringify([{id:'A',updated:n}]),[body+'A']:raw(n)});
const read=f=>fs.readFileSync(require.resolve('../'+f),'utf8');
async function pull(map,src){
 let message;
 const ctx={parcelMigration,window:{histFlush(){},revTime:()=>0,newRev:()=>1,currentId:'A'},alert:s=>message=s,
 document:{createElement:()=>({showModal(){},remove(){}}),body:{append(){}}},
 location:{href:'https://example.org/',reload(){}},URL,localStorage:{getItem:k=>src[k]??null},decode:(_,v)=>v};
 vm.runInNewContext(read('pull.js'),ctx);
 await ctx.pullOriginal({map,write:async()=>{},remote:async()=>null,ready:()=>true});
 assert.match(message,/^신규/);
}
(async()=>{
 const initial=source(10);
 initial[memo+'A']=[{id:1,content:'original'}];
 initial[bak+'A']=doc(1);
 const {add,stats}=plan(new Map(),initial,(_,v)=>v);
 assert.equal(stats.invalid,0);
 assert.equal(plan(new Map(),{[memo+'Q']:{bad:1}},(_,v)=>v).stats.invalid,1);
 assert.equal(JSON.parse(plan(new Map(),{[memo+'Q']:{content:'note'}},(_,v)=>v).add.get(memo+'Q'))[0].content,'note');
 for(const fresh of [false,true]){
  const map=new Map(add);
  if(fresh)await seed(map,new Map());
  map.set(body+'A',raw(20));map.set(key('A'),'[1]');
  map.set(memo+'A','[{"id":2,"content":"mine"}]');
  const old={...source(10),[memo+'A']:JSON.stringify(initial[memo+'A']),[bak+'A']:raw(1)};
  await pull(map,old);await pull(map,old);
  assert.equal(map.get(body+'A'),raw(20));assert.match(map.get(memo+'A'),/mine/);
  assert.equal(JSON.parse(map.get(list)).length,1);
  await pull(map,source(30));
  assert.equal(map.get(body+'A'),raw(30));
  const copy='A-다필지보관-1';
  assert.equal(map.get(key(copy)),'[1]');assert.ok(map.has(bak+copy));
  let ring=JSON.parse(map.get(bak+'A'));
  for(let i=0;i<15;i++)ring=history([{t:100+i,data:doc(i)}],ring,5);
  assert.equal(ring.filter(x=>!x.pinned).length,5);
  for(const n of [1,20])assert.ok(ring.some(x=>x.pinned&&x.data.n===n));
  const code=read('store.js'),rename=vm.runInNewContext('('+code.slice(code.indexOf('async function rename'),code.indexOf(' window.parcelStore='))+')',
   {parcelMigration,map,key:body,list,prefix:'tojigeonmul-',failed:false,write:async changes=>assert.ok(changes.has(key('B'))&&changes.get(body+'A')===null)});
  await rename('A','B',raw(30),'B','parcel-draft');
  assert.equal(map.get(key('B')),'[1]');assert.ok(!map.has(key('A'))&&!map.has(body+'A'));
  assert.ok(map.has(bak+'B')&&map.has(memo+'B'));
 }
 const edited=new Map(add);
 await seed(edited,new Map());
 edited.set(body+'A',raw(50));
 await pull(edited,source(40));
 assert.equal(edited.get(body+'A'),raw(50));
 assert.ok(JSON.parse(edited.get(bak+'A')).some(x=>x.pinned&&x.data.n===40));
 const damaged=new Map();
 await pull(damaged,{...source(9),[bak+'A']:'"broken"',[memo+'A']:'bad',
  [body+'B']:raw(8),[list]:JSON.stringify([{id:'A'},{id:'B'}])});
 assert.ok(damaged.has(body+'A')&&damaged.has(body+'B')&&!damaged.has(bak+'A')&&!damaged.has(memo+'A'));
 const resurrect=new Map([[bak+'A',JSON.stringify([{t:1,data:doc(1)}])]]);
 await pull(resurrect,{...source(9),[bak+'A']:JSON.stringify([{t:2,data:doc(2)}])});
 assert.equal(JSON.parse(resurrect.get(bak+'A')).length,2);
 const archive={...source(1),'tojigeonmul-trash':JSON.stringify([{id:'A',t:3}])};
 assert.equal(plan(new Map(),archive,(_,v)=>v).stats.created,1);
 console.log('Passed first/repeated pulls, pins, legacy formats, review, rename, merged history, active/trash collision');
})().catch(e=>{console.error(e);process.exitCode=1});
