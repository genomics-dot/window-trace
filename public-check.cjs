'use strict';
// Accept only documented test fixtures. Compressed ones use the lz4 command as an independent check.
const {createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const scan=require('./scan.js');
const codec=require('./codec.js');
const bytes=readFileSync(0);
const id=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
const expected={
  '8a033bb3a24633643080cd727f1d56cb75ba66ec':{invalid:1,excluded:1,closed:[]},
  'c9c655c06aad523b50dea8a6145f4ea5c7e6c8be':{invalid:0,excluded:4,closed:['https://www.mozilla.org/en-US/privacy/firefox/']},
  '46b4ec05433d77cb37c397eb51f54db3f40e20c8':{open:6,excluded:3,pins:1},
  '319ab3c907ff014c06121d9252fd6e0546063e0a':{open:1},
  '7096c751bbb3b588cb82df0e181457a113369d67':{open:2},
  'ec49ead093e5910ac9a05f0515c5415e0199841e':{open:1},
  'e5445f84aec0ce4964987f08d4fe46ca974c4db3':{open:2}
}[id];
assert.ok(expected,'Expected exact bytes from a documented public test fixture');
const file=scan.parse(bytes,'public test');
assert.deepEqual(file.skipped,{invalid:expected.invalid||0,excluded:expected.excluded||0,privateRecords:0});
let raw=bytes;
if(bytes[0]===109){
  const h=Buffer.alloc(8);
  h.writeUInt32LE(0x184c2102);h.writeUInt32LE(bytes.length-12,4);
  raw=require('node:child_process').execFileSync('lz4',['-d','-c'],{input:Buffer.concat([h,bytes.subarray(12)])});
  assert.ok(Buffer.from(codec.decode(bytes)).equals(raw));
}
const data=JSON.parse(raw);
const tabs=data.tabs||data.windows.flatMap(w=>w.tabs);
const web=tabs.map(t=>t.entries[(t.index??1)-1]?.url).filter(u=>/^https?:\/\//.test(u));
assert.equal(web.length,expected.open||0);
for(const key of scan.scopes){
  const want=key==='closed'?expected.closed||[]:key==='open'?web:[];
  assert.deepEqual(scan.index([file],null,key).rows.map(r=>r.url),want);
}
const names=file.rows.filter(r=>r.pinLabel).map(r=>r.pinLabel);
assert.equal(names.length,expected.pins||0);
if(expected.pins){
  assert.deepEqual(names,tabs.filter(t=>t.pinned&&t.zenStaticLabel).map(t=>t.zenStaticLabel));
  assert.ok(!codec.bookmarks(scan.index([file]).rows).includes(names[0]));
}
console.log('PASS public fixture',id,bytes.length,'bytes');
