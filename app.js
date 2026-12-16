// The editor, storage, access gate, document generators and calculations are native.
// These views project the calculated rows without writing back to the form.
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const text = id => $(id).textContent.trim();
  const safe = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const fmt = value => Number.isFinite(value) ? value.toLocaleString('ko-KR',{maximumFractionDigits:5}) : '—';
  const amount = value => Number.isFinite(value) ? won(value) : '—';
  const delta = (v,d) => d && v ? '<b class="'+(v<d?'down':'up')+'">'+deskCmp(v,d)+'</b>' : '—';
  const sum = rows => rows.reduce((s,r)=>s+num(r.total),0);
  const title = {
    overview:'물건 총괄', daesang:'접수 · 대상물건', gongsi:'공시지가기준법', georae:'거래사례비교법',
    gyeoljeong:'시산가액 비교', bld:'건물 원가법', desk:'탁상가격 대조', final:'평가액 결정 · 청구서',
    jido:'위치도', yohang:'요항표', doc:'검토 및 출력'
  };
  const paths = [
    'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
    'M5 3h14v18H5z M9 8h6m-6 4h6m-6 4h4',
    'M2 7l10-5 10 5-10 5z M2 12l10 5 10-5M2 17l10 5 10-5',
    'M3 7h17l-4-4m5 14H4l4 4',
    'M3 3h18v18H3z M12 3v18 M3 9h18',
    'M2 21h20 M5 21V3h10v18m0-13h5v13 M8 7h4m-4 4h4m-4 4h4',
    'M3 2v19h19 M8 16v-6m5 6V5m5 11v-4',
    'M4 3h16v18H4z M4 9h16M8 13h1m5 0h1m-7 4h1m5 0h1',
    'M3 5l6-3 6 3 6-3v17l-6 3-6-3-6 3z M9 2v17m6-14v17',
    'M4 2h16v20H4z M8 8l2 2 5-5 M8 14h8m-8 4h6',
    'M4 3h10l6 6v12H4z M14 3v6h6M8 15l3 3 5-6'
  ];
  const icon = n => '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[n]+'"/></svg>';
  const btn = (label,action,cls='') => '<button type="button" class="st-btn '+cls+'" data-do="'+action+'">'+label+'</button>';
  const panel = (label,body,aux='') => '<section class="st-card"><div class="st-head"><strong>'+label+'</strong><small>'+aux+'</small></div>'+body+'</section>';
  const line = (key,v) => '<div class="st-line"><span>'+key+'</span><b>'+v+'</b></div>';
  const pad = html => '<div class="st-pad">'+html+'</div>';
  const badge = s => '<span class="st-pill">'+s+'</span>';
  const cells = arr => arr.map(c=>'<td>'+c+'</td>').join('');
  const grid = (labels,rows,last) => '<div class="st-scroll"><table><thead><tr>'+labels.split('|').map(c=>'<th>'+c+'</th>').join('')+'</tr></thead><tbody>'+
    rows.map(({cols,idx})=>'<tr '+(idx==null?'':'data-do="pick:'+idx+'" class="'+(idx===selected?'st-picked':'')+'"')+'>'+cells(cols)+'</tr>').join('')+
    '</tbody>'+(last?'<tfoot><tr>'+cells(last)+'</tr></tfoot>':'')+'</table></div>';
  const stats = list => '<div class="st-stats">'+list.map(([key,v])=>'<div><small>'+key+'</small><strong>'+v+'</strong></div>').join('')+'</div>';
  const root = document.querySelector('#mainShell>.main-col');
  document.body.insertAdjacentHTML('beforeend',`
    <aside id="st-rail">
      <a href="index.html" class="st-brand"><svg viewBox="0 0 32 32"><path fill="#9ad5ff" d="M2 11L16 3 30 11 16 19Z"/><path d="M2 16L16 24 30 16M2 21L16 29 30 21" stroke="#508aff" stroke-width="3" fill="none"/></svg>온결 · 다필지</a>
      <div class="st-actions">${btn('평가서 목록','list')}${btn('＋ 새 평가서','new')}</div>
      <div class="st-label">작업 단계</div><nav id="st-menu"></nav>
      <div id="st-jumps"></div>
      <div class="st-base">${btn('자료 가져오기 · 백업','sync')}${btn('기존 토건 ↗','legacy')}</div>
    </aside>`);
  root.insertAdjacentHTML('afterbegin',`
    <header id="st-top">
      ${btn('☰','fold')}<b id="st-name"></b><span id="st-status"></span>
      ${btn('메모','memo')}<span id="st-history"></span>${btn('검토 및 출력','doc','primary')}<span id="st-user"></span>
    </header>
    <div id="st-search" hidden><strong>평가서 목록</strong><input type="search" placeholder="접수번호 · 주소 · 의뢰인 검색" aria-label="평가서 검색">
      <span>기존 토건과 저장 건을 공유합니다. 별도 작업은 복제를 선택하세요.</span>${btn('닫기','list')}</div>`);
  document.querySelector('.ux-tabs').insertAdjacentHTML('afterend',`
    <div id="st-heading"></div><div id="st-board"></div>
    <footer id="st-foot"></footer>`);
  $('st-status').append($('caseStatus'));
  $('st-user').append($('mb-user'));
  $('btnUndo').textContent='↶'; $('btnRedo').textContent='↷';
  $('st-history').append($('btnUndo'),$('btnRedo'));
  $('ek_tb').textContent='토지건물';
  $('ek_land').textContent='토지만';
  $('ek_bld').textContent='건물만';
  const keyLine=$('up_keyShow').closest('.row');
  const keySettings=document.createElement('details');
  keySettings.innerHTML='<summary>자동 인식 설정 · API 키</summary>';
  keyLine.replaceWith(keySettings);
  keySettings.append(keyLine);
  $('upCard').querySelector('h2').textContent='공부서류 · 접수 캡처';

  // Reuse native document jobs (including attached maps) for the selected files.
  const all=$('btnAllDocs');
  const docButtons=Array.from(document.querySelectorAll('#tab-doc .row button')).filter(b=>b!==all);
  const checks=docButtons.map((button,i)=>{
    const label=document.createElement('label');
    const name=['표지','괄호감정표','의견서 · 산출근거','명세표','요항표','산출내역 엑셀'][i];
    label.innerHTML='<input type="checkbox"> 0'+(i+1)+'　'+name;
    const input=label.firstChild;
    input.checked=i<5;
    button.before(label);
    button.textContent=([3,5].includes(i)?'XLSX':'HWPX')+'　↓';
    button.title=name+' 개별 다운로드';
    button.classList.add('gh');
    return input;
  });
  function updateSelection(){
    const n=checks.filter(c=>c.checked).length;
    all.textContent='선택한 문서 받기 ('+n+')';
    all.disabled=!n;
  }
  checks.forEach(c=>c.addEventListener('change',updateSelection));
  updateSelection();
  all.removeAttribute('onclick');
  all.addEventListener('click',async()=>{
    const selection=checks.flatMap((c,i)=>c.checked?[i]:[]);
    checks.forEach(c=>c.disabled=true);
    all.disabled=true;
    try{
      if(selection.some(i=>i<5)){
        if([0,1,2,3,4].every(i=>selection.includes(i)))selection.push(5);
        await downloadAllDocs(selection);
      }
      if(checks[5].checked)await ArapTojiXlsx.download($('btnXlsx'));
    }catch(error){$('xlsx_status').textContent='생성 실패 · '+error.message;}
    finally{checks.forEach(c=>c.disabled=false);updateSelection();}
  });
  all.insertAdjacentHTML('afterend','<span class="hint">1~5번을 모두 선택하면 저장된 위치도도 포함합니다.</span>');
  const search = $('st-search').querySelector('input');
  function filterCases(){
    const term=search.value.trim().toLowerCase();
    $('caseListPanel').querySelectorAll('.caselist-tbl>tbody>tr').forEach(tr=>{
      const hide=!!term && !!tr.querySelector('.cid') && !tr.textContent.toLowerCase().includes(term);
      if(tr.hidden!==hide)tr.hidden=hide;
    });
  }
  search.addEventListener('input',filterCases);
  const reports = new Set(['overview','georae','gyeoljeong','bld','desk']);
  let page='daesang', editing=true, selected=0, group=0, lastCase=currentId;
  function order(){
    const native=stepOrder();
    return ['overview',...native.slice(0,native.indexOf('final')),'desk',...native.slice(native.indexOf('final'))];
  }
  function snapshot(){
    const gs=window.GONGSI_RESULT||{}, ga=window.GEORAE_RESULT||{}, b=window.BLD_RESULT||{};
    const land=BLD_ONLY?0:num(window.LAND_FINAL), building=LAND_ONLY?0:num(b.total);
    const parcels=deskParcelIdx().map((i,idx)=>{
      const l=LANDS[i], jb=String(l.지번||'').trim();
      const addr=[l.소재지,jb].filter(Boolean).join(' ')||'기호 '+landNo(i);
      return {idx,i,jb,addr:safe(addr),road:safe(l.도로교통||'—'),desk:num(l._desk),...deskParcelEval(i),build:[]};
    });
    // A jibun can be duplicated across districts. Never allocate an ambiguous row by position.
    const groups=new Map(), floors=(LAND_ONLY?[]:b.rows||[]).filter(r=>r.size||r.gongbu||r.out);
    for(const r of floors){
      const d=r.data, jb=String(d.지번||'').trim(), name=String(d.동||'').trim();
      const key=JSON.stringify([name,jb]);
      if(!groups.has(key)){
        const matches=parcels.filter(p=>jb && p.jb===jb);
        const p=matches.length===1?matches[0]:(!jb&&parcels.length===1?parcels[0]:null);
        const g={label:safe(name?yhDongLabel(name):'건물'),jb:safe(jb),idx:groups.size,parcel:p,rows:[]};
        groups.set(key,g);
        if(p)p.build.push(g);
      }
      groups.get(key).rows.push(r);
    }
    const buildings=Array.from(groups.values());
    const indexed = rows => (rows||[]).map(r=>{
      const p=typeof r.key==='number'?parcels.find(p=>p.i===landParentIdx(r.key)):null;
      return {r,idx:p?.idx,label:p?p.addr+(isSub(LANDS[r.key])?' · '+landNo(r.key):''):safe(rowNo(r.key))};
    });
    const multi=zoneMode()||isLandGroup();
    return {land,building,total:land+building,desk:num($('ov_deskPrice').value),parcels,buildings,
      floors,gs,ga,publicRows:indexed(gs.rows),tradeRows:indexed(ga.rows),multi};
  }
  function overview(s,p){
    const loose=s.buildings.filter(g=>!g.parcel);
    const rows=s.parcels.map(q=>{
      const b=sum(q.build.flatMap(g=>g.rows));
      const l=s.multi||BLD_ONLY?null:q.total;
      return {idx:q.idx,cols:[q.addr,q.build.map(g=>g.label).join(', ')||'—',fmt(q.area),amount(l),q.build.length?amount(b):'—',s.multi?'—':amount((l||0)+b)]};
    });
    loose.forEach(g=>rows.push({cols:[g.jb||'지번 미연결',g.label,'—','—',amount(sum(g.rows)),amount(sum(g.rows))]}));
    const area=s.gs.size;
    if(!area&&!s.floors.length&&!s.total&&text('sd_addr')==='새 평가서'){
      return panel('평가할 물건을 입력하세요',pad('접수 정보를 입력하거나 공부서류를 불러올 수 있습니다.'+
        '<div class="st-flex" style="margin-top:20px">'+btn('접수 · 대상물건','daesang','primary')+btn('저장된 평가서 열기','list')+'</div>'));
    }
    const main=stats([['토지 · '+s.parcels.length+'필지',BLD_ONLY?'—':fmt(area)+' ㎡'],['건물 사정면적',LAND_ONLY?'—':fmt(roundArea(window.BLD_RESULT?.size||0))+' ㎡'],['건물 내역',s.floors.length+'건'],['탁상가격 대비',delta(s.total,s.desk)]])+
      panel('지번별 평가액',grid('소재지|건물|토지 (㎡)|토지가액|건물가액|합계',rows,['전체','','',amount(s.land),amount(s.building),amount(s.total)])+
      '<p>'+(s.multi?'묶음·용도지역별 평가는 결정 총액을 표시합니다. 산출 내역은 토지평가에서 확인하세요.':'지번을 선택하면 해당 물건의 세부 내역을 확인할 수 있습니다.')+'</p>','단위　원')+
      panel('선택 물건　'+badge(p.addr),pad('<div class="st-flex">'+p.road+'<span></span>'+btn('접수 정보','daesang')+(!BLD_ONLY?btn('토지 산출','gongsi'):'')+(!LAND_ONLY?btn('건물 산출','bld'):'')+'</div>'));
    return main;
  }
  function methods(s){
    const a=page==='gongsi', list=a?s.publicRows:s.tradeRows, r=a?s.gs:s.ga;
    const rows=list.map(({idx,label,r:x})=>({idx,cols:[label,x.out?'평가외':a?badge(String.fromCharCode(65+x.stdIdx)):amount(x.source),fmt(x.time),fmt(x.individual),amount(x.calculated),amount(x.apply),amount(x.total)]}));
    const key=a?'표준지':'사례단가';
    let html=panel(a?'필지별 결정단가':'거래사례별 산정 내역',grid('본건|'+key+'|시점수정|개별요인|산출단가|적용단가|시산가액',rows,['합계','','','','','',amount(r.total)]),'원/㎡ · 원');
    const target=list.find(x=>x.idx===selected&&!x.r.out)?.r;
    if(target){
      const st=STDS[target.stdIdx]||{};
      html+=panel(a?'표준지 '+String.fromCharCode(65+target.stdIdx)+'　'+safe([st.소재지,st.지번].join(' ')):'사례단가　'+amount(target.source)+' 원/㎡',
        pad(line(a?'공시지가':'사정보정',a?amount(target.price)+' 원/㎡':fmt(target.sajeong))+line('지역요인',fmt(target.area))+
        (a?line('그 밖의 요인',fmt(target.etc)):'')+line('적용단가 × 면적',amount(target.apply)+' 원/㎡ × '+fmt(target.size)+' ㎡')));
    }
    return html;
  }
  function compare(s){
    const a=s.gs.total,b=s.ga.total;
    const diff=(x,y)=>x&&y?amount(y-x):'—';
    const rows=s.publicRows.map(({idx,label,r})=>{
      const t=s.tradeRows.find(x=>x.r.key===r.key)?.r;
      return {idx,cols:[label,amount(r.total),amount(t?.total),diff(r.total,t?.total),amount(landDecided(r).total)]};
    });
    return stats([['공시지가기준법',amount(a)],['거래사례비교법',amount(b)],['토지 결정액',amount(s.land)]])+
      panel('두 방법의 시산가액',grid('본건|공시지가기준법|거래사례비교법|거래 − 공시|결정액',rows,['전체',amount(a),amount(b),diff(a,b),amount(s.land)]),'단위　원')+
      pad(btn('결정 방법 및 가중치 편집','edit','primary'));
  }
  function buildingView(s,g){
    if(!g&&s.buildings.length)return panel('건물 원가법',pad('이 지번과 연결된 건물이 없습니다. 동별 건물가액에서 건물을 선택하세요.'));
    if(!g)return panel('건물 원가법',pad('대상물건에서 층별 내역을 먼저 입력하세요.　'+btn('대상물건 입력','daesang')));
    const rows=g.rows.map(r=>({cols:[safe(r.data.층별),safe(r.data.용도),fmt(r.size),amount(r.reCost),fmt(r.ratio),amount(r.apply),r.out?'평가외':amount(r.total)]}));
    return panel(g.label+'　'+(g.parcel?.addr||g.jb)+'　'+badge(rows.length+'개 내역'),
      grid('층|용도|면적 (㎡)|재조달원가|잔가율|적용단가|금액 (원)',rows,['소계','',fmt(roundArea(g.rows.reduce((n,r)=>n+r.size,0))),'','','',amount(sum(g.rows))])+
      '<p>단가 단위　원/㎡　　 사용승인일　'+safe(g.rows[0].data.사용승인일||$('bt_useApr').value||'—')+'</p>',
      btn('이전 동','prevGroup')+btn('다음 동','nextGroup'));
  }
  function deskView(s){
    const row=(name,d,v,idx)=>({idx,cols:[name,amount(d||null),amount(v),d&&v?amount(v-d):'—',delta(v,d)]});
    const rows=deskOn()?s.parcels.map(p=>row(p.addr,p.desk,s.multi?null:p.total,p.idx)):[];
    if(deskOn()&&deskBldOn())rows.push(row('건물 전체',num(DESK_BLD),s.building));
    return stats([['탁상가격',amount(s.desk||null)],['감정평가액',amount(s.total)],['차액',s.desk&&s.total?amount(s.total-s.desk):'—']])+
      panel('탁상가격 대비 증감',grid('구분|탁상가격|평가액|차액|증감률',rows,row('전체',s.desk,s.total).cols)+
      '<p>'+safe($('deskWarn')?.textContent||'전체 증감률은 접수 정보의 탁상가격을 기준으로 계산합니다.')+'</p>','단위　원');
  }
  function summary(s,p){
    const total=panel('전체 감정평가액',pad('<div class="st-amount">'+(s.total?amount(s.total)+' <small>원</small>':'산출 전')+'</div>'+
      (!BLD_ONLY?line('토지',s.land?amount(s.land)+' 원':'—'):'')+(!LAND_ONLY?line('건물',s.building?amount(s.building)+' 원':'—'):'')+
      line('탁상 대비',delta(s.total,s.desk))),safe(text('sd_kind')));
    if(page==='bld')return total+panel('동별 건물가액',s.buildings.map(g=>
      btn(g.label+'　'+g.jb+'<b>'+amount(sum(g.rows))+'</b>','group:'+g.idx,g.idx===group?'active':'')).join(''),'원');
    if(!s.total&&text('sd_addr')==='새 평가서')return total;
    const b=sum(p.build.flatMap(g=>g.rows));
    const details=line('토지 사정면적',fmt(p.area)+' ㎡')+line('접면도로',p.road)+line('토지',s.multi||BLD_ONLY?'—':amount(p.total)+' 원')+
      (p.build.length?line('건물',amount(b)+' 원'):'')+
      (!s.multi?line('합계',amount((BLD_ONLY?0:p.total)+b)+' 원'):'');
    const links=page==='overview'?'':'<div class="st-flex">'+(!BLD_ONLY&&page!=='gongsi'?btn('토지 산출','gongsi'):'')+
      (!LAND_ONLY?btn('건물 내역','bld'):'')+'</div>';
    return total+panel(p.addr,pad(details+links),p.build.map(g=>g.label).join(' · '));
  }
  function set(id,html){
    const el=$(id);
    if(el._view!==html){el.innerHTML=html;el._view=html;}
  }
  function paint(){
    const steps=order();
    if(!steps.includes(page)){page=CUR_TAB;editing=true;}
    const report=!editing&&reports.has(page);
    const s=report?snapshot():{total:num(window.LAND_FINAL)+num(window.BLD_RESULT?.total),
      parcels:landParcels().map((l,idx)=>({idx,addr:safe([l.소재지,l.지번].filter(Boolean).join(' ')||'기호 '+(idx+1))})),buildings:[]};
    selected=Math.max(0,Math.min(selected,s.parcels.length-1));
    if(report&&group>=s.buildings.length)group=0;
    const p=s.parcels[selected]||{addr:'대상물건',road:'—',build:[],total:0};
    const g=s.buildings[group];
    const issues=tojiPreflight().filter(x=>!x.ok);
    document.body.classList.toggle('st-report',report);
    $('st-name').textContent=text('sd_caseNo')||'토지건물 평가';
    $('st-search').hidden=!showCaseList;
    set('st-menu',steps.map(n=>btn(icon(Object.keys(title).indexOf(n))+title[n]+
      (n==='doc'&&issues.length?'<small>'+issues.length+'</small>':''),n,page===n?'active':'')).join(''));
    set('st-jumps',s.parcels.length>1?'<div class="st-label">지번 바로가기</div>'+s.parcels.map(q=>
      btn('<b>'+(q.idx+1)+'</b>'+q.addr,'pick:'+q.idx,selected===q.idx?'picked':'')).join(''):'');
    const mode=reports.has(page)&&!['overview','desk'].includes(page);
    set('st-heading','<div><h1>'+safe(currentId&&text('sd_addr')==='새 평가서'?'소재지 미입력':text('sd_addr'))+'</h1><div class="st-sub"><b>'+title[page]+'</b>　 기준시점　'+safe(text('sd_gijun'))+
      '　 ·　 '+safe(text('sd_kind'))+'</div></div><div class="st-flex">'+
      (editing&&['gongsi','georae','bld','daesang'].includes(page)?btn(document.body.classList.contains('st-dual')?'한 열로 보기':'두 열로 보기','layout'):'')+
      (mode?btn(editing?'요약 보기':'상세 입력 · 수정',editing?'view':'edit','primary'):
       page==='overview'?btn('접수 · 대상물건 편집','daesang','primary'):
       page==='desk'?btn('탁상가격 입력','price','primary'):'')+'</div>');
    if(report){
      const content=page==='overview'?overview(s,p):page==='desk'?deskView(s):page==='bld'?buildingView(s,g):page==='gyeoljeong'?compare(s):methods(s);
      set('st-board','<div>'+content+'</div><div>'+summary(s,p)+'</div>');
    }
    const i=steps.indexOf(page);
    set('st-foot',(i?btn('‹　'+title[steps[i-1]],steps[i-1]):'')+'<div>감정평가액　<strong>'+(s.total?amount(s.total)+' 원':'산출 전')+'</strong></div>'+
      (i+1<steps.length?btn(title[steps[i+1]]+'　›',steps[i+1],'primary'):btn('물건 총괄','overview')));
    if(showCaseList)filterCases();
  }
  let frame=0;
  function sync(){
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(paint);
  }
  const nativeTab=window.showTab;
  window.showTab=function(name){
    document.body.classList.remove('st-report');
    editing=true;
    nativeTab(name);
    page=CUR_TAB;
    sync();
  };
  function navigate(name,edit=false){
    if(showCaseList)toggleCaseList();
    document.body.classList.remove('st-sync');
    if(!['overview','desk'].includes(name))window.showTab(name);
    page=name;
    editing=edit||!reports.has(name);
    if(!editing&&page==='bld'&&lastCase===currentId){
      const q=snapshot().parcels[selected];
      if(q&&!q.build.some(g=>g.idx===group)){
        group=q.build[0]?.idx??(landParcelCount()===1?0:-1);
      }
    }
    paint();
    window.scrollTo(0,0);
  }
  function pick(i){
    const s=snapshot();
    if(!s.parcels[i])return;
    selected=i;
    const q=s.parcels[i];
    group=q.build[0]?.idx??0;
    if(page==='bld'&&!q.build.length)group=-1;
    if(editing&&page==='daesang'){
      paint();
      const row=$('landTbl').rows[q.i+1];
      row?.scrollIntoView({block:'center'});
      row?.animate([{background:'#bed8ff'},{background:'transparent'}],1000);
    }else if(editing)navigate(reports.has(page)?page:'overview');
    else paint();
  }
  function pickGroup(i){
    const all=snapshot().buildings;
    if(!all.length)return;
    group=(i+all.length)%all.length;
    if(all[group].parcel)selected=all[group].parcel.idx;
    paint();
  }
  function action(key){
    const [name,arg]=key.split(':');
    if(order().includes(name))return navigate(name);
    switch(name){
      case 'layout': document.body.classList.toggle('st-dual');paint();window.dispatchEvent(new Event('resize'));break;
      case 'new': newCase();break;
      case 'pick': pick(+arg);break;
      case 'group': pickGroup(+arg);break;
      case 'nextGroup': pickGroup(group+1);break;
      case 'prevGroup': pickGroup(group-1);break;
      case 'view': navigate(page);break;
      case 'edit': navigate(page,true);break;
      case 'price': navigate('daesang');$('ov_deskPrice').focus();$('ov_deskPrice').scrollIntoView({block:'center'});break;
      case 'fold': document.body.classList.toggle('st-fold');window.dispatchEvent(new Event('resize'));break;
      case 'legacy': window.open('토지건물.html','_blank','noopener');break;
      case 'list':
        toggleCaseList();search.value='';paint();window.scrollTo(0,0);
        if(showCaseList)search.focus();break;
      case 'memo': toggleMemo();window.scrollTo(0,0);break;
      case 'sync': document.body.classList.toggle('st-sync');window.scrollTo(0,0);break;
    }
  }
  document.addEventListener('click',e=>{
    const target=e.target.closest('[data-do]');
    if(target&&target.closest('#st-rail,#st-top,#st-search,#st-heading,#st-board,#st-foot'))action(target.dataset.do);
  });
  document.addEventListener('keydown',e=>{
    if(document.documentElement.classList.contains('arap-locked')||editing||showCaseList||e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||
       e.target.closest('input,textarea,select,[contenteditable]')||!e.key.startsWith('Arrow'))return;
    const steps=order(),i=steps.indexOf(page),n=deskParcelIdx().length;
    if(!document.body.classList.contains('st-report'))return;
    e.preventDefault();
    if(['ArrowLeft','ArrowRight'].includes(e.key)){
      const next=steps[i+(e.key==='ArrowRight'?1:-1)];
      if(next)navigate(next);
    }else if(n)pick((selected+n+(e.key==='ArrowDown'?1:-1))%n);
  });
  const observer=new MutationObserver(()=>{
    if(lastCase!==currentId){
      lastCase=currentId;selected=group=0;
      if(currentId&&page==='daesang'&&!$('st-search').hidden&&!showCaseList&&text('sd_addr')!=='새 평가서'){
        page='overview';editing=false;
      }
    }
    sync();
  });
  for(const id of ['sd_total','sd_addr','caseStatus','caseListPanel','pfDone'])
    observer.observe($(id),{childList:true,subtree:true,attributes:id==='caseListPanel',attributeFilter:id==='caseListPanel'?['hidden']:undefined});
  if(currentId){page='overview';editing=false;}
  paint();
  document.body.classList.add('studio');
})();
