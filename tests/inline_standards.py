"""Offline Chromium integration test with synthetic land records and a simulated parcel API."""
from playwright.sync_api import sync_playwright
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
from urllib.parse import urlparse
with sync_playwright() as p:
 b=p.chromium.launch(channel="chrome",headless=True)
 page=b.new_page(viewport={'width':1440,'height':900})
 page.set_default_timeout(3200)
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.on("pageerror",lambda e:print("error",str(e)[:120]))
 page.on("dialog",lambda d:d.accept())
 def route(r):
  path=urlparse(r.request.url).path
  f=ROOT/(path.split('/')[-1] or 'index.html')
  if r.request.url.startswith('https://localhost/ongyeol-parcel/') and f.is_file():r.fulfill(path=str(f))
  else:r.fulfill(body='',content_type='text/javascript')
 page.route('**/*',route)
 page.goto('https://localhost/ongyeol-parcel/')
 page.wait_for_function("typeof window.commitCaseNo==='function'",timeout=6000)
 page.evaluate("""async()=>{
 document.getElementById('ov_caseNo').value='TEST';await commitCaseNo();
 LANDS=Array.from({length:6},(_,i)=>({소재지:'가상리',지번:String(i+1),면적:'100',지목:'대',stdIdx:0}));
 renderLands();calcGongsi();saveForm();histFlush();
 window.queryParcel=async q=>{if(q==='error')throw Error();return {addr:'가상시 테스트동 '+q,char:{ldCodeNm:'가상시 테스트동',mnnmSlno:q,lndpclAr:'200',pblntfPclnd:'100000'}}};
 }""")
 go=page.locator('#st-menu [data-do=gongsi]')
 go.click()
 frame=page.frame_locator('iframe[title="공시지가기준법"]')
 el=frame.locator
 el('[name=search]').wait_for()
 assert el('[data-std="0"]').inner_text()=='A 표준지 입력하기 →'
 assert el('button.missing').inner_text()=='미배정 6필지'
 for i in range(4):
  if i:el('.add-row').click()
  el('[name=search]').fill(str(100+i))
  el('[name=search]').press('Enter')
  el('[data-apply]').wait_for()
  assert el('[name="지번"]').input_value()==str(100+i)
  el('[data-apply]').click()
  assert page.evaluate('STDS.length')==i+1
  if not i:assert '1~6번 전체' in el('#standards').inner_text()
 for k,j in enumerate([0,1,1,2,1,3]):
  if j:el(f'[data-slot="{j}"][data-plot="{k}"]').click()
 assert el('[aria-pressed=true][data-slot]').count()==6
 assert page.evaluate('LANDS.map(l=>l.stdIdx)')==[0,1,1,2,1,3]
 el('[data-slot="1"][data-plot="2"]').click()
 el('button.missing').click()
 assert el('[data-assign]').count()==1
 el('[data-slot="1"][data-plot="2"]').click()
 assert el('[data-assign]').count()==6
 el('[data-std="1"]').click()
 el('[name="지번"]').fill('999')
 el('[data-apply]').click()
 assert page.evaluate('STDS.map(s=>s.지번)')==['100','999','102','103']
 el('[data-std="2"]').click()
 el('[name=search]').fill('error')
 el('[name=search]').press('Enter')
 el('.std-msg.error').wait_for()
 assert el('[data-apply]').is_disabled()
 assert page.evaluate('STDS[2].지번')=='102'
 el('[data-cancel]').click()
 el('.add-row').click()
 el('[data-manual]').click()
 el('[name="소재지"]').fill('가상동')
 el('[name="지번"]').fill('200')
 el('[name="공시지가"]').fill('0')
 el('[data-apply]').click()
 assert page.evaluate('STDS.length')==4
 el('[name="공시지가"]').fill('200,000')
 el('[data-apply]').click()
 assert page.evaluate('STDS.length')==5
 el('[data-command=undo]').click()
 assert page.evaluate('STDS.length')==4
 el('nav [data-go=daesang]').click()
 page.locator('#st-menu [data-do=daesang].active').wait_for()
 page.reload()
 page.wait_for_function("typeof window.commitCaseNo==='function'")
 assert page.evaluate('STDS.map(s=>s.지번)')==['100','999','102','103']
 go.click()
 el('.add-row').click()
 page.evaluate("()=>{ window.queryParcel=()=>new Promise(ok=>window.finishLookup=ok); }")
 el('[name=search]').fill('late')
 el('[name=search]').press('Enter')
 el('[data-cancel]').click()
 page.evaluate("finishLookup({addr:'late',char:{}})")
 assert page.evaluate('STDS.length')==4
 el('.brand').click()
 page.locator('#st-menu [data-do=daesang].active').wait_for()
 assert not errors,errors
 go.click()
 page.set_viewport_size({'width':1024,'height':740})
 el('nav [data-go=overview]').click()
 page.locator('#st-menu [data-do=overview].active').wait_for()
 assert not errors,errors
 print('PASS inline lookup, assignments, filters, modify, failure, navigation, persistence')
 b.close()
