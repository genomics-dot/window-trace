'use strict';
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8').replace(/\r\n/g,'\n');
const hash=s=>"'sha256-"+createHash('sha256').update(s).digest('base64')+"'";
const scripts=[];
let page=read('index.html').replace(/<script src="([a-z]+\.js)"><\/script>/g,(_,name)=>{
  const text=read(name);
  if(/<\/script/i.test(text))throw Error('Invalid inline script');
  scripts.push(hash(text));
  return '<script>'+text+'</script>';
});
if(scripts.length!==3)throw Error('Unexpected script count');
// Keep the MIT notice with the standalone file when shared outside the repo.
page=page.replace('<!doctype html>','<!doctype html>\n<!--\n'+read('LICENSE').trim()+'\n-->');
const style=page.match(/<style>([\s\S]+?)<\/style>/)[1];
page=page.replace("script-src 'self' file:; style-src 'unsafe-inline'",'script-src '+scripts.join(' ')+'; style-src '+hash(style));
if(/\s(?:src|href)=["']|unsafe-inline|script-src 'self'/.test(page))throw Error('External reference or unpinned script');
if(process.argv.includes('--check')){
  if(page!==read('Window-Trace.html'))throw Error('Rebuild Window-Trace.html');
}else fs.writeFileSync(path.join(__dirname,'Window-Trace.html'),page);
console.log('Window-Trace.html',Buffer.byteLength(page),'bytes',hash(page));
