// Shared, transport-independent business operations / Opérations métier partagées.
export type Row = Record<string, any>;
export type Config = {url:string; db:string; login:string; password:string; company:string};
export type Fixtures = {db:string; company:number; customer:number; supplier:number; products:number[]; uom:number; quote:number; incoming:number; source:number; destination:number; saleUom:string; purchaseUom:string; moveUom:string; moveName:boolean; movePicked:boolean};
export interface ERP {
  auth(): Promise<number>;
  logout(): Promise<void>;
  rpc(model:string, method:string, args:any[], kwargs:Row, tag:string): Promise<any>;
  download(kind:'pdf'|'xlsx', id:number, tag:string): Promise<{bytes:Uint8Array; type:string}>;
}
export function insist(value:any, message:string): asserts value { if (!value) throw new Error(message); }
export function config(env:Record<string,string|undefined>): Config {
  const c={url:(env.ODOO_URL||'http://localhost:8069').replace(/\/$/,''),
    db:env.ODOO_DB||'odoo_perf', login:env.ODOO_LOGIN||'',
    password:env.ODOO_PASSWORD||'', company:env.ODOO_COMPANY||''};
  insist(/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(c.url),'Only a local HTTP lab is allowed / Laboratoire local uniquement');
  insist(c.login&&c.company,'Set ODOO_LOGIN and ODOO_COMPANY');
  insist(c.password,'Set ODOO_PASSWORD in this terminal / Définir ODOO_PASSWORD');
  return c;
}
export const CASES = [
 ['TC001','Login / Logout','auth'],['TC002','Contact list and search','read'],
 ['TC003','Sales orders and search','read'],['TC004','Stock availability','read'],
 ['TC005','CRM pipeline','read'],['TC006','Create customer','write'],
 ['TC007','Create quotation (2 items)','write'],['TC008','Confirm sales order','write'],
 ['TC009','Create purchase order','write'],['TC010','Validate stock receipt','write'],
 ['TC011','Generate quotation PDF','report'],['TC012','Export sales XLSX','report']
] as const;
export type CaseId = typeof CASES[number][0];
export function allowed(id:CaseId, env:Record<string,string|undefined>) {
  const c=CASES.find(x=>x[0]===id)!;
  return (c[2]!=='write'||env.ALLOW_WRITES==='1') && (id!=='TC012'||env.ALLOW_EXPORTS==='1');
}
export function context(company:number) {return {allowed_company_ids:[company],lang:'en_US',tracking_disable:true,mail_create_nosubscribe:true,mail_notrack:true};}
export async function getCompany(api:ERP, name:string) {
  const rows=await api.rpc('res.company','search_read',[[['name','=',name]]],{fields:['id','name'],limit:2},'setup');
  insist(rows.length===1,'QA company not uniquely found');
  return rows[0].id as number;
}
export async function runCase(id:CaseId, api:ERP, company:number, f:Fixtures|undefined, key:string, env:Record<string,string|undefined>) {
  insist(allowed(id,env),'Scenario not enabled');
  insist(/^QA-PERF-[A-Za-z0-9_-]+$/.test(key),'Invalid synthetic test key');
  const call=(m:string,n:string,a:any[],kw:Row={})=>api.rpc(m,n,a,{...kw,context:context(company)},id);
  const search=(m:string,d:any[],fields:string[],limit=30)=>call(m,'search_read',[d],{fields,limit});
  const scoped=(extra:any[]=[])=>[['company_id','=',company],...extra];
  const read=async(m:string,record:number,fields:string[])=>{const r=await call(m,'read',[[record]],{fields});insist(r.length===1,'Expected record');return r[0];};
  const create=async(m:string,v:Row)=>{const record=await call(m,'create',[v]);insist(Number.isInteger(record)&&record>0,'Missing created ID');return record as number;};
  const fixture=()=>{insist(f&&f.company===company&&f.db===(env.ODOO_DB||'odoo_perf'),'Prepare dedicated fixtures for this database/company first');return f;};
  const quote=async()=>{
    const q=fixture();
    const lines=q.products.slice(0,2).map((p,i)=>[0,0,{product_id:p,product_uom_qty:i+1,price_unit:10*(i+1),[q.saleUom]:q.uom}]);
    insist(lines.length===2,'Two test products required');
    const record=await create('sale.order',{partner_id:q.customer,company_id:company,client_order_ref:key,order_line:lines});
    const r=await read('sale.order',record,['state','order_line','client_order_ref','amount_total','currency_id','amount_tax','amount_untaxed']);
    insist(r.state==='draft'&&r.order_line.length===2&&r.client_order_ref===key&&r.amount_total>0,'Quotation verification failed');
    if(id==='TC007'){
      const {rounding}=await read('res.currency',r.currency_id[0],['rounding']);
      insist(rounding>0,'Invalid currency precision');
      const units=(amount:number)=>Math.round(amount/rounding);
      const saved:Row[]=await call('sale.order.line','read',[r.order_line],{fields:['product_id','product_uom_qty','price_unit','tax_ids']});
      const taxIds=[...new Set<number>(saved.flatMap(l=>l.tax_ids))];
      const taxes:Row[]=taxIds.length?await call('account.tax','read',[taxIds],{fields:['amount','amount_type','price_include','include_base_amount']}):[];
      insist(taxes.length===taxIds.length&&taxes.every(t=>t.amount_type==='percent'&&!t.price_include&&!t.include_base_amount),'Fixture needs simple tax-exclusive percentage taxes');
      let net=0,tax=0;
      for(const [, ,expected] of lines as [number,number,Row][]){
        const line=saved.find(l=>l.product_id[0]===expected.product_id);
        insist(line&&line.price_unit===expected.price_unit&&line.product_uom_qty===expected.product_uom_qty,'Quotation line mismatch');
        const base=expected.product_uom_qty*expected.price_unit;
        net+=units(base);
        for(const t of taxes)if(line!.tax_ids.includes(t.id))tax+=units(base*t.amount/100);
      }
      insist(units(r.amount_untaxed)===net&&units(r.amount_tax)===tax&&units(r.amount_total)===net+tax,'Incorrect quotation amount including tax');
    }
    return record;
  };
  switch(id) {
    case 'TC001': {
      const uid=await api.auth();insist(uid>0,'Authentication failed');await api.logout();return;
    }
    case 'TC002': {
      const list=await search('res.partner',['|',['company_id','=',false],['company_id','=',company]],['id','name']);
      insist(list.length>0,'No accessible contacts');
      const match=await search('res.partner',[['id','=',list[0].id],['name','ilike',list[0].name]],['id','name']);
      insist(match[0]?.id===list[0].id,'Contact search failed');return;
    }
    case 'TC003': {
      // Read accessible demo orders first; no writes or dependency on prepared fixtures.
      let list=await search('sale.order',scoped(),['id','name','state','amount_total']);
      if (!list.length) list=await search('sale.order',[],['id','name','state','amount_total']);
      insist(list.length>0,'No accessible sales orders; prepare a demo quotation');
      const r=await search('sale.order',[['id','=',list[0].id],['name','ilike',list[0].name]],['id','name','state','amount_total']);
      insist(r[0]?.id===list[0].id&&typeof r[0].amount_total==='number','Sales search failed');return;
    }
    case 'TC004': {
      const list=await search('product.product',f?[['id','in',f.products]]:[['sale_ok','=',true]],['id','display_name','qty_available','virtual_available']);
      insist(list.length>0&&list.every((p:Row)=>Number.isFinite(p.qty_available)&&Number.isFinite(p.virtual_available)),'Stock quantities missing');return;
    }
    case 'TC005': {
      const leads=await search('crm.lead',[['type','=','opportunity']],['id','name','stage_id','expected_revenue','probability'],100);
      insist(Array.isArray(leads)&&leads.every((x:Row)=>typeof x.expected_revenue==='number'),'CRM pipeline unreadable');
      // Empty pipeline is a valid result; aggregate a bounded sample (not a full report).
      const total=leads.reduce((s:number,x:Row)=>s+x.expected_revenue,0);
      insist(Number.isFinite(total),'CRM aggregate invalid');return;
    }
    case 'TC006': {
      const record=await create('res.partner',{name:key,is_company:true,company_id:company});
      const r=await read('res.partner',record,['name','is_company','company_id']);
      insist(r.name===key&&r.is_company&&r.company_id[0]===company,'Customer not persisted');return;
    }
    case 'TC007': await quote();return;
    case 'TC008': {
      const record=await quote();await call('sale.order','action_confirm',[[record]]);
      const r=await read('sale.order',record,['state','client_order_ref']);
      insist(r.state==='sale'&&r.client_order_ref===key,'Sales confirmation failed');return;
    }
    case 'TC009': {
      const q=fixture();
      const record=await create('purchase.order',{partner_id:q.supplier,company_id:company,partner_ref:key,
        order_line:[[0,0,{product_id:q.products[0],product_qty:2,price_unit:8,[q.purchaseUom]:q.uom,date_planned:new Date().toISOString().slice(0,19).replace('T',' ')}]]});
      const r=await read('purchase.order',record,['state','partner_ref','order_line']);
      insist(r.state==='draft'&&r.partner_ref===key&&r.order_line.length===1,'Purchase RFQ not persisted');return;
    }
    case 'TC010': {
      const q=fixture();
      const stock=async()=>{
        const rows:Row[]=await call('stock.quant','search_read',[scoped([['location_id','=',q.destination],['product_id','=',q.products[0]]])],{fields:['quantity']});
        return rows.reduce((n,row)=>n+row.quantity,0);
      };
      const before=await stock();
      const move:Row={product_id:q.products[0],product_uom_qty:1,[q.moveUom]:q.uom,location_id:q.source,location_dest_id:q.destination};
      if(q.moveName)move.name=key;
      const record=await create('stock.picking',{picking_type_id:q.incoming,location_id:q.source,location_dest_id:q.destination,origin:key,company_id:company,partner_id:q.supplier,move_ids:[[0,0,move]]});
      await call('stock.picking','action_confirm',[[record]]);await call('stock.picking','action_assign',[[record]]);
      const p=await read('stock.picking',record,['move_ids','origin']);
      insist(p.origin===key&&p.move_ids.length===1,'Unexpected stock move');
      const values:Row={quantity:1};if(q.movePicked)values.picked=true;
      await call('stock.move','write',[p.move_ids,values]);
      await call('stock.picking','button_validate',[[record]]);
      const r=await read('stock.picking',record,['state','origin']);
      insist(r.state==='done'&&r.origin===key,'Receipt not done; inspect any Odoo validation wizard');
      insist(await stock()===before+values.quantity,'Incorrect stock change at destination');return;
    }
    case 'TC011':case 'TC012': {
      const q=fixture();const kind=id==='TC011'?'pdf':'xlsx';
      const r=await api.download(kind,q.quote,id);
      const magic=Array.from(r.bytes.slice(0,4)).map(x=>String.fromCharCode(x)).join('');
      insist(r.bytes.length>100&&(kind==='pdf'?magic==='%PDF'&&r.type.includes('pdf'):magic.startsWith('PK')&&r.type.includes('spreadsheet')),'Invalid report file or access denied');return;
    }
  }
}
