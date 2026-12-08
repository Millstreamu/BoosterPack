import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
const root = resolve('dist');
const mime = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.boosterpack':'application/json','.svg':'image/svg+xml'};
const server = createServer(async (req,res)=>{
  try {
    const url = new URL(req.url,'http://localhost');
    let path = url.pathname.replace(/^\/BoosterPack\//,'');
    if (!path) path='index.html';
    const file=resolve(root,path);
    if(!file.startsWith(root+'/')) throw Error('Invalid path');
    const data=await readFile(file);
    res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'});
    res.end(data);
  } catch {res.writeHead(404);res.end('Not found');}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try {
  browser=await chromium.launch({headless:true});
  for(const suffix of ['','?project=dungeon-playtest/playtest-v2']){
    const page=await browser.newPage();
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error('PAGE ERROR',e.stack);});
    page.on('console',m=>{if(m.type()==='error')console.error('CONSOLE',m.text());});
    page.on('response',r=>{if(r.status()>=400)console.error('HTTP',r.status(),r.url());});
    await page.goto('http://127.0.0.1:'+server.address().port+'/BoosterPack/'+suffix);
    await page.locator('.topbar').waitFor({timeout:30000}).catch(async e=>{console.error('BODY',await page.locator('body').innerText());throw e;});
    if(suffix){const name=await page.locator('.project-name').inputValue();if(!name.includes('Dungeon Playtest 02'))throw Error('Wrong project: '+name);}
    if(errors.length)throw Error(errors.join('; '));
    console.log('Editor opened:',suffix||'default');
    await page.close();
  }
}finally{await browser?.close();server.close();}
