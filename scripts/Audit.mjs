import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {parseEnv} from 'node:util';
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).split('\0').filter(Boolean);
const files=git('ls-files','-z','--cached','--others','--exclude-standard');
const secrets=['.env','.env.qa'].filter(p=>fs.existsSync(p)).flatMap(p=>Object.entries(parseEnv(fs.readFileSync(p,'utf8'))).filter(([k,v])=>/PASSWORD|TOKEN|LOGIN|COMPANY|SECRET/.test(k)&&v.length>=5).map(([,v])=>v));
const bad=files.filter(p=>{
  if(/^(?:private\/|Test_Results\/|odoo_conf\.txt$|\.env(?!.*\.example$))/i.test(p))return true;
  const s=fs.readFileSync(p,'utf8');
  return secrets.some(value=>s.includes(value))||/-----BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY-----|gh[pousr]_[\w]{30,}|github_pat_[\w]{40,}|https?:\/\/[^/\s:]+:[^/\s]+@/.test(s);
});
console.log(files.length,'files checked;',bad.length,'flagged');
if(bad.length){console.error(bad);process.exitCode=1}
