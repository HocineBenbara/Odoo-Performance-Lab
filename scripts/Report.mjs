import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';


const root='Test_Results';
const share=process.argv.includes('--public');
const read=file=>{
  if(!fs.existsSync(file))return;
  try{return JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''))}
  catch{console.warn('Invalid JSON ignored:',file)}
};
const dirs=folder=>fs.existsSync(folder)?fs.readdirSync(folder,{withFileTypes:true})
  .filter(d=>d.isDirectory()&&/^[a-z0-9-]+$/i.test(d.name)).map(d=>folder+'/'+d.name).sort():[];
const link=file=>!share&&fs.existsSync(file)?path.relative(root,file).split(path.sep).map(encodeURIComponent).join('/') : null;
const numeric=x=>Number.isFinite(x)&&x>=0?x:null;
const iso=x=>Number.isFinite(Date.parse(x))?new Date(x).toISOString():null;
const pw=root+'/playwright';
const cases=Array.from({length:15},()=>[]);
function collect(suite,dir,date){
  for(const sub of suite.suites||[])collect(sub,dir,date);
  for(const spec of suite.specs||[]){
    const index=Number(/^TC(00[1-9]|01[0-5])\b/.exec(spec.title)?.[1])-1;
    if(!cases[index])continue;
    for(const test of spec.tests||[]){
      const result=test.results?.at(-1);
      if(!result)continue;
      const status={passed:'PASS',failed:'FAIL',timedOut:'FAIL',interrupted:'FAIL',skipped:'SKIP'}[result.status];
      if(!status)continue;
      let video;
      const file=result.attachments?.find(a=>a.name==='video')?.path;
      if(!share&&file?.endsWith('.webm')&&path.resolve(file).startsWith(path.resolve(dir,'artifacts')+path.sep)&&fs.existsSync(file)){
        const dest=root+'/videos/playwright/'+path.basename(dir);
        fs.mkdirSync(dest,{recursive:true});
        const copy=dest+'/'+spec.title.slice(0,5)+'.webm';
        if(!fs.existsSync(copy))fs.copyFileSync(file,copy,fs.constants.COPYFILE_EXCL);
        video=link(copy);
      }
      cases[index].push({status,date:iso(result.startTime)||date,ms:status==='SKIP'?null:numeric(result.duration),html:link(dir+'/html/index.html'),video});
    }
  }
}
for(const dir of [pw,...dirs(pw)]){
  const data=read(dir+'/results.json');
  if(data)collect(data,dir,iso(data.stats?.startTime));
}
for(const history of cases)history.sort((a,b)=>(b.date||'').localeCompare(a.date||''));
const profiles=['smoke','baseline','load','stress','mixed'];
const runs=profiles.map(()=>[]);
for(const dir of dirs(root+'/k6').reverse()){
  const match=/^(smoke|baseline|load|stress|mixed)-(\d{17})-[a-z0-9]+$/.exec(path.basename(dir));
  if(!match)continue;
  const run=read(dir+'/run.json'), summary=read(dir+'/summary.json');
  if(!run&&!summary)continue;
  const metrics=summary?.metrics||{};
  const get=(key,field)=>numeric(metrics[key]?.values?.[field]);
  const thresholds=Object.values(metrics).flatMap(m=>Object.values(m.thresholds||{}));
  const failed=run?.exitCode>0||run?.launchError||thresholds.some(t=>t.ok===false);
  const status=failed?'FAIL':run?.exitCode===0&&get('http_reqs','count')>0?'PASS':'NOT RUN';
  const date=iso(match[2].replace(/(....)(..)(..)(..)(..)(..)(...)/,'$1-$2-$3T$4:$5:$6.$7Z'));
  const row={status,date,ms:numeric(summary?.state?.testRunDurationMs),p95:get('http_req_duration','p(95)'),p99:get('http_req_duration','p(99)'),rate:get('http_reqs','rate'),errors:get('http_req_failed','rate'),business:get('erp_business_errors','rate')};
  if(!share&&summary&&!fs.existsSync(dir+'/dashboard.html')){
    const file=dir+'/metrics.html';
    if(!fs.existsSync(file))fs.writeFileSync(file,`<!doctype html><meta charset=utf-8><title>k6 · ${match[1]}</title><style>body{font:18px system-ui;margin:6%;color:#172943}td,th{padding:12px;border-bottom:1px solid #ddd}</style><h1>k6 / ${match[1]} · ${date}</h1><table>${['http_req_duration','http_reqs','http_req_failed','erp_business_errors','erp_scenario_duration','erp_scenarios'].map(key=>'<tr><th>'+key+'</th><td>'+Object.entries(metrics[key]?.values||{}).filter(([k,v])=>/^[a-z0-9().]+$/.test(k)&&Number.isFinite(v)).map(([k,v])=>k+' = '+v).join(' · ')+'</td></tr>').join('')}</table>`,{flag:'wx'});
  }
  runs[profiles.indexOf(match[1])].push({...row,html:link(dir+'/dashboard.html')||link(dir+'/metrics.html')});
}
const demos=share?[]:dirs(root+'/videos').reverse().filter(d=>/\/\d{13}-/.test(d)).map(d=>({
  date:iso(new Date(Number(path.basename(d).split('-')[0])).toISOString()),k6:link(d+'/k6.webm'),grafana:link(d+'/grafana.webm'),code:numeric(read(d+'/window.json')?.code)
})).filter(d=>d.k6||d.grafana);
// Use completed three-pair campaigns only. Never include paths or raw samples.
const comparison=[];
const base=root+'/k6';
for(const workers of [0,2]){
  const files=fs.existsSync(base)?fs.readdirSync(base).filter(f=>new RegExp('^comparison-'+workers+'-[0-9]+[.]txt$').test(f)).sort().reverse():[];
  for(const file of files){
    const names=fs.readFileSync(base+'/'+file,'utf8').trim().split(/\s+/);
    if(names.length!==6||new Set(names).size!==6||!names.every((s,i)=>/^(constant|breakpoint)-\d+-\d+$/.test(s)&&s.startsWith(i%2?'breakpoint':'constant')))continue;
    const rows=names.map(name=>{
      const path=base+'/'+name+'/';
      const e=read(path+'evidence.json');
      const p=read(path+'summary.json')?.metrics?.['http_req_duration{phase:measure}']?.values;
      return [e?.rps,p?.['p(95)'],p?.['p(99)'],e?.drops,e?.['odoo-erp']?.cpu,e?.['odoo-erp']?.ramMiB,e?.rate,e?.pool];
    });
    if(!rows.flat().every(Number.isFinite))continue;
    for(const i of [0,1]){
      const samples=rows.filter((_,j)=>j%2===i);
      comparison.push({workers,profile:i?'Breakpoint':'Constant',rate:rows[0][6],pool:rows[0][7],
        stats:samples[0].slice(0,6).map((_,j)=>samples.map(r=>r[j]).sort((a,b)=>a-b))});
    }
    break;
  }
}
const endurance=dirs(base).reverse().filter(d=>/\/endurance-\d+-\d+$/.test(d)).map(dir=>{
  const r=read(dir+'/endurance.json');
  if(!r||!Array.isArray(r.slices)||r.slices.length!==4)return null;
  const total=k=>r.slices.reduce((count,x)=>count+x[k],0);
  const numbers=[r.pool,r.elapsed,r.rate,r.requests,r.rps,r.p95,r.p99,total('dropped'),total('httpErrors'),total('businessErrors')];
  if(!numbers.every(Number.isFinite))return null;
  return {status:r.exitCode===0&&total('dropped')===0?'PASS':'FAIL',numbers};
}).filter(Boolean);
const payload=JSON.stringify({cases,profiles,runs,demos,share,comparison,endurance}).replaceAll('<','\\u003c');
const html=fs.readFileSync('scripts/report.html','utf8').replace('/*DATA*/',()=>payload);
fs.mkdirSync(root,{recursive:true});
const file=path.resolve(root,share?'portfolio.html':'index.html');
if(fs.existsSync(file)&&!fs.readFileSync(file,'utf8').includes('<!-- odoo-qa-generated -->'))
  fs.copyFileSync(file,file+'.'+Date.now()+'.bak',fs.constants.COPYFILE_EXCL);
fs.writeFileSync(file,html);
console.log(file);
if(process.argv.includes('--open'))spawn('explorer.exe',[file],{stdio:'ignore',detached:true}).unref();
