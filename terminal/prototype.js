import { init, dispose } from 'klinecharts';
import { appendTick } from './market-data.js';
const chart = init('candidate');
let socket, publish, bars = [], generation = 0, reconnect;
const message = text => document.getElementById('candidateStatus').textContent = text;
chart.setDataLoader({getBars: ({callback}) => callback([],false), subscribeBar: ({callback}) => { publish = callback; }, unsubscribeBar: () => { publish = null; }});
chart.setPeriod({type:'second',span:15});
function connect() {
 const gen=++generation; clearTimeout(reconnect); if(socket) {socket.onclose=null;socket.close();} bars=[];
 chart.setSymbol({ticker:document.getElementById('symbol').value,pricePrecision:2,volumePrecision:6});
 socket=new WebSocket('wss://ws-feed.exchange.coinbase.com'); const seen=new Set();
 socket.onopen=()=>socket.send(JSON.stringify({type:'subscribe',product_ids:[document.getElementById('symbol').value],channels:['matches']}));
 socket.onmessage=e=>{if(gen!==generation)return;const d=JSON.parse(e.data);if(d.type!=='match'||seen.has(d.trade_id))return;const t=Date.parse(d.time);if(!Number.isFinite(t))return;seen.add(d.trade_id);if(seen.size>20000)seen.delete(seen.values().next().value);appendTick(bars,15,Number(d.price),t,5000,Number(d.size));const c=bars.at(-1);if(!c)return;publish?.({timestamp:c.t,open:c.o,high:c.h,low:c.l,close:c.c,volume:c.v});message('LIVE · 15s observed trades');};
 socket.onclose=()=>{message('RECONNECTING · history gap');reconnect=setTimeout(connect,2500);};
 socket.onerror=()=>message('Feed unavailable');
}
document.getElementById('symbol').onchange=connect;
document.getElementById('line').onclick=()=>chart.createOverlay('segment');
document.getElementById('level').onclick=()=>chart.createOverlay('horizontalStraightLine');
document.getElementById('clear').onclick=()=>chart.removeOverlay();
document.getElementById('full').onclick=()=>document.documentElement.requestFullscreen();
new ResizeObserver(()=>chart.resize()).observe(document.getElementById('candidate'));
window.addEventListener('pagehide',()=>{clearTimeout(reconnect);socket.onclose=null;socket.close();dispose('candidate');});
connect();
