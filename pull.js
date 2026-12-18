// Only the new app's IndexedDB receives writes. Snapshot each incoming version
// separately from the editable case so repeated pulls never undo local edits.
async function pullOriginal({map,write,remote,ready}){
 const list='tojigeonmul-list',body='tojigeonmul-case:',memo='tojigeonmul-memo:',bak='tojigeonmul-bak:';
 const dialog=document.createElement('dialog');
 dialog.style='border:0;border-radius:15px;padding:30px;color:#143156;box-shadow:0 10px 40px #10295133;max-width:90vw';
 dialog.textContent='기존 토건에서 변경된 평가서를 확인하고 있어요…';
 dialog.oncancel=e=>e.preventDefault();document.body.append(dialog);dialog.showModal();
 try{
  const source=new Map(),add=new Map();
  const stamp=x=>typeof x==='number'?x:Date.parse(x)||0;
  const decoded=k=>{
   const raw=decode(k,localStorage.getItem(k));
   if(raw?.startsWith('\x01LZ1'))throw Error('원본 압축을 풀지 못했습니다.');
   return raw
  };
  let warning='',invalid=0,missing=0,created=0,changed=0,copies=0,stale=0;
  let cloud;
  try{cloud=await remote()}catch(e){warning='GitHub 백업을 읽지 못해 이 브라우저의 기존 토건만 확인했습니다.'}
  function collect(rows,read){
   for(const item of rows){
    const id=item.id;
    let raw;
    try{raw=read(body+id)}catch{missing++;continue}
    if(!raw){if(!source.has(id))missing++;continue}
    let data;
    try{data=JSON.parse(raw)}catch{missing++;continue}
    if(!id||!data?.ov){missing++;continue}
    const time=stamp(item.updated)||window.revTime(data._rev)||0;
    const old=source.get(id);
    if(old&&old.time>time)continue;
    function optional(k,fallback){
     try{
      const v=read(k);
      return v==null?fallback:parcelMigration.normalize(k,v);
     }catch{invalid++;return fallback}
    }
    const notes=optional(memo+id,old?.notes);
    const history=optional(bak+id,old?.history);
    source.set(id,{item,raw,data,time,notes,history})
   }
  }
  if(cloud)collect(JSON.parse(cloud[list]),k=>cloud[k]==null?null:decode(k,parcelMigration.rawValue(k,cloud[k])));
  collect(JSON.parse(decoded(list)||'[]'),decoded);
  window.histFlush();
  if(!ready())throw Error('현재 평가서의 저장 상태를 확인하세요.');
  const current=window.currentId;
  const rows=JSON.parse(map.get(list)||'[]');
  const snapshot=new Map(map);
  const trash=JSON.parse(snapshot.get('tojigeonmul-trash')||'[]');
  const originalTrash=JSON.parse(decoded('tojigeonmul-trash')||'[]');
  const {hash,digest,history:mergeHistory,pin,reviews,mergeArray}=parcelMigration;
  let baseline=0;
  for(const [id,{item,raw,data,time,notes,history}] of source){
   if(!snapshot.has(body+id)&&[...trash,...originalTrash].some(t=>t.id===id&&stamp(t.t)>=time)){stale++;continue;}
   const track='original:'+id,prev=JSON.parse(snapshot.get(track)||'null');
   if(prev&&prev.time>time){stale++;continue}
   const local=snapshot.get(body+id),mine=local&&JSON.parse(local),myNotes=snapshot.get(memo+id)||'[]';
   const next={time,doc:await digest(data),memo:notes==null?prev?.memo:await hash(notes)};
   const myDoc=mine&&await digest(mine),myMemo=await hash(myNotes);
   const replace=next.doc!==prev?.doc&&next.doc!==myDoc;
   let replaceNotes=notes!=null&&next.memo!==prev?.memo&&next.memo!==myMemo;
   if(JSON.stringify(next)!==snapshot.get(track))add.set(track,JSON.stringify(next));
   const prior=JSON.parse(snapshot.get(bak+id)||'[]');
   const imported=history?JSON.parse(history):[];
   if(!Array.isArray(imported))throw Error('이전 버전 형식을 확인하세요.');
   const keep=entries=>{
    const merged=mergeHistory(prior,[...pin(imported),...entries]);
    if(merged.length)add.set(bak+id,JSON.stringify(merged));
   };
   if(imported.length)keep([]);
   // Pre-upgrade installations have no known common ancestor. Never replace their work.
   if(local&&(!prev||(prev.initial&&myDoc!==prev.doc))){
    if(replace)keep([{t:time||Date.now(),data,pinned:true}]);
    if(replaceNotes){
     const merged=mergeArray(JSON.parse(myNotes),JSON.parse(notes));
     add.set(memo+id,JSON.stringify(merged));
    }
    if(replace||replaceNotes)baseline++;
    continue;
   }
   if(prev?.initial&&local&&replaceNotes){
    add.set(memo+id,JSON.stringify(mergeArray(JSON.parse(myNotes),JSON.parse(notes))));
    replaceNotes=false;baseline++;
   }
   if(!replace&&!replaceNotes)continue;
   if(!local&&!replace)continue;
   const localMemoChanged=prev?.memo?myMemo!==prev.memo:myNotes!=='[]';
   if(local&&((replace&&myDoc!==prev?.doc)||(replaceNotes&&localMemoChanged))){
    let i=1,nid;
    do{nid=id+'-다필지보관-'+i++}while(source.has(nid)||snapshot.has(body+nid)||add.has(body+nid));
    const copy={...mine,_curId:nid,_rev:window.newRev(),ov:{...mine.ov,ov_caseNo:nid}};
    add.set(body+nid,JSON.stringify(copy));add.set(memo+nid,myNotes);
    reviews(snapshot,add,id,nid);
    if(prior.length)add.set(bak+nid,JSON.stringify(pin(prior)));
    rows.unshift({id:nid,label:nid,updated:new Date().toISOString()});copies++
   }
   if(replace){
    add.set(body+id,raw);
    if(id===current)add.set('parcel-draft',JSON.stringify({...data,_curId:id}));
    const idx=rows.findIndex(x=>x.id===id);
    if(idx>=0)rows.splice(idx,1);
    rows.unshift(item);
    if(local)keep([{t:Date.now(),data:mine,pinned:true}]);
   }
   if(replaceNotes)add.set(memo+id,notes);
   if(local)changed++;else created++
  }
  if(created||changed)add.set(list,JSON.stringify(rows.sort((a,b)=>stamp(b.updated)-stamp(a.updated))));
  if(!ready()||window.saveTimer||[...add.keys()].some(k=>snapshot.get(k)!==map.get(k)))throw Error('작업 중 변경이 있어 중단했습니다. 저장 후 다시 시도하세요.');
  if(add.size){await write(add);add.forEach((v,k)=>map.set(k,v))}
  const result=['신규 '+created+'건 · 변경 '+changed+'건',baseline?'첫 비교 '+baseline+'건 · 다필지 본문 유지, 다른 원본은 이전 버전에 보관하고 메모는 합쳤습니다.':'',copies?'새 앱의 기존 작업 '+copies+'건은 평가서 목록에 ‘다필지보관’으로 남겼습니다.':'',warning,invalid?'메모·이력 형식 확인 '+invalid+'건 · 해당 항목은 원본에 유지했습니다.':'',missing?'본문 없는 항목 '+missing+'건 제외':'',stale?'예전 버전 '+stale+'건 제외':''].filter(Boolean).join('\n');
  alert(result);
  if(created||changed||baseline){
   const url=new URL(location.href);
   if(url.searchParams.has('case')&&url.searchParams.get('case')!==current){
    url.searchParams.delete('case');history.replaceState(null,'',url)
   }
   location.reload()
  }
 }catch(e){alert('동기화 중단 · '+e.message)}
 finally{dialog.remove()}
}
