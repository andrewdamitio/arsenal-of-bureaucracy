// Decision audit: which pop-up decisions actually change the outcome?
// Plays a game in which every decision takes its default. Each time a decision pop-up with two or more affordable choices comes up,
// it plays every choice to January 2035 on a copy of the game, with the same random stream for every choice, and records how far
// each lands from the default on the score (points of the requirement, averaged over 2027–2035), the January 2035 war test, targets met,
// Political Capital, strain and standing.
//   node audit.js [scenario] [seed] [max per event] [html]
// Results land in out/audit/<scenario>-<seed>.json; `node audit.js report` pools every file there into one table.
const {DEFAULT_HTML,CHROME,OUT}=require('./_env');
const fs=require('fs'),path=require('path');
const DIR=path.join(OUT,'audit');if(!fs.existsSync(DIR))fs.mkdirSync(DIR,{recursive:true});

if(process.argv[2]==='report'){
  const rows={};
  for(const f of fs.readdirSync(DIR).filter(f=>f.endsWith('.json'))){const r=JSON.parse(fs.readFileSync(path.join(DIR,f),'utf8'));
    for(const x of r.samples){const R=rows[x.id]=rows[x.id]||{id:x.id,t:x.t,n:0,spread:[],ts:[],ms:[],opts:{}};R.n++;R.spread.push(x.spread);R.ts.push(x.tspread||0);R.ms.push(x.mspread||0);
      x.opts.forEach(o=>{const O=R.opts[o.l]=R.opts[o.l]||{l:o.l,d:[],pc:[],st:[],cr:[],tv:[],met:[],dflt:o.dflt,pc0:o.pc0,m0:o.m0};O.d.push(o.d);O.pc.push(o.pc);O.st.push(o.st);O.cr.push(o.cr);if(o.tv!=null)O.tv.push(o.tv);if(o.met!=null)O.met.push(o.met)})}}
  const mean=a=>a.reduce((s,v)=>s+v,0)/Math.max(1,a.length),se=a=>a.length>1?Math.sqrt(a.reduce((s,v)=>s+(v-mean(a))**2,0)/(a.length-1)/a.length):0,f=(v,d=2)=>(v>=0?'+':'')+v.toFixed(d);
  const weak=R=>mean(R.spread)<.1&&mean(R.ts)<1&&mean(R.ms)<.1,
    /* a free win: one choice at least as good as every other on score, test and targets, costing no more than 5 PC more up front ($1B counts as 40 PC), and no more than 5 PC, 3 strain or 2 standing more by 2035, and clearly better than at least one */
    M=O=>({d:mean(O.d),tv:O.tv.length?mean(O.tv):0,met:O.met.length?mean(O.met):0,pc:mean(O.pc),st:mean(O.st),cr:mean(O.cr),up:O.pc0==null?null:O.pc0+O.m0*40}),
    free=R=>{const os=Object.values(R.opts);if(os.length<2)return null;for(const X of os){const x=M(X),rest=os.filter(o=>o!==X).map(M);if(rest.every(y=>x.d>=y.d-.02&&x.tv>=y.tv-.5&&x.met>=y.met-.02&&(x.up==null||y.up==null||x.up<=y.up+5)&&x.pc>=y.pc-5&&x.st<=y.st+3&&x.cr>=y.cr-2)&&rest.some(y=>x.d-y.d>=.1||x.tv-y.tv>=1||x.met-y.met>=.1))return X.l}return null},list=Object.values(rows).sort((a,b)=>mean(b.spread)-mean(a.spread));
  console.log('Score: points of the requirement, averaged over 2027–2035, against the default choice (± one standard error). Test: the January 2035 war test, points of what the war needs. Targets: targets met in 2035.\n');
  for(const R of list){const sp=mean(R.spread);const fw=free(R);console.log(`${weak(R)?'WEAK ':fw?'FREE ':'     '}${R.id} · ${R.t} · ${R.n} sample${R.n===1?'':'s'} · score spread ${sp.toFixed(2)} pt · test spread ${mean(R.ts).toFixed(1)} pt · targets spread ${mean(R.ms).toFixed(2)}`);
    for(const O of Object.values(R.opts))console.log(`        ${O.l===fw?'[free win] ':''}${O.dflt?'[default] ':''}${O.l.slice(0,70)}${O.pc0||O.m0?' (at once'+(O.pc0?' '+(O.pc0>0?'−':'+')+Math.abs(O.pc0)+' PC':'')+(O.m0?' '+(O.m0>0?'−':'+')+'$'+Math.abs(O.m0)+'B':'')+')':''}: score ${f(mean(O.d))}±${se(O.d).toFixed(2)} · test ${O.tv.length?f(mean(O.tv),1):'–'} · targets ${O.met.length?f(mean(O.met),2):'–'} · PC ${f(mean(O.pc),0)} · strain ${f(mean(O.st),0)} · standing ${f(mean(O.cr),0)}`)}
  console.log(`\nWEAK: choices differ by less than 0.1 point of score, 1 point of the war test and 0.1 targets on average (${list.filter(weak).length} of ${list.length} decisions).\nFREE: one choice is at least as good as the rest on every measure at little extra cost, up front or by 2035 (${list.filter(R=>!weak(R)&&free(R)).length}).`);
  process.exit(0)}

