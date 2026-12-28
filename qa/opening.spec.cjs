const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const root = process.cwd();
const out = path.join(root, 'qa-output');
fs.mkdirSync(out, { recursive: true });
const mime = { '.html':'text/html; charset=utf-8', '.js':'text/javascript', '.css':'text/css', '.png':'image/png', '.jpg':'image/jpeg', '.mp4':'video/mp4', '.webm':'video/webm', '.mp3':'audio/mpeg', '.wav':'audio/wav', '.json':'application/json' };
const server = http.createServer((req,res) => {
  let pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
  if (pathname === '/') pathname = '/index.html';
  const file = path.resolve(root, '.' + pathname);
  if (!file.startsWith(root + path.sep) && file !== path.join(root,'index.html')) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err,data) => {
    if (err) { res.writeHead(404).end('Not found'); return; }
    res.writeHead(200, {'content-type':mime[path.extname(file)] || 'application/octet-stream'});
    res.end(data);
  });
});
(async()=>{
 let browser;
 try {
  await new Promise(resolve=>server.listen(4173,'127.0.0.1',resolve));
  browser = await chromium.launch({headless:true,args:['--no-sandbox']});
  const page = await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:4173/',{waitUntil:'load',timeout:30000});
  await page.waitForTimeout(1800);
  await page.screenshot({path:path.join(out,'opening-mobile.png'),fullPage:true});
  const introFrame=page.frames().find(f=>f.url().includes('bouquet-opening.html'));
  if(!introFrame) throw new Error('Opening scene iframe did not load');
  const canvasState=await introFrame.evaluate(()=>{
    const c=document.querySelector('canvas'),x=c.getContext('2d');
    const d=x.getImageData(Math.floor(c.width/2),Math.floor(c.height/2),1,1).data;
    return {width:c.width,height:c.height,center:[...d],hasCanvas:!!c};
  });
  if(!canvasState.hasCanvas || canvasState.width<100 || canvasState.height<100) throw new Error('Canvas was not initialized');
  await page.waitForTimeout(7200);
  await page.screenshot({path:path.join(out,'after-pin-transition.png'),fullPage:true});
  const pinFrame=page.frames().find(f=>f.url().includes('legacy.html'));
  if(!pinFrame) throw new Error('Original site iframe did not load');
  const pinVisible=await pinFrame.locator('#pin').evaluate(el=>!!el && !el.classList.contains('hidden')).catch(()=>false);
  if(!pinVisible) throw new Error('Original PIN screen did not become visible after intro');
  if(errors.length) throw new Error('Browser JavaScript errors: '+errors.join(' | '));
  const mobile=await browser.newPage({viewport:{width:360,height:800},deviceScaleFactor:1});
  await mobile.goto('http://127.0.0.1:4173/',{waitUntil:'load'});
  await mobile.waitForTimeout(1200);
  await mobile.screenshot({path:path.join(out,'opening-small-mobile.png'),fullPage:true});
  console.log(JSON.stringify({result:'PASS',canvasState,pinVisible,consoleErrors:errors}));
 } catch(e) {
  console.error(e);
  process.exitCode=1;
 } finally {
  if(browser) await browser.close();
  server.close();
 }
})();
