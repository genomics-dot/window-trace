'use strict';
const S=require('./scan.js');
const T=require('./codec.js');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
function packed(root) {
  const b=Buffer.from(JSON.stringify(root));
  const out=execFileSync('lz4',['-l','-c'],{input:b});
  assert.equal(out.readUInt32LE(4),out.length-8);
  const h=Buffer.alloc(12);
  h.write('mozLz40'); h.writeUInt32LE(b.length,8);
  const encoded=Buffer.concat([h,out.subarray(8)]);
  const decoded=Buffer.from(T.decode(encoded));
  assert.ok(decoded.equals(b),'LZ4 mismatch at byte '+decoded.findIndex((x,i)=>b[i]!==x));
  return encoded;
}
const range=(a,b)=>Array.from({length:b-a+1},(_,i)=>a+i);
const entry=i=>({url:'https://library.example.org/topic/'+i,title:'Article '+i});
const tab=i=>({entries:[entry(-1),entry(i),entry(-2)],index:2,zenWorkspace:'w1',userContextId:0});
const zen=tabs=>({spaces:[{uuid:'w1',name:'Study'}],tabs});
const read=tabs=>S.parse(packed(zen(tabs)),'copy');
const ids=rows=>rows.map(r=>Number(r.url.split('/').pop())).sort((a,b)=>a-b);
if(process.argv[2]==='--fixture'){
  process.stdout.write(packed(zen(range(1,520).map(tab))).toString('base64'));
  process.exit();
}
function trial(name,copies,wanted,reference,expected) {
  const files=copies.map(x=>read(x.map(tab)));
  const result=S.index(files,reference);
  const got=ids(result.rows);
  const hits=got.filter(x=>wanted.includes(x)).length;
  const best=Math.max(...copies.map(c=>wanted.filter(n=>c.includes(n)).length));
  const actual=[best,hits,got.length-hits,wanted.length-hits];
  console.log(name, {bestSingle:best,found:hits,extra:actual[2],absent:actual[3],rows:got.length,exclusive:result.counts.map(c=>c.only)});
  assert.deepEqual(actual,expected);
}
trial('stale and recent', [range(1,520),range(481,530),range(501,530),[501]], [...range(1,500),...range(521,535)], null,[500,510,20,5]);
trial('480 reopened', [range(1,480),range(1,500),[...range(1,490),...range(501,510)],range(1,510)], [...range(481,506),...range(511,514)],0,[26,26,4,4]);
trial('old clutter', [range(1,60),range(1,500),range(1,1000)], range(1,60),null,[60,60,940,0]);
trial('missing everywhere', [[1,2],[1,2]], [3,4,5],0,[0,0,0,3]);
trial('wrong reference', [range(1,10),[1,2]],range(3,10),0,[8,0,0,8]);
const pin={...tab(6),pinned:true,_zenPinnedInitialState:{entry:entry(3)}};
const input=[pin,{...pin,userContextId:2},tab(3),{...tab(8),index:0},{...pin,isPrivate:true},{...tab(9),entries:[{url:'file:///test'}],index:1}];
const z=read(input);
assert.deepEqual(ids(S.index([z]).rows),[3,3,6,6]);
assert.equal(z.rows.filter(r=>r.home).length,2);
assert.equal(z.rows.find(r=>r.home).where,'window 1 · tab 1 · pin destination');
assert.deepEqual(z.skipped,{invalid:1,privateRecords:1,excluded:1});
const f=S.parse(packed({windows:[{tabs:[tab(1)],_closedTabs:[{state:tab(99)}]},{tabs:[tab(8)],isPrivate:true}]}),'open');
assert.deepEqual(ids(S.index([f]).rows),[1]);
assert.deepEqual(ids(S.index([f,read([tab(1),tab(2)])],0).rows),[2]);
assert.deepEqual(ids(S.index([f],null,'closed').rows),[99]);
assert.throws(()=>S.index([f],null,'other'),/Unknown/);
const wrapper=i=>({state:tab(i),sourceWindowId:'w1'});
const saved={name:'Atlas',saved:true,tabs:[wrapper(2),wrapper(3)]};
const mixed=S.parse(packed({windows:[{tabs:[tab(1)],_closedTabs:[wrapper(4)],
    closedGroups:[{name:'Science',tabs:[wrapper(5)]}]}],
    savedGroups:[saved],_closedWindows:[{tabs:[tab(6)]}]}),'mixed');
assert.deepEqual(ids(S.index([mixed]).rows),[1]);
assert.deepEqual(ids(S.index([mixed],null,'saved').rows),[2,3]);
assert.deepEqual(ids(S.index([mixed],null,'closed').rows),[4,5,6]);
assert.equal(S.index([mixed],null,'saved').rows[0].hits[0].group,'Atlas');
assert.deepEqual(ids(S.index([mixed,f],0,'closed').rows),[99]);
const masked=S.parse(packed({windows:[{tabs:[],_closedTabs:[{...wrapper(6),isPrivate:true}]}],
    _closedWindows:[{tabs:[tab(8)],private:true}],
    savedGroups:[{...saved,private:true},{tabs:[{state:{...tab(4),privateBrowsingId:1}}]}]}),'private flags');
