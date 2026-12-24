import {chromium} from 'playwright';
import {pathToFileURL,fileURLToPath} from 'node:url';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {parseEnv} from 'node:util';

const browser=await chromium.launch();
try{
  for(const name of ['index','portfolio']){
    const page=await browser.newPage();
    const errors=[];
    page.on('pageerror',()=>errors.push('JS'));
    const file='Test_Results/'+name+'.html';
    const source=fs.readFileSync(file,'utf8');
    for(const path of ['.env','.env.qa']){
      if(!fs.existsSync(path))continue;
      for(const [key,value] of Object.entries(parseEnv(fs.readFileSync(path,'utf8')))){
        if(/PASSWORD|TOKEN|LOGIN|COMPANY/.test(key)&&value.length>=5)assert(!source.includes(value),'Private data');
      }
    }
    await page.goto(pathToFileURL(file).href);
    for(const width of [1440,375]){
      await page.setViewportSize({width,height:800});
      for(const lang of ['fr','en']){
        assert.equal(await page.locator('html').getAttribute('lang'),lang);
        assert.equal(await page.locator('table').nth(0).locator('tbody tr').count(),15);
        assert.equal(await page.locator('table').nth(1).locator('tbody tr').count(),5);
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        await page.locator('button').click();
      }
    }
    const links=await page.locator('a,video').evaluateAll(nodes=>nodes.map(n=>n.href||n.src));
    if(name==='portfolio')assert.equal(links.length,0);
    for(const link of links.filter(l=>l.startsWith('file:'))){
      assert(fs.existsSync(fileURLToPath(link)));
      if(link.endsWith('.webm')){
        const video=await browser.newPage();
        await video.goto(link);
        await video.waitForFunction(()=>document.querySelector('video')?.readyState>=2,null,{timeout:10000});
        await video.close();
      }
    }
    assert.equal(errors.length,0);
    console.log(name,links.length,await page.locator('strong').allTextContents());
  }
} finally {await browser.close()}
