import fs from 'node:fs';
for(const name of process.argv.slice(2)){
  if(!/^(constant|breakpoint|endurance)-\d+-\d+$/.test(name))throw Error('Invalid run');
  const base='Test_Results/k6/'+name+'/';
  const read=k=>JSON.parse(fs.readFileSync(base+k+'.json'));
  const {epoch,rate,pool}=read('run');
  const rows=fs.readFileSync(base+'samples.ndjson','utf8').trim().split('\n').map(s=>JSON.parse(s));
  const end=rows.filter(x=>x.metric).at(-1).time;
  const active=rows.filter(x=>x.time>=epoch&&x.time<=end);
  const round=x=>Number.isFinite(x)?+x.toFixed(2):null;
  const sum=a=>a.reduce((s,x)=>s+x,0);
  const mean=a=>round(sum(a)/a.length);
  const q=(a,p)=>round([...a].sort((x,y)=>x-y)[Math.ceil(a.length*p)-1]);
  const metric=k=>active.filter(x=>x.metric===k).map(x=>x.value);
  const http=metric('http_req_duration');
  const data={rate,pool,seconds:round((end-epoch)/1000),http:http.length,rps:round(http.length*1000/(end-epoch)),
    p95:q(http,.95),p99:q(http,.99),waiting:q(metric('http_req_waiting'),.95),blocked:q(metric('http_req_blocked'),.95),
    errors:sum(metric('http_req_failed')),business:sum(metric('erp_business_errors')),drops:sum(metric('dropped_iterations'))};
  for(const k of ['host','k6','odoo-erp','odoo-db']){
    const series=active.filter(x=>x.kind===k);
    data[k]={samples:series.length,cpu:mean(series.map(x=>x.cpu)),ramMiB:mean(series.map(x=>x.ramMiB??x.usedMiB))};
  }
  data.maxLocksWaiting=Math.max(...active.filter(x=>x.kind==='postgres').map(x=>x.blocked));
  if(fs.existsSync(base+'rpc.json')){
    const rpc=read('rpc').filter(x=>x.time>=epoch&&x.time<=end);
    data.rpc={count:rpc.length,sql95:q(rpc.map(x=>x.sql),.95),other95:q(rpc.map(x=>x.other),.95)};
  }
  if(fs.existsSync(base+'sql.json')){
    const {baseline,end:after}=read('sql');
    const deltas=Object.entries(after).map(([id,x])=>({id,calls:x[0]-(baseline[id]?.[0]||0),ms:x[1]-(baseline[id]?.[1]||0)})).filter(x=>x.calls>0);
    data.sql={calls:sum(deltas.map(x=>x.calls)),ms:round(sum(deltas.map(x=>x.ms))),top:deltas.sort((a,b)=>b.ms-a.ms).slice(0,3)};
  }
  console.log(name,JSON.stringify(data));
  if(!fs.existsSync(base+'evidence.json'))fs.writeFileSync(base+'evidence.json',JSON.stringify(data,null,2),{flag:'wx'});
}
