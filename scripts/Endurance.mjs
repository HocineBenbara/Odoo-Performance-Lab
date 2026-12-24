import fs from 'node:fs';
import readline from 'node:readline';
import assert from 'node:assert/strict';
const dir=process.argv[2];
assert(/^Test_Results\/k6\/endurance-\d+-\d+$/.test(dir),'Expected an endurance folder');
const read=name=>JSON.parse(fs.readFileSync(dir+'/'+name+'.json'));
const {epoch,exitCode,profile,seconds,rate,pool}=read('run');
assert(profile==='endurance'&&epoch&&seconds===1200&&rate===60);
const metrics=read('summary').metrics;
const round=v=>Number.isFinite(v)?+v.toFixed(2):null;
const mean=a=>round(a.reduce((s,x)=>s+x,0)/a.length);
const groups=Array.from({length:4},()=>({http:[],ram:[],cpu:[],host:[],k6:[],pg:[],drops:0,errors:0,business:0,locks:0}));
let gap=0,last=epoch,end=epoch,count=0;
for await(const line of readline.createInterface({input:fs.createReadStream(dir+'/samples.ndjson')})){
  const {time,value,metric,kind,ramMiB,cpu,blocked}=JSON.parse(line);
  if(time<epoch)continue;
  if(kind&&time>=epoch+seconds*1000)continue;
  const part=groups[Math.min(3,Math.floor((time-epoch)/300000))];
  if(metric)end=Math.max(time,end);
  if(metric==='http_req_duration'){part.http.push(value);count++}
  if(metric==='http_req_failed')part.errors+=value;
  if(metric==='erp_business_errors')part.business+=value;
  if(metric==='dropped_iterations')part.drops+=value;
  if(kind==='odoo-erp'){part.ram.push(ramMiB);part.cpu.push(cpu)}
  if(kind==='odoo-db')part.pg.push(cpu);
  if(kind==='k6')part.k6.push(cpu);
  if(kind==='postgres')part.locks=Math.max(blocked,part.locks);
  if(kind==='host'){gap=Math.max(gap,time-last);last=time;part.host.push(cpu)}
}
const slices=groups.map(g=>{
  g.http.sort((a,b)=>a-b);
  const q=p=>round(g.http[Math.ceil(g.http.length*p)-1]);
  return {requests:g.http.length,p95:q(.95),p99:q(.99),ram:mean(g.ram),cpu:mean(g.cpu),db:mean(g.pg),k6:mean(g.k6),host:mean(g.host),locks:g.locks,dropped:g.drops,httpErrors:g.errors,businessErrors:g.business};
});
const trend=metrics['http_req_duration{phase:measure}'].values;
const elapsed=(end-epoch)/1000;
const result={exitCode,rate,pool,elapsed,requests:count,rps:round(count/elapsed),p95:round(trend['p(95)']),p99:round(trend['p(99)']),maxGapMs:Math.max(gap,epoch+seconds*1000-last),slices};
console.log(result);
assert(result.maxGapMs<5000&&elapsed>=seconds-1&&slices.every(s=>s.ram>0&&s.requests>0),'Incomplete run');
fs.writeFileSync(dir+'/endurance.json',JSON.stringify(result,null,2),{flag:'wx'});
