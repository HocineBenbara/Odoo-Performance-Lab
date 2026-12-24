import http from 'k6/http';
import {type ERP,type Config,type Row,insist} from '../../lib/erp.ts';
export class K6ERP implements ERP{
  cfg:Config;
  constructor(c:Config){this.cfg=c;}
  async json(path:string,params:Row,tag:string,allowError=false){
    const r=http.post(this.cfg.url+path,JSON.stringify({jsonrpc:'2.0',method:'call',id:1,params}),{headers:{'Content-Type':'application/json'},tags:{case:tag,name:path},timeout:'30s',responseType:'text'});
    insist(r.status===200,'RPC HTTP failure '+r.status);
    const b=r.json() as any;
    if(b.error){if(allowError)return null;throw new Error('Odoo RPC error: '+(b.error.data?.name||b.error.code||'unknown'));}
    return b.result;
  }
  async auth(){const r=await this.json('/web/session/authenticate',{db:this.cfg.db,login:this.cfg.login,password:this.cfg.password},'TC001');insist(r?.uid,'Authentication failed');return r.uid;}
  async logout(){await this.json('/web/session/destroy',{},'TC001');const r=await this.json('/web/session/get_session_info',{},'TC001',true);insist(!r?.uid,'Session still active');http.cookieJar().clear(this.cfg.url);}
  async rpc(model:string,method:string,args:any[],kwargs:Row,tag:string){return this.json('/web/dataset/call_kw/'+model+'/'+method,{model,method,args,kwargs},tag);}
  async download(kind:'pdf'|'xlsx',id:number,tag:string){
    let r;
    const p={tags:{case:tag,name:kind==='pdf'?'quotation_pdf':'sales_xlsx'},timeout:'60s',responseType:'binary' as const};
    if(kind==='pdf')r=http.get(this.cfg.url+'/report/pdf/sale.report_saleorder/'+id,p);
    else{
      const html=http.get(this.cfg.url+'/odoo',{tags:{case:tag,name:'csrf_page'},responseType:'text'}).body as string;
      const csrf=html.match(/csrf_token\s*[:=]\s*['"]([^'"]+)['"]/)?.[1]||html.match(/name="csrf_token"[^>]*value="([^"]+)"/)?.[1];
      insist(csrf,'CSRF token unavailable');
      r=http.post(this.cfg.url+'/web/export/xlsx',{csrf_token:csrf,data:JSON.stringify({model:'sale.order',fields:[{name:'name',label:'Order'},{name:'state',label:'Status'},{name:'amount_total',label:'Total'}],ids:[id],domain:[['id','=',id]],groupby:[],import_compat:false,context:{lang:'en_US'}})},p);
    }
    insist(r.status===200,'Report HTTP '+r.status);
    return {bytes:new Uint8Array(r.body as ArrayBuffer),type:r.headers['Content-Type']||''};
  }
}
