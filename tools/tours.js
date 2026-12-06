// Walks every guide part and every tab tour in a real game, step by step, and checks that each step finds what it points at.
//   node tools/tours.js [scenario=taiwan] [parts]
//       parts: a comma list of guide parts (g_open, g_stuck, g_contract, g_event, g_markup, g_ndaa, g_beijing, g_strain, g_allies,
//       g_year) and tab tours (bn, abroad, ndaa, policy, stocks, src); all of them by default.
// For each step it prints the part, the step number, its title, and MISSING if the element it highlights is not on the screen
// (the step then shows centered, pointing at nothing), or FORCED if the step waits for a move the walk could not make.
// A screenshot of every step goes to tools/out/tours/<scenario>/, to read the text in place.
const {DEFAULT_HTML,CHROME,OUT}=require('./_env');const {chromium}=require('playwright-core');const fs=require('fs'),path=require('path');
const scen=process.argv[2]||'taiwan',ONLY=process.argv[3]?process.argv[3].split(','):null;
const DIR=path.join(OUT,'tours',scen);fs.mkdirSync(DIR,{recursive:true});for(const f of fs.readdirSync(DIR))fs.unlinkSync(path.join(DIR,f));
const base=`localStorage.clear();NEXT_GNO=314159;newGame('US');NEXT_GNO=null;chooseScen('${scen}');S.queue=[];S.tut=null;S.guide=0;S.tips=0;S.tourAuto=0;S.modal=null;S.pc=200;
  window._press=el=>el.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0,pointerType:'mouse'}));window._play=(n,keep)=>{for(let i=0;i<n;i++){tick();if(keep&&keep())return true;S.queue=[];S.inbox=[];S.modal=null;for(const q of S.projects){const o=q.obs[0];if(o&&!o.wait){const j=defOpt(OD[o.id]);if(j>=0)chooseOpt(q.uid,j)}}}return false};
`;
const built=`for(const d of PROJECTS.filter(x=>needsContract(x)&&canStart(x)).slice(0,2))startProject(d.id,ctDefault(d),'now');`;
const tour=v=>built+`_play(30);S.view='${v}';S._vdirty=true;render();tourStart('${v}');`;
const g=(id,prep='')=>`S.guide=1;S.gOpenDone=1;S.gSeen=Object.fromEntries(Object.keys(GUIDE).map(k=>[k,1]));${prep}S.gActs0=(S.acts||[]).length;gStart('${id}');`;
// the game state each part starts from
const PARTS={
 g_open:`S.tab='bott';render();`+g('open'),
 g_stuck:built+`_play(120,()=>S.projects.some(p=>p.obs.length&&!p.obs[0].wait));S.modal=null;S.queue=[];render();`+g('stuck','GUIDE.stuck.start();'),
 g_contract:built+`_play(4);const d=PROJECTS.find(x=>needsContract(x)&&canStart(x));S.ct={id:d.id,...ctDefault(d)};S.modal='contract';render();`+g('contract'),
 g_event:built+`_play(200,()=>S.queue.length&&S.queue[0].ev);S.modal=null;render();`+g('event'),
 g_markup:built+`_play(60,()=>S.queue.some(q=>q.sys==='mk'));S.queue=S.queue.filter(q=>q.sys==='mk');S.modal=null;render();`+g('markup'),
 g_ndaa:built+`_play(20);`+g('ndaa'),g_beijing:built+`_play(30);`+g('beijing'),g_strain:built+`_play(30);S.strain=Math.max(S.strain,5);render();`+g('strain'),
 g_allies:built+`_play(30);`+g('allies'),g_year:built+`_play(60);`+g('year'),
 bn:tour('flow'),abroad:tour('imports'),ndaa:tour('ndaa'),policy:tour('policy'),stocks:tour('arsenal'),src:tour('src')};