assert.equal(masked.rows.length,0);
assert.equal(masked.skipped.privateRecords,4);
const sensitive=S.parse(packed({windows:[{
  groups:[{id:'g',private:true},{id:'g',name:'overlapping id'}],
  tabs:[{...pin,groupId:'g'},{...pin,entries:[{...entry(8),originAttributes:{privateBrowsingId:1}}],index:1},tab(11)],
  _closedTabs:[{state:{...tab(9),groupId:'g'}}],closedGroups:[{id:'g',tabs:[wrapper(7)]}]
}]}),'group flags');
assert.deepEqual(ids(sensitive.rows),[11]);
assert.equal(sensitive.skipped.privateRecords,4);
// A single Firefox backup may include a deferred last session.
const deferred=(now,prior)=>({windows:[{tabs:now}],lastSessionState:prior});
const prior={windows:[{tabs:range(1,500).map(tab),_closedTabs:[wrapper(888)]}],
  _closedWindows:[{tabs:[tab(889)]}],savedGroups:[saved],lastSessionState:{windows:[{tabs:[tab(890)]}]}};
const paired=S.parse(packed(deferred(range(481,505).map(tab),prior)),'same file');
const section=(files,scope)=>ids(S.index(files,null,scope).rows);
assert.deepEqual(section([paired],'open'),range(481,505));
assert.deepEqual(section([paired],'previous'),range(1,500));
assert.deepEqual(section([paired],'priorOnly'),range(1,480));
for(const scope of ['closed','saved'])assert.deepEqual(section([paired],scope),[]);
const second=S.parse(packed(deferred([tab(3),{...tab(2),userContextId:2}],{
  windows:[{tabs:[tab(3),tab(2),tab(2),{...tab(9),private:true},{...tab(4),groupId:'private'}],
    groups:[{id:'private',isPrivate:true}]},{tabs:[tab(5)],private:true}]})),'second');
assert.equal(second.skipped.privateRecords,3);
assert.deepEqual(section([second],'priorOnly'),[2]);
assert.equal(S.index([second],null,'priorOnly').rows[0].inOtherContainer,true);
const combinedPair=S.index([paired,second],null,'priorOnly').rows.find(r=>r.url===entry(2).url);
assert.deepEqual(combinedPair.hits.map(h=>h.sameAddressOpen),[false,true,true]);
assert.ok(!combinedPair.inOtherContainer,'A second file must not hide a genuinely absent address');
assert.deepEqual(section([paired,second],'priorOnly'),range(1,480));
assert.deepEqual(ids(S.index([paired,second],1,'priorOnly').rows),[1,...range(3,480)]);
for(const broken of [true,{},[],{windows:'bad'},{...prior,tabs:[],spaces:[]},{...prior,privateBrowsingId:1}]){
  const file=S.parse(packed(deferred([tab(1)],broken)),'unsupported previous');
  assert.deepEqual(section([file],'open'),[1]);
  assert.deepEqual(section([file],'previous'),[]);
  assert.equal(file.skipped.privateRecords+file.skipped.invalid,1);
}
console.log('Embedded session: 25 current, 500 previous, 480 only in previous. Private, malformed, duplicate, cross-file and container checks passed.');
assert.throws(()=>S.index([read([])],0),/Reference/);
assert.throws(()=>S.index([z],15),/Reference/);
assert.throws(()=>S.index(Array(13).fill(z)),/1–12/);
assert.throws(()=>S.parse(packed({tabs:[],spaces:[],windows:[]}),'test'),/Ambiguous/);
assert.throws(()=>S.parse(packed({...zen([pin]),private:true}),'test'),/private/);
assert.throws(()=>S.parse(packed(zen([pin])).subarray(0,17),'broken'));
assert.throws(()=>S.parse(packed({tabs:[],'history':[]}),''),/Unrecognized/);
assert.throws(()=>S.parse(Buffer.from([0xff]),'bad'));
// Compare to simple URL subtraction. The overlaps and contexts are synthetic.
function compareAfterRestart(reassigned) {
  const old=range(1,305).map(tab), now=range(102,308).map(tab);
  for(let j=0;j<reassigned;j++)now[j].userContextId=2;
  const currentURLs=new Set(now.map(t=>t.entries[t.index-1].url));
  const byURL=old.filter(t=>!currentURLs.has(t.entries[t.index-1].url));
  const byPair=S.index([read(now),read(old)],0).rows;
  assert.deepEqual(ids(byPair),range(1,101+reassigned));
  assert.equal(byPair.filter(r=>r.inOtherContainer).length,reassigned);
  assert.deepEqual(ids(byPair.filter(r=>!r.inOtherContainer)),range(1,101));
  assert.equal(byURL.length,101);
  console.log({reassigned,byURL:byURL.length,byPair:byPair.length});
}
compareAfterRestart(0);
compareAfterRestart(4);
console.log('PASS · synthetic cases, no profile input');
