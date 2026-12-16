const w=parent,detail=id=>w.parcelDetail(id);
let baseline,session,slots;
const prod=p=>p.r.individual,calc=p=>({raw:p.r.calculated,unit:p.r.apply,total:p.r.total}),total=(ps=P)=>ps.reduce((n,p)=>n+p.r.total,0);
const area=()=>Number(P.reduce((n,p)=>n+p.r.size,0).toFixed(5)).toLocaleString('ko-KR');
function attrData(l){
 const val=k=>esc(String(l[k]||''));
 return {name:[val('소재지').split(' ').slice(-1)[0],val('지번')].filter(Boolean).join(' ')||'소재지 미입력',area:val('면적'),road:val('도로교통'),shape:val('형상'),use:val('용도지역'),type:val('지목')+' · '+val('이용상황'),slope:val('지세')}
}
function read(){
 const rows=w.GONGSI_RESULT.rows.filter(r=>!r.out);
 S=Array.from(new Set([...w.stdAct(),...rows.map(r=>r.stdIdx)])).map((j,i)=>{
  const l=w.STDS[j]||{},r=rows.filter(x=>x.stdIdx===j),mixed=new Set(r.map(x=>x.etcKey+'|'+x.etc)).size>1;
  const ref=r[0]?.etcKey||'';
  return {...attrData(l),i,j,price:w.num(l['공시지가']),time:w.stdTimeOf(j),region:1,etc:r[0]?.etc||0,mixed,source:mixed?'필지별 적용':ref?(ref[0]==='t'?'거래 ':'평가 ')+String.fromCharCode(97+Number(ref.slice(1))):'사례 확인'}
 });
 abc=S.map(s=>String.fromCharCode(65+s.j));
 P=rows.map((r,i)=>{
  const l=w.rowObj(r.key),group=S.findIndex(s=>s.j===r.stdIdx),note=w.landGop(l),review='review:'+JSON.stringify([w.currentId,r.key]);
  const sig=JSON.stringify([attrData(l),r,note,S[group]]);
  return {...attrData(l),i,r,l,group,no:esc(String(w.rowNo(r.key))),area:r.size,note,review,sig,done:!!w.currentId&&w.parcelStore.getItem(review)===sig,override:w.hasV(l.apply),f:Array.from(r.factors,x=>w.num(x)||1)}
 });
 if(!S[g])g=P[0]?.group??0;
 if(P[sel]?.group!==g)sel=members()[0]?.i??-1;
 const d=w.stdDaegu(S[g]?.j||0);
 slots=Array.from(w.facSlots(d));factors=Array.from({length:6},(_,i)=>w.facName(i,d));
 undo=w.HIST.undo.length;
 id('case').textContent=(w.currentId||'미저장 평가서')+' · '+w.document.getElementById('sd_gijun').textContent
}
function refresh(){
 if(session!==w.currentId||stage==null){
  session=w.currentId;stage=0;g=undefined;sel=0;showEveryFactor=false;read();baseline=total()
 }
 draw()
}
function back(){w.histUndo();w.calcGongsi();draw()}
function mark(p,v){
 if(!w.currentId){toast('접수번호로 저장한 뒤 검토할 수 있습니다.');return false}
 if(v&&(!p.r.apply||!p.r.calculated)){toast('산출단가와 결정단가를 확인하세요.');return false}
 if(v)w.parcelStore.setItem(p.review,p.sig);else w.parcelStore.removeItem(p.review);
 return true
}
function toggleDone(i){mark(P[i],!P[i].done);draw()}
function complete(){if(members().every(p=>mark(p,true))){read();nextGroup()}else draw()}
function assign(i,j){
 w.histFlush();w.setLandStd(P[i].r.key,false,S[+j].j);w.histFlush();sel=i;g=+j;draw();toast('표준지 변경 · 개별요인과 직접 결정단가를 확인하세요.')
}
function update(){w.calcGongsi();w.saveForm();w.histFlush();draw()}
function opinion(v){const p=P[sel];p.l.gop=v;w.facGrpPush(p.r.key,'gop');w.saveForm()}
function autoAll(){
 if(!confirm('전체 직접 결정단가를 비우고 자동 산정할까요?'))return;
 w.histFlush();P.forEach(p=>p.l.apply='');update()
}
function commit(el){
 if(el.dataset.committed)return;
 el.dataset.committed=1;
 let val=Number(el.value.trim().replaceAll(',','')), [kind,i,j]=el.dataset.action.split('-');i=Number(i);j=Number(j);
 if(!(Number.isFinite(val)&&val>0&&val<=(['unit','price'].includes(kind)?1e12:99))&&!(kind==='unit'&&!el.value.trim())){toast('0보다 큰 숫자를 입력하세요.');draw();return}
 const old=total(),s=S[g];w.histFlush();
 if(kind==='fac'){sel=i;P[i].l.gf[j]=String(val);w.facGrpPush(P[i].r.key,'gf')}
 if(kind==='unit')P[i].l.apply=val?String(Math.round(val)):'';
 if(kind==='price'){w.STDS[s.j]['공시지가']=String(Math.round(val));w.renderStds()}
 if(kind==='time'){if(w.stdJbOn())w.jbStdSet(s.j,'factor',String(val));else w.document.getElementById('jb_factor').value=val}
 if(kind==='etc'){
  const p=members()[0],b=w.ETC_BLOCKS?.findIndex(x=>x.rows.includes(p.r.key));
  if(w.ETC_MULTI&&b>=0){
   const el=w.document.querySelector('.eb[data-f="dec"][data-b="'+b+'"]');
   if(!el)return detail('gsEtcCard');
   el.value=val;w.etcBlkInput(el)
  }else if(!p.r.etcOwn&&w.etcStdIdx()===s.j)w.STDS[s.j].etcDecide=String(val);
  else {detail('gsEtcCard');w.editEtcPair(p.r.key);return}
 }
 update();const d=total()-old;toast('시산가액 변동　'+(d>0?'+':'')+fmt(d)+' 원')
}
function commonField(k,v){
 if(k==='region')return '<strong>1.000</strong>';
 if(k==='etc'&&(!members().length||S[g].mixed))return '<button onclick="detail(\'gsEtcCard\')">사례별 확인</button>';
 return input(v,k+'-'+g)
}
