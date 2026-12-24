import {expect,type Page} from '@playwright/test';
import {type Config} from '../lib/erp';
export class OdooPage {
  constructor(readonly page:Page){}
  async login(c:Config){
    await this.page.goto(c.url+'/web/login?db='+encodeURIComponent(c.db));
    await this.page.locator('input[name="login"]').fill(c.login);
    await this.page.locator('input[name="password"]').fill(c.password);
    await this.page.getByRole('button',{name:/log in/i}).click();
    await expect(this.page.locator('.o_main_navbar')).toBeVisible({timeout:30000});
    await expect(this.page.locator('.o_main_navbar')).toContainText(c.company);
  }
  async logout(){
    // Odoo has changed menu accessibility names; use its user-menu container.
    await this.page.locator('.o_user_menu button, .o_user_menu .dropdown-toggle').first().click();
    await this.page.getByText('Log out',{exact:true}).click();
    await expect(this.page.locator('input[name="login"]')).toBeVisible();
  }
  async openApp(name:string){
    await this.page.locator('.o_navbar_apps_menu button, .o_navbar_apps_menu .dropdown-toggle').first().click();
    await this.page.getByText(name,{exact:true}).click();
    await expect(this.page.locator('.o_main_navbar')).toContainText(name);
  }
  async searchContact(name:string){
    const search=this.page.locator('.o_searchview_input');
    await search.fill(name);await search.press('Enter');
    await expect(this.page.locator('.o_searchview_facet')).toContainText(name);
    await expect(this.page.getByText(name,{exact:true}).first()).toBeVisible();
    // Ensure a real contact record is present, not merely the search facet.
    await expect(this.page.locator('.o_data_row, .o_kanban_record').filter({hasText:name}).first()).toBeVisible();
  }
}
