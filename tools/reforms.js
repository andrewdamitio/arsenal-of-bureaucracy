// What each reform is worth. Two measurements:
//   node reforms.js delays [scenario]
//       No randomness. For every plant the game offers, the planned weeks and the expected weeks lost to problems (chance ×
//       default wait), today and with each reform passed, alone and all together, by class of problem.
//   node reforms.js bots [seeds=6] [parallel=8] [ids]
//       The builder bot plays each scenario to 2035 with each reform passed for free in January 2027 (an upper bound: no
//       Political Capital, no wait for Congress or implementation) and without it, on the same seeds. Reports the paired
//       difference in target progress (mean share of each target reached), the campaign test, the production share and
//       plants finished, with the standard error over the pairs; * marks a difference larger than twice its error.
//       A reform that changes the bot's choices sends the game down another random path, so all reforms share the luck of the
//       games without reforms (one run had nearly every reform ahead in Taiwan and behind on the Eastern Flank): treat a few
//       points as noise. The 'vs rest' column takes that shared luck out: it compares each reform with the average of the
//       other single-reform games on the same seed, so read it first. Results are kept in out/reforms/, so a rerun skips games already played (delete the folder after changing the model).
// The point is to report what the model says, not to tune it: reform sizes follow their sources (see the reform descriptions).
const {DEFAULT_HTML,CHROME,OUT}=require('./_env');
const fs=require('fs'),path=require('path'),{spawn}=require('child_process');
const IDS=['ceDefense','needAct','dpaMin','ibfPerm','dpaFund','pricefloor','multiyear','acq','ota','r2rReform','antitrust','saws','pubYards','energSrc','seekCommon','cotsAlloc','workforce','expertVisa','slep','readiness','itarReform','jonesReform','byrnes','crAnomaly','qualReform','tariffExempt','acqWorkforce',
 'rWOTUS','rNSR','rFAST','rJETO','rQData','rConcQual','rITAR','rAffil','rMSP','rKnown'];
const SC=['taiwan','flank','cutoff','open'];
const mode=process.argv[2]||'delays';

async function delays(scen){
 const {chromium}=require('playwright-core');const b=await chromium.launch({executablePath:CHROME});const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.addInitScript(()=>{let a=1;Math.random=function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};try{localStorage.clear()}catch(e){}});
 await p.goto('file:///'+DEFAULT_HTML);await p.waitForTimeout(700);
 const res=await p.evaluate(({scen,IDS})=>{
  newGame('US');S.modal=null;chooseScen(scen);S.modal=null;S.queue=[];S.sim=1;const base=JSON.stringify(S);
  const defs=PROJECTS.filter(d=>d.dur&&(!d.fac||d.fac.includes('US')));
  const owait=o=>{const os=o.o||[];const k=defOpt(o);return os[k>=0?k:0]?.wait||0};
  const meas=()=>{PJC.clear();let pw=0,ow=0;const LY={};
   for(const d of defs){pw+=planDur(d).reduce((a,x)=>a+x,0);for(const o of OBSTACLES){const i=STAGES.indexOf(o.stage);if(i<0||!d.dur[i])continue;const c=obsChance(o,d);if(c>0){const v=Math.min(1,c)*owait(o)*waitMult(o,d);ow+=v;LY[o.layer]=(LY[o.layer]||0)+v}}}
   return {pw:pw/defs.length,ow:ow/defs.length,LY}};
  const out={base:meas()};
  for(const id of ['ALL',...IDS]){S=JSON.parse(base);PJC.clear();if(id==='ALL'){for(const j of IDS)if(j!=='rAffil')cfPass(j)}else cfPass(id);out[id]=meas()}
  return out},{scen,IDS});
 await b.close();if(errs.length)console.log('page errors:',errs.slice(0,3));
 const B=res.base,tot=Object.values(B.LY).reduce((a,x)=>a+x,0),A=res.ALL;
 console.log(`${scen}: an average plant is planned at ${B.pw.toFixed(0)} weeks and expects ${B.ow.toFixed(0)} weeks of problems.`);
 console.log(`All reforms (but the Affiliates Rule): planned ${A.pw.toFixed(0)}, problems ${A.ow.toFixed(0)}.\n`);
 console.log('class'.padEnd(9),'share of problem weeks','  cut by all','  cut by each reform');
 for(const k of Object.keys(B.LY).sort((x,y)=>B.LY[y]-B.LY[x])){const who=IDS.filter(i=>(res[i].LY[k]||0)<B.LY[k]*.97).map(i=>`${i} ${Math.round((1-(res[i].LY[k]||0)/B.LY[k])*100)}%`);
  console.log(k.padEnd(9),(Math.round(B.LY[k]/tot*100)+'%').padStart(8),' '.repeat(14),(Math.round((1-(A.LY[k]||0)/B.LY[k])*100)+'%').padStart(4),'   ',who.join(', '))}
 console.log('\nreform'.padEnd(15),'planned wk','problem wk');
 for(const i of IDS.sort((x,y)=>(res[x].pw+res[x].ow)-(res[y].pw+res[y].ow))){const d=res[i];if(Math.abs(d.pw-B.pw)+Math.abs(d.ow-B.ow)<.05)continue;console.log(i.padEnd(14),(d.pw-B.pw).toFixed(1).padStart(10),(d.ow-B.ow).toFixed(1).padStart(10))}
}

