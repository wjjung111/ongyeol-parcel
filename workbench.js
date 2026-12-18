// The existing editor is the source of truth for calculations, history and documents.
(() => {
  'use strict';
  const w = parent, $ = id => document.getElementById(id);
  if(w===window){location.replace('./');return;}
  const esc = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
  const money = value => Number.isFinite(+value) ? Math.round(value).toLocaleString('ko-KR') : '—';
  const decimal = (value, digits=3) => Number.isFinite(+value) ? (+value).toFixed(digits) : '—';
  const area = value => Number(value).toLocaleString('ko-KR',{maximumFractionDigits:5});
  const sum = (rows, key='total') => rows.reduce((s,p)=>s+Number(p.r[key]||0),0);
  const letter = j => String.fromCharCode(65+j);
  const head = (title, extra, buttons='') => `<div class="panel-head"><h2>${title}</h2><span class="count">${extra}</span><span class="spacer"></span>${buttons}</div>`;
  const button = (text, attr, value, cls='') => `<button class="${cls}" ${attr}="${esc(value)}">${text}</button>`;
  const input = (value, action, label, cls='', placeholder='') => `<input class="${cls}" type="text" inputmode="decimal" data-edit="${action}" aria-label="${esc(label)}" value="${esc(value)}" placeholder="${esc(placeholder)}">`;
  const chip = (text,cls='') => `<span class="chip ${cls}">${esc(text)}</span>`;
  const option = (value,text,sel) => `<option value="${esc(value)}" ${String(value)===String(sel)?'selected':''}>${esc(text)}</option>`;
  let rows=[], standards=[], bundles=[], current, baseline=0, filter='all', query='', pendingOnly=false, detailKey=null, showAttributes=false, showPartner=false, showEvidence=true;
  const checked = new Set(), waiting=new Set();
  const blank=s=>!String(s?.소재지||'').trim()&&!String(s?.지번||'').trim();
  const missing=p=>waiting.has(p.key)||blank(w.STDS[p.r.stdIdx]);
  const grouped=()=>w.isLandGroup()&&!w.zoneMode();
  const editor=window.standardEditor?.({w,esc,letter,notify,update,clear:()=>{filter='all';}});

  let noticeTimer;

  function notify(text){
    $('notice').textContent=text;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('notice').textContent='',3500);
  }
  function label(l){return [String(l['소재지']||'').trim().split(/\s+/).pop(),l['지번']].filter(Boolean).join(' ')||'소재지 미입력';}
  function standardName(j){return label(w.STDS[j]||{});}
  function activeSlots(j){return Array.from(w.facSlots(w.stdDaegu(j)));}
  function factorName(j,k){return w.facName(k,w.stdDaegu(j));}
  function previousSignature(p,s,index){
    const oldEsc=value=>String(value||'').replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
    const attrs=l=>({name:[oldEsc(l['소재지']).split(' ').slice(-1)[0],oldEsc(l['지번'])].filter(Boolean).join(' ')||'소재지 미입력',area:oldEsc(l['면적']),road:oldEsc(l['도로교통']),shape:oldEsc(l['형상']),use:oldEsc(l['용도지역']),type:oldEsc(l['지목'])+' · '+oldEsc(l['이용상황']),slope:oldEsc(l['지세'])});
    const mixed=new Set(s.rows.map(q=>q.r.etcKey+'|'+q.r.etc)).size>1, ref=s.rows[0]?.r.etcKey||'';
    const oldStd={...attrs(s.l),i:index,j:s.j,price:w.num(s.l['공시지가']),time:w.stdTimeOf(s.j),region:1,etc:s.rows[0]?.r.etc||0,mixed,source:mixed?'필지별 적용':ref?(ref[0]==='t'?'거래 ':'평가 ')+String.fromCharCode(97+Number(ref.slice(1))):'사례 확인'};
    return JSON.stringify([attrs(p.l),p.r,p.note,oldStd]);
  }
  function read(){
    const result=w.GONGSI_RESULT||{};
    rows=(result.rows||[]).filter(r=>!r.out).map(r=>{
      const l=w.rowObj(r.key), key=String(r.key), bundle=typeof r.key==='number'?w.facGrpOf(r.key):'';
      const factors=Array.from(r.factors,x=>w.num(x)||1), note=String(w.landGop(l)||'');
      const review='review:'+JSON.stringify([w.currentId,r.key]);
      // Include all source inputs affecting the displayed result and the review.
      const signature=JSON.stringify([l,r,note,w.STDS[r.stdIdx],w.etcRefOf(l)?.c]);
      const partnerKey=w.gjRowKey(r), partner=w.PARTNER||{}, partnerAmount=w.num(partner.a?.[partnerKey])||w.num(partner.u?.[partnerKey])*r.size;
      return {r,l,key,bundle,factors,note,review,signature,partnerAmount,done:!!w.currentId&&w.parcelStore.getItem(review)===signature,name:label(l),no:String(w.rowNo(r.key))};
    });
    standards=Array.from(new Set([...w.stdAct(),...rows.map(p=>p.r.stdIdx)])).map(j=>({j,l:w.STDS[j]||{},rows:rows.filter(p=>p.r.stdIdx===j)}));
    // Recognize reviews saved by the earlier comparison screen as well.
    standards.forEach((s,index)=>s.rows.forEach(p=>{
      if(!p.done&&w.currentId&&w.parcelStore.getItem(p.review)===previousSignature(p,s,index))p.done=true;
    }));
    const groups=new Map();
    for(const p of rows){
      const key=JSON.stringify([p.r.stdIdx,p.bundle||p.key,Boolean(p.bundle)]);
      if(!groups.has(key))groups.set(key,{key,j:p.r.stdIdx,name:p.bundle||'',rows:[]});
      groups.get(key).rows.push(p);
    }
    bundles=Array.from(groups.values()).sort((a,b)=>a.j-b.j);
    standards.sort((a,b)=>a.j-b.j);
    if(current!==w.currentId){current=w.currentId;baseline=sum(rows);filter='all';query='';pendingOnly=false;detailKey=null;checked.clear();waiting.clear();}
    for(const key of checked)if(!rows.some(p=>p.key===key))checked.delete(key);
    for(const key of waiting)if(standards.length<2||!parcel(key))waiting.delete(key);
    if(filter==='missing'&&!rows.some(missing))filter='all';
    if(filter!=='missing'&&filter!=='all'&&!standards.some(s=>String(s.j)===filter))filter='all';
  }
  function visibleRows(){return rows.filter(p=>(filter==='all'||(filter==='missing'?missing(p):String(p.r.stdIdx)===filter))&&(!pendingOnly||!p.done)&&`${p.no} ${p.name} ${p.bundle} ${p.l['지목']||''} ${p.l['이용상황']||''}`.toLowerCase().includes(query.toLowerCase()));}
  function parcel(key){return rows.find(p=>p.key===String(key));}
  function stdSelect(p, action){return `<select aria-label="${esc(p.no+'번 비교표준지')}" data-${action}="${esc(p.key)}">${missing(p)?'<option value="" disabled selected>미배정</option>':''}${standards.map(s=>option(s.j,`${letter(s.j)} · ${standardName(s.j)}`,missing(p)?'':p.r.stdIdx)).join('')}</select>`;}
  function rowIdentity(p){return `<div class="identity"><span class="num">${esc(p.no)}</span><div><b>${esc(p.name)}</b><small>${esc([p.l['지목'],p.l['이용상황'],p.l['도로교통']].filter(Boolean).join(' · '))}</small></div></div>`;}
  function metric(title,value,cls=''){return `<div class="metric ${cls}"><span>${title}</span><strong>${value}</strong></div>`;}
  function renderSummary(){
    const address=w.document.getElementById('sd_addr')?.textContent||rows[0]?.name||'대상물건 미입력';
    const other=w.GEORAE_RESULT?.total||0, gap=other&&sum(rows)?(other/sum(rows)-1)*100:0;
    $('summary').innerHTML=`<div class="case"><div><small>${esc(w.currentId||'미저장 평가서')}　·　기준시점 ${esc(w.document.getElementById('sd_gijun')?.textContent||'미입력')}</small><h1>${esc(address)}</h1><small>공시지가기준법 산출 · ${standards.filter(s=>!blank(s.l)).length}개 표준지 · 개별요인 ${bundles.length}묶음</small></div><div class="metrics">${metric('평가면적',area(sum(rows,'size'))+' ㎡')}${metric('토지 시산가액',money(sum(rows))+' 원','major')}${other?metric('거래사례비교법 · '+(gap>=0?'+':'')+gap.toFixed(1)+'%',money(other)+' 원'):''}</div></div>`;
  }
  function renderEvidence(){
    const blocks=w.ETC_BLOCKS||[];
    if(!blocks.length)return '';
    const title=`<div class="evidence-head"><b>그 밖의 요인 · 사례별 산출 및 결정</b><small>표준지와 사례의 조합별 적용값</small><span class="spacer"></span>${button(showEvidence?'접기':'펼치기','data-toggle','evidence')}</div>`;
    if(!showEvidence)return title;
    return title+`<div class="table-wrap"><table class="std-table"><thead><tr><th class="left">표준지</th><th class="left">선정 사례</th><th class="left">적용 필지</th><th>산출 비교치</th><th>결정 보정치</th><th>산출 대비</th><th>근거</th></tr></thead><tbody>${blocks.map((b,i)=>{
      const ps=b.rows.map(parcel).filter(Boolean), p=ps[0];if(!p)return '';
      const ref=w.etcBlkRef(b), result=ref?w.etcPairResult(ref,b.std):null;
      const values=w.ETC_MULTI?w.etcBlkVals(b):null;
      const auto=w.num(values?.t?.ratio2??result?.ratio), applied=p.r.etc, gap=auto?(applied/auto-1)*100:0;
      const editable=!!ref&&(w.ETC_MULTI||result?.active&&!p.r.etcOwn);
      return `<tr><td class="left">${chip(letter(b.std),'bundle')}　${esc(standardName(b.std))}</td><td class="left">${ref?esc(w.caseLabel(b.type,b.idx)):'미선정'}<span class="sub">${esc(ref?.c?.loc||'')}</span></td><td class="left">${esc(ps.map(q=>q.no+'번').join(' · '))}</td><td>${auto?decimal(auto,2):'—'}</td><td>${editable?input(decimal(applied,2),'etc:'+i,'그 밖의 요인 '+letter(b.std)+' 결정 보정치',Math.abs(gap)>.05?'changed':''):decimal(applied,2)}</td><td>${auto?chip((gap>0?'+':'')+gap.toFixed(1)+'%',Math.abs(gap)>.05?'warn':'good'):'—'}</td><td>${button('산정 상세','data-etc',p.key,'plain')}</td></tr>`;
    }).join('')}</tbody></table></div>`;
  }
  function assignment(s){
    if(grouped())return esc(s.rows.map(p=>p.no+'번').join(' · ')||'배정 대기');
    if(standards.length===1){
      const seq=rows.every((p,i)=>p.no===String(i+1));
      return blank(s.l)?'입력 후 전체 자동 배정':seq&&rows.length>1?'1~'+rows.length+'번 전체':esc(rows.map(p=>p.no+'번').join(' · '))+' 전체';
    }
    return '<div class="alloc">'+rows.map(p=>{
      const on=p.r.stdIdx===s.j&&!waiting.has(p.key)&&!blank(s.l);
      const hint=p.no+'번 '+p.name+' · '+(on?'재배정 대기':letter(s.j)+'에 배정');
      return `<button data-slot="${s.j}" data-plot="${esc(p.key)}" aria-label="${esc(hint)}" title="${esc(hint)}" aria-pressed="${on}" ${blank(s.l)?'disabled':''}>${esc(p.no)}</button>`;
    }).join('')+'</div>';
  }
  function stdTitle(s){
    if(blank(s.l))return button(letter(s.j)+' 표준지 입력하기 →','data-std',s.j,'primary');
    return `<div class="std-actions"><button class="plain stdtitle" data-filter="${s.j}" title="해당 표준지 필지만 보기">${chip(letter(s.j),'bundle')}　${esc(standardName(s.j))}</button>${button('수정','data-std',s.j,'edit-std')}</div>`;
  }
  function renderStandards(){
    const count=rows.filter(missing).length;
    const warning=count&&!grouped()?button('미배정 '+count+'필지','data-filter','missing','missing'):'';

    $('standards').innerHTML=head('비교표준지 및 공통 근거',standards.filter(s=>!blank(s.l)).length+'개 표준지',warning+button('시점수정 근거','data-detail','gsJbCard')+button('그 밖의 요인 산정','data-detail','gsEtcCard')+button('평가사례','data-detail','gsApprCard')+button('거래사례','data-detail','gsTradeCard'))+`<div id="std-editor"></div>
      ${standards.length>1&&!grouped()?'<div class="alloc-help">'+(waiting.size?'재배정 대기 중 · 새 표준지를 고르기 전까지 금액은 기존 배정 기준입니다. '+button('대기 취소','data-command','reset-wait','plain'):'필지 번호를 누르면 해당 표준지로 이동합니다. 선택된 번호를 다시 누르면 재배정 대기 상태가 됩니다.')+'</div>':''}
      <div class="table-wrap"><table class="std-table"><thead><tr><th class="left">비교표준지</th><th class="left">배정 필지</th><th>공시지가 (원/㎡)</th><th>시점수정</th><th>지역요인</th><th>그 밖의 요인</th><th>개별요인 적용 전 (원/㎡)</th><th>시산가액 소계 (원)</th></tr></thead><tbody>${standards.map(s=>{
      const price=w.num(s.l['공시지가']), time=w.stdTimeOf(s.j), etcs=Array.from(new Set(s.rows.map(p=>p.r.etc))), mixed=etcs.length>1, etc=etcs[0];
      return `<tr><td class="left">${stdTitle(s)}<span class="sub">${esc([s.l['용도지역'],s.l['이용상황'],s.l['도로교통'],w.stdDaegu(s.j)].filter(Boolean).join(' · '))}</span></td><td class="left">${assignment(s)}<span class="sub">${s.rows.length}필지 · ${area(sum(s.rows,'size'))}㎡</span></td><td>${input(money(price),'price:'+s.j,'표준지 '+letter(s.j)+' 공시지가','unit')}</td><td>${input(decimal(time,5),'time:'+s.j,'표준지 '+letter(s.j)+' 시점수정')}</td><td>1.000</td><td>${mixed?chip('필지별 상이','warn'):etc===undefined?'—':decimal(etc,2)} ${button('근거','data-detail','gsEtcCard','plain')}</td><td class="base">${mixed||etc===undefined?'—':money(price*time*etc)}</td><td class="money">${money(sum(s.rows))}</td></tr>`;
    }).join('')}</tbody></table></div><div class="std-add">${standards.some(s=>blank(s.l))?'<small>빈 표준지를 입력하면 다음 표준지를 추가할 수 있어요.</small>':button('＋ 표준지 추가 ('+letter(w.STDS.length)+')','data-std',w.STDS.length,'add-row')}${button('선택·순서·삭제','data-detail','gsStdCard','plain')}</div>${renderEvidence()}<div class="section-note">표준지별 공시지가·시점수정과 사례별 결정 보정치를 바로 수정할 수 있습니다. 산출 비교치의 세부 근거는 산정 상세에서 확인합니다.</div>`;
  }
  function renderBundles(){
    const visible=filter==='all'?bundles:bundles.filter(b=>filter==='missing'?b.rows.some(missing):String(b.j)===filter);
    $('bundles').innerHTML=head('개별요인 비교',visible.length+'묶음',button('지대별 비교항목 · 원본 상세','data-detail','gsFacCard'))+`<div class="table-wrap"><table class="bundle-table"><thead><tr><th class="left">개별요인 묶음</th><th class="left">적용 필지</th><th class="center">표준지</th>${Array.from({length:6},(_,k)=>`<th class="center">${visible.length&&visible.every(b=>factorName(b.j,k)===factorName(visible[0].j,k))?esc(factorName(visible[0].j,k)):'조건 '+(k+1)}</th>`).join('')}<th>개별요인 합계</th><th>산출단가 (원/㎡)</th><th>시산가액 소계 (원)</th></tr></thead><tbody>${visible.map(b=>{
      const p=b.rows[0], slots=activeSlots(b.j), same=b.rows.every(q=>q.factors.join('|')===p.factors.join('|')), units=Array.from(new Set(b.rows.map(q=>q.r.calculated)));
      return `<tr><td class="left">${chip(b.name?'묶음 '+b.name:'개별','bundle')} ${b.rows.length>1?'<span class="sub">'+b.rows.length+'필지 함께 수정</span>':''}${!same?chip('값 상이','warn'):''}</td><td class="left">${b.rows.map(q=>button(esc(q.no)+'번','data-inspect',q.key,'plain')).join(' ')}<span class="sub">${esc(b.rows.map(q=>q.l['지번']).filter(Boolean).join(' · '))}</span></td><td class="center">${chip(letter(b.j))}<span class="sub">${esc(w.stdDaegu(b.j))}</span></td>${p.factors.map((v,k)=>`<td class="center">${slots.includes(k)?(same?input(decimal(v,Math.max(2,(String(v).split('.')[1]||'').length)),'factor:'+p.key+':'+k,`${p.no}번 ${factorName(b.j,k)} 조건`,'factor'+(v!==1?' changed':'')):button('상이','data-detail','gsFacCard','plain')):'<span class="muted">—</span>'}</td>`).join('')}<td><b>${same?decimal(p.r.individual):'상이'}</b></td><td>${units.length===1?money(units[0]):'필지별'}</td><td class="money">${money(sum(b.rows))}</td></tr>`;
    }).join('')}</tbody></table></div><div class="section-note">같은 표준지·같은 이름의 기존 요인 묶음은 한 번에 수정됩니다. 적용 필지 번호를 누르면 해당 필지의 비교의견과 특성을 볼 수 있습니다.</div>`;
  }
  function renderDetail(){
    const p=parcel(detailKey);if(!p)return '';
    const s=w.STDS[p.r.stdIdx]||{};
    const attrs=['용도지역','지목','이용상황','도로교통','형상','지세','면적'];
    return `<div class="selected-detail"><div class="toolbar"><b>${esc(p.no+'번 · '+p.name)}</b>${chip('표준지 '+letter(p.r.stdIdx))}${p.bundle?chip('묶음 '+p.bundle,'bundle'):''}<span class="spacer"></span>${button('닫기','data-inspect','')}</div><div class="table-wrap"><table><thead><tr><th class="left">구분</th>${attrs.map(k=>`<th>${k}</th>`).join('')}</tr></thead><tbody><tr><td class="left">비교표준지</td>${attrs.map(k=>`<td>${esc(s[k]||'—')}</td>`).join('')}</tr><tr><td class="left">본건</td>${attrs.map(k=>`<td>${p.l[k]!==s[k]?chip(p.l[k]||'—','warn'):esc(p.l[k]||'—')}</td>`).join('')}</tr></tbody></table></div><label class="sub">비교의견${p.bundle?' · 같은 표준지의 묶음에 함께 반영':''}<textarea data-note="${p.key}" aria-label="${esc(p.no)}번 비교의견">${esc(p.note)}</textarea></label><div class="toolbar">${button('그 밖의 요인 상세','data-etc',p.key)}${button(p.done?'검토 해제':'이 필지 검토 완료','data-review',p.key,p.done?'':'primary')}</div></div>`;
  }
  function renderParcels(){
    const visible=visibleRows(), done=visible.filter(p=>p.done).length, all=visible.length&&visible.every(p=>checked.has(p.key));
    const selected=rows.filter(p=>checked.has(p.key));
    const partnerName=esc(w.PARTNER?.name||'파트너법인');
    $('parcels').innerHTML=head('필지별 산출 · 결정단가',`${visible.length}필지 · 검토 ${done}/${visible.length}`,`<input type="search" class="search" placeholder="필지 · 지번 검색" aria-label="필지 검색" id="search" value="${esc(query)}"><select id="std-filter" aria-label="표준지 필터">${option('all','전체 표준지',filter)}${rows.some(missing)?option('missing','미배정 필지',filter):''}${standards.map(s=>option(s.j,`${letter(s.j)} · ${standardName(s.j)}`,filter)).join('')}</select><label><input type="checkbox" id="pending" ${pendingOnly?'checked':''}> 미검토</label>${button(showAttributes?'토지 특성 숨기기':'토지 특성','data-toggle','attributes')}${button(showPartner?'파트너 숨기기':'파트너 비교','data-toggle','partner')}`)+
      (selected.length?`<div class="bulk"><b>${selected.length}필지 선택</b><select id="bulk-standard" aria-label="일괄 배정 표준지">${option('','표준지 선택','')}${standards.map(s=>option(s.j,letter(s.j)+' · '+standardName(s.j),'')).join('')}</select>${button('표준지 일괄 배정','data-bulk','assign')}${button('묶음 지정','data-bulk','group')}${button('자동 결정단가','data-bulk','auto')}${button('검토 완료','data-bulk','review')}${button('선택 해제','data-bulk','clear')}</div>`:'')+
      `<div class="table-wrap"><table class="sheet"><thead><tr><th><input type="checkbox" aria-label="현재 필지 모두 선택" id="select-all" ${all?'checked':''}></th><th class="left">대상 필지</th><th class="left">비교표준지</th><th class="center">요인 묶음</th>${showAttributes?'<th>용도지역</th><th>도로</th><th>형상</th>':''}<th>개별요인</th><th>기타 보정</th><th>산출단가</th><th>결정단가 (원/㎡)</th><th>면적 (㎡)</th><th>시산가액 (원)</th>${showPartner?`<th>${partnerName} (원)</th><th>차이</th>`:''}<th class="center">검토</th></tr></thead><tbody>${visible.map(p=>`<tr class="${checked.has(p.key)?'checked':''}"><td><input type="checkbox" aria-label="${esc(p.no)}번 선택" data-select="${p.key}" ${checked.has(p.key)?'checked':''}></td><td><button class="plain" data-inspect="${p.key}">${rowIdentity(p)}</button></td><td class="left">${missing(p)?chip('미배정','warn'):''}${stdSelect(p,'assign')}${!missing(p)&&p.name===standardName(p.r.stdIdx)?'<span class="sub">본건 자체 표준지</span>':''}</td><td class="center">${p.bundle?chip(p.bundle,'bundle'):'—'}</td>${showAttributes?['용도지역','도로교통','형상'].map(k=>`<td>${esc(p.l[k]||'—')}</td>`).join(''):''}<td>${decimal(p.r.individual)}</td><td>${button(decimal(p.r.etc,2),'data-etc',p.key,'plain')}</td><td>${money(p.r.calculated)}</td><td class="decision">${input(w.hasV(p.l.apply)?money(p.r.apply):'',`unit:${p.key}`,`${p.no}번 결정단가`,'unit'+(w.hasV(p.l.apply)?' changed':''),money(p.r.apply))}<span class="sub">${w.hasV(p.l.apply)?'직접 결정':'자동 '+money(p.r.apply)}</span></td><td>${area(p.r.size)}</td><td class="money">${money(p.r.total)}</td>${showPartner?`<td>${p.partnerAmount?money(p.partnerAmount):'—'}</td><td>${p.partnerAmount?((p.r.total/p.partnerAmount-1)*100).toFixed(1)+'%':'—'}</td>`:''}<td class="center"><input type="checkbox" data-review="${p.key}" aria-label="${esc(p.no)}번 검토 완료" ${p.done?'checked':''}></td></tr>`).join('')}</tbody><tfoot><tr><td></td><td class="left">${filter==='all'&&!query&&!pendingOnly?'전체 합계':'표시 필지 소계'}</td><td></td><td></td>${showAttributes?'<td></td><td></td><td></td>':''}<td></td><td></td><td></td><td></td><td>${area(sum(visible,'size'))}</td><td>${money(sum(visible))}</td>${showPartner?'<td>'+money(visible.reduce((s,p)=>s+p.partnerAmount,0))+'</td><td></td>':''}<td>${done}/${visible.length}</td></tr></tfoot></table></div>${visible.length?'':'<div class="empty">표시할 필지가 없습니다.</div>'}${renderDetail()}<div class="section-note">결정단가는 비워 두면 기존 앱의 반올림 규칙으로 자동 계산합니다. ${showPartner?button('파트너법인 입력','data-detail','ptnLand'):button('반올림 설정','data-detail','pinLand')}</div>`;
  }
  function renderFooter(){
    const done=rows.filter(p=>p.done).length, delta=sum(rows)-baseline;
    $('footer').innerHTML=`<div><small>전체 토지 시산가액</small><strong>${money(sum(rows))} 원</strong></div><div><small>작업 시작 대비</small><b class="${delta?'warning':''}">${delta>0?'+':''}${money(delta)} 원</b></div><div><small>검토 ${done} / ${rows.length}필지</small><div class="progress"><span style="width:${rows.length?100*done/rows.length:0}%"></span></div></div><span class="spacer"></span>${button('↶ 되돌리기','data-command','undo')}${button('미검토만 보기','data-command','pending')}${button('거래사례비교법 →','data-go','georae','primary')}`;
  }
  function draw(){
    read();renderSummary();renderStandards();
    editor?.mount(standards.find(s=>blank(s.l))?.j);
    if(grouped()){
      $('bundles').innerHTML='<div class="empty">일단지의 묶음 배정과 요인 비교는 '+button('일단지 상세','data-detail','gsFacCard')+'에서 편집하세요.</div>';
      $('parcels').innerHTML=$('footer').innerHTML='';
    }else{renderBundles();renderParcels();renderFooter();}
    highlight();
  }
  function update(){w.calcGongsi();w.saveForm();w.histFlush();draw();}
  function mark(p,done){
    if(!w.currentId||done&&(missing(p)||!p.r.apply||!p.r.calculated)){notify('저장된 평가서와 산출·결정단가를 확인하세요.');return;}
    if(done)w.parcelStore.setItem(p.review,p.signature);else w.parcelStore.removeItem(p.review);
  }
  function commit(el){
    if(el.value===el.defaultValue)return;
    const [kind,key,slot]=el.dataset.edit.split(':'), p=parcel(key), value=Number(el.value.replaceAll(',','').trim()), empty=!el.value.trim();
    if(!(Number.isFinite(value)&&value>0&&value<=(kind==='unit'||kind==='price'?1e12:99))&&!(kind==='unit'&&empty)){notify('0보다 큰 숫자를 입력하세요.');el.value=el.defaultValue;return;}
    w.histFlush();
    if(kind==='factor'){p.l.gf[Number(slot)]=String(value);w.facGrpPush(p.r.key,'gf');}
    if(kind==='unit')p.l.apply=empty?'':String(Math.round(value));
    if(kind==='price'){w.STDS[Number(key)]['공시지가']=String(Math.round(value));w.renderStds();}
    if(kind==='time'){if(w.stdJbOn())w.jbStdSet(Number(key),'factor',String(value));else {w.document.getElementById('jb_factor').value=value;w.document.getElementById('jb_rate').value=((value-1)*100).toFixed(3);}}
    if(kind==='etc'){const b=w.ETC_BLOCKS[Number(key)];if(w.ETC_MULTI)w.etcBlkInput({dataset:{b:String(key),f:'dec'},value:String(value)});else {w.STDS[b.std].etcDecide=String(value);w.etcMemSave();}}
    update();notify('산출내역을 업데이트했습니다.');
  }
  function bulk(action){
    const selected=rows.filter(p=>checked.has(p.key));if(!selected.length)return;
    if(action==='clear'){checked.clear();draw();return;}
    if(action==='review'){selected.forEach(p=>mark(p,true));draw();return;}
    if(action==='assign'){
      const value=$('bulk-standard').value;if(value===''||blank(w.STDS[+value])){notify('배정할 표준지를 선택하세요.');return;}
      w.histFlush();selected.forEach(p=>{waiting.delete(p.key);w.setLandStd(p.r.key,false,Number(value));});update();notify('표준지 배정 완료 · 개별요인과 직접 결정단가를 확인하세요.');return;
    }
    if(action==='auto'){
      if(!confirm(`${selected.length}필지의 직접 결정단가를 비우고 자동 산정할까요?`))return;
      w.histFlush();selected.forEach(p=>p.l.apply='');update();return;
    }
    if(action==='group'){
      if(selected.some(p=>typeof p.r.key!=='number'||!w.facGrpFree(p.r.key))){notify('일단지·구역은 원본 상세 화면에서 편집하세요.');return;}
      const raw=prompt('개별요인 묶음 이름 (8자 이내, 빈칸은 묶음 해제)\n같은 이름의 기존 묶음 값을 적용하며 거래사례 요인에도 영향을 줄 수 있습니다.',selected[0].bundle||'');
      if(raw===null)return;const name=w.grpClean(raw);
      if(raw.trim()&&!name){notify('묶음 이름을 확인하세요.');return;}
      if(!confirm(`${selected.length}필지를 ${name?'묶음 '+name+'에 지정':'묶음에서 해제'}할까요?`))return;
      w.histFlush();selected.forEach(p=>w.facSetGrp(p.r.key,name));update();
    }
  }
  document.addEventListener('click',e=>{
    const button=e.target.closest('button');if(!button)return;const d=button.dataset;
    if(d.std!==undefined){editor.open(+d.std);return;}
    if(d.slot!==undefined){
      const p=parcel(d.plot),j=+d.slot;
      if(!p||blank(w.STDS[j]))return;
      if(p.r.stdIdx===j&&!waiting.has(p.key)){waiting.add(p.key);draw();return;}
      waiting.delete(p.key);filter='all';w.histFlush();w.setLandStd(p.r.key,false,j);update();
      notify(p.no+'번 → 표준지 '+letter(j)+' 배정 · 요인과 결정단가를 확인하세요.');return;
    }
    if(d.command==='reset-wait'){waiting.clear();draw();return;}
    if(waiting.size&&(d.go||d.detail||d.etc!==undefined)&&!confirm('재배정 대기 필지는 기존 표준지를 유지합니다. 이동할까요?'))return;
    if(d.go)w.parcelGo(d.go);
    else if(d.jump)$(d.jump)?.scrollIntoView({block:'start'});
    else if(d.detail){w.parcelDetail(d.detail);if(d.detail==='ptnLand')w.document.getElementById(d.detail).open=true;}
    else if(d.filter!==undefined){filter=filter===d.filter?'all':String(d.filter);query='';pendingOnly=false;draw();$('parcels').scrollIntoView({block:'start'});}
    else if(d.inspect!==undefined){detailKey=d.inspect||null;draw();if(detailKey)document.querySelector('.selected-detail')?.scrollIntoView({block:'nearest'});}
    else if(d.etc!==undefined){const p=parcel(d.etc);w.parcelDetail('gsEtcCard');w.editEtcPair(p.r.key);}
    else if(d.review!==undefined){const p=parcel(d.review);mark(p,!p.done);draw();}
    else if(d.toggle){if(d.toggle==='attributes')showAttributes=!showAttributes;else if(d.toggle==='evidence')showEvidence=!showEvidence;else showPartner=!showPartner;draw();}
    else if(d.bulk)bulk(d.bulk);
    else if(d.command==='undo'){waiting.clear();editor?.reset();w.histUndo();w.calcGongsi();draw();}
    else if(d.command==='pending'){pendingOnly=true;filter='all';query='';draw();$('parcels').scrollIntoView({block:'start'});}
  });
  document.addEventListener('change',e=>{
    const el=e.target,d=el.dataset;
    if(d.edit)commit(el);
    else if(d.assign!==undefined){if(blank(w.STDS[+el.value])){draw();notify('표준지를 먼저 입력하세요.');return;}waiting.delete(d.assign);w.histFlush();w.setLandStd(parcel(d.assign).r.key,false,Number(el.value));update();}
    else if(d.select!==undefined){if(el.checked)checked.add(d.select);else checked.delete(d.select);draw();}
    else if(d.review!==undefined){mark(parcel(d.review),el.checked);draw();}
    else if(d.note!==undefined){const p=parcel(d.note);w.histFlush();p.l.gop=el.value;w.facGrpPush(p.r.key,'gop');update();}
    else if(el.id==='std-filter'){filter=el.value;draw();}
    else if(el.id==='pending'){pendingOnly=el.checked;draw();}
    else if(el.id==='select-all'){visibleRows().forEach(p=>el.checked?checked.add(p.key):checked.delete(p.key));draw();}
    else if(el.id==='search'){query=el.value;draw();}
  });
  document.addEventListener('keydown',e=>{
    const el=e.target;if(!el.dataset.edit)return;
    if(e.key==='Escape'){el.value=el.defaultValue;el.blur();}
    if(e.key==='Enter'||e.key==='Tab'){
      const fields=Array.from(document.querySelectorAll('[data-edit]')), i=fields.indexOf(el)+(e.shiftKey?-1:1), next=fields[i]?.dataset.edit;
      if(!next&&e.key==='Tab'){commit(el);return;}
      e.preventDefault();commit(el);if(next)Array.from(document.querySelectorAll('[data-edit]')).find(x=>x.dataset.edit===next)?.focus();else el.blur();
    }
  });
  document.addEventListener('focusin',e=>{if(e.target.dataset.edit)e.target.select();});
  function highlight(){
    const nav=document.querySelector('.top');if(!nav)return;
    const h=nav.offsetHeight;
    document.documentElement.style.setProperty('--bar',h+'px');
    let active='standards';
    for(const id of ['bundles','parcels']){
      const el=$(id);if(el.offsetHeight&&el.getBoundingClientRect().top<=h+32)active=id;
    }
    if(!grouped()&&window.scrollY>0&&window.innerHeight+window.scrollY>=document.documentElement.scrollHeight-2)active='parcels';
    nav.querySelectorAll('[data-jump]').forEach(b=>{
      if(b.dataset.jump===active)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current');
      b.disabled=grouped()&&b.dataset.jump==='parcels';
    });
  }
  window.addEventListener?.('scroll',highlight,{passive:true});
  window.addEventListener?.('resize',highlight);
  window.refresh=()=>{waiting.clear();editor?.reset();draw();};
  window.refresh();
})();
