(()=>{
 parcelStore.guard();
 document.title='온결 다필지 · 토지건물';
 const bar=document.getElementById('syncBar');
 const status=parcelStore.migrationStatus();
 const coverage=status.copied+status.archived, complete=coverage===status.original&&!status.invalid&&!status.missing&&!status.warning;
 bar.innerHTML='<div class="sb-box" style="padding:16px"><b>다필지 전용 저장소 · 이 브라우저</b><span id="migration-audit" style="display:block;padding:8px 0;font-weight:650;color:'+(complete?'#168367':'#b45f06')+'">기존 토건 '+status.original+'건 중 '+coverage+'건 보존 · 새 앱 '+status.total+'건 · 메모 '+status.memos+'건 · 이전 버전 '+status.history+'건 · 휴지통 '+status.trash+'건'+(status.cloud!==null?' · GitHub 백업 '+status.cloud+'건 확인':'')+(status.warning?' · '+status.warning:'')+(status.missing?' · 본문 누락 '+status.missing+'건':'')+(status.invalid?' · 형식 확인 '+status.invalid+'건':'')+'</span><button class="btn gh" onclick="parcelStore.importFile()">기존 토건에서 빠진 건 추가</button><button class="btn gh" onclick="histFlush();parcelStore.backup()">백업 받기</button><button class="btn gh" onclick="parcelStore.fromBackup()">기존 GitHub 백업에서 빠진 건 추가</button><label class="btn gh">백업에서 추가<input type=file hidden accept=".json" onchange="if(this.files[0])parcelStore.importFile(this.files[0])"></label>백업 추가는 같은 번호를 유지하고 다른 판은 이전 버전에 고정 보관합니다. 변경분은 상단의 ‘기존 앱과 동기화’를 이용하세요. 다른 기기에서는 백업 파일을 옮겨 주세요.</div>';
 const sync=document.createElement('button');
 sync.className='st-btn';sync.style='background:#e9f1ff;color:#174bbf;font-weight:bold';
 sync.textContent='기존 앱과 동기화';sync.title='기존 토건에서 새 평가서와 변경분만 가져옵니다. 원본은 변경되지 않습니다.';
 sync.onclick=()=>parcelStore.pull();
 document.getElementById('st-status').before(sync);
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
   if(!frame.src)frame.src='/ongyeol-parcel/workbench.html?v=6';
   else frame.contentWindow.refresh?.()
  }
 }
 back.onclick=()=>{detail=false;check()};
 window.parcelDetail=id=>{detail=true;check();document.getElementById(id)?.scrollIntoView({block:'center'})};
 window.parcelGo=n=>document.querySelector('#st-menu [data-do="'+n+'"]')?.click();
 new MutationObserver(check).observe(document.getElementById('st-menu'),{childList:true,subtree:true});check()
})()
