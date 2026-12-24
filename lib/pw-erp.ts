import {request, type APIRequestContext} from '@playwright/test';
import {type Config,type ERP,type Row,insist} from './erp';
export class PwERP implements ERP {
  constructor(private client:APIRequestContext,private cfg:Config) {}
  static async open(cfg:Config){return new PwERP(await request.newContext({baseURL:cfg.url,timeout:30000}),cfg);}
  async close(){await this.client.dispose();}
  async json(path:string,params:Row,allowError=false) {
    const r=await this.client.post(path,{data:{jsonrpc:'2.0',method:'call',id:1,params}});
    insist(r.ok(),'HTTP RPC error '+r.status());const body=await r.json();
    if(body.error){if(allowError)return null;throw new Error('Odoo RPC error: '+(body.error.data?.name||body.error.code||'unknown'));}
    return body.result;
  }
  async auth(){const r=await this.json('/web/session/authenticate',{db:this.cfg.db,login:this.cfg.login,password:this.cfg.password});insist(r?.uid,'Invalid login');return r.uid;}
  async logout(){await this.json('/web/session/destroy',{});const r=await this.json('/web/session/get_session_info',{},true);insist(!r?.uid,'Session still active');}
  async rpc(model:string,method:string,args:any[],kwargs:Row,_tag:string){return this.json('/web/dataset/call_kw/'+model+'/'+method,{model,method,args,kwargs});}
  async download(kind:'pdf'|'xlsx',id:number,_tag:string){
    let r;
    if(kind==='pdf')r=await this.client.get('/report/pdf/sale.report_saleorder/'+id);
    else{
      const html=await (await this.client.get('/odoo')).text();
      const csrf=html.match(/csrf_token\s*[:=]\s*['"]([^'"]+)['"]/)?.[1]||html.match(/name="csrf_token"[^>]*value="([^"]+)"/)?.[1];
      insist(csrf,'CSRF token unavailable; verify export route');
      r=await this.client.post('/web/export/xlsx',{form:{csrf_token:csrf,data:JSON.stringify({model:'sale.order',fields:[{name:'name',label:'Order'},{name:'state',label:'Status'},{name:'amount_total',label:'Total'}],ids:[id],domain:[['id','=',id]],groupby:[],import_compat:false,context:{lang:'en_US'}})}});
    }
    insist(r.ok(),'Report HTTP '+r.status());return {bytes:new Uint8Array(await r.body()),type:r.headers()['content-type']||''};
  }
}
