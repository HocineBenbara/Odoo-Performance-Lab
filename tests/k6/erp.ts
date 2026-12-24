import {sleep,check} from 'k6';
import http from 'k6/http';
import exec from 'k6/execution';
import {Trend,Rate,Counter} from 'k6/metrics';
import {config,allowed,CASES,getCompany,runCase,insist,type CaseId,type Fixtures} from '../../lib/erp.ts';
import {K6ERP} from './client.ts';
const cfg=config(__ENV);
const profile=__ENV.QA_PROFILE||'smoke';
const fixture:Fixtures|undefined=__ENV.QA_FIXTURES_JSON?JSON.parse(__ENV.QA_FIXTURES_JSON):undefined;
const selected=__ENV.QA_CASE as CaseId;
const reads:CaseId[]=['TC002','TC003','TC004','TC005'];
const writes:CaseId[]=['TC006','TC007','TC008','TC009','TC010'];
// 40 scenarios: 26 read, 10 write, 2 auth, 2 reports. Not HTTP request shares.
const mixed:CaseId[]=[];
for(let i=0;i<2;i++)mixed.push(...reads,...writes.slice(0,2),...reads,...writes.slice(2),...reads,'TC002','TC001',i===0?'TC011':'TC012');
const decks:Record<string,CaseId[]>={breakpoint:reads,constant:reads,smoke:reads,baseline:reads,load:reads,stress:reads,mixed,write:writes,reports:['TC011','TC012'],case:[selected]};
const open=profile==='breakpoint'||profile==='constant';
const rates=[10,20,30,40,60,80,100,120,160];
const target=Number(__ENV.QA_RATE||20);
const duration=Number(__ENV.QA_SECONDS||60);
if(open)insist(Number.isInteger(duration)&&duration>=60&&duration<=3600,'Invalid duration');
const pool=Number(__ENV.QA_POOL||40);
const endurance=profile==='constant'&&duration===1200&&target===60;
if(open)insist(Number.isInteger(target)&&target>0&&target<=160&&Number.isInteger(pool)&&pool>=1&&pool<=(endurance?320:96),'Invalid rate or pool');
insist(decks[profile]&&decks[profile].every(id=>CASES.some(c=>c[0]===id)),'Unknown profile or case');
const deck=decks[profile];
for(const id of deck){
  insist(allowed(id,__ENV),'Profile requires explicit opt-in for '+id);
  if(['TC007','TC008','TC009','TC010','TC011','TC012'].includes(id))insist(fixture,'Prepare QA fixtures first');
}
const scenarios:Record<string,any>={
  breakpoint:{executor:'ramping-arrival-rate',timeUnit:'1s',startRate:5,preAllocatedVUs:pool,
    stages:rates.flatMap(target=>[{duration:'10s',target},{duration:'20s',target}])},
  constant:{executor:'constant-arrival-rate',timeUnit:'1s',rate:target,preAllocatedVUs:pool,duration:duration+'s'},
  smoke:{executor:'shared-iterations',vus:1,iterations:4,maxDuration:'3m'},
  baseline:{executor:'constant-vus',vus:1,duration:'2m'},
  load:{executor:'ramping-vus',startVUs:0,stages:[{duration:'30s',target:5},{duration:'2m',target:5},{duration:'30s',target:0}]},
  stress:{executor:'ramping-vus',startVUs:0,stages:[{duration:'30s',target:5},{duration:'1m',target:10},{duration:'1m',target:20},{duration:'30s',target:0}]},
  mixed:{executor:'shared-iterations',vus:2,iterations:40,maxDuration:'10m'},
  write:{executor:'shared-iterations',vus:1,iterations:5,maxDuration:'5m'},
  reports:{executor:'shared-iterations',vus:1,iterations:2,maxDuration:'3m'},
  case:{executor:'shared-iterations',vus:1,iterations:1,maxDuration:'2m'}
};
const T=new Trend('erp_scenario_duration',true),errors=new Rate('erp_business_errors'),completed=new Counter('erp_scenarios');
const thresholds:Record<string,(string|{threshold:string,abortOnFail:boolean})[]>={http_req_failed:['rate<0.01'],checks:['rate>0.99'],erp_business_errors:['rate<0.01'],erp_scenario_duration:['p(95)<'+(deck.some(id=>id==='TC011'||id==='TC012')?15000:5000)]};
if(open){
  const stop=(threshold:string)=>[{threshold,abortOnFail:true}];
  thresholds.dropped_iterations=profile==='constant'?['count==0']:stop('count==0');
  thresholds.erp_business_errors=stop('rate<=0.01');
  thresholds['http_req_failed{phase:measure}']=stop('rate<=0.01');
  thresholds['http_req_duration{phase:measure}']=profile==='constant'?['p(95)<=500']:stop('p(95)<=500');
  if(profile==='breakpoint')for(const rate of rates){
    thresholds['http_req_duration{band:'+rate+'}']=stop('p(95)<=500');
    thresholds['http_req_failed{band:'+rate+'}']=stop('rate<=0.01');
    thresholds['erp_business_errors{band:'+rate+'}']=stop('rate<=0.01');
  }
}
if(['smoke','mixed','write','reports','case'].includes(profile)) thresholds.erp_scenarios=['count=='+deck.length];
for(const id of [...new Set(deck)]){
  thresholds['http_req_duration{case:'+id+'}']=['p(95)<'+(id==='TC011'||id==='TC012'?15000:2000)];
  thresholds['erp_business_errors{case:'+id+'}']=['rate<0.01'];
  thresholds['erp_scenario_duration{case:'+id+'}']=['p(95)<'+(id==='TC011'||id==='TC012'?15000:5000)];
}
export const options={scenarios:{[profile]:scenarios[profile]},noCookiesReset:true,setupTimeout:endurance?'360s':'120s',teardownTimeout:endurance?'90s':'60s',thresholds,summaryTrendStats:['avg','med','p(90)','p(95)','p(99)','max']};
export async function setup(){
  const api=new K6ERP(cfg);await api.auth();const company=await getCompany(api,cfg.company);await api.logout();
  if(fixture)insist(fixture.company===company&&fixture.db===cfg.db,'Fixture database/company mismatch');
  const sessions:string[]=[];
  if(open)for(let i=0;i<pool;i++){
    const jar=http.cookieJar();jar.clear(cfg.url);
    await api.auth();
    const session=jar.cookiesForURL(cfg.url).session_id?.[0];
    insist(session,'Session unavailable');sessions.push(session);
  }
  if(open)for(let i=0;i<40;i++){
    await runCase(reads[i%reads.length],api,company,undefined,'QA-PERF-warm-'+i,__ENV);
  }
  return {company,sessions};
}
let authenticated=false;
const api=new K6ERP(cfg);
export default async function(data:{company:number,sessions:string[]}){
  const id=deck[exec.scenario.iterationInTest%deck.length];
  const tags={case:id,profile};let start:number|undefined;let ok=false;
  try{
    if(open){
      exec.vu.metrics.tags.phase='measure';
      exec.vu.metrics.tags.epoch=String(exec.scenario.startTime);
      const elapsed=Date.now()-exec.scenario.startTime;
      if(profile==='breakpoint')exec.vu.metrics.tags.band=elapsed%30000<10000?'ramp':String(rates[Math.floor(elapsed/30000)]);
      if(!authenticated){
        http.cookieJar().set(cfg.url,'session_id',data.sessions[exec.vu.idInTest-1],{path:'/'});
        authenticated=true;
      }
    }
    if(id!=='TC001'&&!authenticated){await api.auth();authenticated=true;}
    start=Date.now();
    if(id==='TC001'){
      if(authenticated)await api.logout();
      authenticated=false;await runCase(id,api,data.company,fixture,'QA-PERF-'+__ENV.QA_RUN_ID+'-'+exec.scenario.iterationInTest,__ENV);
    }else{
      await runCase(id,api,data.company,fixture,'QA-PERF-'+__ENV.QA_RUN_ID+'-'+exec.scenario.iterationInTest,__ENV);
    }
    ok=true;
  }catch(e){authenticated=false;console.error(id+' failed: '+(e instanceof Error?e.message:'unknown error'));}
  finally{if(start!==undefined)T.add(Date.now()-start,tags);errors.add(!ok,tags);completed.add(1,tags);check(ok,{'business assertions passed':v=>v===true},tags);}
  if(!open)sleep(1);
}
export async function teardown(data:{sessions:string[]}){
  if(!open)return;
  for(const session of data.sessions){
    const jar=http.cookieJar();jar.clear(cfg.url);
    jar.set(cfg.url,'session_id',session,{path:'/'});
    await api.json('/web/session/destroy',{},'cleanup',true);
  }
}
export function handleSummary(data:any){
  if(open)delete data.setup_data;
  return {[__ENV.QA_SUMMARY_PATH||'Test_Results/k6-summary.json']:JSON.stringify(data,null,2),
    stdout:'Profile: '+profile+' | scenarios: '+(data.metrics.erp_scenarios?.values.count||0)+' | business error rate: '+(data.metrics.erp_business_errors?.values.rate??'n/a')+'\n'};
}
