'use strict';
const Trace=(()=>{
 const limit=32*1024*1024;
 function demand(ok,message='Damaged or incomplete compressed block'){if(!ok)throw Error(message)}
 function decode(buf){
  const src=new Uint8Array(buf);
  demand(src.length<=limit,'Over 32 MiB');
  if(src[0]!==109)return src;
  demand(src.length>12&&[109,111,122,76,122,52,48,0].every((v,i)=>src[i]===v),'Unexpected file header');
  const size=new DataView(src.buffer,src.byteOffset).getUint32(8,true);
  demand(size>0&&size<=limit,'Invalid or oversized output');
  const out=new Uint8Array(size);let i=12,j=0;
  // Keep the read cursor local to this loop, including extended lengths.
  while(i<src.length){
   const token=src[i++];
   let lit=token>>>4;
   if(lit===15){
    let part;
    do{ demand(i<src.length); part=src[i++]; lit+=part }while(part===255);
   }
   demand(i+lit<=src.length&&j+lit<=size);
   out.set(src.subarray(i,i+lit),j);i+=lit;j+=lit;
   if(i===src.length){demand(j===size);return out}
   demand(i+2<=src.length);
   const back=src[i++]|(src[i++]<<8);demand(back>0&&back<=j);
   let count=(token&15)+4;
   if(count===19){
    let part;
    do{ demand(i<src.length); part=src[i++]; count+=part }while(part===255);
   }
   demand(j+count<=size);
   for(let k=0;k<count;k++){out[j]=out[j-back];j++}
  }
  throw Error('Missing final literals');
 }
 const label=s=>typeof s==='string'?s.replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,' ').slice(0,160):'';
 function bookmarks(rows){
  const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const out=['<!DOCTYPE NETSCAPE-Bookmark-file-1>','<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">','<TITLE>Reviewed links</TITLE>','<H1>Reviewed links</H1>','<DL><p>'];
  for(const row of rows){
   const h=row.hits.find(t=>!t.closed)||row.hits[0];
   const title='[Container '+row.ctx+'] '+(h.group?h.group+' / ':'')+(h.title||row.url);
   out.push('<DT><A HREF="'+escape(row.url)+'">'+escape(title)+'</A>');
  }
  return out.concat('</DL><p>').join('\n');
 }
 return {decode,bookmarks,limit,label};
})();
if(typeof module!=='undefined')module.exports=Trace;