const {chromium}=require('playwright-core');
(async()=>{const scen=process.argv[2]||'taiwan',seed=+(process.argv[3]||1),maxPer=+(process.argv[4]||2),file=(process.argv[5]||DEFAULT_HTML).replace(/\\/g,'/');
const b=await chromium.launch({executablePath:CHROME});const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.addInitScript(seed=>{let a=seed>>>0;Math.random=function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};try{localStorage.clear()}catch(e){}},seed);
await p.goto('file:///'+file);await p.waitForTimeout(700);const t0=Date.now();
const res=await p.evaluate(({scen,maxPer})=>{
  newGame('US');S.modal=null;chooseScen(scen);S.modal=null;S.queue=[];S.sim=1;
  const seen={},samples=[],SK=new Set([...SAVE_SKIP]);
  // every choice of one decision, each played to 2035 from the same copy of the game with the same random stream
  const audit=(q,e,os)=>{const snap=JSON.stringify(S,(k,v)=>SK.has(k)?undefined:v),live=S,u0=uidN,R0=RNG,qi=S.queue.indexOf(q),sd=(S.w*7919+String(q.ev).length*104729)|0,runs=[];
    for(let k=0;k<os.length;k++){const o=os[k];S=JSON.parse(snap);S.sim=1;if(qi>=0)S.queue.splice(qi,1);uidN=u0;RNG=mulb(sd);PJC.clear();
      if((o.pc>0&&o.pc>S.pc)||(o.$>0&&o.$>S.budget)||(o.req&&!passed(o.req))){runs.push(null);continue}
      try{const pb=S.pc,bb=S.budget;evApply(o);const upc=pb-S.pc,um=bb-S.budget;pjResolve();let sum=0;const w0=S.w;while(S.w<END_W&&!S.over){RNG=mulb(sd+S.w*7919);tick();pjResolve();for(const x of S.projects){const ob=x.obs[0];if(ob&&!ob.wait){const j=defOpt(OD[ob.id]);if(j>=0)chooseOpt(x.uid,j)}}
          if((S.w-w0)%4===0)sum+=raceIdx(production(false).out)*4}
        runs.push({upc,um,sum,pc:S.pc,st:S.strain,cr:credOf(),tv:S.scenRes?.test?.v??null,met:S.scenRes?.met??null})}catch(err){runs.push(null)}}
    S=live;uidN=u0;RNG=R0;PJC.clear();
    const d0=Math.max(0,os.findIndex(o=>o.dflt)),base=runs[d0]||runs.find(Boolean),ok=runs.filter(Boolean);if(!base||ok.length<2)return;
    const sc=r=>(r.sum-base.sum)/SCW()*100,vals=ok.map(sc);
    const tvs=ok.map(r=>r.tv).filter(x=>x!=null),mets=ok.map(r=>r.met).filter(x=>x!=null);
    samples.push({id:q.ev,t:String(V(e.t)).slice(0,80),w:S.w,spread:Math.max(...vals)-Math.min(...vals),tspread:tvs.length>1?(Math.max(...tvs)-Math.min(...tvs))*100:0,mspread:mets.length>1?Math.max(...mets)-Math.min(...mets):0,
      opts:os.map((o,k)=>runs[k]?{l:optSplit(V(o.l))[0],dflt:k===d0,pc0:Math.round(runs[k].upc),m0:+runs[k].um.toFixed(2),d:sc(runs[k]),pc:runs[k].pc-base.pc,st:runs[k].st-base.st,cr:runs[k].cr-base.cr,tv:runs[k].tv!=null&&base.tv!=null?(runs[k].tv-base.tv)*100:null,met:runs[k].met!=null&&base.met!=null?runs[k].met-base.met:null}:null).filter(Boolean)})};
  while(S.w<END_W&&!S.over){tick();
    for(const q of [...S.queue]){if(!q.ev||q.read)continue;const e=ED[q.ev];if(!e)continue;if(!q.fxDone&&e.fx){e.fx();q.fxDone=1}const os=V(e.o)||[];
      if(os.length>=2&&(seen[q.ev]||0)<maxPer&&S.w>=PLAY0){seen[q.ev]=(seen[q.ev]||0)+1;audit(q,e,os)}}
    pjResolve();S.queue=[];S.modal=null;for(const x of S.projects){const ob=x.obs[0];if(ob&&!ob.wait){const j=defOpt(OD[ob.id]);if(j>=0)chooseOpt(x.uid,j)}}}
  return {scen,samples}},{scen,maxPer});
res.seed=seed;res.errs=errs.slice(0,5);res.secs=Math.round((Date.now()-t0)/1000);
fs.writeFileSync(path.join(DIR,`${scen}-${seed}.json`),JSON.stringify(res,null,1));
console.log(`${scen} seed ${seed}: ${res.samples.length} decisions audited in ${res.secs}s${errs.length?'; errors: '+errs.slice(0,3).join(' | '):''}`);
await b.close()})();
