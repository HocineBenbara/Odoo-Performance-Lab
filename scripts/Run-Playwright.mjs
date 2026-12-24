import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
if(!process.env.ODOO_PASSWORD){console.error('Run scripts/Set-QaSession.ps1 first.');process.exit(2);}
const stamp=new Date().toISOString().replace(/[^0-9]/g,'')+'-'+Math.random().toString(36).slice(2,8);
const folder=path.resolve('Test_Results','playwright',stamp);fs.mkdirSync(folder,{recursive:true});
const cli=path.resolve('node_modules','@playwright','test','cli.js');
const result=spawnSync(process.execPath,[cli,'test',...process.argv.slice(2)],{stdio:'inherit',env:{...process.env,PW_REPORT_DIR:path.join(folder,'html'),PW_JSON:path.join(folder,'results.json'),PW_ARTIFACTS:path.join(folder,'artifacts')}});
console.log('Results: '+folder);process.exit(result.status??1);
