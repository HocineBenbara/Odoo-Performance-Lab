import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

// Use the three selected Playwright recordings without added overlays.
const clips=[
  ['odoo-qa-endurance.mp4','Présentation · 2 min','Overview · 2 min'],
  ['TC001.webm','TC001 · Connexion et déconnexion','TC001 · Login and logout'],
  ['TC002.webm','TC002 · Recherche de contacts','TC002 · Contact search'],
  ['TC015.webm','TC015 · Création de devis','TC015 · Create a quotation'],
  ['k6.webm','k6 · Charge en lecture','k6 · Read workload'],
  ['grafana.webm','Grafana · Latences et débit','Grafana · Latency and throughput']
];
const html=fs.readFileSync('Test_Results/portfolio.html','utf8');
const gallery=`
<script>
const clips=${JSON.stringify(clips)};
const sources=clips.map(([file])=>{
  const raw=document.getElementById(file);
  if(!raw)return 'video/'+file;
  const bytes=Uint8Array.from(atob(raw.textContent),c=>c.charCodeAt(0));
  return URL.createObjectURL(new Blob([bytes],{type:'video/'+file.split('.').pop()}));
});
function showClips(){
  const block=document.createElement('section');
  block.innerHTML='<h2>04 &nbsp; '+(en?'Video demonstrations':'Démonstrations vidéo')+'</h2><p>'+(en?'All business data shown here is fictional and used for testing.':'Les données métier présentées sont fictives et servent aux tests.')+'</p>';
  const grid=document.createElement('div');
  grid.className='grid';
  grid.style.gridTemplateColumns='repeat(auto-fit,minmax(min(100%,450px),1fr))';
  clips.forEach((clip,i)=>{
    const card=document.createElement('div');
    const title=document.createElement('h3');
    title.textContent=clip[en?2:1];
    const video=document.createElement('video');
    video.controls=true;video.playsInline=true;video.preload='metadata';video.src=sources[i];
    video.setAttribute('aria-label',title.textContent);
    card.append(title,video);grid.append(card);
  });
  block.append(grid);document.querySelector('main').append(block);
}
document.querySelector('button').addEventListener('click',showClips);
showClips();
</script>`;
const browser=await chromium.launch();
try{
  for(const bundled of [false,true]){
    const file=bundled?'Test_Results/portfolio-videos.html':'docs/index.html';
    const media=bundled?clips.map(([name])=>'<script type="application/octet-stream" id="'+name+'">'+fs.readFileSync('docs/video/'+name,'base64')+'</script>').join(''):'';
    fs.writeFileSync(file,html.replace('</html>',()=>media+gallery+'</html>'));
    const page=await browser.newPage();
    await page.route(/^https?:/,r=>r.abort());
    await page.goto(pathToFileURL(file).href);
    for(const width of [1440,375]){
      await page.setViewportSize({width,height:850});
      await page.waitForFunction(()=>document.querySelectorAll('video').length===6&&Array.from(document.querySelectorAll('video')).every(v=>v.readyState>=1&&!v.error));
      assert.equal(await page.locator('a').count(),0);
      assert.equal(await page.locator('table').first().locator('tbody tr').count(),15);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.locator('button').click();
    }
    console.log(file,fs.statSync(file).size,'bytes · 6 videos verified');
    await page.close();
  }
}finally{await browser.close()}
