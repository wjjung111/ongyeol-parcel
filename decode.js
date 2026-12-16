const decode=(function(){var DEC=Object.create(null);var LZ_MARK='\u0001LZ1',LZ_MIN=1024;function lzd(s){var len=s.length,R=16384,get=function(i){return s.charCodeAt(i)-32;};
    if(!len)return '';
    var dict=[],en=4,ds=4,nb=3,entry='',res=[],i,w,c,d={v:get(0),p:R,i:1};
    function rd(n){var b=0,mp=Math.pow(2,n),pw=1,r;while(pw!=mp){r=d.v&d.p;d.p>>=1;if(d.p==0){d.p=R;d.v=get(d.i++);}b|=(r>0?1:0)*pw;pw<<=1;}return b;}
    for(i=0;i<3;i++)dict[i]=i;
    switch(rd(2)){case 0:c=String.fromCharCode(rd(8));break;case 1:c=String.fromCharCode(rd(16));break;case 2:return '';}
    dict[3]=c;w=c;res.push(c);
    for(;;){if(d.i>len)return '';
      c=rd(nb);
      switch(c){case 0:dict[ds++]=String.fromCharCode(rd(8));c=ds-1;en--;break;
        case 1:dict[ds++]=String.fromCharCode(rd(16));c=ds-1;en--;break;
        case 2:return res.join('');}
      if(en==0){en=Math.pow(2,nb);nb++;}
      if(dict[c])entry=dict[c];else if(c===ds)entry=w+w.charAt(0);else return null;
      res.push(entry);dict[ds++]=w+entry.charAt(0);en--;w=entry;
      if(en==0){en=Math.pow(2,nb);nb++;}}}
  function dec(k,z){if(z==null||z.indexOf(LZ_MARK)!==0)return z;
    var m=DEC[k];if(m&&m.z===z)return m.v;
    var v=lzd(z.slice(LZ_MARK.length));if(v==null){console.error('[저장공간] 압축 풀기 실패',k);return z;}
    DEC[k]={z:z,v:v};return v;}
  return dec})();
