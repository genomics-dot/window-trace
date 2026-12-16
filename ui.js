'use strict';
(() => {
  const $ = id=>document.getElementById(id);
  const make = (tag,text)=>{ const n=document.createElement(tag); n.textContent=text; return n; };
  let copies=[], rows=[], view=[], revision=0, limit=50;
  const checks=new Map();
  let review=null;
  function closeReview(){
    if($('review').open)$('review').close();
    review=null;
    $('hiddenLinks').replaceChildren();$('reviewSummary').textContent='';
    $('reviewSave').textContent='Continue';$('listedOnly').textContent='Save listed only';
  }
  const scopes={open:'Open tabs & pins',saved:'Saved groups',closed:'Closed items',previous:'Embedded previous tabs',priorOnly:'Previous only in each file'};
  const pageTitle=h=>(h.group?h.group+' / ':'')+(h.title||'Untitled')+
    (h.pinLabel&&h.pinLabel!==h.title?' · Pin name: '+h.pinLabel:'');
  function name(i){
    const file=copies[i].name||'Unnamed';
    return copies.filter(c=>(c.name||'Unnamed')===file).length>1?file+' (file '+(i+1)+')':file;
  }
  function reset(){
    closeReview();
    revision++;copies=[];rows=[];view=[];checks.clear();
    $('results').hidden=true;
    $('prior').hidden=true;$('priorInfo').textContent='';$('totals').replaceChildren();$('priorTitle').textContent='';
    for(const id of ['list','notice','ref','scope','details','coverage','count','batch','scores','undo','from','otherText']) $(id).replaceChildren();
    $('focus').hidden=true;$('anyContainer').checked=false;
    $('files').value=$('q').value='';$('save').disabled=true;$('save').textContent='Save checked bookmarks';
  }
  function show(notes){
    $('notice').textContent=notes.join('\n');
    if(!copies.length)return;
    let open=0,previous=0,priorOnly=0,moved=0;
    for(const [key,title] of Object.entries(scopes)){
      const {rows:matches}=SessionScan.index(copies,null,key);
      const count=matches.length;
      if(key==='open')open=count;
      if(key==='previous')previous=count;
      if(key==='priorOnly'){priorOnly=count;moved=matches.filter(r=>r.inOtherContainer).length}
      if((key==='previous'||key==='priorOnly')&&!count)continue;
      $('scope').add(new Option(title+' · '+count,key));
    }
    $('prior').hidden=!previous;
    $('refLabel').hidden=copies.length<2;
    if(previous){
      $('priorTitle').textContent=copies.length===1?'Two sessions in this file':'Embedded previous sessions';
      for(const [n,caption] of [[open,'Open'],[previous,'Earlier'],[priorOnly,'Earlier only']]){
        const block=make('div','');block.append(make('b',n),caption);$('totals').append(block);
      }
      $('priorInfo').textContent='Counts use each address and container together. '+
        (moved?moved+' '+(moved===1?'pair has an address':'pairs have addresses')+' also open in another container. ':'')+
        (copies.length>1?'Each file is compared with itself. An earlier-only link can be open in another file. ':'')+
        'Skipped tabs can affect the counts.';
    }
    $('results').hidden=false;changeScope();
  }
  function changeScope(){
    $('priorShow').hidden=$('scope').value==='priorOnly'||!$('scope').querySelector('option[value="priorOnly"]');
    $('ref').replaceChildren();$('details').replaceChildren();
    $('ref').add(new Option('None · search every copy',''));
    SessionScan.index(copies,null,$('scope').value).counts.forEach((c,i)=>{
      const file=copies[i], opt=new Option(name(i),i);
      opt.disabled=!c.distinct;
      $('ref').add(opt);
      const dropped=Object.entries(file.skipped).filter(x=>x[1]).map(([k,v])=>k+' '+v);
      $('details').append(make('p',name(i)+' — '+file.type+' · '+c.distinct+' distinct · '+c.only+' only here'+
        (dropped.length?' · Skipped '+dropped.join(', '):'')));
    });
    compare();
  }
  function compare(){
    const ref=$('ref').value;
    const result=SessionScan.index(copies,ref===''?null:Number(ref),$('scope').value);
    rows=result.rows;
    $('from').replaceChildren(new Option('All other copies',''));
    result.counts.forEach((c,i)=>{
      if(c.distinct&&String(i)!==ref)$('from').add(new Option(name(i),i));
    });
    $('anyContainer').checked=false;
    $('undo').hidden=ref==='';
    $('undo').textContent=ref===''?'':'Undo exclusion of '+name(Number(ref));
    narrow();
  }
  function narrow(){
    const source=$('from').value;
    const n=rows.filter(r=>r.inOtherContainer&&(source===''||r.sources.has(Number(source)))).length;
    $('otherText').textContent='Also hide '+n+' '+(n===1?'row':'rows')+' already in another container';
    $('otherLabel').hidden=!n;
    $('anyContainer').disabled=!n;
    $('fromLabel').hidden=$('from').options.length<=2;
    $('focus').hidden=!n&&($('ref').value===''||$('fromLabel').hidden);
    checks.clear();filter();
  }
  function filter(){
    const term=$('q').value.trim().toLowerCase();
    const matches=h=>[h.title,h.group,h.pinLabel].some(t=>t.toLowerCase().includes(term));
    const source=$('from').value;
    let outside=0;
    view=rows.filter(r=>{
      if(r.inOtherContainer&&$('anyContainer').checked)return false;
      const hits=source===''?r.hits:r.hits.filter(h=>h.file===Number(source));
      if(!hits.length){
        if(r.url.toLowerCase().includes(term)||r.hits.some(matches))outside++;
        return false;
      }
      r.match=hits.find(matches);
      if(!r.match&&!r.url.toLowerCase().includes(term))return false;
      r.match ||= hits[0];return true;
    });
    const scores=copies.map(()=>0),solo=copies.map(()=>0);
    for(const r of view)for(const i of r.sources){
      scores[i]++;
      if(r.sources.size===1)solo[i]++;
    }
    const top=Math.max(...scores);
    const intro=view.length+' distinct '+(view.length===1?'match':'matches');
    $('coverage').textContent=view.length
      ? intro+(source!==''?' in '+name(Number(source)):(top<view.length?' · No single file has all of them.':''))
      : (!rows.length&&!$('ref').value?'No readable web links in this section. Try another section in “Look in”.':'No matching addresses in this view. Clear the search and the exclusion to check all readable copies.');
    if(outside)$('coverage').textContent+=' · '+outside+' more '+(outside===1?'match is':'matches are')+' in other copies only. Choose “All other copies” to review.';
    $('scores').replaceChildren();
    scores.forEach((value,i)=>{
      if(!value||source!==''||copies.length===1)return;
      const panel=make('div',''),bar=make('progress','');
      bar.max=view.length;bar.value=value;bar.setAttribute('aria-label',name(i)+' matches');
      panel.append(make('b',name(i)),bar,make('small',value+' of '+view.length+' · '+solo[i]+' only here'));
      $('scores').append(panel);
    });
    limit=50;draw();
  }
  function count(){
    const listed=view.slice(0,limit);
    const remaining=listed.filter(r=>!checks.has(r)).length;
    const hidden=checks.size-(listed.length-remaining);
    $('batch').disabled=!remaining;
    $('batch').textContent=remaining?'Check '+remaining+' listed '+(remaining===1?'link':'links'):'No unchecked links listed';
    $('uncheck').disabled=!checks.size;
    $('count').textContent=checks.size+' checked'+(hidden?' · '+hidden+' outside the list':'');
    $('save').textContent=hidden?'Review before saving':'Save checked bookmarks';
    $('save').disabled=!checks.size;
  }
  $('batch').onclick=()=>{
    for(const r of view.slice(0,limit))if(!checks.has(r))checks.set(r,r.match);
    draw();
  };
  $('uncheck').onclick=()=>{checks.clear();draw()};
  function draw(){
    $('list').replaceChildren();
    for(const r of view.slice(0,limit)){
      const h=checks.get(r)||r.match;
      const a=make('article',''),d=make('details',''),label=make('label',pageTitle(h));
      const box=make('input','');box.type='checkbox';box.checked=checks.has(r);
      box.onchange=()=>{if(box.checked)checks.set(r,r.match);else checks.delete(r);label.lastChild.textContent=pageTitle(r.match);count()};
      label.prepend(box);
      d.append(make('summary',(r.inOtherContainer?'Already in a different container · ':'')+'Container '+r.ctx+' · '+[...r.sources].map(name).join(', ')));
      r.hits.forEach(h=>d.append(make('p',name(h.file)+' · '+h.where+' · '+pageTitle(h)+
        (h.sameAddressOpen?' · Also open in another container in this file':''))));
      a.append(label,make('code',r.url),d);$('list').append(a);
    }
    $('more').hidden=view.length<=limit;count();
  }
  $('pick').onclick=()=>$('files').click();
  $('files').onchange=async e=>{
    const files=Array.from(e.target.files);reset();
    if(!files.length||files.length>12){$('notice').textContent='Choose 1–12 copies.';return}
    const token=revision,notes=[];let n=0;
    for(const file of files){
      try{
        if(file.size>Trace.limit)throw Error('Over 32 MiB');
        const b=await file.arrayBuffer(); if(token!==revision)return;
        const f=SessionScan.parse(b,file.name);
        if(n+f.rows.length>50000)throw Error('Combined limit of 50,000 records');
        n+=f.rows.length;copies.push(f);
      }catch(error){if(token!==revision)return;notes.push('Skipped '+file.name+' · unreadable, unsupported or over limit.')}
    }
    show(notes);
  };
  $('single').onclick=()=>{
    reset();
    const snapshot=(start,count)=>({windows:[{tabs:Array.from({length:count},(_,i)=>{
      const id=i+start;
      const title=({17:'Rail timetable',23:'Rail tickets',83:'Rail map',488:'Rail news'})[id]||'Reading list · '+id;
      return {index:1,entries:[{title,url:'https://library.example.org/'+id}]};
    })}]});
    const input={...snapshot(481,25),lastSessionState:snapshot(1,500)};
    copies=[SessionScan.parse(new TextEncoder().encode(JSON.stringify(input)),'Fictional backup')];
    show(['Synthetic Firefox example · Four pages matched “rail” earlier. Only the news page is still open.']);
    $('priorShow').click();$('q').value='rail';filter();
  };
  $('demo').onclick=()=>{
    reset();
    const labels=['Train timetable','Museum map','Cafe menu','Observatory tickets','Observatory bus','Hotel confirmation','Old itinerary','Observatory hours'];
    copies=[[0,1,2],[0,1,2,3,4,5,6],[0,1,2,4,5,7]].map((ids,i)=>{
      const tabs=ids.map(j=>({entries:[{url:'https://trip.example.org/'+j,title:labels[j]}],index:1}));
      return SessionScan.parse(new TextEncoder().encode(JSON.stringify({tabs,spaces:[]})),['Reopened','Monday','Tuesday'][i]);
    });
    show(['Fictional trip · Find the three observatory pages. Monday has the tickets and Tuesday has the opening hours.']);
    $('q').value='observatory';filter();
  };
  $('large').onclick=()=>{
    reset();
    const series=['Field notes','Reference','Travel plans','Reading list','Workshops'];
    const file=(start,size,title)=>{
      const tabs=Array.from({length:size},(_,j)=>{
        const n=j+start, heading=series[n%series.length];
        return {index:1,entries:[{title:heading+' · '+n,url:'https://library.example.org/item/'+n}]};
      });
      return SessionScan.parse(new TextEncoder().encode(JSON.stringify({windows:[{tabs}]})),title);
    };
    copies=[file(102,207,'After restart'),file(1,305,'Before restart')];
    show(['Synthetic example · 204 links overlap. The new copy also has 3 new links. Hiding that copy leaves 101 older links to review.']);
    $('ref').value='0';compare();
  };
  $('clear').onclick=reset;$('q').oninput=filter;$('ref').onchange=compare;$('scope').onchange=changeScope;
  $('priorShow').onclick=()=>{
    $('q').value='';$('scope').value='priorOnly';changeScope();$('scope').focus();
  };
  $('from').onchange=()=>{$('anyContainer').checked=false;narrow()};
  $('anyContainer').onchange=narrow;
  $('undo').onclick=()=>{$('ref').value='';compare();$('ref').focus()};
  $('more').onclick=()=>{limit+=50;draw()};
  function save(selected){
    if(!selected.length||!confirm('Save '+selected.length+' checked '+(selected.length===1?'address':'addresses')+' to an unencrypted bookmarks file?'))return;
    const b=new Blob([Trace.bookmarks(selected.map(([r,h])=>({url:r.url,ctx:r.ctx,hits:[h]})))],{type:'text/html;charset=utf-8'});
    const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='checked-tabs.html';a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),5000);
    closeReview();
  }
  function reviewPage(){
    const {extra,listed,chosen,offset}=review;
    const end=Math.min(offset+50,extra.length);
    $('reviewSummary').textContent=listed.length+' checked in the current list. Review '+(offset+1)+'–'+end+' of '+extra.length+' outside it. Uncheck any to omit from this export.';
    $('listedOnly').textContent='Save listed only ('+listed.length+')';
    $('listedOnly').disabled=!listed.length;
    function update(){
      const n=listed.length+chosen.size;
      $('reviewSave').textContent=end<extra.length?'Next links':'Confirm '+n+' '+(n===1?'link':'links');
      $('reviewSave').disabled=end===extra.length&&!n;
    }
    const panel=$('hiddenLinks');panel.replaceChildren();
    for(const [r,h] of extra.slice(offset,end)){
      const label=make('label',pageTitle(h)+' · Container '+r.ctx);
      const box=make('input','');box.type='checkbox';box.checked=chosen.has(r);
      box.onchange=()=>{if(box.checked)chosen.add(r);else chosen.delete(r);update()};
      label.prepend(box);label.append(make('code',r.url));panel.append(label);
    }
    panel.scrollTop=0;update();
  }
  $('cancelReview').onclick=closeReview;
  $('review').oncancel=e=>{e.preventDefault();closeReview()};
  $('listedOnly').onclick=()=>{if(review)save(review.listed)};
  $('reviewSave').onclick=()=>{
    if(!review)return;
    if(review.offset+50<review.extra.length){
      review.offset+=50;reviewPage();$('hiddenLinks').querySelector('input').focus();return;
    }
    save(review.all.filter(([r])=>review.visible.has(r)||review.chosen.has(r)));
  };
  $('save').onclick=()=>{
    const visible=new Set(view.slice(0,limit)),all=[...checks];
    const extra=all.filter(([r])=>!visible.has(r));
    if(!extra.length){save(all);return}
    review={all,extra,visible,listed:all.filter(([r])=>visible.has(r)),chosen:new Set(extra.map(([r])=>r)),offset:0};
    reviewPage();$('review').showModal();
  };
})();
