// Oracle Remote V1 — isolated synthetic interaction prototype.
// Run: node experiments/oracle-remote-v1/server.mjs --self-test
// Run: node experiments/oracle-remote-v1/server.mjs
// Loopback only. Use an existing private authenticated HTTPS tunnel to reach
// real phone/TV; never expose the market terminal or broker routes.
// Copy the printed TV and phone URLs (fragment contains session secret).
import { createServer } from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const pages = ['overview', 'charts', 'intelligence', 'portfolio', 'strategies', 'sources'];
const words = new Map([...pages.map(p => [p, p]), ['market radar', 'overview'], ['chart', 'charts'], ['draw line', 'draw'], ['select', 'select'], ['cancel', 'cancel'], ['undo', 'undo']]);
export const fresh = () => ({ page: 'overview', cursor: { x: .5, y: .5 }, drawing: false, anchor: null, lines: [], revision: 0 });
export function apply(state, input) {
  if (!input || typeof input !== 'object') return false;
  let action = input.action;
  if (action === 'voice') {
    if (typeof input.text !== 'string' || input.text.length > 80) return false;
    action = words.get(input.text.trim().toLowerCase().replace(/[.!?]+$/, ''));
  }
  if (pages.includes(action)) {
    state.page = action; state.drawing = false; state.anchor = null;
  } else if (action === 'move') {
    if (![input.x, input.y].every(v => Number.isFinite(v) && v >= 0 && v <= 1)) return false;
    state.cursor = { x: input.x, y: input.y };
  } else if (action === 'draw' && state.page === 'charts') {
    state.drawing = true; state.anchor = null;
  } else if (action === 'select' && state.page === 'charts' && state.drawing) {
    if (!state.anchor) state.anchor = { ...state.cursor };
    else {
      if (state.lines.length >= 100) return false;
      state.lines.push([state.anchor, { ...state.cursor }]); state.anchor = null; state.drawing = false;
    }
  } else if (action === 'undo' && state.page === 'charts') {
    if (state.anchor) state.anchor = null; else state.lines.pop();
  } else if (action === 'cancel') {
    state.drawing = false; state.anchor = null;
  } else return false;
  state.revision++; return true;
}
function selfTest() {
  const s = fresh();
  assert.equal(apply(s, {action:'voice',text:'Charts.'}), true);
  assert.equal(s.page, 'charts');
  assert.equal(apply(s, {action:'voice',text:'open a buy order'}), false);
  assert.equal(apply(s, {action:'move',x:NaN,y:.2}), false);
  assert.equal(apply(s, {action:'move',x:2,y:.2}), false);
  assert.equal(apply(s, {action:'draw'}), true);
  apply(s,{action:'move',x:.1,y:.2}); apply(s,{action:'select'});
  apply(s,{action:'move',x:.8,y:.6}); apply(s,{action:'select'});
  assert.deepEqual(s.lines,[[{x:.1,y:.2},{x:.8,y:.6}]]);
  assert.equal(s.drawing,false);
  apply(s,{action:'draw'}); apply(s,{action:'select'}); apply(s,{action:'portfolio'});
  assert.equal(s.anchor,null); assert.equal(s.drawing,false);
  assert.equal(apply(s,{action:'select'}),false);
  apply(s,{action:'charts'}); apply(s,{action:'undo'});
  assert.equal(s.lines.length,0);
  console.log('Oracle Remote V1 self-test passed (synthetic state only)');
}
const html = String.raw`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Oracle Remote V1</title>
<style>
[hidden]{display:none!important}*{box-sizing:border-box}body{background:#10151b;color:#ecf0f2;font:16px system-ui;margin:0;padding:20px}h1{font-size:22px}small{color:#aab9c6}button,input{font:inherit;border:1px solid #45515d;border-radius:8px;padding:12px;background:#202a34;color:white}button{cursor:pointer}nav{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0}#pad{height:44vh;min-height:150px;touch-action:none;display:grid;place-items:center;border:1px solid #536674;border-radius:16px;background:#17212b;user-select:none}canvas{width:100%;height:min(70vh,650px);display:block;background:#111b25;border-radius:12px}#status{min-height:1.5em}#phone,#tv{max-width:1200px;margin:auto}#command{width:65%}
</style>
<section id="tv" hidden><small>ORACLE / REMOTE V1 · SYNTHETIC INTERACTION DEMO</small><h1 id="heading">Overview</h1><nav id="pages"></nav><canvas id="chart" hidden></canvas><p id="note"></p></section>
<section id="phone" hidden><small>ORACLE / REMOTE V1 · CONTROLLER</small><h1>Remote</h1><nav id="buttons"></nav><div id="pad">Touch to move the TV cursor</div><nav><button id="draw">Draw line</button><button id="select">Select point</button><button id="undo">Undo</button><button id="cancel">Cancel</button></nav><button id="listen">Listen</button> <input id="command" aria-label="Voice or typed command" placeholder="Charts, draw line…"><button id="send">Send</button><p id="status" role="status"></p><small>Watch audio input depends on iOS routing. Keyboard dictation is a fallback. No spoken response.</small></section>
<script>
const $=id=>document.getElementById(id), token=location.hash.slice(1), isTV=new URLSearchParams(location.search).get('role')==='tv';
const pages=['overview','charts','intelligence','portfolio','strategies','sources'];
const label=s=>s[0].toUpperCase()+s.slice(1);
let queue=Promise.resolve(), pendingMove=null, moveInFlight=false, revision=-1;
const headers={'Content-Type':'application/json','Authorization':'Bearer '+token};
function send(action,extra={}) {
  const selection=action==='select'||(action==='voice'&&typeof extra.text==='string'&&extra.text.trim().toLowerCase().replace(/[.!?]+$/,'')==='select');
  if(selection&&pendingMove){const p=pendingMove;pendingMove=null;send('move',p);}
  queue=queue.catch(()=>{}).then(async()=>{const r=await fetch('/command',{method:'POST',headers,body:JSON.stringify({action,...extra})});if(!r.ok)throw Error('Command rejected or session expired');});
  queue.catch(e=>{$('status').textContent=e.message;});return queue;
}
async function flushMove(){if(moveInFlight)return;moveInFlight=true;try{while(pendingMove){const p=pendingMove;pendingMove=null;await send('move',p);}}catch{}finally{moveInFlight=false;}}
function position(e){const r=$('pad').getBoundingClientRect();return{x:Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y:Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))};}
function addButtons(id){for(const p of pages){const b=document.createElement('button');b.textContent=label(p);b.onclick=()=>send(p);$(id).append(b);}}
function render(s){if(s.revision<revision)return;revision=s.revision;$('heading').textContent=label(s.page);$('chart').hidden=s.page!=='charts';$('note').textContent=s.page==='charts'?(s.drawing?(s.anchor?'Select end point':'Select start point'):'Illustrative chart · no market feed'):'Navigation preview only';if(s.page!=='charts')return;
const c=$('chart'),r=c.getBoundingClientRect(),d=devicePixelRatio||1;c.width=Math.round(r.width*d);c.height=Math.round(r.height*d);const ctx=c.getContext('2d');ctx.scale(d,d);const w=r.width,h=r.height;
ctx.strokeStyle='#263748';for(let i=1;i<10;i++){ctx.beginPath();ctx.moveTo(0,h*i/10);ctx.lineTo(w,h*i/10);ctx.stroke();}
ctx.strokeStyle='#6cd6cc';ctx.lineWidth=2;ctx.beginPath();for(let i=0;i<60;i++){const x=w*i/59,y=h*(.72-i*.006+Math.sin(i*.7)*.055+Math.sin(i*.22)*.08);i?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.stroke();
function line(a,b,color){ctx.strokeStyle=color;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(a.x*w,a.y*h);ctx.lineTo(b.x*w,b.y*h);ctx.stroke();}
for(const l of s.lines)line(l[0],l[1],'#f1ca78');if(s.anchor)line(s.anchor,s.cursor,'#b9dff2');
const x=s.cursor.x*w,y=s.cursor.y*h;ctx.strokeStyle='#d7e8f4';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x-12,y);ctx.lineTo(x+12,y);ctx.moveTo(x,y-12);ctx.lineTo(x,y+12);ctx.stroke();ctx.beginPath();ctx.arc(x,y,6,0,Math.PI*2);ctx.stroke();}
async function poll(){try{const r=await fetch('/state',{headers,cache:'no-store'});if(!r.ok)throw Error('Session unavailable');render(await r.json());}catch(e){$('note').textContent=e.message;}setTimeout(poll,125);}
if(isTV){$('tv').hidden=false;addButtons('pages');poll();}
else{$('phone').hidden=false;addButtons('buttons');const pad=$('pad');pad.onpointerdown=e=>{pad.setPointerCapture(e.pointerId);pendingMove=position(e);flushMove();};pad.onpointermove=e=>{if(pad.hasPointerCapture(e.pointerId)){pendingMove=position(e);flushMove();}};pad.onpointerup=e=>{pendingMove=position(e);flushMove();};
for(const a of ['draw','undo','cancel'])$(a).onclick=()=>send(a);
$('select').onclick=()=>send('select');
$('send').onclick=()=>send('voice',{text:$('command').value});
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;let activeRec=null;
$('listen').onclick=()=>{if(activeRec){activeRec.stop();return;}if(!SR){$('status').textContent='Speech unavailable: use keyboard dictation.';return;}const rec=new SR();rec.lang='en-US';rec.interimResults=false;rec.continuous=true;rec.onresult=e=>{for(let i=e.resultIndex;i<e.results.length;i++)if(e.results[i].isFinal)send('voice',{text:e.results[i][0].transcript});};rec.onerror=()=>{$('status').textContent='Speech unavailable: use keyboard dictation.';};rec.onend=()=>{activeRec=null;$('listen').textContent='Listen';};rec.onstart=()=>{$('listen').textContent='Stop';};try{activeRec=rec;rec.start();}catch{activeRec=null;$('status').textContent='Unable to start speech';}};
}
</script></html>`;
function main() {
  const token=randomBytes(24).toString('hex'), state=fresh(), expires=Date.now()+30*60_000;
  const port=Number(process.env.PORT||8791);
  const server=createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');
    const path=req.url.split('?')[0];
    const json=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data));};
    if(req.method==='GET'&&path==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(html);return;}
    const a=Buffer.from(req.headers.authorization||''), b=Buffer.from('Bearer '+token);
    if(Date.now()>expires||a.length!==b.length||!timingSafeEqual(a,b))return json(401,{error:'Session expired or not paired'});
    if(req.method==='GET'&&path==='/state')return json(200,state);
    if(req.method!=='POST'||path!=='/command'||req.headers['content-type']!=='application/json')return json(404,{error:'Unknown route'});
    try{let body='';for await(const chunk of req){body+=chunk;if(body.length>1024)return json(413,{error:'Too large'});}
      return apply(state,JSON.parse(body))?json(200,{revision:state.revision}):json(400,{error:'Unsupported command'});
    }catch{return json(400,{error:'Invalid input'});}
  });
  server.listen(port,'127.0.0.1',()=>{console.log('Private prototype only; session expires in 30 minutes.');console.log('TV: http://127.0.0.1:'+port+'/?role=tv#'+token);console.log('Phone: http://127.0.0.1:'+port+'/#'+token);});
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){if(process.argv.includes('--self-test'))selfTest();else main();}
