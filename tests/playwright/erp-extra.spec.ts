import {test,expect,request} from '@playwright/test';
import {config,getCompany} from '../../lib/erp';
import {PwERP} from '../../lib/pw-erp';
import {fixtures} from '../../lib/local';
test.use({trace:'off',screenshot:'off'});
test.describe('Playwright only',()=>{
  // RPC payloads can carry credentials. Keep raw traces off for these cases.

  test('TC013 - Reject invalid password',async()=>{
    const c=config(process.env);

    const client=await request.newContext({baseURL:c.url});
    try{
      const response=await client.post('/web/session/authenticate',{data:{jsonrpc:'2.0',id:1,method:'call',params:{db:c.db,login:c.login,password:crypto.randomUUID()}}});
      const body=await response.json();
      expect(response.status()).toBe(200);
      expect(body.error?.data?.name).toBe('odoo.exceptions.AccessDenied');
      expect(Boolean(body.result?.uid)).toBe(false);
    }finally{await client.dispose()}
  });

  test('TC014 - Deny access to system parameters',async()=>{
    test.skip(process.env.ALLOW_WRITES!=='1','Explicit opt-in required');
    const c=config(process.env);
    if(process.env.QA_LIMITED_LOGIN&&process.env.QA_LIMITED_PASSWORD){
      c.login=process.env.QA_LIMITED_LOGIN;c.password=process.env.QA_LIMITED_PASSWORD;
    }
    const api=await PwERP.open(c);
    try{
      await api.auth();
      // Request only a count for an impossible id, never a configuration value.
      await expect(api.rpc('ir.config_parameter','search_count',[[['id','=',-1]]],{},'TC014'))
        .rejects.toThrow(/^Odoo RPC error: odoo\.exceptions\.AccessError$/);
    }finally{await api.close()}
  });

  test('TC015 - Create quotation in UI and verify via RPC',async({page})=>{
    page.setDefaultTimeout(15000);
    const f=fixtures(),c=config(process.env);
    test.skip(process.env.ALLOW_WRITES!=='1'||!f,'Requires opt-in and fixtures');
    if(!f||f.db!==c.db)throw Error('Fixture mismatch');

    // The page context has no baseURL, so authenticate through the full URL.
    const login=await page.request.post(c.url+'/web/session/authenticate',{data:{jsonrpc:'2.0',method:'call',id:1,params:{db:c.db,login:c.login,password:c.password}}});
    expect(Boolean((await login.json()).result?.uid)).toBe(true);
    const verify=await PwERP.open(c);
    try{
      await verify.auth();
      expect(await getCompany(verify,c.company)===f.company).toBe(true);
      const read=async(model:string,id:number,fields:string[])=>(await verify.rpc(model,'read',[[id]],{fields},'TC015'))[0];
      const partner=await read('res.partner',f.customer,['name']);
      const product=await read('product.product',f.products[0],['default_code']);
      await page.goto(c.url+'/odoo/sales/new');
      const choose=async(selector:string,value:string)=>{
        const input=page.locator(selector).first();
        await input.fill(value);
        await page.locator('.o-autocomplete--dropdown-item').filter({hasText:value}).first().click();
      };
      await choose('[name="partner_id"] input',partner.name);
      const grid=page.locator('[name="order_line"]');
      await grid.locator('.o_field_x2many_list_row_add a').first().click();
      await choose('[name="order_line"] .o_selected_row [name="product_template_id"] input,[name="order_line"] .o_selected_row [name="product_id"] input',product.default_code);
      await page.locator('.o_form_sheet').first().click({position:{x:10,y:10}});
      const saved=page.waitForResponse(r=>r.url().endsWith('/sale.order/web_save')&&r.request().method()==='POST');
      await page.locator('.o_form_button_save').click();
      const id=(await (await saved).json()).result?.[0]?.id;
      expect(Number.isInteger(id)&&id>0).toBe(true);
      const quote=await read('sale.order',id,['state','company_id','partner_id','order_line']);
      expect(quote.state==='draft'&&quote.company_id[0]===f.company&&quote.partner_id[0]===f.customer&&quote.order_line.length===1).toBe(true);
      const line=await read('sale.order.line',quote.order_line[0],['product_id','product_uom_qty']);
      expect(line.product_id[0]===f.products[0]&&line.product_uom_qty===1).toBe(true);
    }finally{await verify.close()}
  });
});
