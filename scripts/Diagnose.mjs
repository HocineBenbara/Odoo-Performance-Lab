import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
const root='Test_Results/k6/';
for(const name of process.argv.slice(2)){
  if(!/^(constant|breakpoint|endurance)-[0-9]+-[0-9]+$/.test(name))throw Error('Unknown folder');
  const dir=root+name+'/';
  const {epoch}=JSON.parse(fs.readFileSync(dir+'run.json'));
  const rows=fs.readFileSync(dir+'samples.ndjson','utf8').trim().split('\n').map(s=>JSON.parse(s)).filter(x=>x.time>=epoch);
  const end=rows.filter(x=>x.metric).at(-1).time;
  const logs=spawnSync('docker',['logs','--since',new Date(epoch).toISOString(),'--until',new Date(end+100).toISOString(),'odoo-erp'],{encoding:'utf8',maxBuffer:64000000});
  if(logs.status===0){
    const times=[];
    for(const line of (logs.stdout+'\n'+logs.stderr).split('\n')){
      const m=line.match(/^(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d,\d+) .*POST \/web\/dataset\/call_kw\/.*HTTP\/.* (\d+) ([\d.]+) ([\d.]+)\s*$/);
      if(m)times.push({time:Date.parse(m[1].replace(',','.')+'Z'),kind:'rpc',queries:+m[2],sql:1000*m[3],other:1000*m[4]});
    }
    if(times.length&&!fs.existsSync(dir+'rpc.json'))fs.writeFileSync(dir+'rpc.json',JSON.stringify(times),{flag:'wx'});
  }
  if(fs.existsSync(dir+'rpc.json'))rows.push(...JSON.parse(fs.readFileSync(dir+'rpc.json')));
  const result=[];
  const r=x=>Number.isFinite(x)?+x.toFixed(2):null;
  for(let t=epoch;t<end;t+=10000){
    const part=rows.filter(x=>x.time>=t&&x.time<t+10000);
    const v=(key,field='value')=>part.filter(x=>x.kind===key||x.metric===key).map(x=>x[field]).sort((a,b)=>a-b);
    const avg=a=>r(a.reduce((x,y)=>x+y,0)/a.length);
    const q=(a,p=.95)=>r(a[Math.ceil(p*a.length)-1]);
    const cpu=k=>avg(v(k,'cpu'));
    const http=v('http_req_duration');
    result.push({s:(t-epoch)/1000,n:http.length,p95:q(http),p99:q(http,.99),wait:q(v('http_req_waiting')),blocked:q(v('http_req_blocked')),odoo:cpu('odoo-erp'),db:cpu('odoo-db'),host:cpu('host'),k6:cpu('k6'),free:v('host','freeMiB')[0],locks:v('postgres','blocked').at(-1),rpc:v('rpc','sql').length,sql:q(v('rpc','sql')),other:q(v('rpc','other'))});
  }
  console.log(name);console.table(result.slice(-7));
  if(!fs.existsSync(dir+'diagnosis.json'))fs.writeFileSync(dir+'diagnosis.json',JSON.stringify(result,null,2),{flag:'wx'});
}
