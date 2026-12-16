(()=>{
 parcelStore.guard();
 document.title='온결 다필지 · 토지건물';
 const bar=document.getElementById('syncBar');
 bar.innerHTML='<div class="sb-box" style="padding:16px"><b>다필지 전용 저장소 · 이 브라우저</b><span>최초 복사 '+parcelStore.getItem('imported')+'건</span><button class="btn gh" onclick="parcelStore.importFile()">기존 토건에서 빠진 건 추가</button><button class="btn gh" onclick="histFlush();parcelStore.backup()">백업 받기</button><button class="btn gh" onclick="parcelStore.fromBackup()">기존 GitHub 백업에서 빠진 건 추가</button><label class="btn gh">백업에서 추가<input type=file hidden accept=".json" onchange="if(this.files[0])parcelStore.importFile(this.files[0])"></label>같은 접수번호는 유지됩니다. 다른 기기에서는 백업 파일을 옮겨 주세요.</div>';
 const badge=document.createElement('button');
 badge.className='st-btn';badge.textContent='다필지 · '+getLandList().length+'건';
 badge.onclick=()=>document.querySelector('[data-do=sync]').click();
 document.getElementById('st-status').before(badge);
 new MutationObserver(()=>{badge.textContent='다필지 · '+getLandList().length+'건'}).observe(document.getElementById('caseStatus'),{childList:true});
 const frame=document.createElement('iframe'),back=document.createElement('button');
 frame.style='position:fixed;inset:0;width:100%;height:100%;border:none;background:#f5f7fb;z-index:15000;display:none';
 frame.title='공시지가기준법';back.textContent='다필지 비교로 돌아가기';
 back.style='position:fixed;bottom:72px;right:24px;z-index:1200;border:none;background:#245ee8;color:white;border-radius:9px;padding:14px;cursor:pointer;display:none';
 document.body.append(frame,back);
 let detail=false,visible=false;
 function check(){
  const on=!!document.querySelector('#st-menu .active[data-do=gongsi]')&&!showCaseList;
  if(!on)detail=false;
  back.style.display=on&&detail?'block':'none';
  if(visible===(on&&!detail))return;
  visible=on&&!detail;
  document.body.style.overflow=visible?'hidden':'';
  frame.style.display=visible?'block':'none';
  if(visible){
   calcGongsi();
   if(!frame.src)frame.src='/ongyeol-parcel/work.html';
   else frame.contentWindow.refresh?.()
  }
 }
 back.onclick=()=>{detail=false;check()};
 window.parcelDetail=id=>{detail=true;check();document.getElementById(id)?.scrollIntoView({block:'center'})};
 window.parcelGo=n=>document.querySelector('#st-menu [data-do="'+n+'"]')?.click();
 new MutationObserver(check).observe(document.getElementById('st-menu'),{childList:true,subtree:true});check()
})()