(async()=>{const b=await chromium.launch({executablePath:CHROME});const c=await b.newContext({viewport:{width:1500,height:950}});
 await c.addInitScript(()=>{let a=12345;Math.random=function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}});
 const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));let bad=0;
 // the way in: from the title screen, New game with the guide ticked, Begin and the brief must open the guide, for a new player and for one
 // whose browser has seen it before
 if(!ONLY)for(const seen of [false,true]){await p.goto('file:///'+DEFAULT_HTML);await p.evaluate(x=>{localStorage.clear();if(x)localStorage.setItem('aob.guide.v1',JSON.stringify({open:1,stuck:1}))},seen);await p.reload();await p.waitForTimeout(600);
  const ok=await p.evaluate(async sc=>{const press=el=>el.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0,pointerType:'mouse'}));const w=t=>new Promise(r=>setTimeout(r,t));
   press(document.querySelector('[data-a="tscr"][data-s="new"]'));await w(300);{const g=document.querySelector('[data-a="tguide"][data-m="on"]');if(g){press(g);await w(200)}}press(document.querySelector(`[data-a="tsel"][data-s="${sc}"]`)||document.body);await w(200);press(document.querySelector('[data-a="tnew"]'));await w(600);
   if(S.modal==='sbrief'){S.modal=null;render()}await w(900);return S.tut?.g==='open'},scen);
  console.log(`${'start'.padEnd(10)}     ${ok?'      ':'MISSING'}  Ticking the guide opens it${seen?', in a browser that saw it before':''}`);if(!ok)bad++}
 for(const [part,prep] of Object.entries(PARTS)){if(ONLY&&!ONLY.includes(part))continue;
  await p.goto('file:///'+DEFAULT_HTML);await p.waitForTimeout(300);
  try{await p.evaluate(base+prep+'render();')}catch(e){console.log(`${part}: could not set up (${e.message})`);bad++;continue}
  await p.waitForTimeout(400);let n=0,lastI=-1,same=0;
  while(n<60){const s=await p.evaluate(()=>{if(!S.tut)return null;const st=tutStep();if(!st)return null;const tg=typeof st.sel==='function'?st.sel():st.sel?document.querySelector(st.sel):null;
     const r=tg?.getBoundingClientRect();return {i:S.tut.i,t:st.hide?'(box hidden: '+(document.querySelector('#ov .evp')?'news':S.modal==='prog'?'stuck program':'decision')+' already explained)':st.t,sel:st.sel?String(st.sel).slice(0,60):'',has:!st.sel||!!(tg&&r.width>0&&r.height>0),next:!!st.next,wait:!!st.wait}});
   if(!s)break;
   if(s.i+s.t===lastI){if(++same>(/Time is running/.test(s.t)?40:/Getting past|News that|A decision|box hidden/.test(s.t)?6:2)){await p.evaluate(()=>{S.tut.i++;S.tut.sc=-1;if(S.tut.end!=null&&S.tut.i>S.tut.end)S.tut=null;render()});console.log(`  ${part} ${n}  FORCED  ${s.t}`);bad++;lastI=-1;same=0;continue}}
   else{same=0;lastI=s.i+s.t;n++;await p.waitForTimeout(350);await p.screenshot({path:path.join(DIR,`${part}_${String(n).padStart(2,'0')}.png`)});
     console.log(`${part.padEnd(10)} ${String(n).padStart(2)}  ${s.has?'      ':'MISSING'}  ${s.t}${s.has?'':'   ['+s.sel+']'}`);if(!s.has)bad++}
   // move on: the Next button, or else make the move the step asks for by clicking what it highlights
   if(s.next)await p.evaluate(()=>{const x=document.querySelector('#tut .tut-next');if(x)_press(x)});
   else await p.evaluate(()=>{const st=tutStep();if(!st)return;
     // the step may have moved on since it was read (the report opened): if it now wants Next, press that, not a link inside it
     if(st.next){const x=document.querySelector('#tut .tut-next');if(x)_press(x);return}const tg=typeof st.sel==='function'?st.sel():st.sel?document.querySelector(st.sel):null;
     if(st.hide){const o=document.querySelector('#ov .evp [data-a="evopt"]');if(o){_press(o);setTimeout(()=>{const c=document.querySelector('#ov .evp .ft [data-a]');if(c)_press(c)},150);return}const b=[...document.querySelectorAll('#ov .obs [data-a]')].find(e=>e.dataset.a!=='rbgo'&&!e.classList.contains('linkn'));if(b){_press(b);return}const d=document.querySelector('#decbar [data-a]');if(d)_press(d);return}
     if(/Time is running/.test(st.t)){const t=document.querySelector('.turnbtn');if(!S.modal&&!S.queue.length&&!S.speed&&t)_press(t);return}
     if(S.modal==='contract'&&/Who builds it/.test(st.t)){const f=document.querySelector('#ov .ctft button[data-a]:not([disabled])');if(f){_press(f);return}}
     if(S.modal&&/Close the window|Close the windows/.test(st.t)){S.modal=null;render();return}
     if(/Getting past|A decision is waiting|A program is stuck/.test(st.t)){const o=[...document.querySelectorAll('#ov .obs [data-a]')].find(e=>e.dataset.a!=='rbgo'&&!e.classList.contains('linkn'));if(o){_press(o);return}const d=document.querySelector('#decbar [data-a]');if(d){_press(d);return}}
     {const o=document.querySelector('#ov .evp [data-a="evopt"]');if(o&&/News/.test(st.t)){_press(o);setTimeout(()=>{const c=document.querySelector('#ov .evp .ft [data-a]');if(c)_press(c)},150);return}}
     const el=tg&&(tg.matches('[data-a]')?tg:tg.querySelector('button[data-a]:not([disabled])')||tg.querySelector('[data-a]:not([disabled])'));if(el)_press(el)});
   await p.waitForTimeout(450)}
 }
 console.log(bad?`\n${bad} step(s) to look at.`:'\nEvery step found what it points at.');if(errs.length)console.log('Page errors:',[...new Set(errs)].slice(0,5));
 console.log('Screenshots:',DIR);await b.close()})();
