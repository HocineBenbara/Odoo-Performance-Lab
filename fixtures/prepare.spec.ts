import {test} from '@playwright/test';
import fs from 'node:fs';
import {config,getCompany,context,insist,type Row,type Fixtures} from '../lib/erp';
import {PwERP} from '../lib/pw-erp';
test('Prepare synthetic QA fixtures (explicit write consent)',async()=>{
  insist(process.env.ALLOW_WRITES==='1','Set ALLOW_WRITES=1 to prepare synthetic records');
  const c=config(process.env);const api=await PwERP.open(c);
  try{
    await api.auth();const company=await getCompany(api,c.company);
    const call=(m:string,n:string,a:any[],kw:Row={})=>api.rpc(m,n,a,{...kw,context:context(company)},'fixture');
    const search=(m:string,d:any[],fields:string[],limit=2)=>call(m,'search_read',[d],{fields,limit});
    const fields=(m:string)=>call(m,'fields_get',[],{attributes:['type','selection']});
    const ensure=async(m:string,d:any[],v:Row)=>{
      const rows=await search(m,d,['id']);insist(rows.length<=1,'Duplicated fixture: '+m);
      return rows.length?rows[0].id:await call(m,'create',[v]);
    };
    // Inspect provisioning prerequisites before creating fixture data.
    const incoming=await search('stock.picking.type',[['code','=','incoming'],['warehouse_id.company_id','=',company]],['id','default_location_src_id','default_location_dest_id'],10);
    insist(incoming.length>0,'QA company needs a warehouse and incoming picking type');
    const picking=incoming[0];
    let source=picking.default_location_src_id?.[0];
    if(!source){const r=await search('stock.location',[['usage','=','supplier'],['company_id','=',false]],['id']);insist(r.length===1,'Unique supplier location required');source=r[0].id;}
    const destination=picking.default_location_dest_id?.[0];
    insist(source&&destination,'QA receipt locations missing');
    const [sf,pf,mf,prf]=await Promise.all([fields('sale.order.line'),fields('purchase.order.line'),fields('stock.move'),fields('product.product')]);
    const uomField=(f:Row)=>{const n=f.product_uom_id?'product_uom_id':f.product_uom?'product_uom':'';insist(n,'Missing unit-of-measure field');return n;};
    insist(mf.quantity,'Stock move quantity field missing');
    const saleUom=uomField(sf),purchaseUom=uomField(pf),moveUom=uomField(mf);
    // Synthetic data only; no existing customer/product is changed.
    const partner=async(name:string)=>ensure('res.partner',[['name','=',name],['company_id','=',company]],{name,is_company:true,company_id:company});
    const customer=await partner('QA-PERF-FIXTURE-CUSTOMER');
    const supplier=await partner('QA-PERF-FIXTURE-SUPPLIER');
    const products:number[]=[];
    for(const code of ['QA-PERF-FIXTURE-A','QA-PERF-FIXTURE-B']){
      const values:Row={name:code,default_code:code,company_id:company,sale_ok:true,purchase_ok:true,list_price:10,standard_price:8};
      if(prf.is_storable){values.type='consu';values.is_storable=true;}else{values.type='product';}
      products.push(await ensure('product.product',[['default_code','=',code],['company_id','=',company]],values));
    }
    const productRows=await search('product.product',[['id','in',products]],['id','uom_id'],2);
    const uom=productRows[0]?.uom_id?.[0];
    insist(productRows.length===2&&uom&&productRows.every((r:Row)=>r.uom_id[0]===uom),'Fixture products must share a unit');
    const quote=await ensure('sale.order',[['client_order_ref','=','QA-PERF-FIXTURE-PDF'],['company_id','=',company],['state','=','draft']],
      {company_id:company,partner_id:customer,client_order_ref:'QA-PERF-FIXTURE-PDF',order_line:products.map(p=>[0,0,{product_id:p,product_uom_qty:1,price_unit:10,[saleUom]:uom}])});
    const f:Fixtures={db:c.db,company,customer,supplier,products,uom,quote,incoming:picking.id,source,destination,saleUom,purchaseUom,moveUom,moveName:!!mf.name,movePicked:!!mf.picked};
    fs.mkdirSync('private',{recursive:true});fs.writeFileSync('private/qa-fixtures.json',JSON.stringify(f,null,2)+'\n');
    console.log('QA fixtures prepared. IDs saved locally to private/qa-fixtures.json.');
  }finally{await api.close();}
});
