import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
const profile=process.argv[2]||'smoke';
const arg=process.argv.slice(3);
const caseId=arg.find(x=>x.startsWith('--case='))?.slice(7)||'';
const profiles=['smoke','baseline','load','stress','mixed','write','reports','case'];
if(!profiles.includes(profile)||arg.some(x=>!/^--case=TC0(0[1-9]|1[0-2])$/.test(x))||(profile==='case'&&!/^TC0(0[1-9]|1[0-2])$/.test(caseId))){console.error('Invalid profile/case');process.exit(2);}
if(!process.env.ODOO_PASSWORD){console.error('Run scripts/Set-QaSession.ps1 first.');process.exit(2);}
const stamp=new Date().toISOString().replace(/[^0-9]/g,'')+'-'+Math.random().toString(36).slice(2,8);
const folder=path.resolve('Test_Results','k6',profile+'-'+stamp);fs.mkdirSync(folder,{recursive:true});
const fixture=fs.existsSync('private/qa-fixtures.json')?fs.readFileSync('private/qa-fixtures.json','utf8'):'';
const env={...process.env,QA_PROFILE:profile,QA_CASE:caseId,QA_FIXTURES_JSON:fixture,QA_RUN_ID:stamp,QA_SUMMARY_PATH:path.join(folder,'summary.json'),K6_WEB_DASHBOARD:'true',K6_WEB_DASHBOARD_HOST:'127.0.0.1',K6_WEB_DASHBOARD_PORT:'-1',K6_WEB_DASHBOARD_EXPORT:path.join(folder,'dashboard.html')};
const args=['run'];if(process.env.USE_GRAFANA==='1')args.push('--out','influxdb=http://127.0.0.1:8086/k6');args.push('tests/k6/erp.ts');
const r=spawnSync('k6',args,{env,stdio:'inherit',shell:false});
fs.writeFileSync(path.join(folder,'run.json'),JSON.stringify({profile,caseId,exitCode:r.status,launchError:r.error?.code||null},null,2));
console.log('Results: '+folder);
if(r.error)console.error('Cannot start k6: '+r.error.message);
process.exit(r.status??1);
