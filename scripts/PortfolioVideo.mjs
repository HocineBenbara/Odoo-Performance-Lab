import {chromium} from 'playwright';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const [demo,run]=process.argv.slice(2);
assert(/^Test_Results\/videos\/\d+-[\w-]+$/.test(demo));
assert(/^Test_Results\/k6\/endurance-\d+-\d+$/.test(run));
const result=JSON.parse(fs.readFileSync(run+'/endurance.json'));

const browser=await chromium.launch();
const out=fs.mkdtempSync('Test_Results/videos/portfolio-');
const clips=[];
const fmt=x=>x.toLocaleString('fr-FR',{maximumFractionDigits:2});
const ff=(...args)=>execFileSync('ffmpeg',['-nostdin','-hide_banner','-loglevel','error','-n',...args],{stdio:'inherit'});
try{
  const screen=await browser.newPage({viewport:{width:1920,height:1080}});
  const report=await browser.newPage({viewport:{width:1280,height:1800}});
  await report.goto(pathToFileURL('Test_Results/portfolio.html').href);
  const data=await report.evaluate(()=>data);
  assert(data.share&&data.comparison.length===4&&!data.demos.length);
  const functional=data.cases.filter(c=>c[0]?.status==='PASS').length;
  const [before,after]=data.comparison.filter(x=>x.profile==='Constant').map(x=>x.stats.map(a=>a[1]));
  const gain=fmt((1-after[1]/before[1])*100);
  const table=report.locator('table').first();
  await table.screenshot({path:out+'/cases.png'});
  const cases='data:image/png;base64,'+fs.readFileSync(out+'/cases.png','base64');
  const compare=(i,label)=>'<div class="label">'+label+'</div>'+[before,after].map((a,k)=>'<div class="row"><div>'+(k?'2 workers':'0 worker')+'</div><strong>'+fmt(a[i])+'</strong></div><div class="rail"><div style="width:'+100*a[i]/Math.max(before[i],after[i])+'%"></div></div>').join('');
  const metric=(value,caption)=>'<div class="metric"><strong>'+value+'</strong><div>'+caption+'</div></div>';
  const slides=[
    [10,'ÉTUDE DE CAS','Odoo 19','Que se passe-t-il quand les lectures arrivent plus vite que le serveur ne répond ?',metric('−'+gain+' %','P95 HTTP médian à charge identique')+metric('0 → 2','workers Odoo')],
    [12,'PLAYWRIGHT','Cas de test',functional+' cas réussis sur '+data.cases.length+'. Le rapport réunit les dernières validations de plusieurs sessions.','<img src="'+cases+'">'],
    [12,'PLAYWRIGHT','Trois preuves','Les contrôles vérifient aussi les effets des opérations dans la base QA.',metric('TC007','Total TTC recalculé')+metric('TC010','Variation exacte du stock')+metric('TC015','Devis créé en UI et relu par RPC')],
    [12,'K6 · EXTRAIT RÉEL','Charge en direct','Extrait de la démonstration Load. Les comparaisons ont été effectuées sans capture vidéo.','', 'k6',58],
    [12,'GRAFANA · EXTRAIT RÉEL','Latence et débit','Le tableau Grafana restitue la même démonstration. Les courbes proviennent d’InfluxDB.','', 'grafana',4],
    [12,'DIAGNOSTIC','Temps serveur','Avant correction, les délais hors SQL dominent. Aucun verrou en attente n’a été observé pendant les trois paliers.',metric('Odoo','Journaux RPC et ressources Docker')+metric('PostgreSQL','Verrous et pg_stat_statements')+metric('Windows','CPU et mémoire de l’hôte et de k6')],
    [12,'COMPARAISON','Latence','À 80 itérations/s, le P95 baisse de '+gain+' %. Les chiffres sont les médianes de trois essais de chaque côté.',compare(1,'P95 HTTP · millisecondes')],
    [12,'COMPARAISON','Débit servi','Le nombre médian de départs manqués passe de '+fmt(before[3])+' à '+fmt(after[3])+'. Une itération peut générer plusieurs requêtes.',compare(0,'Requêtes HTTP par seconde')],
    [12,'COMPROMIS','Coût mémoire','Les deux workers demandent davantage de mémoire. Il faut en tenir compte pour dimensionner le serveur.',compare(5,'Mémoire Odoo · Mio')],
    [14,'ENDURANCE · 20 MIN',result.exitCode===0?'Seuils tenus':'Seuil manqué',result.pool+' VU disponibles, '+result.rate+' itérations/s. '+result.slices.reduce((n,x)=>n+x.httpErrors,0)+' erreurs HTTP. P99 de '+fmt(result.p99)+' ms.',metric(fmt(result.requests),'requêtes HTTP mesurées')+metric(fmt(result.p95)+' ms','P95 HTTP sur la phase active')+metric(fmt(result.slices.reduce((n,x)=>n+x.dropped,0)),'départs manqués')]
  ];
  for(const [i,[seconds,section,title,text,content,video,offset]] of slides.entries()){
    const png=out+'/card'+i+'.png';
    await screen.setContent(`<!doctype html><meta charset="utf-8"><style>
    *{box-sizing:border-box}body{margin:0;background:radial-gradient(circle at 85% 10%,#19465a,#0b1d32 65%);color:#f0f6fb;font:36px/1.36 "Segoe UI",sans-serif;padding:65px 90px}
    header,footer{display:flex;justify-content:space-between;align-items:center;font-size:26px;font-weight:600;letter-spacing:4px;color:#73e7ce}
    header{border-bottom:1px solid #376173;padding-bottom:28px}
    main{height:820px;display:grid;align-items:center;grid-template-columns:650px 1000px;gap:80px}
    h1{font-size:76px;line-height:1.08;letter-spacing:-3px;margin:25px 0 40px}p{color:#c6d8e6;margin:0;font-size:37px}
    small,.label{color:#77e7cf;font-weight:600;letter-spacing:2px;font-size:28px}
    article{background:#14364c;padding:50px;border-radius:30px;max-height:800px}
    .metric{padding:24px 0;font-size:32px}.metric+.metric{border-top:1px solid #426174}
    strong{color:#80efd1;font-size:65px;line-height:1.2;font-weight:650}
    .row{display:flex;justify-content:space-between;align-items:center;margin-top:50px}
    .rail{background:#0c263e;height:30px;margin:15px 0 55px}.rail div{height:100%;background:#87a8bf}.rail:last-child div{background:#51dabe}
    img{width:100%;max-height:695px;object-fit:contain}footer{color:#acc8d6;border-top:1px solid #376173;padding-top:24px;font-size:24px}
    </style><header><span>QA AUTOMATION &nbsp; / &nbsp; PERFORMANCE</span><span>ODOO 19</span></header>
    <main><aside><small>${section}</small><h1>${title}</h1><p>${text}</p></aside><article>${content}</article></main>
    <footer><span>PLAYWRIGHT &nbsp; · &nbsp; K6 &nbsp; · &nbsp; GRAFANA</span><span>${String(i+1).padStart(2,'0')} / 10</span></footer>`);
    assert(await screen.evaluate(()=>document.body.scrollHeight<=1080&&document.body.scrollWidth<=1920));
    await screen.screenshot({path:png});
    const source=['-loop','1','-framerate','25','-i',png];
    if(video)source.push('-ss',String(offset),'-i',demo+'/'+video+'.webm');
    const filter=(video?'[1:v]scale=1000:626,setpts=PTS-STARTPTS[clip];[0:v][clip]overlay=820:220,':'[0:v]')+
      'drawbox=x=0:y=1070:w=1920:h=10:color=0x254b5d:t=fill[base];color=c=0x67ebc9:s=1920x10:r=25[bar];[base][bar]overlay=x=-1920+1920*t/'+seconds+':y=1070,format=yuv420p';
    ff(...source,'-filter_complex',filter,'-an','-frames:v',String(seconds*25),'-c:v','libx264','-threads','4','-preset','veryfast','-crf','17',out+'/'+i+'.mp4');
    clips.push("file '"+i+".mp4'");
  }
}finally{await browser.close()}
fs.writeFileSync(out+'/list.txt',clips.join('\n'));
ff('-f','concat','-safe','1','-i',out+'/list.txt','-c','copy','-movflags','+faststart',out+'/odoo-qa.mp4');
console.log(out);
