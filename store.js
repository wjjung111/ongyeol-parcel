(async()=>{
 const prefix='tojigeonmul-', list=prefix+'list', key=prefix+'case:';
 const db=await new Promise((ok,no)=>{
  const r=indexedDB.open('ongyeol-parcel-1',1);
  r.onupgradeneeded=()=>r.result.createObjectStore('data');
  r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)
 });
 if(navigator.locks)await new Promise((ok,no)=>navigator.locks.request('ongyeol-parcel-editor',{ifAvailable:true},lock=>{
  if(!lock)return no(Error('다른 탭에서 다필지를 사용 중입니다. 그 탭을 닫고 새로고침하세요.'));
  ok();return new Promise(()=>{})
 }).catch(no));
 const map=new Map();
 await new Promise((ok,no)=>{
  const tx=db.transaction('data'),r=tx.objectStore('data').openCursor();
  r.onsuccess=()=>{const c=r.result;if(c){map.set(c.key,c.value);c.continue()}};
  tx.oncomplete=ok;tx.onabort=()=>no(tx.error)
 });
 let pending=0,failed=false;
 function write(changes){
  pending++;
  return new Promise((ok,no)=>{
   const tx=db.transaction('data','readwrite'),s=tx.objectStore('data');
   tx.oncomplete=()=>{pending--;ok()};tx.onabort=()=>{pending--;no(tx.error||Error('저장 실패'))};
   for(const [k,v] of changes){
    if(v===null){s.delete(k);continue}
    s.put(v,k);
    const r=s.get(k);r.onsuccess=()=>{if(r.result!==v)tx.abort()}
   }
  })
 }
 function set(k,v){
  if(map.get(k)===v)return;
  if(v===null)map.delete(k);else map.set(k,v);
  write([[k,v]]).catch(e=>{
   failed=true;const d=document.createElement('div');
   d.style='position:fixed;top:0;left:0;background:#b00;color:white;z-index:2147483647;padding:16px';
   d.textContent='저장 실패 · 창을 닫기 전에 백업 파일을 받으세요. '+e.message;
   d.onclick=backup;document.body.append(d)
  })
 }
 function backup(){
  const data=Object.fromEntries([...map].filter(([k])=>parcelMigration.valid(k)));
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({app:'ongyeol-parcel',data})],{type:'application/json'}));
  a.download='온결-다필지-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }
 function originalLocal(){
  const data={};
  for(let i=0;i<localStorage.length;i++){
   const k=localStorage.key(i);if(k&&k.startsWith(prefix)&&parcelMigration.valid(k))data[k]=localStorage.getItem(k);
  }
  return data
 }
 async function migrate(src=originalLocal(),options={}){
  const {add,stats}=parcelMigration.plan(map,src,decode,options);
  if(options.preferNewer)await parcelMigration.seed(add,map);
  if(!map.has('imported'))add.set('imported',String(stats.created));
  if(add.size){await write(add);add.forEach((v,k)=>map.set(k,v))}
  return stats
 }
 async function readOriginal(){
    const g=localStorage.getItem('arap-gh-gist-id'),t=localStorage.getItem('arap-gh-token');
    if(!t||!g||!/^[0-9a-f]+$/i.test(g))throw Error('이 브라우저에 연결된 기존 백업이 없습니다. 기존 토건의 JSON 백업 파일을 이용하세요.');
    const res=await fetch('https://api.github.com/gists/'+g,{headers:{Authorization:'Bearer '+t},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
    if(!res.ok)throw Error('기존 GitHub 백업을 읽을 수 없습니다.');
    const f=(await res.json()).files['arap_sync_toji.json'];
    if(!f)throw Error('토건 백업이 없습니다.');
    let raw=f.content;
    if(f.truncated){
     if(new URL(f.raw_url).origin!=='https://gist.githubusercontent.com')throw Error('백업 주소 확인 필요');
     raw=await (await fetch(f.raw_url,{cache:'no-store',signal:AbortSignal.timeout(15000)})).text()
    }
    const obj=JSON.parse(raw);if(!Array.isArray(obj.list)||!obj.cases)throw Error('기존 백업의 평가서 목록을 확인하세요.');
    const data={[list]:JSON.stringify(obj.list)};
    for(const it of obj.list){
     data[key+it.id]=obj.cases[it.id];
     if(obj.memos?.[it.id]!=null)data[prefix+'memo:'+it.id]=obj.memos[it.id]
    }
    return data
 }
 // Older releases mixed imported conflicts with rotating snapshots.
 if(!map.has('protected-history-v1')){
  const add=new Map([['protected-history-v1','1']]);
  const clean=new Map(map);
  for(const [k,v] of map)if(k.startsWith(prefix+'bak:')||k.startsWith(prefix+'memo:')){
   try{
    const raw=parcelMigration.normalize(k,v);
    const value=k.startsWith(prefix+'bak:')?JSON.stringify(parcelMigration.pin(JSON.parse(raw))):raw;
    clean.set(k,value);
    if(value!==v)add.set(k,value);
   }catch{
    // Keep the exact damaged payload in the same transaction and in file exports.
    add.set('quarantine:'+k,JSON.stringify({raw:v}));
    clean.set(k,'[]');add.set(k,'[]');
   }
  }
  // Recover legacy single-snapshot histories skipped by v3 without touching active cases.
  if(map.has('migration-v3')){
   const local=originalLocal(),meta=JSON.parse(map.get('migration-v3'));
   const entries=Object.entries(local).filter(([k])=>k.startsWith(prefix+'bak:'));
   const {add:converted}=parcelMigration.plan(clean,Object.fromEntries(entries),decode);
   let recovered=0;
   for(const [k,v] of entries){
    if(!converted.has(k))continue;
    if(!Array.isArray(JSON.parse(decode(k,v))))recovered++;
    add.set(k,JSON.stringify(parcelMigration.pin(JSON.parse(converted.get(k)))));
   }
   if(meta.local&&recovered){
    meta.local.invalid=Math.max(0,meta.local.invalid-recovered);
    add.set('migration-v3',JSON.stringify(meta));
   }
  }
  await write(add);add.forEach((v,k)=>map.set(k,v));
 }
 // One-time complete import for both brand-new and previously installed copies.
 // Subsequent edits are independent, so a refresh never silently pulls old data back.
 let migration=JSON.parse(map.get('migration-v3')||'null');
 if(!migration){
  const local=await migrate(originalLocal(),{preferNewer:true});
  let cloud=null,error='';
  try{cloud=await migrate(await readOriginal(),{preferNewer:true})}catch(e){error='기존 GitHub 백업 확인 필요';}
  migration={local,cloud,error,at:new Date().toISOString()};
  await write([['migration-v3',JSON.stringify(migration)]]);map.set('migration-v3',JSON.stringify(migration));
 }
 function migrationStatus(){
  const source=JSON.parse(decode(list,localStorage.getItem(list))||'[]');
  const archive=JSON.parse(map.get(prefix+'trash')||'[]');
  return {
   original:source.length, copied:source.filter(c=>map.has(key+c.id)).length,
   archived:source.filter(c=>!map.has(key+c.id)&&archive.some(t=>t.id===c.id)).length,
   total:JSON.parse(map.get(list)||'[]').length,
   memos:[...map.keys()].filter(k=>k.startsWith(prefix+'memo:')).length,
   history:[...map.keys()].filter(k=>k.startsWith(prefix+'bak:')).length,
   trash:archive.length, cloud:migration.cloud?.source??null, warning:[migration.error,[...map.keys()].filter(k=>k.startsWith('quarantine:')).length?'형식 오류 원문 별도 보관 · 백업 파일에서 확인':''].filter(Boolean).join(' · '),
   missing:(migration.cloud?.missing||0)+(migration.local?.missing||0),
   invalid:(migration.local?.invalid||0)+(migration.cloud?.invalid||0),
  };
 }
 async function rename(prev,id,doc,label,draft){
  if(failed||map.has(key+id)||!map.has(key+prev))throw Error('원본과 새 접수번호를 확인하세요.');
  const add=new Map([[key+id,doc],[draft,doc],[key+prev,null]]);
  const rows=JSON.parse(map.get(list)||'[]').filter(c=>c.id!==prev&&c.id!==id);
  rows.unshift({id,label,updated:new Date().toISOString()});
  add.set(list,JSON.stringify(rows));
  for(const part of ['bak:','memo:']){
   const src=prefix+part+prev,dest=prefix+part+id;
   const a=JSON.parse(map.get(src)||'[]'),b=JSON.parse(map.get(dest)||'[]');
   if(part==='bak:')a.push({t:Date.now(),data:JSON.parse(map.get(key+prev)),pinned:true});
   if(a.length||b.length)add.set(dest,JSON.stringify(part==='bak:'?parcelMigration.history(a,b):parcelMigration.mergeArray(a,b)));
   add.set(src,null);
  }
  parcelMigration.reviews(map,add,prev,id,true);
  add.set('original:'+id,null);
  await write(add);
  add.forEach((v,k)=>v===null?map.delete(k):map.set(k,v));
 }
 window.parcelStore={
  rename,
  pull:()=>pullOriginal({map,write,remote:readOriginal,ready:()=>!failed&&window.saveStatus!=='❌'}),
  getItem:k=>map.get(k)??null,setItem:(k,v)=>set(k,String(v)),removeItem:k=>set(k,null),
  key:i=>[...map.keys()][i]??null,get length(){return map.size},backup,migrationStatus,

  async fromBackup(){
   try{
    const data=await readOriginal();
    window.histFlush();const s=await migrate(data);
    migration={...migration,cloud:s,error:''};await write([['migration-v3',JSON.stringify(migration)]]);map.set('migration-v3',JSON.stringify(migration));
    alert('기존 백업에서 '+s.created+'건 추가 · 다른 판 '+s.preserved+'건 고정 보관'+(s.missing||s.invalid?' · 확인 필요 '+(s.missing+s.invalid)+'건':''));location.reload()
   }catch(e){alert(e.message)}
  },
  async importFile(file){
   try{window.histFlush();const obj=file?JSON.parse(await file.text()):null;
    if(file&&(!['ongyeol-backup','ongyeol-parcel'].includes(obj.app)||!obj.data))throw Error('온결 백업 JSON을 선택하세요.');
    const s=await migrate(obj?.data);alert('평가서 '+s.created+'건 추가 · 다른 판 '+s.preserved+'건 고정 보관'+(s.missing||s.invalid?' · 확인 필요 '+(s.missing+s.invalid)+'건':''));location.reload()
   }catch(e){alert(e.message)}
  },
  guard(){window.addEventListener('beforeunload',e=>{if(pending||failed){e.preventDefault();e.returnValue=''}})}
 };
 const [html,config]=await Promise.all(['engine.html','/ongyeol/toji-studio.html'].map(async u=>{
  const r=await fetch(u,{cache:'no-cache'});if(!r.ok)throw Error('앱 로딩 실패');return r.text()
 }));
 window.parcelKeys=Object.fromEntries([...config.matchAll(/var (DEFAULT_VKEY|DATAGO_KEY)='([^']+)'/g)].map(m=>[m[1],m[2]]));
 document.open();document.write(html);document.close();
})().catch(e=>document.body.textContent='온결 다필지 · '+e.message)
