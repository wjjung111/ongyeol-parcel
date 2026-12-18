// Import only appraisal records. All reads and writes stay on the same browser origin.
const parcelMigration = (() => {
  const root='tojigeonmul-', list=root+'list', body=root+'case:', memo=root+'memo:', bak=root+'bak:', trash=root+'trash';
  const valid=k=>/^tojigeonmul-(case:|bak:|memo:|trash$|list$|v0\.2$|v2-studio$)/.test(k)||k==='parcel-draft'||k.startsWith('review:')||k.startsWith('original:');
  const parse=(raw,fallback)=>raw==null?fallback:JSON.parse(raw);
  const stamp=x=>typeof x==='number'?x:Date.parse(x)||0;
  const revision=o=>parseInt(String(o?._rev||'').split('.')[0],36)||0;
  const docFingerprint=o=>JSON.stringify({...o,_rev:undefined,_curId:undefined});
  function mergeArray(a,b){
    const result=[], seen=new Set();
    for(const item of [...a,...b]){const key=JSON.stringify(item);if(!seen.has(key)){seen.add(key);result.push(item);}}
    return result;
  }
  function plan(target,source,decode,{preferNewer=false}={}){
    const add=new Map(), failures=[];
    const get=k=>add.has(k)?add.get(k):target.get(k);
    const write=(k,v)=>{if(v!==get(k))add.set(k,v);};
    const decoded=new Map();
    for(const [k,v] of Object.entries(source)){
      if(!valid(k)||typeof v!=='string')continue;
      try{const raw=decode(k,v);if(raw.startsWith('\x01LZ1'))throw Error('압축');JSON.parse(raw);decoded.set(k,raw);}
      catch{failures.push(k);}
    }
    const incoming=parse(decoded.get(list),[]), rows=parse(get(list),[]), byId=new Map(rows.map(r=>[r.id,r]));
    const archives=mergeArray(parse(get(trash),[]),parse(decoded.get(trash),[])).sort((a,b)=>stamp(b.t)-stamp(a.t));
    if(archives.length)write(trash,JSON.stringify(archives));
    let created=0, updated=0, preserved=0, archived=0;
    const histories=new Map();
    function preserve(id,raw,t){
      const data=JSON.parse(raw), k=bak+id;
      const entries=histories.get(k)||[];
      entries.push({t:t||revision(data)||Date.now(),data});histories.set(k,entries);preserved++;
    }
    for(const [k,raw] of decoded){
      if(!k.startsWith(body))continue;
      const id=k.slice(body.length), data=JSON.parse(raw), item=incoming.find(x=>x.id===id)||{id,label:id,updated:revision(data)?new Date(revision(data)).toISOString():''};
      if(!data||typeof data!=='object'||!data.ov){failures.push(k);continue;}
      const existing=get(k), oldItem=byId.get(id), deleted=archives.find(x=>x.id===id&&stamp(x.t)>=stamp(item.updated));
      if(!existing&&deleted){
        if(deleted.raw!==raw)preserve(id,raw,stamp(item.updated));archived++;continue;
      }
      if(!existing){write(k,raw);byId.set(id,item);created++;continue;}
      const old=JSON.parse(existing);
      if(docFingerprint(old)!==docFingerprint(data)){
        const sourceTime=stamp(item.updated)||revision(data), localTime=stamp(oldItem?.updated)||revision(old);
        if(preferNewer&&sourceTime>localTime){preserve(id,existing,localTime);write(k,raw);byId.set(id,item);updated++;}
        else preserve(id,raw,sourceTime);
      }
      if(!byId.has(id))byId.set(id,item);
    }
    for(const [k,raw] of decoded){
      if(k===list||k===trash||k.startsWith(body))continue;
      if(k.startsWith(bak)||k.startsWith(memo)){
        const old=parse(get(k),[]), next=parse(raw,[]);
        if(!Array.isArray(old)||!Array.isArray(next)){failures.push(k);continue;}
        write(k,JSON.stringify(mergeArray(old,next).sort((a,b)=>stamp(b.t??b.id)-stamp(a.t??a.id))));
      }else if(!get(k))write(k,raw);
    }
    for(const [k,entries] of histories){
      const ring=mergeArray(parse(get(k),[]),entries).sort((a,b)=>stamp(b.t)-stamp(a.t));
      write(k,JSON.stringify(ring));
    }
    // Migrate an unsaved original draft under the new app's name, including its memo.
    const draft=decoded.get(root+'v0.2')||decoded.get(root+'v2-studio');
    if(draft&&!get('parcel-draft')){
      const data=JSON.parse(draft), id=String(data._curId??data.ov?.ov_caseNo??'').trim();
      if(!id||!get(body+id)){
        write('parcel-draft',draft);
        const notes=decoded.get(memo+'_temp');if(notes&&!get(memo+'_studio_temp'))write(memo+'_studio_temp',notes);
      }
    }
    write(list,JSON.stringify([...byId.values()].sort((a,b)=>stamp(b.updated)-stamp(a.updated))));
    const missing=incoming.filter(x=>!get(body+x.id)&&!archives.some(a=>a.id===x.id)).length;
    return {add,stats:{source:incoming.length,created,updated,preserved,archived,missing,invalid:failures.length}};
  }
  return {plan,valid};
})();
if(typeof module!=='undefined')module.exports=parcelMigration;
