// Manual browser practice only. USD microdollars / BTC satoshis; no network calls.
const USD=1000000n,BTC=100000000n,BPS=10000n,INITIAL=1000n*USD;
export const PAPER_SCHEMA='ManualCoinbasePaper/1';
const ceil=(a,b)=>(a+b-1n)/b;
const fail=()=>{throw new Error('Invalid paper journal or unavailable causal observation');};
const ms=n=>Number.isSafeInteger(n)&&n>0;
function priceMicros(value){
 if(typeof value!=='string'||!/^(0|[1-9]\d{0,9})(\.\d{1,6})?$/.test(value))fail();
 const [whole,frac='']=value.split('.');const result=BigInt(whole)*USD+BigInt(frac.padEnd(6,'0'));
 if(result<=0n)fail();return result;
}
export function emptyPaper(){return{schema:PAPER_SCHEMA,journal:[]};}
function fill(state,input){
 const{action,decisionMs,sourceMs,receivedMs,price,product,tradeId}=input;
 if(!['BUY','CLOSE'].includes(action)||product!=='BTC-USD'||![decisionMs,sourceMs,receivedMs].every(ms)||
 !['number','string'].includes(typeof tradeId)||!/^[0-9]{1,25}$/.test(String(tradeId))||
 decisionMs<state.lastMs||sourceMs<decisionMs||receivedMs<sourceMs||receivedMs-sourceMs>15000||
 Math.floor(sourceMs/60000)!==Math.floor(decisionMs/60000)+1||sourceMs%60000>15000)fail();
 const raw=priceMicros(price);let{cash,units,basis,realized,peak,maxDrawdown}=state;
 let cost,debit=0n,credit=0n,modeled,delta;
 // Assumptions: fee 10 bps, slippage 5, full spread 10 (half per side).
 if(action==='BUY'){
  if(units)fail();const budget=cash<INITIAL/10n?cash:INITIAL/10n;
  modeled=ceil(raw*10010n,BPS);delta=(budget*BPS/10010n)*BTC/modeled;
  const notional=ceil(delta*modeled,BTC),fee=ceil(notional*10n,BPS);debit=notional+fee;
  if(!delta||debit>budget)fail();units=delta;cash-=debit;basis=debit;cost=fee+ceil(delta*(modeled-raw),BTC);
 }else{
  if(!units)fail();modeled=raw*9990n/BPS;const notional=units*modeled/BTC,fee=ceil(notional*10n,BPS);
  credit=notional-fee;delta=-units;cost=fee+ceil(units*(raw-modeled),BTC);
  cash+=credit;realized+=credit-basis;basis=0n;units=0n;
 }
 const ln=units*(raw*9990n/BPS)/BTC,liquidation=ln-ceil(ln*10n,BPS),equity=cash+liquidation;
 peak=peak>equity?peak:equity;const dd=(peak-equity)*1000000n/peak;maxDrawdown=maxDrawdown>dd?maxDrawdown:dd;
 const record={action,decisionMs,sourceMs,receivedMs,price,product,tradeId:String(tradeId),
 source:'COINBASE_EXCHANGE / BROWSER_REFERENCE',basis:'FIRST_OBSERVED_NEXT_MINUTE_TRADE / NOT_VERIFIED_BAR_OPEN',
 status:'SIMULATED / NOT BROKER FILLED',modeledMicros:String(modeled),unitsDeltaSats:String(delta),
 costsMicros:String(cost),debitMicros:String(debit),creditMicros:String(credit),cashMicros:String(cash),unitsSats:String(units),equityMicros:String(equity)};
 return{cash,units,basis,realized,peak,maxDrawdown,lastMs:receivedMs,record};
}
const initialState=()=>({cash:INITIAL,units:0n,basis:0n,realized:0n,peak:INITIAL,maxDrawdown:0n,lastMs:0});
function reconstruct(paper){
 if(!paper||paper.schema!==PAPER_SCHEMA||Object.keys(paper).sort().join()!=='journal,schema'||!Array.isArray(paper.journal)||paper.journal.length>1000)fail();
 let state=initialState();
 const norm=value=>JSON.stringify(Object.entries(value).sort(([a],[b])=>a.localeCompare(b)));
 for(const record of paper.journal){const next=fill(state,record);if(norm(record)!==norm(next.record))fail();state=next;}
 return state;
}
export function loadPaper(raw){if(typeof raw!=='string'||raw.length>1024*1024)fail();const paper=JSON.parse(raw);reconstruct(paper);return paper;}
export function paperFill(paper,input){if(paper.journal.length>=1000)fail();const next=fill(reconstruct(paper),input);return{schema:PAPER_SCHEMA,journal:[...paper.journal,next.record]};}
export function paperSummary(paper,price=null){
 const state=reconstruct(paper);let equity=null;
 if(price!==null){const raw=priceMicros(price),n=state.units*(raw*9990n/BPS)/BTC;equity=state.cash+n-ceil(n*10n,BPS);}else if(!state.units)equity=state.cash;
 const money=n=>n===null?null:Number(n)/1e6;
 return{cash:money(state.cash),units:Number(state.units)/1e8,equity:money(equity),pnl:equity===null?null:money(equity-INITIAL),realized:money(state.realized),
 drawdownPct:equity===null?null:Math.max(Number(state.maxDrawdown)/10000,Number((state.peak>equity?state.peak-equity:0n)*1000000n/state.peak)/10000),events:paper.journal.length};
}