function start(id){if(id==='base')return '';if(id==='all')return `for(const id of ${JSON.stringify(IDS.filter(i=>i!=='rAffil'))})cfPass(id)`;return `cfPass('${id}')`}
const DUMP="(()=>{const sc=SCD[S.scen],ms=sc?sc.mand.map(m=>{const x=mandVal(m),t=x.t??m.tgt;return {n:m.n,v:x.v,t,f:Math.min(1,x.v/Math.max(t,1e-9)),ok:x.ok}}):[];return {pv:ms.length?ms.reduce((a,x)=>a+x.f,0)/ms.length:null,met:ms.filter(x=>x.ok).length,tv:S.scenRes?.test?.v,share:+(raceIdx(susR().out)*100).toFixed(2)}})()";
async function bots(seeds,par,ids){
 const dir=path.join(OUT,'reforms');if(!fs.existsSync(dir))fs.mkdirSync(dir);
 const jobs=[];for(const id of ['base','all',...ids])for(const s of SC)for(let e=1;e<=seeds;e++){const f=path.join(dir,`${id}_${s}_${e}.json`);if(!fs.existsSync(f))jobs.push({id,s,e,f})}
 console.log(`${jobs.length} games to play (${par} at a time)…`);let done=0;
 const run=j=>new Promise(r=>{const c=spawn(process.execPath,[path.join(__dirname,'bots.js'),'builder',String(j.e),j.s],{env:{...process.env,AOB_START:start(j.id),AOB_DUMP:DUMP,AOB_QUIET:'1',AOB_TAG:'ref_'+j.id},stdio:'ignore'});
  c.on('exit',()=>{const o=path.join(OUT,`bot_builder_${j.s}_${j.e}_ref_${j.id}.json`);if(fs.existsSync(o))fs.renameSync(o,j.f);if(++done%25===0)console.log(`  ${done} of ${jobs.length}`);r()})});
 const q=[...jobs];await Promise.all(Array.from({length:par},async()=>{while(q.length)await run(q.shift())}));
 const get=(id,s,e)=>{const f=path.join(dir,`${id}_${s}_${e}.json`);if(!fs.existsSync(f))return null;const x=JSON.parse(fs.readFileSync(f));const d=x.dump||{},L=x.marks.at(-1);return {pv:d.pv*100,tv:(d.tv??0)*100,share:d.share,fin:L.finished,met:d.met}};
 const st=a=>{const n=a.length,m=a.reduce((x,y)=>x+y,0)/n,sd=Math.sqrt(a.reduce((x,y)=>x+(y-m)**2,0)/Math.max(1,n-1));return {m,se:sd/Math.sqrt(n),n}};
 const rows=['all',...ids].map(id=>{const r={id,sc:{}},A={pv:[],tv:[],share:[],fin:[],met:[]};for(const s of SC){const v=[];for(let e=1;e<=seeds;e++){const b=get('base',s,e),x=get(id,s,e);if(!b||!x)continue;for(const k in A)A[k].push(x[k]-b[k]);v.push(x.pv-b.pv)}if(v.length)r.sc[s]=st(v)}for(const k in A)r[k]=st(A[k]);
  const w=[];for(const s of SC)for(let e=1;e<=seeds;e++){const x=get(id,s,e),o=ids.filter(i=>i!==id).map(i=>get(i,s,e)).filter(Boolean);if(x&&o.length)w.push(x.pv-o.reduce((a,g)=>a+g.pv,0)/o.length)}r.rest=w.length?st(w):{m:0,se:0};return r}).sort((a,b)=>b.pv.m-a.pv.m);
 const f=(x,w=6)=>((x>=0?'+':'')+x.toFixed(1)).padStart(w),sig=x=>Math.abs(x.m)>2*x.se?'*':' ';
 console.log('\nreform'.padEnd(15),'target pts  ±err    vs rest  ±err   test pts   share   plants   met | target pts by scenario:',SC.join(' '));
 for(const r of rows)console.log(r.id.padEnd(14),f(r.pv.m),'±'+r.pv.se.toFixed(1).padEnd(4)+sig(r.pv),f(r.rest.m,8)+' ±'+r.rest.se.toFixed(1).padEnd(4)+sig(r.rest),f(r.tv.m,8)+sig(r.tv),f(r.share.m,7)+sig(r.share),f(r.fin.m,7)+sig(r.fin),f(r.met.m,5),' |',SC.map(s=>r.sc[s]?f(r.sc[s].m,6)+sig(r.sc[s]):'').join(''));
 for(const s of SC){const v=[];for(let e=1;e<=seeds;e++){const b=get('base',s,e);if(b)v.push(b)}if(!v.length)continue;const q=k=>st(v.map(x=>x[k]));console.log(`without reforms, ${s}: target progress ${q('pv').m.toFixed(1)} (seed spread ±${(q('pv').se*Math.sqrt(v.length)).toFixed(1)}), test ${q('tv').m.toFixed(1)}, plants ${q('fin').m.toFixed(1)}, targets met ${q('met').m.toFixed(2)}`)}
}
(async()=>{if(mode==='delays')await delays(process.argv[3]||'taiwan');
 else if(mode==='bots')await bots(+(process.argv[3]||6),+(process.argv[4]||8),process.argv[5]?process.argv[5].split(','):IDS);
 else console.log('usage: node reforms.js delays [scenario] | bots [seeds] [parallel] [ids]')})();
