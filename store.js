(async()=>{
 const prefix='tojigeonmul-', list=prefix+'list', key=prefix+'case:', valid=/^tojigeonmul-(case:|bak:|memo:|trash$|list$|v0\.2$|v2-studio$)/;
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
  const data=Object.fromEntries([...map].filter(([k])=>valid.test(k)||k.startsWith('review:')||k.startsWith('original:')||k==='parcel-draft'));
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({app:'ongyeol-parcel',data})],{type:'application/json'}));
  a.download='온결-다필지-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }
 async function migrate(src){
  const add=new Map(),arr=JSON.parse(map.get(list)||'[]'),ids=new Set(arr.map(c=>c.id));
  const get=k=>src?src[k]:localStorage.getItem(k);
  const old=JSON.parse(decode(list,get(list))||'[]');
  let count=0;
  for(const k of Object.keys(src||localStorage)){
   if(k.startsWith('original:')&&map.has(key+k.slice(9)))continue;
   if(k===list||map.has(k)||!(valid.test(k)||src&&(k.startsWith('review:')||k.startsWith('original:')||k==='parcel-draft')))continue;
   if(typeof get(k)!=='string')continue;
   const v=decode(k,get(k));
   if(v.startsWith('\x01LZ1'))throw Error('압축 자료 확인이 필요합니다');
   if(k.startsWith(key)){
    const id=k.slice(key.length),o=JSON.parse(v);
    if(!ids.has(id)){arr.push(old.find(c=>c.id===id)||{id,updated:o.updated||0});ids.add(id)}
    count++
   }
   add.set(k,v)
  }
  if(!map.has(list))arr.sort((a,b)=>old.findIndex(c=>c.id===a.id)-old.findIndex(c=>c.id===b.id));
  if(!map.has(list)||count)add.set(list,JSON.stringify(arr));
  const missing=old.filter(c=>!map.has(key+c.id)&&!add.has(key+c.id)).length;
  if(!map.has('imported'))add.set('imported',String(count));
  await write(add);add.forEach((v,k)=>map.set(k,v));
  if(missing)alert('원본 목록 중 본문이 없는 평가서 '+missing+'건은 원본 백업 파일에서 가져와 주세요.');
  return count
 }
 if(!map.has('imported'))await migrate();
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
    const obj=JSON.parse(raw),data={[list]:JSON.stringify(obj.list)};
    for(const it of obj.list){
     data[key+it.id]=obj.cases[it.id];
     if(obj.memos?.[it.id])data[prefix+'memo:'+it.id]=obj.memos[it.id]
    }
    return data
 }
 window.parcelStore={
  pull:()=>pullOriginal({map,write,remote:readOriginal,ready:()=>!failed&&window.saveStatus!=='❌'}),
  getItem:k=>map.get(k)??null,setItem:(k,v)=>set(k,String(v)),removeItem:k=>set(k,null),
  key:i=>[...map.keys()][i]??null,get length(){return map.size},backup,

  async fromBackup(){
   try{
    const data=await readOriginal();
    window.histFlush();const n=await migrate(data);
    alert('기존 백업에서 '+n+'건 추가 · 같은 번호는 유지했습니다.');location.reload()
   }catch(e){alert(e.message)}
  },
  async importFile(file){
   try{window.histFlush();const obj=file?JSON.parse(await file.text()):null;
    if(file&&(!['ongyeol-backup','ongyeol-parcel'].includes(obj.app)||!obj.data))throw Error('온결 백업 JSON을 선택하세요.');
    const n=await migrate(obj?.data);alert('평가서 '+n+'건 추가 · 같은 번호는 유지했습니다.');location.reload()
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
