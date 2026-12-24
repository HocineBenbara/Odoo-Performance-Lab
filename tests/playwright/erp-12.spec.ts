import {test} from '@playwright/test';
import {CASES,allowed,config,getCompany,runCase,type CaseId} from '../../lib/erp';
import {PwERP} from '../../lib/pw-erp';
import {fixtures,unique} from '../../lib/local';
import {OdooPage} from '../../pages/OdooPage';
async function rpcCase(id:CaseId){
  const f=fixtures();
  test.skip(!allowed(id,process.env),'Explicit write/export opt-in required');
  test.skip(['TC007','TC008','TC009','TC010','TC011','TC012'].includes(id)&&!f,'Prepare fixtures first');
  const c=config(process.env),api=await PwERP.open(c);
  if(f&&f.db!==c.db){await api.close();throw new Error('Fixture database mismatch; prepare fixtures again');}
  try{
    await api.auth();const company=await getCompany(api,c.company);
    await test.step('Business assertion via authenticated HTTP / RPC',()=>runCase(id,api,company,f,unique(),process.env));
  }finally{await api.close();}
}
for(const [id,name,category] of CASES){
  const title=id+' - '+name;
  if(id==='TC001'||id==='TC002'){
    test(title,{tag:['@'+category]},async({page})=>{
      const c=config(process.env),odoo=new OdooPage(page);
      await test.step('Browser login',()=>odoo.login(c));
      if(id==='TC001'){await test.step('Browser logout',()=>odoo.logout());return;}
      await test.step('Contacts search UI',async()=>{await odoo.openApp('Contacts');await odoo.searchContact(process.env.QA_CONTACT_SEARCH||'Azure Interior');});
      await rpcCase(id);
    });
  }else test(title,{tag:['@'+category]},async()=>{await rpcCase(id);});
}
