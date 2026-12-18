const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const code = fs.readFileSync(path.join(__dirname, '..', 'workbench.js'), 'utf8');

function test(assignments, groups) {
  const elements = new Map();
  const listeners = {};
  const store = new Map();
  const element = id => {
    if (!elements.has(id)) elements.set(id, {innerHTML:'', textContent:'', value:'', scrollIntoView(){}});
    return elements.get(id);
  };
  const lands = assignments.map((stdIdx,i)=>({소재지:'테스트리',지번:`${100+i}`,면적:'100',지목:'대',gf:[1,1,1,.9,1,1],stdIdx,fgrp:groups[i],gop:'테스트 의견',apply:''}));
  const standards = Array.from({length:Math.max(...assignments)+1},(_,i)=>({소재지:'표준리',지번:`${i+1}`,공시지가:String(100000+i*10000),etcDecide:'2.00',jb:{factor:'1.01'}}));
  const w = {
    currentId:'TEST', STDS:standards, LANDS:lands, PARTNER:{u:{},a:{}},
    document:{getElementById:element}, parcelStore:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},
    stdAct:()=>standards.map((_,j)=>j), rowObj:k=>lands[k], rowNo:k=>String(k+1),
    facGrpOf:k=>lands[k].fgrp, facSlots:()=>[0,1,2,3,4,5], stdDaegu:()=> '상업지대',
    facName:k=>['가로','접근','환경','획지','행정','기타'][k], num:v=>Number(String(v??'').replaceAll(',',''))||0,
    stdTimeOf:j=>+standards[j].jb.factor, stdJbOn:()=>standards.length>1,
    jbStdSet:(j,k,v)=>standards[j].jb[k]=v, landGop:l=>l.gop, gjRowKey:r=>String(r.key),
    hasV:v=>v!==undefined&&v!==null&&v!=='', isLandGroup:()=>false, zoneMode:()=>false,
    etcRefOf:()=>({type:'a',idx:0,c:{loc:'가상 사례'}}), etcBlkRef:b=>({type:'a',idx:b.idx,c:{loc:'가상 사례'}}),
    etcPairResult:()=>({ratio:2.2,active:true}), etcBlkVals:b=>({t:{ratio2:'2.20'},dec:{val:standards[b.std].etcDecide}}),
    caseLabel:(type,i)=>`평가사례 ${i+1}`, histFlush(){}, saveForm(){}, renderStds(){}, etcMemSave(){},
    setLandStd:(k,group,j)=>lands[k].stdIdx=j,
    facGrpPush(k,kind){if(!lands[k].fgrp)return;for(const l of lands){if(l.fgrp===lands[k].fgrp&&l.stdIdx===lands[k].stdIdx)l[kind]=Array.isArray(lands[k][kind])?lands[k][kind].slice():lands[k][kind];}},
    etcBlkInput(el){standards[w.ETC_BLOCKS[+el.dataset.b].std].etcDecide=el.value;},
    calcGongsi(){
      const rows=lands.map((l,key)=>{
        const s=standards[l.stdIdx], individual=l.gf.reduce((a,b)=>a*+b,1), calculated=+s.공시지가*+s.jb.factor*individual*+s.etcDecide;
        const apply=+l.apply||Math.round(calculated/1000)*1000;
        return {key,stdIdx:l.stdIdx,price:+s.공시지가,factors:l.gf.slice(),individual,etc:+s.etcDecide,etcKey:'a'+l.stdIdx,calculated,apply,size:100,total:apply*100};
      });
      w.ETC_BLOCKS=standards.map((_,i)=>({std:i,idx:i,type:'a',rows:rows.filter(r=>r.stdIdx===i).map(r=>r.key)})).filter(b=>b.rows.length);
      w.ETC_MULTI=w.ETC_BLOCKS.length>1;
      w.GONGSI_RESULT={rows,total:rows.reduce((s,r)=>s+r.total,0)};
      w.GEORAE_RESULT={total:w.GONGSI_RESULT.total*1.1};
    }
  };
  w.calcGongsi();
  const document={getElementById:element,addEventListener:(type,fn)=>listeners[type]=fn,querySelector:()=>null};
  const context={window:{},parent:w,document,confirm:()=>true,prompt:()=>null,setTimeout:()=>0,clearTimeout(){}};
  vm.runInNewContext(code,context);
  assert.match(element('summary').innerHTML,/거래사례비교법/);
  assert.equal((element('parcels').innerHTML.match(/data-assign=/g)||[]).length,lands.length);
  assert.equal((element('standards').innerHTML.match(/data-etc=/g)||[]).length,w.ETC_BLOCKS.length);
  assert.match(element('standards').innerHTML,/2\.20/);
  const edit=(action,value,defaultValue='')=>listeners.change({target:{dataset:{edit:action},value,defaultValue}});
  edit('factor:0:3','0.8','0.9');
  assert.equal(lands[0].gf[3],'0.8');
  lands.forEach((l,i)=>assert.equal(+l.gf[3],groups[i]&&groups[i]===groups[0]&&assignments[i]===assignments[0]||i===0?.8:.9));
  edit('unit:0','123,000');assert.equal(w.GONGSI_RESULT.rows[0].apply,123000);
  edit('unit:0','','123,000');assert.equal(lands[0].apply,'');
  edit('etc:0','2.10','2.00');assert.equal(+standards[0].etcDecide,2.1);
  assert.match(element('footer').innerHTML,new RegExp(w.GONGSI_RESULT.total.toLocaleString('ko-KR')));
  if(standards.length>1){
    listeners.change({target:{dataset:{assign:'0'},value:'1'}});
    assert.equal(lands[0].stdIdx,1);
    listeners.change({target:{dataset:{},id:'std-filter',value:'1'}});
    assert.equal((element('parcels').innerHTML.match(/data-assign=/g)||[]).length,lands.filter(l=>l.stdIdx===1).length);
  }
}

test([0,0,0,0,0,0],['A','A','B','B','B','B']);
test([0,1,1,2,1,3],['','','','','','']);
test(Array.from({length:24},(_,i)=>i%4),Array.from({length:24},(_,i)=>String(i%3)));
console.log('Workbench: grouped, multiple-standard and 24-parcel fixtures passed.');
