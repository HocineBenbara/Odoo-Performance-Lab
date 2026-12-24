import fs from 'node:fs';
import {execFileSync,spawnSync} from 'node:child_process';
import {setTimeout as wait} from 'node:timers/promises';
const workers=process.argv[2];
if(!['0','2'].includes(workers))throw Error('Expected worker count');
const docker=(...args)=>execFileSync('docker',args,{encoding:'utf8',stdio:['ignore','pipe','ignore']});
if(!process.argv[3])docker('restart','-t','60','odoo-erp');
await wait(10000);
if(!new RegExp('^workers *= *'+workers+'\\s*$').test(docker('exec','odoo-erp','grep','^workers','/etc/odoo/odoo.conf')))throw Error('Worker mismatch');
if(!(await fetch('http://localhost:8069/web/login')).ok)throw Error('Odoo unavailable');
const root='Test_Results/k6/';
const manifest=process.argv[3]||root+'comparison-'+workers+'-'+Date.now()+'.txt';
if(!new RegExp('^Test_Results/k6/comparison-'+workers+'-[0-9]+[.]txt$').test(manifest))throw Error('Manifest');
let skip=fs.existsSync(manifest)?fs.readFileSync(manifest,'utf8').trim().split(/\s+/).length:0;
console.log(manifest);
for(let i=1;i<=3;i++)for(const profile of ['constant','breakpoint']){
  if(skip-->0)continue;
  for(let attempt=1;attempt<=3;attempt++){
  const old=fs.readdirSync(root);
  const result=spawnSync(process.execPath,['scripts/Investigate.mjs',profile],{env:{...process.env,QA_RATE:'80',QA_POOL:'96'},stdio:'pipe'});
  const dir=fs.readdirSync(root).find(d=>!old.includes(d)&&d.startsWith(profile+'-'));
  if(!dir||![0,99].includes(result.status)||!JSON.parse(fs.readFileSync(root+dir+'/run.json')).pgss)throw Error('Invalid measurement '+dir);
  execFileSync(process.execPath,['scripts/Evidence.mjs',dir]);
  const evidence=JSON.parse(fs.readFileSync(root+dir+'/evidence.json'));
  const samples=fs.readFileSync(root+dir+'/samples.ndjson','utf8').split('\n').filter(x=>x.includes('"kind":"host"')).map(x=>JSON.parse(x).time);
  if(samples.some((t,j)=>j&&t-samples[j-1]>5000)){
    console.log('Interrupted host sampling',dir);
    if(attempt===3)throw Error('Host unavailable');
    continue;
  }
  fs.appendFileSync(manifest,dir+'\n');
  console.log(i,dir,evidence.seconds,evidence.rps,evidence.p95,evidence.drops);
  await wait(5000);
  break;
  }
}
