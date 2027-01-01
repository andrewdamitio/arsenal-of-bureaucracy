// The bots' playing policy, shared by bots.js and audit.js. It runs inside the game page: each tool reads this file and evaluates it there.
// aobBot(bot,scen) sets up a player (none, builder or reformer) for the game in S; step(i) makes week i's moves after tick().
function aobBot(bot,scen){
 const start=Object.fromEntries(Object.keys(LINES).map(c=>[c,production(false).out[c].yr]));
 const act=bot!=='none',reform=bot==='reformer';
 // ---- decisions
 // a problem option's cost in weeks: its wait, the chance it fails, and what it costs in money, capital and lost output
 const score=o=>(o.wait||0)+(o.p!=null?(1-o.p)*((o.fail&&o.fail.wait)||14):0)+25*(o.$||0)+.8*(o.pc||0)+(o.gain?(1-o.gain)*60:0)+(o.adv?o.adv*40:0)+(o.yieldMul?(1-o.yieldMul)*80:0);
 const best=od=>{let k=-1,s=1e9;od.o.forEach((o,i)=>{if(!optOk(o))return;if((o.pc||0)>S.pc*.4||(o.$||0)>S.budget*.25)return;const v=score(o);if(v<s){s=v;k=i}});return k>=0?k:defOpt(od)};
 // an event choice is tried on a copy of the game: what it does to output now, and what it costs or earns (1 point of the requirement ~ 12 PC ~ $0.4B)
 const SK=new Set(['_R','_RS','_RSof','_sc','_np','_pvc','_bnc','_kpc']),freeze=()=>{const o={};for(const k in S)if(!SK.has(k))o[k]=S[k];return JSON.stringify(o)},thaw=t=>{S=JSON.parse(t);PJC.clear()};
 const worth=()=>{const R=production(false);return Object.keys(LINES).reduce((a,c)=>a+Math.min(1,(R.out[c].yr+allyOut(c))/Math.max(reqOut(c),1e-9)),0)/9*100};
 const pick=os=>{const ok=os.map((o,k)=>k).filter(k=>(os[k].pc||0)<=S.pc&&(os[k].$||0)<=S.budget);if(ok.length<2)return ok.length?ok[0]:defOpt({o:os});
   const base=freeze(),un=uidN;let bk=ok[0],bv=-1e9;for(const k of ok){const pc0=S.pc,b0=S.budget,h0=cnS().heat,r0=S.ru?S.ru.heat:0,st0=S.strain;try{evApply(os[k])}catch(e){}const v=worth()+(S.pc-pc0)/12+(S.budget-b0)/.4-(cnS().heat-h0)*.3-((S.ru?S.ru.heat:0)-r0)*.3-(S.strain-st0)*.1;thaw(base);uidN=un;if(v>bv+1e-9){bv=v;bk=k}}return bk};
 const events=()=>{for(const q of [...S.queue]){if(q.ev){const e=ED[q.ev];try{if(!q.fxDone&&e.fx){e.fx();q.fxDone=1}const os=V(e.o)||[];const k=act?pick(os):defOpt({o:os});if(k>=0)evApply((V(e.o)||[])[k])}catch(err){}}}S.queue=[];if(S.modal&&S.modal!=='end')S.modal=null};
 const problems=()=>{for(const q of [...S.projects]){const o=q.obs[0];if(o&&!o.wait){const k=best(OD[o.id]);if(k>=0)chooseOpt(q.uid,k)}}
   for(const pl of S.plants){const o=pl.issue;if(o&&!o.wait){const k=best(OPSD[o.id]);if(k>=0)chooseOps(pl.uid,k)}}};
 // ---- building
 const cap=d=>!d.kind||d.kind==='cap'||d.kind==='mod';
 const tg=scen!=='open'?SCD[scen].mand.filter(m=>m.c).map(m=>[m.c,m.tgt]):[],tgm=Object.fromEntries(tg),keep=scen!=='open'?SCD[scen].mand.find(m=>m.kind==='keep'):null;
 // put a project's capacity in place as if finished (count: whether it is a new order, which raises the price of the next repeat)
 const land=(d,count)=>{if(count)S.built[d.id]=(S.built[d.id]||0)+1;const g=projGain(d,1);
   if(d.t.line)S.plants.push({uid:-1,def:d.id,nm:d.n,kind:'line',target:d.t.line,gain:g,yield:1,issue:null,full:true,adv:0,start:S.w});
   else if(d.ally){const ch=d.nt?S.nodes[d.t.node].neut:S.nodes[d.t.node].ally;ch.amt+=g}
   else if(d.kind==='mod'){const s=S.nodes[d.t.node];s.base=s.base>1e-6?s.base*1.15:s.scale*.05;(S.nflags[d.t.node]=S.nflags[d.t.node]||{}).mod=true}
   else S.plants.push({uid:-1,def:d.id,nm:d.n,kind:'node',target:d.t.node,gain:g,yield:1,issue:null,full:true,adv:d.adv||0,start:S.w})};
 // run fn against the industrial base as it will be once every program under way has landed and every plant has ramped; then put it all back
 const future=fn=>{const np=S.plants.length,built={...S.built},nf=JSON.stringify(S.nflags),ys=S.plants.map(x=>x.yield),iss=S.plants.map(x=>x.issue),
     nd=Object.fromEntries(ORDER.map(id=>[id,[S.nodes[id].ally.amt,S.nodes[id].neut.amt,S.nodes[id].base]]));
   const ord0=S.ord;S.ord=null; // plan as if new capacity will be ordered
   for(const pl of S.plants){pl.yield=1;pl.issue=null}
   for(const q of S.projects){const d=PD[q.def];if(d.t.line?!d.kind:cap(d))land(d,false)}
   try{return fn()}finally{S.ord=ord0;S.plants.length=np;S.plants.forEach((x,i)=>{x.yield=ys[i];x.issue=iss[i]});S.built=built;S.nflags=JSON.parse(nf);for(const id of ORDER){const [a,n,bs]=nd[id];S.nodes[id].ally.amt=a;S.nodes[id].neut.amt=n;S.nodes[id].base=bs}}};
 const ok=d=>canStart(d)&&(!d.req||passed(d.req));
 const levers=id=>leversFor(id).filter(x=>cap(x)&&ok(x)&&!(x.kind==='mod'&&(S.nflags[id]||{}).mod)).sort((a,b)=>projGain(b)/projCost(b)-projGain(a)/projCost(a));
 // what a finished project would add to a line, measured and then undone
 const trial=(d,c,R)=>{const b0=S.built[d.id]||0,np=S.plants.length,s=d.t.node?S.nodes[d.t.node]:null,a0=s?s.ally.amt:0,n0=s?s.neut.amt:0,base0=s?s.base:0,f0=s?{...(S.nflags[d.t.node]||{})}:null;land(d,true);let g=0;try{g=production(false).out[c].n-R.out[c].n}finally{S.built[d.id]=b0;S.plants.length=np;if(s){s.ally.amt=a0;s.neut.amt=n0;s.base=base0;S.nflags[d.t.node]=f0}}return g};
 // the same, net: the gain to line c (against its target, or its January 2027 output) less what the other lines lose (each against
 // its January 2027 output); null if it would push a line below 75% of January 2027
 const r0=()=>S.rec0?.out||start,scl=c=>(tgm[c]||r0()[c]||1);
 const trialNet=(d,c,R)=>{const b0=S.built[d.id]||0,np=S.plants.length,s=d.t.node?S.nodes[d.t.node]:null,a0=s?s.ally.amt:0,n0=s?s.neut.amt:0,base0=s?s.base:0,f0=s?{...(S.nflags[d.t.node]||{})}:null;land(d,true);let v=null;
   try{const o2=production(false).out,o1=R.out,z=r0();let loss=0,brk=false;for(const k of Object.keys(LINES)){if(k===c)continue;const dl=o1[k].yr-o2[k].yr;if(dl>0)loss+=dl/Math.max(z[k]||0,1e-9);if((z[k]||0)>1e-9&&o2[k].yr<GUARD*z[k]&&o1[k].yr>=GUARD*z[k])brk=true}
     v=brk?null:(o2[c].yr-o1[c].yr)/scl(c)-loss}finally{S.built[d.id]=b0;S.plants.length=np;if(s){s.ally.amt=a0;s.neut.amt=n0;s.base=base0;S.nflags[d.t.node]=f0}}return v};
 // which item, given more of it, raises this line's output most; if several bind together, the worst-covered
 const binding=(c,R)=>{const ups=[...upOf('L:'+c)].filter(id=>R.P[id].need>1e-6&&R.P[id].cover<1.2&&levers(id).length);let bst=null,bg=1e-9;
   for(const id of ups){const x={id,amt:R.P[id].need*1.3+1e-6,left:1};S.spot.push(x);let g=0;try{g=production(false).out[c].n-R.out[c].n}finally{S.spot.splice(S.spot.indexOf(x),1)}if(g>bg){bg=g;bst=id}}
   if(bst)return bst;const short=ups.filter(id=>R.P[id].cover<.999).sort((a,b)=>R.P[a].cover-R.P[b].cover);return short[0]||null};
 // the next orders: for the target line furthest behind, the fix that raises it most per dollar
 const nextFor=(c,R,noCn)=>{const o=R.out[c];if(o.n>=o.cap-1e-9){let d=null,bv=0;for(const x of PROJECTS.filter(x=>x.t.line===c&&!x.kind&&ok(x))){const g=trialNet(x,c,R);if(g==null)continue;const v=g/projCost(x);if(v>bv+1e-12){bv=v;d=x}}return d}
   const id=binding(c,R);if(!id)return null;const pool=new Set([id]);for(const i of ND[id].in){pool.add(i);for(const j of ND[i].in)pool.add(j)}
   let d=null,bv=0;for(const n of pool){if(R.P[n].cover>1.15)continue;for(const x of levers(n).slice(0,4)){if(noCn&&(x.adv||0)>.05)continue;const g=trialNet(x,c,R);if(g==null)continue;const v=g/projCost(x);if(v>bv+1e-12){bv=v;d=x}}}
   return d};
 const plan=K=>future(()=>{const picks=[];
   for(let n=0;n<K;n++){const R=production(false),z=r0();const low=Object.keys(LINES).filter(c=>(z[c]||0)>1e-9&&R.out[c].yr<.85*z[c]).map(c=>[c,R.out[c].yr/z[c]]).sort((a,b)=>a[1]-b[1]);
     const behind=[...low,...tg.map(([c,t])=>[c,R.out[c].yr/t]).filter(x=>x[1]<.999).sort((a,b)=>a[1]-b[1])];let d=null;
     for(const [c] of behind){d=nextFor(c,R,false);if(d)break}
     // and the lines that would fall furthest if China cut everything off
     if(!d&&keep){let now=R.out,cut;NO_PRC=true;try{const Rc=production(false);cut=Rc.out;const weak=keep.lines.map(c=>[c,cut[c].yr/Math.max(now[c].yr,S.rec0?.out?.[c]||0,1e-9)]).filter(x=>x[1]<keep.tgt).sort((a,b)=>a[1]-b[1]);for(const [c] of weak){d=nextFor(c,Rc,true);if(d)break}}finally{NO_PRC=false}}
     if(!d)break;picks.push(d);land(d,true)}
   return picks});
 const go=d=>{const c=projCost(d);if(!canStart(d,c))return false;const o=officeLoad()[officeOf(d)];if(o.n>=o.cap)return false;
   if(S.budget>=c+.3){startProject(d.id);return true}
   if(S.pc>=REQ_PC(c)+8+reserve()&&pkgSum()+c<=billTop(pkgFY())){startProject(d.id,null,'pkg');return true}return false};
 // which lines get scarce parts first: try the current order, targets first, and lines near the floor first, and keep the best
 // (the floor first, then the targets, then the overall share)
 let reorders=0;
 const objective=()=>{const R=production(false),z=r0();let gd=0;for(const c of Object.keys(LINES))if((z[c]||0)>1e-9)gd+=Math.max(0,GUARD*z[c]-R.out[c].yr)/z[c];
   const ts=tg.length?tg.reduce((a,[c,t])=>a+Math.min(1,R.out[c].yr/t),0)/tg.length:0;return -10*gd+ts+.3*raceIdx(R.out)};
 const tuneOrder=()=>{const cur=S.order.slice(),R=production(false),z=r0(),cs=Object.keys(LINES);
   const behind=tg.map(([c,t])=>[c,R.out[c].yr/t]).sort((a,b)=>a[1]-b[1]).map(x=>x[0]),risk=cs.filter(c=>(z[c]||0)>1e-9&&R.out[c].yr<.9*z[c]).sort((a,b)=>R.out[a].yr/z[a]-R.out[b].yr/z[b]);
   const mk=f=>[...f,...cur.filter(c=>!f.includes(c))].filter((c,i,a)=>a.indexOf(c)===i);
   const cands=[cur,mk(behind),mk([...risk,...behind]),mk([...behind,...risk]),mk(risk)];let best=cur,bv=-1e9;
   for(const o of cands){S.order=o;S._R=null;const v=objective();if(v>bv+1e-6){bv=v;best=o}}
   S.order=best;S._R=null;if(best.join()!==cur.join())reorders++};
 let started=0,deals=0,stop=0;
 const build=()=>{let n=0;
   if(tg.length){for(const d of plan(4)){if(n>=3)break;if(go(d)){started++;n++}}}
   const {rows,R0}=bnScan(),P=R0.P;
   if(!tg.length){for(const r of rows.slice(0,8)){if(n>=2)break;if(bnCover(r,P).remP<.5)continue;for(const d of levers(r.id))if(go(d)){started++;n++;break}}}
   for(const r of rows.slice(0,3))if(S.nodes[r.id].base>0&&!nshiftOn(r.id)&&S.budget>2)toggleNShift(r.id);
   if(S.dfars&&!carveOn('cvDfars')&&carveAvail(CD.cvDfars)&&S.pc>=carveCost(CD.cvDfars)+10)startCarve('cvDfars'); // keep the magnet waiver alive until compliant supply exists
   // a stopgap while plants are built: emergency purchases for the worst shortages
   for(const r of rows.slice(0,5)){const p=P[r.id];if(p.cover>=.9)continue;
     if(spotKind(r.id)&&S.spot.filter(x=>x.id===r.id).length<2&&S.budget>=spotCost(r.id)+3){spotBuy(r.id);stop++}}
   // order what the lines can make: request it in the NDAA, or buy a year from the budget when money is spare
   for(const c of Object.keys(LINES)){const o=R0.out[c];const gap=o.physYr-ordOf(c);if(!isFinite(gap)||gap<=o.physYr*.03||ordReqs().some(x=>x.c===c))continue;
     if(S.pc>=ordPC(c,gap))ordAdd(c,gap)}
   // hedge when Beijing nears its next step: stockpile the minerals it can cut
   if(reform){const cn=cnNext();if(cn&&cn.yrsTo<=1.5&&cn.yrsTo>=0)for(const id of CN_MIN().filter(ndsOk).slice(0,4))if(!ndsReqs().some(x=>x.id===id)&&S.pc>=REQ_PC(NDS_C)+5)ndsAdd(id)}
   const out=R0.out;for(const D of ALLY_DEALS)if(alDealOk(D)&&S.pc>=D.pc+15+reserve()&&S.budget>=(D.$||0)+1&&suffLine(D.c,out[D.c].yr)<1){alDeal(D.id);deals++}};
 // ---- reforms
 const NDAA=['acq','byrnes','ceDefense','qualReform','multiyear','acqWorkforce','pricefloor','itarReform','dpaMin','crAnomaly','dpaFund','antitrust'],BILLS=['nepaReform','workforce','judRev','expertVisa','jonesReform','tariffExempt'],EXEC=['rMSP','rFAST','rNSR','rWOTUS','rITAR','rKnown'];
 // the reformer keeps enough Political Capital in hand for its next reform before it spends any on plant requests
 // one agenda in priority order, NDAA provisions and stand-alone bills together; the reformer saves for the next item rather than skipping it
 const AGENDA=['acq','energSrc','seekCommon','cotsAlloc','byrnes','saws','nepaReform','ceDefense','qualReform','multiyear','ibfPerm','workforce','acqWorkforce','pricefloor','itarReform','judRev','dpaMin','crAnomaly','dpaFund','expertVisa','antitrust','jonesReform','tariffExempt'];
 const costOf=R=>vehOf(R)==='ndaa'?refReqCost(R):reformCost(R);
 const nextRef=()=>AGENDA.map(id=>RD[id]).find(R=>R&&reformAvail(R)&&!inReq(R.id)&&S.bill?.id!==R.id&&(vehOf(R)==='ndaa'||!S.bill));
 const reserve=()=>{if(!reform)return 0;const R=nextRef();return R?costOf(R):0};
 const reforms=()=>{const R=nextRef();if(R){if(S.pc>=costOf(R)&&(R.$||0)<=S.budget){if(vehOf(R)==='ndaa')refAdd(R.id);else introduce(R.id)}return}
   for(const id of EXEC){const r=RD2[id];if(r&&!ruleOn(id)&&!S.rproc?.[id]&&S.pc>=r.pc[0]+10){toggleRule(id);break}}};
 const step=i=>{events();if(act){problems();if(reform&&i%2===0)reforms();if(i%13===0)tuneOrder();if(i%4===0)build();if(i%13===0&&typeof prioCost==='function'&&S.strain>20)for(const id of (S.divIds||[]).filter(x=>!prioOff(x))){S._R=production(false);if(prioCost(id).pt>-.25)togglePrio(id)}}};
 return {act,reform,tg,r0,start,events,problems,build,tuneOrder,reforms,step,counts:()=>({started,deals,stop,reorders})}}
