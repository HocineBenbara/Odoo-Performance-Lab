import fs from 'node:fs';
import os from 'node:os';
import {spawn,execFileSync} from 'node:child_process';
import {createInterface} from 'node:readline';
import {parseEnv} from 'node:util';
import {once} from 'node:events';

const soak=process.argv[2]==='endurance';
const profile=soak?'constant':process.argv[2];
if(!['breakpoint','constant'].includes(profile))throw Error('Invalid profile');
const qa=parseEnv(fs.readFileSync('.env.qa','utf8'));
if(qa.ODOO_DB!=='odoo_perf'||!qa.ODOO_PASSWORD||!/^http:\/\/(localhost|127\.0\.0\.1):8069\/?$/.test(qa.ODOO_URL))throw Error('Local lab only');
const db=['exec','odoo-db','psql','-X','-qAt','-v','ON_ERROR_STOP=1','-U','odoo','-d','odoo_perf'];
function sql(q){return execFileSync('docker',[...db,'-c',q],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim()}
const pgss=sql("select count(*) from pg_extension where extname='pg_stat_statements'")==='1';
const dir='Test_Results/k6/'+process.argv[2]+'-'+new Date().toISOString().replace(/\D/g,'')+'-'+os.uptime().toFixed(0);
fs.mkdirSync(dir);
console.log(dir,'pg_stat_statements',pgss);
const write=(file,obj)=>fs.writeFileSync(dir+'/'+file+'.json',JSON.stringify(obj,null,2),{flag:'wx'});
const snapshot=()=>pgss?JSON.parse(sql("select coalesce(json_object_agg(queryid::text,json_build_array(calls,total_exec_time,rows,shared_blks_read,shared_blks_hit)), '{}') from pg_stat_statements where dbid=(select oid from pg_database where datname=current_database()) and queryid is not null and query not like '%pg_stat_%'")):null;
const log=fs.createWriteStream(dir+'/samples.ndjson',{flags:'wx'});
const children=[];
function stream(cmd,args,fn){
  const p=spawn(cmd,args,{env:cmd==="k6"?env:process.env,windowsHide:true,stdio:['pipe','pipe','ignore']});
  children.push(p);
  createInterface({input:p.stdout}).on('line',s=>{if(s.trim())fn(s.trim())});
  return p;
}
const record=(kind,values)=>log.write(JSON.stringify({time:Date.now(),kind,...values})+'\n');
const cpu=()=>os.cpus().map(c=>[c.times.idle,Object.values(c.times).reduce((x,y)=>x+y,0)]);
const round=x=>Math.round(x*100)/100;
const mb=x=>round(x/1048576);
let last=cpu();
const host=setInterval(()=>{
  const now=cpu();
  const cores=now.map(([idle,t],i)=>round(100*(1-(idle-last[i][0])/(t-last[i][1]))));
  record('host',{cores,cpu:round(cores.reduce((a,b)=>a+b)/cores.length),freeMiB:mb(os.freemem()),usedMiB:mb(os.totalmem()-os.freemem())});
  last=now;
},1000);
const telemetry={};
for(const name of ['odoo-erp','odoo-db']){
  let prev;
  const command='cd /sys/fs/cgroup; while read line; do echo $(head -1 cpu.stat) $(cat memory.current) $(grep ^inactive_file memory.stat) $(grep ^nr_throttled cpu.stat) $(grep ^Threads /proc/1/status); done';
  const p=stream('docker',['exec','-i',name,'sh','-c',command],s=>{
    const [,us,mem,,cache,,throttled,,threads]=s.split(/\s+/);
    const t=Date.now();
    if(prev)record(name,{cpu:round((us-prev.us)/(t-prev.t)/10),ramMiB:mb(mem-cache),throttled:+throttled,threads:+threads});
    prev={us:+us,t};telemetry[name]=true;
  });
  p.stdin.on('error',()=>{});
}
const activity="select json_build_object('active',count(*) filter(where state='active'),'waiting',count(*) filter(where wait_event_type='Lock'),'blocked',(select count(*) from pg_locks where not granted),'locks',(select count(*) from pg_locks where granted),'queries',json_agg(json_build_array(query_id::text,wait_event_type)) filter(where state='active')) from pg_stat_activity where datname=current_database() and pid<>pg_backend_pid();";
const pg=stream('docker',[db[0],'-i',...db.slice(1)],s=>{record('postgres',JSON.parse(s));telemetry.pg=true});
pg.stdin.on('error',()=>{});
const poll=setInterval(()=>{
  for(const p of children.slice(0,2))p.stdin.write('sample\n');
  pg.stdin.write(activity+'\n');
},1000);
const rate=soak?60:Number(process.env.QA_RATE||20),pool=soak?320:Number(process.env.QA_POOL||40);
const env={...process.env,...qa,QA_PROFILE:profile,QA_SECONDS:soak?'1200':'60',QA_POOL:String(pool),QA_RATE:String(rate),QA_RUN_ID:String(Date.now()),QA_SUMMARY_PATH:dir+'/summary.json',ALLOW_WRITES:'0',ALLOW_EXPORTS:'0',QA_FIXTURES_JSON:'',K6_WEB_DASHBOARD:'false'};
let epoch,baseline;
const points=[];
try{
  await new Promise(resolve=>setTimeout(resolve,3200));
  if(Object.keys(telemetry).length!==3)throw Error('Telemetry unavailable');
  const k6=stream('k6',['run','--quiet','--out','json=-','tests/k6/erp.ts'],line=>{
    if(!line.startsWith('{'))return;
    const {type,metric,data}=JSON.parse(line);
    if(type!=='Point')return;
    const {tags,value,time}=data;
    if(tags.phase!=='measure'&&metric!=='dropped_iterations')return;
    if(!epoch&&tags.epoch){
      epoch=Number(tags.epoch);
      console.log('Measurement started');
      if(pgss)baseline=snapshot();
    }
    if(['http_req_duration','http_req_failed','erp_business_errors','dropped_iterations','erp_scenario_duration','http_req_blocked','http_req_waiting'].includes(metric)){
      const point={time:Date.parse(time),metric,value,band:tags.band};
      points.push(point);log.write(JSON.stringify(point)+'\n');
    }
  });

  stream('powershell.exe',['-NoProfile','-Command',`while($p=Get-Process -Id ${k6.pid} -ErrorAction SilentlyContinue){Write-Output "$($p.TotalProcessorTime.Ticks) $($p.WorkingSet64)"; Start-Sleep -Seconds 1}`],s=>{
    const [ticks,mem]=s.split(' ').map(Number),time=Date.now();
    if(telemetry.k6)record('k6',{cpu:round((ticks-telemetry.k6.ticks)/(time-telemetry.k6.time)/100),ramMiB:mb(mem)});
    telemetry.k6={ticks,time};
  });
  const [exitCode]=await once(k6,'close');
  if(pgss)write('sql',{baseline,end:snapshot()});
  write('run',{profile:process.argv[2],seconds:soak?1200:profile==='constant'?60:null,rate,pool,epoch,exitCode,pgss});
  console.log('Exit',exitCode);
  if(!epoch||!points.length)throw Error('No measured samples');
  const end=Math.max(...points.slice(-100).map(p=>p.time));
  const windows=[];
  for(let start=epoch;start<end;start+=10000){
    const rows=points.filter(p=>p.time>=start&&p.time<start+10000);
    const values=m=>rows.filter(p=>p.metric===m).map(p=>p.value).sort((a,b)=>a-b);
    const http=values('http_req_duration'),biz=values('erp_business_errors');
    const sum=m=>values(m).reduce((x,y)=>x+y,0);
    const q=p=>http.length?round(http[Math.ceil(p*http.length)-1]):null;
    windows.push({s:(start-epoch)/1000,band:rows.at(-1)?.band,partial:end<start+9990,requests:http.length,iterations:biz.length,p95:q(.95),p99:q(.99),failed:sum('http_req_failed'),errors:sum('erp_business_errors'),dropped:sum('dropped_iterations')});
  }
  write('windows',windows);console.table(windows);
  clearInterval(host);clearInterval(poll);
  await new Promise(resolve=>log.write('',resolve));
  execFileSync(process.execPath,['scripts/Diagnose.mjs',dir.split('/').at(-1)],{stdio:'ignore'});
  if(soak)execFileSync(process.execPath,['scripts/Endurance.mjs',dir],{stdio:'inherit'});
  process.exitCode=exitCode??1;
}finally{
  clearInterval(host);clearInterval(poll);
  for(const p of children){p.stdin.end();if(p.exitCode===null)p.kill()}
  log.end();
}
