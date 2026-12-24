import fs from 'node:fs';
const root='Test_Results/k6/';
const round=x=>+x.toFixed(2);
const stat=values=>{
  const [lo,median,hi]=values.sort((x,y)=>x-y);
  return [median,lo,hi].map(round);
};
for(const manifest of process.argv.slice(2)){
  const folders=fs.readFileSync(manifest,'utf8').trim().split(/\s+/);
  for(const profile of ['constant','breakpoint']){
    const runs=folders.filter(d=>d.startsWith(profile+'-')).map(d=>{
      const read=k=>JSON.parse(fs.readFileSync(root+d+'/'+k+'.json'));
      const e=read('evidence'),m=read('summary').metrics;
      const http=m['http_req_duration{phase:measure}'].values;
      const row={seconds:e.seconds,rps:e.rps,p95:http['p(95)'],p99:http['p(99)'],errorPct:e.errors*100/e.http,business:e.business,drops:e.drops};
      for(const key of ['odoo-erp','odoo-db','host','k6'])for(const field of ['cpu','ramMiB'])row[key+' '+field]=e[key][field];
      console.log(d,read('windows').at(-1).band,Object.entries(m).filter(([,v])=>Object.values(v.thresholds||{}).some(t=>!t.ok)).map(([k])=>k).join(','));
      return row;
    });
    if(runs.length!==3)throw Error('Three runs required');
    console.log(profile,JSON.stringify(Object.fromEntries(Object.keys(runs[0]).map(k=>[k,stat(runs.map(r=>r[k]))]))));
  }
}
