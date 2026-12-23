// The text check: counts the words each main screen and pop-up shows on first view, and how long the game takes to draw,
// and fails if any screen is over its limit. Keeps new features from piling text back onto the first view.
//   node budget.js [html]
const fs=require('fs');const {DEFAULT_HTML,CHROME}=require('./_env');const {chromium}=require('playwright-core');
const vt=fs.readFileSync(__dirname+'/visual.js','utf8');const setup=eval(vt.match(/const setup=(`[\s\S]*?`);/)[1]);
// words on first view; pop-ups leave out the item list down the side
const LIMIT={cmd:1500,view:1300,pop:250,drawMs:150};
(async()=>{const file=(process.argv[2]||DEFAULT_HTML).replace(/\\/g,'/');const b=await chromium.launch({executablePath:CHROME});
 const p=await (await b.newContext({viewport:{width:1400,height:900}})).newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.goto('file:///'+file);await p.waitForTimeout(300);await p.evaluate(setup+'_play(40);for(let i=0;i<800&&!(S.base&&S.base.done);i++)baseTick();');
 const words=sel=>p.evaluate(sel=>{const e=document.querySelector(sel);if(!e)return 0;const c=e.cloneNode(true);c.querySelectorAll('.dsb,.dtabs').forEach(x=>x.remove());document.body.appendChild(c);c.style.cssText='position:absolute;left:-9999px;width:1100px';const n=c.innerText.split(/\s+/).filter(Boolean).length;c.remove();return n},sel);
 const out=[];let bad=0;const add=(k,v,lim)=>{const over=v>lim;bad+=over;out.push(`${over?'OVER':'ok  '}  ${k.padEnd(34)} ${String(v).padStart(5)} / ${lim}`)};
 for(const v of ['cmd','flow','bn','imports','allies','ndaa','policy','permits','pipe','fac','arsenal','stats','rec']){
   await p.evaluate(v=>{S.modal=null;S.moments=[];S.queue=[];S.view=v;S._vdirty=true;render()},v);await p.waitForTimeout(150);
   add('view '+v,await words(v==='cmd'?'#app':'#view'),v==='cmd'?LIMIT.cmd:LIMIT.view)}
 const open=async(a,ds)=>{await p.evaluate(([a,ds])=>{S.view='cmd';S.modal=null;S.moments=[];S.queue=[];S._vdirty=true;render();const e=document.createElement('span');e.dataset.a=a;Object.assign(e.dataset,ds);document.body.appendChild(e);e.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));e.remove()},[a,ds]);await p.waitForTimeout(1500)};
 const u=await p.evaluate(()=>String((S.projects.find(q=>!q.inh)||S.projects[0]).uid));
 for(const [k,a,ds] of [['pop item (What to Do)','node',{n:'srm'}],['pop line (What to Do)','node',{n:'L:shells'}],['pop program (Status)','prog',{u}]]){await open(a,ds);add(k,await words('#ov .dmain')||await words('#ov'),LIMIT.pop+(a==='prog'?150:0))}
 const ms=await p.evaluate(()=>{S.modal=null;S.view='cmd';render();S.queue=[];tick();S.queue=[];S.modal=null;S._vdirty=true;const t=performance.now();render();return Math.round(performance.now()-t)});
 add('draw after a week (ms)',ms,LIMIT.drawMs);
 console.log(out.join('\n'));if(errs.length)console.log('page errors:',errs.slice(0,3).join(' | '));console.log(bad?`${bad} over the limit`:'All within limits.');await b.close();process.exit(bad||errs.length?1:0)})();
