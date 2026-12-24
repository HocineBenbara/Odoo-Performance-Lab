import fs from 'node:fs';
import {parseEnv} from 'node:util';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
import {setTimeout as sleep} from 'node:timers/promises';

const root='Test_Results/videos';
const read=file=>parseEnv(fs.readFileSync(file,'utf8'));
const base='http://127.0.0.1:3000';
const viewport={width:1440,height:900};
async function record(browser,dir,name,action,storageState){
  const context=await browser.newContext({viewport,storageState,recordVideo:{dir,size:viewport}});
  const page=await context.newPage();
  try {await action(page)} finally {await context.close()}
  fs.renameSync(await page.video().path(),dir+'/'+name+'.webm');
}
async function load(browser,dir){
  const qa=read('.env.qa');
  const start=Date.now();
  const env={...process.env,...qa,QA_PROFILE:'load',QA_CASE:'',QA_FIXTURES_JSON:'',
    QA_SUMMARY_PATH:dir+'/summary.json',ALLOW_WRITES:'0',ALLOW_EXPORTS:'0'};
  const child=spawn('k6',['run','--out','influxdb=http://127.0.0.1:8086/k6','tests/k6/erp.ts'],{env,stdio:'ignore'});
  let done=false;
  const exit=new Promise(resolve=>{
    child.on('error',()=>resolve(-1));
    child.on('close',resolve);
  }).finally(()=>done=true);
  let samples=0;
  await record(browser,dir,'k6',async page=>{
    await page.setContent(`<style>body{background:#0d2037;color:white;font:30px system-ui;padding:100px}b{color:#54e2cf}h1{font-size:70px}div{display:flex;gap:30px}section{background:#19344e;padding:35px;flex:1;border-radius:16px}strong{display:block;font-size:60px}progress{width:100%;accent-color:#54e2cf;margin:60px 0}</style>
    <b>ODOO 19 &nbsp; / &nbsp; QA PERFORMANCE LAB</b><h1>k6 · Load — Live demo</h1>
    TC002 – TC005 &nbsp; / &nbsp; Lecture seule · Read only
    <progress max="180"></progress><div></div><p>InfluxDB · HTTP p95 (ms) · VUs max · HTTP total</p>`);
    while(!done){
      await sleep(2000);
      const q=['percentile(value,95) FROM http_req_duration','max(value) FROM vus','sum(value) FROM http_reqs'].map(s=>'SELECT '+s+' WHERE time >= '+start+'ms').join(';');
      const data=await fetch('http://127.0.0.1:8086/query?db=k6&q='+encodeURIComponent(q)).then(r=>r.json());
      const values=data.results.map(r=>r.series?.[0]?.values[0][1]);
      if(values.every(Number.isFinite)) samples++;
      await page.evaluate(([seconds,values])=>{
        document.querySelector('progress').value=seconds;
        document.querySelector('div').innerHTML=[seconds,...values].map((v,i)=>'<section>'+['Time (s)','P95 (ms)','VU max','HTTP'][i]+'<strong>'+(Number.isFinite(v)?+v.toFixed(1):'—')+'</strong></section>').join('');
      },[Math.floor((Date.now()-start)/1000),values]);
    }
    const code=await exit;
    fs.writeFileSync(dir+'/window.json',JSON.stringify({start,end:Date.now(),code}));
    if(!samples||!fs.existsSync(dir+'/summary.json')) throw Error();
    await page.locator('p').innerText();
    await page.evaluate(code=>document.querySelector('p').textContent='k6 · Exit code '+code,code);
    await sleep(3500);
  }).finally(async()=>{if(!done)child.kill();await exit});
}
async function grafana(browser,dir){
  const {start,end}=JSON.parse(fs.readFileSync(dir+'/window.json'));
  const env=read('.env');
  const context=await browser.newContext();
  const auth=await context.request.post(base+'/login',{data:{user:env.GRAFANA_ADMIN_USER||'admin',password:env.GRAFANA_ADMIN_PASSWORD},maxRedirects:0});
  if(!auth.ok())throw Error();
  const state=await context.storageState();
  await context.close();
  await record(browser,dir,'grafana',async page=>{
    await page.goto(base+'/d/odoo-erp-k6/odoo?from='+start+'&to='+end+'&kiosk&refresh=off');
    await page.getByText(/HTTP latency p95/).first().waitFor();
    await page.locator('canvas').first().waitFor();
    await sleep(5500);
    for(let i=0;i<12;i++){await page.mouse.move(700,820);await page.mouse.wheel(0,100);await sleep(650)}
    await sleep(3000);
  },state);
}
let browser;
try{
  browser=await chromium.launch();
  let dir;
  if(process.argv[2]==='grafana'){
    const source=fs.readdirSync(root).sort().reverse().find(d=>fs.existsSync(root+'/'+d+'/k6.webm'));
    dir=root+'/'+source;
    if(fs.existsSync(dir+'/grafana.webm'))throw Error();
  }else{
    fs.mkdirSync(root,{recursive:true});
    dir=fs.mkdtempSync(root+'/'+Date.now()+'-');
    console.log('k6 Load · '+dir);
    await load(browser,dir);
  }
  console.log('Grafana');
  await grafana(browser,dir);
  console.log('OK');
}catch{console.error('Demo incomplete. Check local services, credentials and video files.');process.exitCode=1}
finally{await browser?.close()}
