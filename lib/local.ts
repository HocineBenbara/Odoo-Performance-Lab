import fs from 'node:fs';
import {type Fixtures} from './erp';
export function fixtures():Fixtures|undefined {
  return fs.existsSync('private/qa-fixtures.json')?JSON.parse(fs.readFileSync('private/qa-fixtures.json','utf8')):undefined;
}
export function unique(){return 'QA-PERF-'+Date.now()+'-'+Math.random().toString(36).slice(2,9);}
