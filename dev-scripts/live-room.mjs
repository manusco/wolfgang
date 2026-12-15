// Explicit opt-in. Creates one synthetic four-seat room and leaves it in the lobby.
// Set PLAYWRIGHT_PATH and use --live with either --burst or --serial.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
assert(process.argv.includes('--live'), 'Use --live to test production');
const serial = process.argv.includes('--serial');
assert(serial !== process.argv.includes('--burst'), 'Choose --serial or --burst');
const { chromium } = require(process.env.PLAYWRIGHT_PATH);

const origin = 'https://wolfgang.23moments.com';
const button = (p,name) => p.getByRole('button',{name,exact:true});
(async () => {
 const browser = await chromium.launch();
 const errors = []; let offline = false;
 const pages = []; let phase='entry'; const versions=new Map();
 const path=u=>u.hostname+u.pathname.replace(/game\/.+$/,'game/room').replace(/games\/.+$/,'games/room');
 const start=Date.now();
 const traces=[], pending=[];
 const commitUrl='https://firestore.googleapis.com/';
 const isCommit=url=>url.startsWith(commitUrl)&&new URL(url).pathname.endsWith(':commit');
 try {
  for (let i=0;i<4;i++){
   const p=await browser.newPage({locale:'en-US',viewport:{width:375,height:812},isMobile:true,hasTouch:true});
   p.setDefaultTimeout(18000);
   p.on('response', r=>pending.push((async()=>{
    const u=new URL(r.url()), status=r.status();
    if(status<400&&!u.pathname.endsWith(':commit'))return;
    const when=Date.now()-start, stage=phase;
    const write=isCommit(r.url()) ? r.request().postDataJSON()?.writes?.[0] : null;
    const version=write?.currentDocument?.updateTime;
    if(version&&!versions.has(version))versions.set(version,versions.size+1);
    const data=status>=400?await r.json().catch(()=>null):null;
    const conflict=isCommit(r.url())&&status===400&&data?.error?.status==='FAILED_PRECONDITION'&&
        /stored version does not match the required base version/.test(data.error.message);
    const revision=versions.get(version);
    traces.push({when,stage,i,status,revision,conflict});
    console.log(when,stage,i,status,path(u),revision??'-',data?.error?.status??'',conflict?'stale revision':'');
   })()));
   p.on('pageerror', e=>errors.push(e.message));
   p.on('console', msg=>{
    if(msg.type()!=='error')return;
    if(i===0&&offline&&msg.text().includes('ERR_INTERNET_DISCONNECTED'))return;
    if(isCommit(msg.location().url)&&msg.text().startsWith('Failed to load resource:'))return; // verified by response below
    errors.push(msg.text().slice(0,125));
   });
   await p.goto(origin+'/?release=0.4.1');
   await p.locator('#home-code').waitFor();
   pages.push(p);
  }
  const host=pages[0];
  await host.locator('header img').evaluate(img=>img.decode());
  assert.match(await host.locator('header img').getAttribute('src'),/logo-small.PNG/);
  const icon=await host.request.get(origin+'/favicon.ico');
  assert.equal(icon.status(),200);
  assert.match(icon.headers()['content-type'],/^image\//);
  const names=['QA Alder','QA Birch','QA Cedar','QA Elm'];
  await button(host,'Create a room').click();
  await host.locator('#player-name').fill(names[0]);
  await button(host,'Open Lobby').click();
  await host.waitForURL('**/game/*');
  const code=host.url().split('/').pop();
  assert.match(code,/^[A-HJ-NP-Z]{4}$/);
  console.log('PASS production create');
  for(let i=1;i<4;i++){
   const p=pages[i];
   if(i===1){await p.locator('#home-code').fill(code); await button(p,'Join').click()}
   else await p.goto(origin+'/join?code='+code);
   await p.locator('#player-name').fill(names[i]);
   await button(p,'Join').click();
   await host.getByText(names[i],{exact:true}).waitFor();
  }
  await host.goto(origin+'/game/'+code.toLowerCase());
  await button(host,'Start Game').click();
  const roles=[];
  for(const p of pages){
   await button(p,'See my role').click();
   const role=p.getByRole('dialog').locator('h3');
   await role.waitFor();
   roles.push((await role.textContent()).toLowerCase());
   await button(p,'Hide role and continue').click();
   await button(p,'I’m ready').click();
  }
  console.log('PASS guests, lobby reload, deal, ready');
  const wolf=roles.findIndex(r=>r.includes('wolf'));
  assert.ok(wolf>=0);
  await host.getByRole('heading',{name:'Night',exact:true}).waitFor();
  await pages[wolf].locator('button[aria-pressed]').filter({hasText:names[wolf]}).click();
  await button(pages[wolf], 'Choose '+names[wolf]).click();
  await pages[wolf].getByText(/Wait for the result/).waitFor();
  phase='offline';offline=true;
  await host.context().setOffline(true);
  await host.getByText(/Connection interrupted/).waitFor();
  await host.context().setOffline(false);
  await host.reload(); offline=false;
  await host.getByText('Host options',{exact:true}).click();
  await button(host,'End night').click();
  await host.getByRole('dialog').getByRole('button',{name:'End night'}).click();
  await host.getByRole('heading',{name:names[wolf]+' speaks first'}).waitFor();
  console.log('PASS host offline and recovery, night to discussion');
  phase='vote';
  const cast=async i=>{
   const p=pages[i],target=names[i===wolf?(i+1)%4:wolf];
   await p.locator('button[aria-pressed]').filter({hasText:target}).click();
   await button(p,'Vote out '+target).click();
   await p.getByRole('heading',{name:'Vote recorded'}).waitFor();
  }
  if(serial){for(let i=0;i<4;i++)await cast(i)}else await Promise.all(pages.map((_,i)=>cast(i)));
  phase='resolve';
  for(const p of pages) await p.getByRole('heading',{name:/Villagers Win/i}).waitFor();
  await pages[wolf].getByText('Your team lost',{exact:true}).waitFor();
  await pages[(wolf+1)%4].getByText('Your team won',{exact:true}).waitFor();
  phase='replay';await button(pages[1],'Request another round').click();
  await host.getByText(/Up for another game/).waitFor();
  await button(host,'Bring everyone back to the lobby').click();
  await button(host,'Start Game').waitFor();
  for(const p of pages) await p.getByText(code,{exact:true}).waitFor();
  await pages[1].getByText('Review last result').click();
  await pages[1].getByRole('heading',{name:/Villagers Win/i}).waitFor();
  console.log('PASS shared result, replay and roster');
  await Promise.all(pending);
  for(const trace of traces.filter(t=>t.status>=400)){
   assert.ok(trace.conflict, 'Unexpected HTTP '+trace.status);
   assert.ok(traces.some(t=>t.i===trace.i&&t.stage===trace.stage&&t.when>trace.when&&t.status===200&&
      t.revision>trace.revision),'Unrecovered version conflict');
  }
  const votes=traces.filter(t=>t.stage==='vote');
  assert.equal(new Set(votes.filter(t=>t.status===200).map(t=>t.i)).size,4);
  console.log('Vote conflicts', votes.filter(t=>t.conflict).length, 'first to last response ms',
   Math.max(...votes.map(t=>t.when))-Math.min(...votes.map(t=>t.when)));
  assert.deepEqual(errors,[]);
 } catch(e) {
  console.error(e.message.slice(0,380),errors.slice(0,3));
  process.exitCode=1;
 } finally {await browser.close()}
})();
