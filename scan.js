'use strict';
const SessionScan = (() => {
  const core = typeof module === 'undefined' ? Trace : require('./codec.js');
  const {label} = core;
  const scopes = ['open','saved','closed','previous','priorOnly'];
  function parse(bytes, filename) {
    const root = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(core.decode(bytes)));
    const isPrivate = x => x?.private || x?.isPrivate || x?.privateBrowsingId || x?.originAttributes?.privateBrowsingId;
    if (!root || isPrivate(root)) throw Error('Empty or private session');
    const sidebar = Array.isArray(root.tabs) && Array.isArray(root.spaces);
    if (sidebar && root.windows != null) throw Error('Ambiguous session structure');
    if (!sidebar && !Array.isArray(root.windows)) throw Error('Unrecognized session structure');
    const rows=[], skipped={invalid:0,excluded:0,privateRecords:0};
    function list(x){
      if(x==null)return [];
      if(Array.isArray(x))return x;
      skipped.invalid++;return [];
    }
    function allowed(o){
      if(!o || typeof o!=='object'){skipped.invalid++;return false}
      if(isPrivate(o)){skipped.privateRecords++;return false}
      return true;
    }
    function extract(tab,scope,where,group='',hiddenGroups=null){
      if(!allowed(tab))return;
      if(hiddenGroups?.has(tab.groupId)){skipped.privateRecords++;return}
      const ctx=tab.userContextId??0;
      if(!Number.isSafeInteger(ctx)||ctx<0){skipped.invalid++;return}
      function emit(entry,home=false){
        if(!allowed(entry))return;
        const url=entry.url;
        try {
          if(typeof url!=='string'||url.length>8192||!/^https?:\/\//i.test(url)||
            /[\x00-\x20\x7f\\\u202a-\u202e\u2066-\u2069]/.test(url))throw 0;
          const u=new URL(url);
          if(!u.hostname||u.username||u.password)throw 0;
        }catch{skipped.excluded++;return}
        if(rows.length>=30000)throw Error('More than 30,000 records');
        const pinLabel=tab.pinned===true?label(tab.zenStaticLabel).trim():'';
        rows.push({key:ctx+'|'+url,url,ctx,home,scope,group,title:label(entry.title),pinLabel,
          closed:scope==='closed'||scope==='saved',where:where+(home?' · pin destination':'')});
      }
      const entries=tab.entries,idx=tab.index??(entries?.length===1?1:null);
      if(Array.isArray(entries)&&isPrivate(entries[idx-1])){skipped.privateRecords++;return}
      if(!Array.isArray(entries)||!Number.isInteger(idx)||idx<1||idx>entries.length)skipped.invalid++;
      else emit(entries[idx-1]);
      const pin=tab._zenPinnedInitialState;
      if(tab.pinned&&pin?.entry&&allowed(pin))emit(pin.entry,true);
    }
    function collectGroup(group,scope,where,hiddenGroups=null){
      if(!allowed(group))return;
      if(hiddenGroups?.has(group.id)){skipped.privateRecords++;return}
      if(!Array.isArray(group.tabs)){skipped.invalid++;return}
      group.tabs.forEach((c,j)=>{
        if(allowed(c))extract(c.state,scope,where+' · tab '+(j+1),label(group.name),hiddenGroups);
      });
    }
    function windows(all,past,previous=false){
      list(all).forEach((w,i)=>{
        if(!allowed(w))return;
        if(!Array.isArray(w.tabs)){skipped.invalid++;return}
        const at=(previous?'embedded previous window ':past?'closed window ':'window ')+(i+1);
        const defs=list(w.groups).filter(g=>g?.id!=null);
        const hidden=new Set(defs.filter(isPrivate).map(g=>g.id));
        const groups=new Map(defs.filter(g=>!hidden.has(g.id)).map(g=>[g.id,label(g.name)]));
        w.tabs.forEach((t,j)=>extract(t,previous?'previous':past?'closed':'open',at+' · tab '+(j+1),groups.get(t?.groupId)||'',hidden));
        if(previous)return;
        list(w._closedTabs).forEach((c,j)=>{
          if(allowed(c))extract(c.state,'closed',at+' · closed tab '+(j+1),'',hidden);
        });
        list(w.closedGroups).forEach((g,j)=>collectGroup(g,'closed',at+' · closed group '+(j+1),hidden));
      });
    }
    windows(sidebar?[root]:root.windows,false);
    if(!sidebar){
      windows(root._closedWindows,true);
      list(root.savedGroups).forEach((g,j)=>collectGroup(g,'saved','saved group '+(j+1)));
      const prior=root.lastSessionState;
      if(prior!=null&&allowed(prior)){
        if(Array.isArray(prior.windows)&&prior.spaces==null&&prior.tabs==null)windows(prior.windows,false,true);
        else skipped.invalid++;
      }
    }
    return {name:label(filename),type:sidebar?'Zen sidebar shape':'Firefox window shape',rows,skipped};
  }
  function index(files,ref=null,scope='open') {
    if(!scopes.includes(scope))throw Error('Unknown section');
    if (!files.length || files.length>12 || files.reduce((n,f)=>n+f.rows.length,0)>50000)
      throw Error('Use 1–12 copies with at most 50,000 combined records.');
    const links = new Map();
    const sets = files.map((f,file) => {
      const found = new Set();
      const present=scope==='priorOnly'?new Set(f.rows.filter(r=>r.scope==='open').map(r=>r.key)):null;
      const openURLs=present?new Set(f.rows.filter(r=>r.scope==='open').map(r=>r.url)):null;
      f.rows.forEach(r=>{
        if (present ? r.scope!=='previous'||present.has(r.key) : r.scope!==scope) return;
        found.add(r.key);
        if (!links.has(r.key)) links.set(r.key,{key:r.key,url:r.url,ctx:r.ctx,hits:[],sources:new Set()});
        const row = links.get(r.key);
        const sameAddressOpen=!!openURLs?.has(r.url);
        row.hits.push({...r,file,sameAddressOpen});
        if(files.length===1 && sameAddressOpen)row.inOtherContainer=true;
        row.sources.add(file);
      });
      return found;
    });
    if (ref!==null && (!Number.isInteger(ref)||!sets[ref]?.size)) throw Error('Reference has no readable addresses.');
    const rows = [...links.values()].filter(r=>!sets[ref]?.has(r.key));
    if(ref!==null){
      const present=new Set([...sets[ref]].map(k=>links.get(k).url));
      for(const row of rows)row.inOtherContainer=present.has(row.url);
    }
    const counts = sets.map((s,i)=>({distinct:s.size,only:[...s].filter(k=>links.get(k).sources.size===1).length}));
    return {rows,counts};
  }
  return {parse,index,scopes};
})();
if (typeof module!=='undefined') module.exports=SessionScan;
