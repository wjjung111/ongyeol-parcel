// Keep lookup results separate from the appraisal until the user applies the row.
window.standardEditor=function({w,esc,letter,notify,update,clear}){
  const $=id=>document.getElementById(id);
  let session=null, dismissed=false;
  const fields=['소재지','지번','면적','지목','용도지역','이용상황','도로교통','형상','지세','공시지가'];
  const names={면적:'면적 (㎡)',공시지가:'공시지가 (원/㎡)'};
  const empty=s=>!s?.소재지&&!s?.지번;
  function reset(){session=null;dismissed=false;}
  function close(){
    session=null;dismissed=true;$('std-editor').replaceChildren();
  }
  function mount(j){
    if(session){$('std-editor').append(session.form);return;}
    if(j!=null&&!dismissed)open(j,false);
  }
  function open(j,focus=true){
    if(session?.j===j){if(focus)session.form.elements.search.focus();return;}
    const old=w.STDS[j],adding=!old,tag=letter(j);
    if(adding){
      const first=w.stdAct().find(k=>empty(w.STDS[k]));
      if(first!=null){notify('비어 있는 '+letter(first)+' 표준지를 먼저 입력하세요.');open(first);return;}
    }
    const form=document.createElement('form');
    form.className='std-form';form.autocomplete='off';
    const state=session={j,form,dirty:false,caseId:w.currentId,old,version:0};
    const title=tag+' 표준지 '+(adding?'추가':empty(old)?'입력':'수정');
    form.innerHTML=`<div class="lookup">
      <strong>${title}</strong>
      <input type="search" name="search" aria-label="표준지 주소" placeholder="지번 또는 도로명주소 입력 · 예) 안양시 동안구 관양동 1445-1">
      <button class="primary" type="submit">주소 조회</button>
      <button type="button" data-manual>직접 입력</button>
      <button type="button" class="plain" data-cancel>취소</button>
    </div>
    <div class="std-msg" role="status"></div>
    <fieldset ${empty(old)?'hidden':''}><div class="std-grid">${fields.map(k=>`<label>${names[k]||k}<input name="${k}" ${k==='면적'||k==='공시지가'?'inputmode="decimal"':''} value="${esc(old?.[k])}"></label>`).join('')}</div>
      <div class="std-save"><span>소재지·지번·공시지가 필수 · 조회값은 토지특성 자료입니다. 기준연도와 표준지 공시지가를 확인하세요.</span>
      <button type="button" data-apply class="primary">${tag} 표준지 적용</button></div>
    </fieldset>`;
    const find=q=>form.querySelector(q), field=k=>form.elements.namedItem(k);
    const search=field('search'),panel=find('fieldset'),run=find('[type=submit]'),msg=find('.std-msg');
    const show=(text,error=false)=>{msg.textContent=text;msg.classList.toggle('error',error);};
    const stop=()=>{state.version++;run.disabled=false;panel.disabled=false;};
    const live=()=>session===state&&state.caseId===w.currentId&&w.STDS[j]===old;
    $('std-editor').replaceChildren(form);
    if(focus){form.scrollIntoView({block:'nearest'});(empty(old)?search:field('소재지')).focus();}
    form.oninput=e=>{
      state.dirty=true;
      if(e.target===search){
        stop();state.pending=!!search.value.trim();
        find('[data-apply]').disabled=state.pending;
        show(state.pending&&!panel.hidden?'새 주소를 조회하거나 직접 입력을 선택하세요.':'');
      }
      else if(['소재지','지번'].includes(e.target.name))state.sgg=undefined;
    };
    find('[data-manual]').onclick=()=>{stop();search.value='';find('[data-apply]').disabled=false;panel.hidden=false;show('');field('소재지').focus();};
    find('[data-cancel]').onclick=close;
    form.onkeydown=e=>{
      if(e.key==='Escape'){e.preventDefault();close();}
      if(e.key==='Enter'&&e.target!==search&&e.target.tagName==='INPUT')e.preventDefault();
    };
    form.onsubmit=async e=>{
      e.preventDefault();
      const q=search.value.trim();
      if(!q){show('조회할 주소를 입력하세요.',true);search.focus();return;}
      const version=++state.version;
      run.disabled=true;panel.disabled=true;show('토지 특성 조회 중…');
      try{
        const out=await w.queryParcel(q,w.getKey());
        if(!live()||version!==state.version)return;
        const v=w.extract(out);
        fields.forEach(k=>field(k).value=v[k]??'');
        state.sgg=v.시군구||'';state.dirty=true;find('[data-apply]').disabled=false;
        panel.hidden=false;show((out.addr||q)+' · 조회 결과를 확인하고 아래 적용 버튼을 눌러 주세요.');
      }catch{
        if(live()&&version===state.version){
          find('[data-apply]').disabled=true;show('주소를 찾지 못했습니다. 다시 조회하거나 직접 입력을 눌러 주세요. 기존 표준지는 변경되지 않았습니다.',true);
        }
      }finally{if(version===state.version)stop();}
    };
    find('[data-apply]').onclick=()=>{
      if(!live()){close();notify('평가서가 변경됐습니다. 표준지를 다시 선택하세요.');return;}
      const data=Object.fromEntries(fields.map(k=>[k,field(k).value.trim()]));
      for(const k of ['소재지','지번','면적','공시지가']){
        const v=data[k],num=v.replaceAll(',','');
        if(k==='면적'&&!v)continue;
        const valid=k==='공시지가'||k==='면적'
          ? /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(v)&&Number(num)>0&&Number(num)<=1e12&&(k!=='공시지가'||Number.isInteger(Number(num)))
          : !!v;
        if(!valid){show(k+' 값을 확인하세요.',true);field(k).focus();return;}
      }
      const moved=!empty(old)&&(old.소재지!==data.소재지||old.지번!==data.지번||state.sgg&&old.sgg&&state.sgg!==old.sgg);
      if(moved&&!confirm(tag+' 표준지의 주소를 변경할까요? 배정 필지와 기존 보정값은 유지됩니다. 시점수정과 사례를 다시 확인하세요.'))return;
      w.histFlush();
      const s={...old,...data};
      if(state.sgg!==undefined)s.sgg=state.sgg;else if(moved)s.sgg='';
      if(adding)w.STDS.push(s);else w.STDS[j]=s;
      w.renderStds();w.renderLands();w.renderTrade();w.renderAppr();
      const region=w.document.getElementById('jb_region');
      if(!region.value&&s.sgg)region.value=s.sgg;
      if(empty(old)&&!w.stdJbOn())w.jbSyncStdUse();
      w.renderJbStd(true);w.mapRestyle();
      close();clear();update();
      notify(tag+' 표준지 적용 완료 · '+(moved?'시점수정과 사례를 확인하세요.':w.stdMulti()?'필지 번호를 눌러 배정하세요.':'전체 필지에 자동 적용했습니다.'));
    };
  }
  // Do not let a rerender, navigation or a second editor silently discard a lookup.
  document.addEventListener('click',e=>{
    if(!session||session.form.contains(e.target))return;
    const target=e.target.closest('button,input,select,textarea');
    if(!target||target.dataset.std===String(session.j))return;
    if(session.dirty&&!confirm('아직 적용하지 않은 표준지 입력을 취소하고 이동할까요?')){
      e.preventDefault();e.stopImmediatePropagation();return;
    }
    if(session.dirty||target.dataset.command==='undo')close();
  },true);
  return {mount,open,reset};
};
