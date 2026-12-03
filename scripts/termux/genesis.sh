#!/usr/bin/env bash
# Genesis Terminal control for Termux on the founder's Android TV (issue #105). Read-only market data only: no broker
# writes, no paid services. Secrets stay in owner-only files under ~/.config/genesis and are never printed.
#
#   genesis.sh setup               write ~/.config/genesis/genesis.env (0600) with safe defaults, once
#   genesis.sh start | stop | restart | status | logs
#   genesis.sh preflight [--online]   credential, time zone, storage, rights and LAN checks (never prints a key)
#   genesis.sh attest              founder rights attestation for Alpaca retain + derive (asks you to type ATTEST)
#   genesis.sh probe [minutes]     resource probe during the US regular session, decides whether to add symbols
#   genesis.sh update [commit]     stop, fetch the branch, pin a commit, install, build, run focused tests, start
#   genesis.sh rollback            go back to the commit that ran before the last update
#   genesis.sh sec-contact [email]   set the contact address SEC EDGAR requires (stored only in ~/.config/genesis/genesis.env)
#   genesis.sh etoro-key [--remove]  type your read-only eToro apiKey and userKey (hidden); saved owner-only, never printed
#   genesis.sh langfuse-key [--remove]  type your Langfuse Cloud project keys (hidden); saved owner-only
#   genesis.sh attest-export coinbase|alpaca   your decision to let structural traces (no prices or text) of that source go to Langfuse
#   genesis.sh langfuse-test         send one content-free test trace and show Langfuse's receipt
#   genesis.sh trade [summary|list|open|close|void]   your private trade journal vs +5% net (kept on this TV only)
#   genesis.sh depth on|off          Coinbase order-book depth for the cockpit tape (heavier; run probe first)
#   genesis.sh stock-flow on|off     IEX bid/ask quotes: stock spread and buyer/seller side (heavier; needs a passing probe)
#   genesis.sh notify on [--named]|off|test   corner alerts to the iPhone (ntfy app); minimal text unless --named
#   genesis.sh internals status|macro|sectors|off   macro/sector ETF proxies (probe-gated: 5 -> 10 -> 20 symbols)
#   genesis.sh voice new [name] [--snapshot] | list | revoke <id>   Siri Shortcut control of the TV view (token shown once)
#   genesis.sh sources               Intelligence Bureau coverage: each source's state and last poll, and what waits on you
#   genesis.sh soak start|report|clear   pin this commit and measure an uninterrupted run (72 h gate groundwork; measures, never passes)
#   genesis.sh lan [--enable|--disable]  show the TV's private address; --enable lets the paired iPhone reach it
#   genesis.sh dev [start|stop|status]   DEVELOPMENT: deterministic synthetic market on port 8815 (not market data)
#   genesis.sh replay [start [UTC time]|stop|status]   REPLAY: step through stored evidence as it was known, port 8816 (read-only)
set -euo pipefail
umask 077

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
CONF_DIR="$HOME/.config/genesis"
DATA_DIR="$HOME/.local/share/genesis"
ENV_FILE="$CONF_DIR/genesis.env"
PID_FILE="$DATA_DIR/genesis.pid"
LOG_FILE="$DATA_DIR/genesis.log"
PREVIOUS="$CONF_DIR/previous-commit"
BUILT="$DATA_DIR/built-commit"
DEV_PID="$DATA_DIR/genesis-dev.pid"
DEV_LOG="$DATA_DIR/genesis-dev.log"
DEV_PORT="${GENESIS_DEV_PORT:-8815}"
REPLAY_PID="$DATA_DIR/genesis-replay.pid"
REPLAY_LOG="$DATA_DIR/genesis-replay.log"
REPLAY_PORT="${GENESIS_REPLAY_PORT:-8816}"
BRANCH="${GENESIS_BRANCH:-claude/oracle-genesis-terminal-resume-baoojd}"
mkdir -p "$CONF_DIR" "$DATA_DIR"
chmod 700 "$CONF_DIR" "$DATA_DIR"

say() { printf '%s\n' "$*"; }
# Termux keep-awake lock: stop() releases it, so update and rollback take it again right after stopping Genesis.
wake_lock() { command -v termux-wake-lock >/dev/null 2>&1 && termux-wake-lock || true; }
load_env() { [ -f "$ENV_FILE" ] || setup >/dev/null; set -a; . "$ENV_FILE"; set +a; }

lan_address() {
  node -e "const os=require('os');const a=Object.values(os.networkInterfaces()).flat().filter(i=>i&&i.family==='IPv4'&&!i.internal&&/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address));process.stdout.write(a[0]?a[0].address:'')"
}

setup() {
  if [ -f "$ENV_FILE" ]; then say "Keeping existing $ENV_FILE"; else
    cat > "$ENV_FILE" <<EOF
# Genesis Terminal on this TV. No secrets in this file: keys live in their own 0600 files.
GENESIS_MODE=LIVE_INTELLIGENCE
GENESIS_PORT=8814
GENESIS_DB=$DATA_DIR/genesis-live.sqlite
GENESIS_COINBASE_LIVE=1
GENESIS_ALPACA_LIVE=1
GENESIS_ALPACA_SYMBOLS=NVDA,AAPL,TSLA,SPY,QQQ
GENESIS_ALPACA_CREDENTIAL_FILE=$CONF_DIR/alpaca.json
# Provisional evidence cap from issue #105; the runtime also keeps 128 MiB of free space.
GENESIS_EVIDENCE_MAX_MIB=256
# Uncomment to let the paired iPhone reach the Terminal on the home Wi-Fi (private address only):
# GENESIS_LAN_HOST=$(lan_address)
# Optional: SEC EDGAR requires a contact in its User-Agent; set your own if you want SEC filings.
# GENESIS_SEC_CONTACT=
EOF
    chmod 600 "$ENV_FILE"
    say "Wrote $ENV_FILE"
  fi
}

pid_alive() {
  [ -f "$PID_FILE" ] || return 1
  local pid; pid="$(cat "$PID_FILE")"
  [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null && tr '\0' ' ' < "/proc/$pid/cmdline" 2>/dev/null | grep -q 'unified-radar.js'
}

health() {
  node -e "fetch('http://127.0.0.1:'+(process.env.GENESIS_PORT||8814)+'/api/health',{signal:AbortSignal.timeout(3000)}).then(r=>r.json()).then(j=>console.log(JSON.stringify(j))).catch(()=>{console.log('{\"status\":\"down\"}');process.exit(1)})"
}

start() {
  load_env
  if pid_alive; then say "Genesis already running (pid $(cat "$PID_FILE"))"; return 0; fi
  [ -f "$ROOT/terminal/dist/genesis/radar.html" ] || { say "No Terminal build in $ROOT: run 'genesis.sh update' first."; exit 1; }
  local head; head="$(cd "$ROOT" && git rev-parse HEAD 2>/dev/null || echo unknown)"
  if [ "$(cat "$BUILT" 2>/dev/null)" != "$head" ]; then say "The build is not from the checked-out commit $head: run 'genesis.sh update $head' to install, build and test it."; exit 1; fi
  command -v termux-wake-lock >/dev/null 2>&1 && termux-wake-lock || true
  cd "$ROOT"
  export GENESIS_RELEASE="$(git rev-parse --short HEAD 2>/dev/null || true)" # tags Langfuse traces with the running commit
  printf '%s start %s\n' "$(date -u +%FT%TZ)" "$(git rev-parse --short HEAD 2>/dev/null || echo unknown)" >> "$LOG_FILE"
  nohup node scripts/unified-radar.js >> "$LOG_FILE" 2>&1 &
  echo $! > "$PID_FILE"
  for _ in $(seq 1 30); do
    if health >/dev/null 2>&1; then say "Genesis is up: http://127.0.0.1:${GENESIS_PORT:-8814}${GENESIS_LAN_HOST:+  ·  phone: http://$GENESIS_LAN_HOST:${GENESIS_PORT:-8814}}"; return 0; fi
    pid_alive || { say "Genesis exited during start. Last log lines:"; tail -n 20 "$LOG_FILE"; exit 1; }
    sleep 1
  done
  say "Genesis started (pid $(cat "$PID_FILE")) but health did not answer within 30 s; check 'genesis.sh logs'."
}

stop() {
  soak_warn
  if pid_alive; then
    local pid; pid="$(cat "$PID_FILE")"
    kill -TERM "$pid"
    for _ in $(seq 1 30); do pid_alive || break; sleep 1; done
    if pid_alive; then
      if [ "${1:-}" = "--force" ]; then kill -KILL "$pid"; say "Forced stop (SQLite WAL recovers on next start)."; else
        say "Genesis did not stop within 30 s (pid $pid). Run 'genesis.sh stop --force' to kill it."; exit 1; fi
    fi
    say "Genesis stopped."
  else say "Genesis is not running."; fi
  rm -f "$PID_FILE"
  command -v termux-wake-unlock >/dev/null 2>&1 && termux-wake-unlock || true
}

# Sweep 8: the coverage map in text, for the phone (read-only; asks the running Terminal, fetches nothing itself).
sources() {
  load_env
  pid_alive || { say "The Terminal is not running: genesis.sh start"; return 1; }
  node -e "
    fetch('http://127.0.0.1:'+(process.env.GENESIS_PORT||8814)+'/api/intelligence/coverage',{signal:AbortSignal.timeout(5000)}).then(r=>r.json()).then(c=>{
      for (const l of c.layers) {
        console.log(l.label+': '+l.connected+' / '+l.total+' connected');
        for (const e of c.entries.filter(e=>e.layer===l.id)) console.log('  '+e.state.toLowerCase().replaceAll('_',' ').padEnd(16)+e.name+(e.health?' · '+e.health.toLowerCase().replaceAll('_',' '):''));
      }
      console.log('Waiting on you:'); for (const a of c.founderActions) console.log('  - '+a.name+': '+a.next);
    }).catch(()=>{console.log('coverage: unavailable');process.exitCode=1;});"
}

status() {
  load_env
  if pid_alive; then say "process: running (pid $(cat "$PID_FILE"))"; else say "process: not running"; fi
  say "commit:  $(cd "$ROOT" && git rev-parse --short HEAD 2>/dev/null || echo unknown)"
  say "health:  $(health || true)"
  node -e "
    fetch('http://127.0.0.1:'+(process.env.GENESIS_PORT||8814)+'/api/alpaca/status',{signal:AbortSignal.timeout(3000)}).then(r=>r.json()).then(s=>{
      const r=Object.fromEntries(['rssMiB','cpuPercent','databaseMiB','walMiB'].map(k=>[k,(s.resource||{})[k]??'—']));
      console.log('equities: '+s.phase+(s.code?' ('+s.code+')':'')+' · session '+(s.session&&s.session.state)+' · '+s.symbols.length+' symbols · trades '+s.trades+' · reconnects '+s.reconnects);
      console.log('rights:   '+Object.entries(s.rights).map(([k,v])=>k+(v?' ALLOW':' closed')).join(' · '));
      console.log('resource: rss '+r.rssMiB+' MiB · cpu '+r.cpuPercent+'% · db '+r.databaseMiB+' MiB · wal '+r.walMiB+' MiB · p95 receipt-event '+(s.receiptToEventMs&&s.receiptToEventMs.p95)+' ms'+(s.storagePressure?' · STORAGE PRESSURE':''));
    }).catch(()=>console.log('equities: status unavailable'))"
  node -e "
    fetch('http://127.0.0.1:'+(process.env.GENESIS_PORT||8814)+'/api/stream/latency',{signal:AbortSignal.timeout(3000)}).then(r=>r.json()).then(l=>{
      const f=s=>s.samples?('p50 '+s.p50+' · p95 '+s.p95+' · p99 '+s.p99+' ms ('+s.samples+')'):'no samples yet';
      console.log('push:     receipt→sent '+f(l.receiptToSendMs)+' | arrival→screen '+f(l.arrivalToPaintMs));
    }).catch(()=>console.log('push:     latency unavailable'))"
  node -e "
    fetch('http://127.0.0.1:'+(process.env.GENESIS_PORT||8814)+'/api/health',{signal:AbortSignal.timeout(3000)}).then(r=>r.json()).then(h=>{
      const c=h.clock; if(!c){console.log('clock:    not measured in this mode');return;}
      if(c.behindMs===undefined){console.log('clock:    '+c.state+(c.lastError?' ('+c.lastError+')':''));return;}
      const s=v=>(Math.abs(v)/1000).toFixed(2)+' s';
      console.log('clock:    TV '+s(c.behindMs)+(c.behindMs>=0?' behind':' ahead of')+' Coinbase ±'+s(c.uncertaintyMs)+' · tolerance '+(c.toleranceMs/1000)+' s · '+c.state+' · '+c.measuredAt);
    }).catch(()=>console.log('clock:    unavailable'))"
  node -e "
    fetch('http://127.0.0.1:'+(process.env.GENESIS_PORT||8814)+'/api/health',{signal:AbortSignal.timeout(3000)}).then(r=>r.json()).then(h=>{
      const q=h.quotes; if(!q){console.log('spread:   not in this mode');return;}
      console.log('spread:   '+q.ticker.state+(q.ticker.error&&q.ticker.state==='REJECTED'?' ('+q.ticker.error+')':'')+' · depth '+q.depth.state+(q.depth.state==='REJECTED'&&q.depth.error?' ('+q.depth.error+')':''));
    }).catch(()=>console.log('spread:   unavailable'))"
  node -e "
    fetch('http://127.0.0.1:'+(process.env.GENESIS_PORT||8814)+'/api/health',{signal:AbortSignal.timeout(3000)}).then(r=>r.json()).then(h=>{
      const n=h.notify; if(!n){console.log('notify:   unavailable');return;}
      console.log('notify:   '+(n.enabled?'on ('+n.detail+') · sent '+n.sent+' · last hour '+n.sentLastHour+'/'+n.perHour+(n.lastError?' · last error '+n.lastError:''):'off'));
    }).catch(()=>console.log('notify:   unavailable'))"
  node -e "
    fetch('http://127.0.0.1:'+(process.env.GENESIS_PORT||8814)+'/api/health',{signal:AbortSignal.timeout(3000)}).then(r=>r.json()).then(h=>{
      const l=h.langfuse; if(!l){console.log('trace:    langfuse not configured (genesis.sh langfuse-key)');return;}
      const r=l.lastReceipt; console.log('trace:    langfuse '+l.state+' · sent '+l.sent+' · held back by rights '+l.blockedByRights+' · queued '+l.queued
        +(r?' · last receipt HTTP '+r.http+' '+r.at:' · no receipt yet'));
    }).catch(()=>console.log('trace:    unavailable'))"
  node -e "
    fetch('http://127.0.0.1:'+(process.env.GENESIS_PORT||8814)+'/api/radar?instrument=BTC-USD&seconds=60',{signal:AbortSignal.timeout(6000)}).then(r=>r.json()).then(d=>{
      const b=d.broker; if(!b){console.log('etoro:    not configured (genesis.sh etoro-key)');return;}
      const src=Object.entries(b.sources||{}).map(([k,v])=>k+' '+String(v.status).toLowerCase()).join(' · ');
      console.log('etoro:    '+(src||'waiting')+' · '+(b.instruments||[]).length+' instruments · read-only');
    }).catch(()=>console.log('etoro:    unavailable'))"
}

# Sets or replaces KEY=VALUE in the private env file (owner-only); the value is never printed.
set_env() {
  [ -f "$ENV_FILE" ] || setup >/dev/null
  sed -i "/^$1=/d" "$ENV_FILE"
  printf '%s=%s\n' "$1" "$2" >> "$ENV_FILE"
  chmod 600 "$ENV_FILE"
}
# Discards anything already typed or pasted ahead of a prompt (lines queued behind this command by a multi-line paste), so a stray
# command can never be read as an answer or as a key; the typed answer then starts fresh.
drain_input() { while IFS= read -r -t 0.2 -n 4096 _; do :; done; }
unset_env() { [ -f "$ENV_FILE" ] && sed -i "/^$1=/d" "$ENV_FILE" || true; }
# iPhone notifications through the free ntfy app: a random secret topic on ntfy.sh. Minimal text unless --named.
notify() {
  load_env
  case "${1:-}" in
    on)
      local topic="${GENESIS_NOTIFY_TOPIC:-}"
      [ -n "$topic" ] || topic="genesis-$(node -e "process.stdout.write(require('crypto').randomBytes(18).toString('base64url'))")"
      set_env GENESIS_NOTIFY_TOPIC "$topic"
      if [ "${2:-}" = "--named" ]; then set_env GENESIS_NOTIFY_DETAIL named; else unset_env GENESIS_NOTIFY_DETAIL; fi
      say "Notifications on ($([ "${2:-}" = "--named" ] && echo 'named: market symbol and a fixed label' || echo 'minimal: which corner only')). Never prices, account or journal data."
      say "On the iPhone: install the free ntfy app, tap +, server ntfy.sh, topic:"
      say "  $topic"
      say "Keep the topic private (anyone who knows it can read these alerts). Then: genesis.sh restart, then genesis.sh notify test" ;;
    off) unset_env GENESIS_NOTIFY_TOPIC; unset_env GENESIS_NOTIFY_DETAIL; say "Notifications off. Apply with: genesis.sh restart." ;;
    test) node -e "
        fetch('http://127.0.0.1:'+(process.env.GENESIS_PORT||8814)+'/api/notify/test',{method:'POST',headers:{'content-type':'application/json','x-radar-action':'notify'},body:'{}',signal:AbortSignal.timeout(12000)})
        .then(r=>r.json()).then(j=>console.log(j.outcome==='SENT'?'Sent: check the iPhone (and the watch).':j.outcome==='NOT_CONFIGURED'?'Not configured: genesis.sh notify on, then restart.':'Failed: '+(j.error||j.outcome)))
        .catch(()=>console.log('Genesis is not running (genesis.sh start).'))" ;;
    *) say "Usage: genesis.sh notify on [--named] | off | test" ;;
  esac
}

# Stock order flow: IEX bid/ask quotes give each stock print a side (approximate). Heavier: needs a passing probe first.
stock_flow() {
  load_env
  case "${1:-}" in
    on)
      if [ "${2:-}" != "--force" ]; then
        (cd "$ROOT" && GENESIS_ALPACA_SYMBOLS="${GENESIS_ALPACA_SYMBOLS:-}" node --no-warnings -e "
          import('./scripts/internals.mjs').then(({ latestProbe }) => {
            const p = latestProbe(), n = (process.env.GENESIS_ALPACA_SYMBOLS || 'NVDA,AAPL,TSLA,SPY,QQQ').split(',').filter(Boolean).length;
            if (p && ['EXPAND_OK', 'AT_PLAN_LIMIT'].includes(p.verdict) && p.measured?.symbols === n) process.exit(0);
            console.log('Not switched on: run genesis.sh probe 10 during US hours first (the latest probe must pass at '+n+' symbols), or add --force.');
            process.exit(2);
          })") || return 0
      fi
      set_env GENESIS_ALPACA_QUOTES 1
      say "Stock order flow on. Apply with: genesis.sh restart. Then measure during US hours: genesis.sh probe 10 (if it says HOLD: genesis.sh stock-flow off)." ;;
    off) unset_env GENESIS_ALPACA_QUOTES; say "Stock order flow off. Apply with: genesis.sh restart." ;;
    *) say "Usage: genesis.sh stock-flow on|off [--force] (currently $(grep -q '^GENESIS_ALPACA_QUOTES=1' "$ENV_FILE" 2>/dev/null && echo on || echo off))" ;;
  esac
}

# Sweep 5 voice: Siri Shortcuts on the iPhone change the TV view. The token is printed ONCE here; only its hash is kept.
voice() {
  load_env
  local port="${GENESIS_PORT:-8814}"
  case "${1:-list}" in
    new)
      local name="${2:-iPhone}" snap="false"
      [ "${3:-}" = "--snapshot" ] && snap="true"
      [ -n "${GENESIS_LAN_HOST:-}" ] || say "Note: phone access is off. Run genesis.sh lan --enable and genesis.sh restart so the iPhone can reach the TV."
      GENESIS_VOICE_NAME="$name" GENESIS_VOICE_SNAPSHOT="$snap" node -e "
        fetch('http://127.0.0.1:$port/api/voice/devices',{method:'POST',headers:{'content-type':'application/json','x-radar-action':'voice-device'},
          body:JSON.stringify({name:process.env.GENESIS_VOICE_NAME,snapshot:process.env.GENESIS_VOICE_SNAPSHOT==='true'}),signal:AbortSignal.timeout(5000)})
        .then(async r=>{const j=await r.json();if(!r.ok){console.log('Not created: '+(j.error||r.status));process.exit(1);}
          const host=process.env.GENESIS_LAN_HOST||'<TV address>';
          console.log('Voice device '+j.id+' ('+j.name+'), allowed: '+j.scopes.join(', ')+', expires '+j.expiresAt.slice(0,10));
          console.log('Address:  http://'+host+':$port/api/voice/command');
          console.log('Header:   Authorization = Bearer '+j.token);
          console.log('Shown once. Put it only in the Shortcut (docs/omega/VOICE-CONTROL.md). Revoke with: genesis.sh voice revoke '+j.id);})
        .catch(()=>{console.log('Genesis is not running (genesis.sh start).');process.exit(1);})" ;;
    list) node -e "
        fetch('http://127.0.0.1:$port/api/voice/devices',{signal:AbortSignal.timeout(5000)}).then(r=>r.json()).then(j=>{
          if(!j.devices.length){console.log('No voice devices.');return;}
          for(const d of j.devices)console.log(d.id+'  '+d.state.padEnd(8)+d.name+'  ['+d.scopes.join(',')+']  last used '+(d.lastSeenAt||'never')+'  expires '+d.expiresAt.slice(0,10));})
        .catch(()=>console.log('Genesis is not running (genesis.sh start).'))" ;;
    revoke) GENESIS_VOICE_ID="${2:-}" node -e "
        fetch('http://127.0.0.1:$port/api/voice/devices/revoke',{method:'POST',headers:{'content-type':'application/json','x-radar-action':'voice-device'},
          body:JSON.stringify({id:process.env.GENESIS_VOICE_ID}),signal:AbortSignal.timeout(5000)})
        .then(r=>console.log(r.ok?'Revoked.':'No active voice device with that id (see genesis.sh voice list).'))
        .catch(()=>console.log('Genesis is not running (genesis.sh start).'))" ;;
    *) say "Usage: genesis.sh voice new [name] [--snapshot] | list | revoke <id>" ;;
  esac
}

# Sweep 3 market internals: macro and sector ETF proxies on IEX, grown along the probe's steps (5 -> 10 -> 20 symbols).
internals() {
  load_env
  case "${1:-status}" in
    status) (cd "$ROOT" && node --no-warnings scripts/internals.mjs status) ;;
    macro|sectors|off)
      local list
      if list=$(cd "$ROOT" && node --no-warnings scripts/internals.mjs "$1" "${2:-}"); then
        set_env GENESIS_ALPACA_SYMBOLS "$list"
        say "IEX symbols now: $list"
        say "Apply with: genesis.sh restart. Then measure during US hours: genesis.sh probe 10"
      fi ;;
    *) say "Usage: genesis.sh internals status|macro|sectors|off [--force]" ;;
  esac
}
# Coinbase order-book depth (sweep 2): the heaviest feed, off by default. Turn on after the resource probe; restart to apply.
depth() {
  case "${1:-}" in
    on) set_env GENESIS_COINBASE_DEPTH 1; say "Depth on. Apply with: genesis.sh restart. Then check: genesis.sh status (spread line) and genesis.sh probe 10." ;;
    off) unset_env GENESIS_COINBASE_DEPTH; say "Depth off. Apply with: genesis.sh restart." ;;
    *) say "Usage: genesis.sh depth on|off (currently $(grep -q '^GENESIS_COINBASE_DEPTH=1' "$ENV_FILE" 2>/dev/null && echo on || echo off))" ;;
  esac
}

# SEC EDGAR fair-access: requests must identify a contact. Kept in the private env file, never in the repository.
sec_contact() {
  local email="${1:-}"
  if [ -z "$email" ]; then read -r -p "Contact email for SEC EDGAR requests: " email; fi
  if ! [[ "$email" =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]] || [ "${#email}" -gt 160 ]; then say "That does not look like an email address; nothing changed."; exit 1; fi
  set_env GENESIS_SEC_CONTACT "$email"
  say "Saved GENESIS_SEC_CONTACT in $ENV_FILE (owner-only). Run 'genesis.sh restart' so EDGAR filings and company facts start."
}

# eToro read-only key pair, typed here at a hidden prompt: never in chat, history, logs or the repository.
etoro_key() {
  if [ "${1:-}" = "--remove" ]; then
    rm -f "$CONF_DIR/etoro.json"; unset_env GENESIS_ETORO_CREDENTIAL_FILE; unset_env GENESIS_ETORO_QUOTE_CUSTODY
    say "eToro credential removed. Run 'genesis.sh restart'."; return 0
  fi
  [ -t 0 ] || { say "Run this in the terminal itself: it asks for the keys at a hidden prompt."; exit 1; }
  say "eToro READ-ONLY keys. They are stored in $CONF_DIR/etoro.json (owner-only) and sent only to eToro's API host."
  say "Genesis never places, edits or cancels orders. Quote retention stays OFF until you decide otherwise."
  say "Run this command on its own; paste each key when asked (nothing shows while you paste)."
  local api user
  drain_input
  read -r -s -p "eToro API key (hidden): " api; echo
  read -r -s -p "eToro user key (hidden): " user; echo
  local shape='^[A-Za-z0-9._~+/=-]{8,1024}$'
  if ! [[ "$api" =~ $shape ]] || ! [[ "$user" =~ $shape ]]; then
    api=""; user=""; say "A key had unexpected characters (spaces, quotes or too short). Nothing was saved; try again."; exit 1
  fi
  printf '%s\n%s\n' "$api" "$user" | node -e "
    let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const [apiKey,userKey]=s.split('\\n');
      require('fs').writeFileSync(process.argv[1],JSON.stringify({apiKey,userKey}),{mode:0o600});})" "$CONF_DIR/etoro.json"
  api=""; user=""
  chmod 600 "$CONF_DIR/etoro.json"
  set_env GENESIS_ETORO_CREDENTIAL_FILE "$CONF_DIR/etoro.json"
  say "Saved. Run 'genesis.sh restart', wait a minute, then 'genesis.sh status': the etoro line shows which reads connected."
}

# Langfuse Cloud (free Hobby tier): project keys typed at a hidden prompt, stored owner-only, sent only to Langfuse's API host.
langfuse_key() {
  if [ "${1:-}" = "--remove" ]; then
    rm -f "$CONF_DIR/langfuse.json"; unset_env GENESIS_LANGFUSE_KEY_FILE; unset_env GENESIS_LANGFUSE_HOST
    say "Langfuse keys removed. Run 'genesis.sh restart'."; return 0
  fi
  [ -t 0 ] || { say "Run this in the terminal itself: it asks for the keys at a hidden prompt."; exit 1; }
  say "Langfuse Cloud project keys (Settings -> API Keys in your project). Stored in $CONF_DIR/langfuse.json (owner-only)."
  say "Run this command on its own. Type 1 or 2 for the region, then paste each key when asked (nothing shows while you paste)."
  local region host pk sk
  drain_input
  read -r -p "Project region: 1 = EU (cloud.langfuse.com), 2 = US (us.cloud.langfuse.com) [1]: " region
  case "${region:-1}" in 1) host="https://cloud.langfuse.com" ;; 2) host="https://us.cloud.langfuse.com" ;; *) say "Choose 1 or 2; nothing saved."; exit 1 ;; esac
  read -r -s -p "Public key (pk-lf-..., hidden): " pk; echo
  read -r -s -p "Secret key (sk-lf-..., hidden): " sk; echo
  if ! [[ "$pk" =~ ^pk-lf-[A-Za-z0-9-]{8,80}$ ]] || ! [[ "$sk" =~ ^sk-lf-[A-Za-z0-9-]{8,80}$ ]]; then
    pk=""; sk=""; say "A key did not look like pk-lf-... / sk-lf-.... Nothing was saved; try again."; exit 1
  fi
  printf '%s\n%s\n' "$pk" "$sk" | node -e "
    let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const [publicKey,secretKey]=s.split('\\n');
      require('fs').writeFileSync(process.argv[1],JSON.stringify({publicKey,secretKey}),{mode:0o600});})" "$CONF_DIR/langfuse.json"
  pk=""; sk=""
  chmod 600 "$CONF_DIR/langfuse.json"
  set_env GENESIS_LANGFUSE_KEY_FILE "$CONF_DIR/langfuse.json"
  set_env GENESIS_LANGFUSE_HOST "$host"
  say "Saved. Run 'genesis.sh restart', then 'genesis.sh langfuse-test' (sends one trace with no market content)."
}

# Your decision, recorded as append-only evidence: structural traces of that market source (identifiers, kinds, times and versions;
# no prices, sizes, text or directions) may go to your own Langfuse project. Revoke any time in Sources -> Rights.
attest_export() {
  load_env
  local provider label terms
  case "${1:-}" in
    coinbase) provider="coinbase-exchange-private"; label="Coinbase"; terms="Your Coinbase permission is recorded as private deterministic use; Genesis cannot check that it covers third-party processing, so this is your decision and your responsibility." ;;
    alpaca) provider="alpaca-iex"; label="Alpaca IEX"; terms="Alpaca's published terms forbid sharing data or derivatives with third parties. Structural metadata holds no prices or text, but only Alpaca can waive that clause, so this is your decision and your responsibility." ;;
    *) say "Usage: genesis.sh attest-export coinbase|alpaca"; exit 2 ;;
  esac
  local statement="Founder attestation: I authorise Genesis to send structural trace metadata (identifiers, kinds, times and versions; no prices, sizes, text or directions) derived from my $label data to my own Langfuse Cloud project. I accept responsibility for the provider's terms. No model inference, training, redistribution or trading use."
  say "This records YOUR decision for $label:"
  say ""
  say "  $statement"
  say ""
  say "$terms"
  say "Revoke later in Sources -> Rights; revoking stops further export (what Langfuse already holds is deleted in your Langfuse project)."
  drain_input
  read -r -p "Type ATTEST to record it, anything else to cancel: " answer
  [ "$answer" = "ATTEST" ] || { say "Cancelled; nothing recorded."; return 0; }
  PROVIDER="$provider" STATEMENT="$statement" node -e "
    fetch('http://127.0.0.1:'+(process.env.GENESIS_PORT||8814)+'/api/rights/attest',{method:'POST',headers:{'Content-Type':'application/json','X-Radar-Action':'rights'},
      body:JSON.stringify({provider:process.env.PROVIDER,purposes:['export'],statement:process.env.STATEMENT})})
      .then(async r=>{const j=await r.json();if(!r.ok)throw new Error(j.error||r.status);console.log('Recorded: '+j.attested.join(', ')+' · evidence '+String(j.id).slice(0,12));})
      .catch(e=>{console.log('Not recorded: '+e.message+' (is Genesis running? start it first)');process.exit(1)})"
}

langfuse_test() {
  load_env
  node -e "
    fetch('http://127.0.0.1:'+(process.env.GENESIS_PORT||8814)+'/api/langfuse/test',{method:'POST',headers:{'X-Radar-Action':'langfuse-test'},signal:AbortSignal.timeout(20000)})
      .then(async r=>{const j=await r.json();if(!r.ok)throw new Error(j.error||r.status);const x=j.result||{};
        console.log(x.ok?'Langfuse receipt: HTTP '+x.http+', '+x.accepted+' accepted, '+x.rejected+' rejected · host '+j.status.host:'Langfuse test failed: '+(x.error||('HTTP '+x.http)));
        if(!x.ok)process.exit(1)})
      .catch(e=>{console.log('Test not run: '+e.message+' (needs langfuse-key, then restart)');process.exit(1)})"
}

SOAK_FILE="$DATA_DIR/soak.json"
soak_warn() { [ -f "$SOAK_FILE" ] && say "NOTE: a soak is recorded ($SOAK_FILE). Stopping, restarting or updating Genesis now disqualifies it; 'genesis.sh soak clear' forgets it."; return 0; }

# A prospective soak must be one uninterrupted run of one pinned commit; this records the pin and reports continuity. It never passes a gate.
soak() {
  load_env
  case "${1:-report}" in
    start)
      pid_alive || { say "Genesis is not running; start it first, then run 'genesis.sh soak start'."; exit 1; }
      local head; head="$(cd "$ROOT" && git rev-parse --short HEAD)"
      [ "$(cat "$BUILT" 2>/dev/null | cut -c1-7)" = "$head" ] || { say "The running build is not from the checked-out commit $head; run 'genesis.sh update' first."; exit 1; }
      [ -f "$SOAK_FILE" ] && { say "A soak is already recorded. Run 'genesis.sh soak report', or 'genesis.sh soak clear' to start over."; exit 1; }
      COMMIT="$head" DB="${GENESIS_DB:-$DATA_DIR/genesis-live.sqlite}" node -e "
        const fs=require('fs');const size=['','-wal'].reduce((n,s)=>n+(fs.existsSync(process.env.DB+s)?fs.statSync(process.env.DB+s).size:0),0);
        fs.writeFileSync(process.argv[1],JSON.stringify({commit:process.env.COMMIT,startedAtMs:Date.now(),dbBytes:size}),{mode:0o600});" "$SOAK_FILE"
      say "Soak started on commit $head at $(date -u +%FT%TZ). For 72 hours: keep the TV awake and on, do not update, restart or stop Genesis, do not change anything."
      say "Check any time with: bash scripts/termux/genesis.sh soak report" ;;
    report)
      (cd "$ROOT" && node --no-warnings scripts/soak-report.mjs --db "${GENESIS_DB:-$DATA_DIR/genesis-live.sqlite}" --soak "$SOAK_FILE" --log "$LOG_FILE" --commit "$(git rev-parse --short HEAD)") | node -e "
        let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const r=JSON.parse(s);
          if(!r.observedHours&&r.verdict){console.log('soak: '+r.verdict+(r.note?' - '+r.note:''));return;}
          console.log('soak:     '+r.verdict+' · '+r.observedHours+' of 72 h · commit '+r.pinnedCommit+(r.commitUnchanged?'':' CHANGED')+' · restarts '+r.restarts+' · coverage gaps '+r.coverageGaps);
          for(const x of r.sources)console.log('          '+x.source+': ok '+(x.okShare*100).toFixed(1)+'% · longest gap '+Math.round(x.maxGapMs/1000)+' s · polls '+x.polls);
          console.log('          database growth '+(r.databaseGrowthMiBPerHour??'—')+' MiB/h'+(r.projectedHoursTo256MiB?' · '+r.projectedHoursTo256MiB+' h to the 256 MiB cap':''));
          if(r.reasons.length)console.log('          not qualifying: '+r.reasons.join(', '));
          console.log('          '+r.note);})" ;;
    clear) rm -f "$SOAK_FILE"; say "Soak record removed." ;;
    *) say "Usage: genesis.sh soak start|report|clear"; exit 2 ;;
  esac
}

attest() {
  load_env
  local statement='Founder attestation: keeping my own Alpaca IEX market data on this private Genesis host and deriving private charts and signals from it is personal, non-commercial use under my Alpaca market data terms. Nothing is redistributed, shared or sent to AI models.'
  say "This records YOUR decision that Alpaca IEX data may be retained and derived on this TV:"
  say ""
  say "  $statement"
  say ""
  say "Genesis cannot make this decision for you. Revoke later in Sources → Rights (revoking retention deletes the data)."
  drain_input
  read -r -p "Type ATTEST to record it, anything else to cancel: " answer
  [ "$answer" = "ATTEST" ] || { say "Cancelled; nothing recorded."; return 0; }
  STATEMENT="$statement" node -e "
    fetch('http://127.0.0.1:'+(process.env.GENESIS_PORT||8814)+'/api/rights/attest',{method:'POST',headers:{'Content-Type':'application/json','X-Radar-Action':'rights'},
      body:JSON.stringify({provider:'alpaca-iex',purposes:['retain','derive'],statement:process.env.STATEMENT})})
      .then(async r=>{const j=await r.json();if(!r.ok)throw new Error(j.error||r.status);console.log('Recorded: '+j.attested.join(', ')+' · evidence '+String(j.id).slice(0,12));})
      .catch(e=>{console.log('Not recorded: '+e.message+' (is Genesis running? start it first)');process.exit(1)})"
}

# Runs the focused tests under a 15-minute limit and prints progress every 15 s, so a quiet terminal is never mistaken
# for a hang. Full output goes to genesis.log. Returns 0 only when every test passes.
run_focused_tests() {
  local t0=$SECONDS pid code=0
  local tests=(radar/tests/alpaca-client.test.js radar/tests/alpaca-worker.test.js radar/tests/alpaca-api.test.js
    radar/tests/equity-bars.test.js radar/tests/coinbase-golden.test.js radar/tests/rights-attestation.test.js
    radar/tests/sentinel-live.test.js radar/tests/intelligence-sources.test.js radar/tests/guardian.test.js radar/tests/replay.test.js)
  local runner=(node --test "${tests[@]}")
  if command -v timeout >/dev/null 2>&1; then runner=(timeout -k 20 900 "${runner[@]}"); fi
  "${runner[@]}" >> "$LOG_FILE" 2>&1 < /dev/null &
  pid=$!
  while kill -0 "$pid" 2>/dev/null; do
    sleep 15
    if kill -0 "$pid" 2>/dev/null; then say "  … still testing after $((SECONDS - t0)) s (Genesis starts only after they pass)"; fi
  done
  wait "$pid" || code=$?
  if [ "$code" -eq 0 ]; then say "Focused tests passed in $((SECONDS - t0)) s."; return 0; fi
  if [ "$code" -eq 124 ]; then say "Focused tests did not finish within 15 minutes; the TV may have dozed. Run 'genesis.sh update' again."
  else say "Focused tests failed (exit $code); details in 'genesis.sh logs'."; fi
  return 1
}

update() {
  load_env
  soak_warn
  cd "$ROOT"
  if [ -n "$(git status --porcelain --untracked-files=no)" ]; then say "Local changes in $ROOT; not updating. Inspect with: git -C $ROOT status"; exit 1; fi
  local current target
  current="$(git rev-parse HEAD)"
  git fetch origin "$BRANCH"
  target="${1:-$(git rev-parse FETCH_HEAD)}"
  git cat-file -e "${target}^{commit}" || { say "Unknown commit $target"; exit 1; }
  target="$(git rev-parse "$target")"
  if [ "$target" = "$current" ] && [ "$(cat "$BUILT" 2>/dev/null)" = "$target" ]; then say "Already built and tested at $target"; pid_alive || start; return 0; fi
  stop
  wake_lock
  [ "$target" = "$current" ] || echo "$current" > "$PREVIOUS"
  git checkout --quiet --detach "$target"
  install_and_build
  say "Running focused regression tests on $target…"
  if ! run_focused_tests; then
    say "Tests failed on $target (see 'genesis.sh logs'). Not starting. Return to $current with 'genesis.sh rollback'."; exit 1
  fi
  git rev-parse HEAD > "$BUILT"
  start
  say "Updated $current → $target"
}

# Installs only when the lockfiles differ from the last commit that was built here (or nothing is recorded), then builds.
# --ignore-scripts: newer npm refuses unapproved install scripts; the only ones here are esbuild's binary check
# (esbuild resolves its platform package at run time; the TV built successfully without it) and the macOS-only fsevents.
install_and_build() {
  local from; from="$(cat "$BUILT" 2>/dev/null || true)"
  rm -f "$BUILT"
  if [ -z "$from" ] || [ ! -d node_modules ] || ! git diff --quiet "$from" HEAD -- package-lock.json; then npm ci --ignore-scripts --no-audit --no-fund; fi
  if [ -z "$from" ] || [ ! -d terminal/node_modules ] || ! git diff --quiet "$from" HEAD -- terminal/package-lock.json; then npm ci --prefix terminal --ignore-scripts --no-audit --no-fund; fi
  npm run build
}

rollback() {
  [ -f "$PREVIOUS" ] || { say "No previous commit recorded."; exit 1; }
  local previous current
  previous="$(cat "$PREVIOUS")"
  cd "$ROOT"
  current="$(git rev-parse HEAD)"
  stop
  wake_lock
  git checkout --quiet --detach "$previous"
  install_and_build
  git rev-parse HEAD > "$BUILT"
  echo "$current" > "$PREVIOUS"
  start
  say "Rolled back $current → $previous"
}

# DEVELOPMENT runtime: Genesis variables removed (no live sources, keys or broker), its own database, port, PID and log.
dev() {
  local action="${1:-start}"
  dev_alive() { [ -f "$DEV_PID" ] && kill -0 "$(cat "$DEV_PID")" 2>/dev/null && tr '\0' ' ' < "/proc/$(cat "$DEV_PID")/cmdline" 2>/dev/null | grep -q 'unified-radar.js'; }
  case "$action" in
    start)
      [ -f "$ROOT/terminal/dist/genesis/radar.html" ] || { say "No Terminal build in $ROOT: run 'genesis.sh update' first."; exit 1; }
      local head; head="$(cd "$ROOT" && git rev-parse HEAD 2>/dev/null || echo unknown)"
      [ "$(cat "$BUILT" 2>/dev/null)" = "$head" ] || { say "The build is not from the checked-out commit $head: run 'genesis.sh update $head' first."; exit 1; }
      if dev_alive; then say "DEVELOPMENT already running (pid $(cat "$DEV_PID"))"; return 0; fi
      local lan=""; [ -f "$ENV_FILE" ] && lan="$(sed -n 's/^GENESIS_LAN_HOST=//p' "$ENV_FILE" | tail -n 1)"
      cd "$ROOT"
      # Keep the Termux environment (its LD_PRELOAD termux-exec is what lets Android run node from app storage; an empty
      # environment fails with "Permission denied") and remove only Genesis's own variables, so no live source, key or
      # broker setting can reach DEVELOPMENT. The subshell execs nohup, which execs node, so $! is node's PID.
      (
        for name in $(env | sed -n 's/^\(GENESIS_[A-Z0-9_]*\)=.*/\1/p'); do unset "$name"; done
        export GENESIS_MODE=DEVELOPMENT GENESIS_PORT="$DEV_PORT" GENESIS_DB="$DATA_DIR/genesis-development.sqlite"
        if [ -n "$lan" ]; then export GENESIS_LAN_HOST="$lan"; fi
        exec nohup node scripts/unified-radar.js >> "$DEV_LOG" 2>&1
      ) &
      echo $! > "$DEV_PID"
      for _ in $(seq 1 30); do
        if node -e "fetch('http://127.0.0.1:$DEV_PORT/api/health',{signal:AbortSignal.timeout(2000)}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" 2>/dev/null; then
          say "DEVELOPMENT is up (synthetic market, not market data): http://127.0.0.1:$DEV_PORT${lan:+  ·  phone: http://$lan:$DEV_PORT}"; return 0; fi
        dev_alive || { say "DEVELOPMENT exited during start. Last log lines:"; tail -n 20 "$DEV_LOG"; exit 1; }
        sleep 1
      done
      say "DEVELOPMENT started (pid $(cat "$DEV_PID")) but health did not answer within 30 s; see $DEV_LOG." ;;
    stop)
      if dev_alive; then kill -TERM "$(cat "$DEV_PID")"; for _ in $(seq 1 30); do dev_alive || break; sleep 1; done; say "DEVELOPMENT stopped."; else say "DEVELOPMENT is not running."; fi
      rm -f "$DEV_PID" ;;
    status) if dev_alive; then say "DEVELOPMENT running (pid $(cat "$DEV_PID")) on port $DEV_PORT"; else say "DEVELOPMENT not running"; fi ;;
    *) say "Usage: genesis.sh dev [start|stop|status]"; exit 2 ;;
  esac
}

# REPLAY runtime (sweep 9): the live database opened READ-ONLY by a separate process on its own port, loopback only. The
# live runtime may keep running beside it. Genesis variables are removed so no key, source or broker setting reaches it.
replay() {
  local action="${1:-start}" from="${2:-}"
  replay_alive() { [ -f "$REPLAY_PID" ] && kill -0 "$(cat "$REPLAY_PID")" 2>/dev/null && tr '\0' ' ' < "/proc/$(cat "$REPLAY_PID")/cmdline" 2>/dev/null | grep -q 'replay-radar.js'; }
  case "$action" in
    start)
      [ -f "$ROOT/terminal/dist/genesis/replay.html" ] || { say "No replay page in the build: run 'genesis.sh update' first."; exit 1; }
      if replay_alive; then say "REPLAY already running (pid $(cat "$REPLAY_PID")): http://127.0.0.1:$REPLAY_PORT"; return 0; fi
      local db="$DATA_DIR/genesis-live.sqlite"
      [ -f "$ENV_FILE" ] && db="$(sed -n 's/^GENESIS_DB=//p' "$ENV_FILE" | tail -n 1)" && db="${db//\$DATA_DIR/$DATA_DIR}"
      db="${db:-$DATA_DIR/genesis-live.sqlite}"
      [ -f "$db" ] || { say "No live evidence store at $db yet: run Genesis live first ('genesis.sh start')."; exit 1; }
      cd "$ROOT"
      (
        for name in $(env | sed -n 's/^\(GENESIS_[A-Z0-9_]*\)=.*/\1/p'); do unset "$name"; done
        export GENESIS_DB="$db" GENESIS_REPLAY_PORT="$REPLAY_PORT"
        if [ -n "$from" ]; then export GENESIS_REPLAY_FROM="$from"; fi
        exec nohup node scripts/replay-radar.js >> "$REPLAY_LOG" 2>&1
      ) &
      echo $! > "$REPLAY_PID"
      for _ in $(seq 1 30); do
        if node -e "fetch('http://127.0.0.1:$REPLAY_PORT/api/health',{signal:AbortSignal.timeout(2000)}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" 2>/dev/null; then
          say "REPLAY is up (read-only, not live): open http://127.0.0.1:$REPLAY_PORT on the TV. Stop it with 'genesis.sh replay stop'."; return 0; fi
        replay_alive || { say "REPLAY exited during start. Last log lines:"; tail -n 5 "$REPLAY_LOG"; exit 1; }
        sleep 1
      done
      say "REPLAY started (pid $(cat "$REPLAY_PID")) but health did not answer within 30 s; see $REPLAY_LOG." ;;
    stop)
      if replay_alive; then kill -TERM "$(cat "$REPLAY_PID")"; for _ in $(seq 1 30); do replay_alive || break; sleep 1; done; say "REPLAY stopped."; else say "REPLAY is not running."; fi
      rm -f "$REPLAY_PID" ;;
    status) if replay_alive; then say "REPLAY running (pid $(cat "$REPLAY_PID")) on http://127.0.0.1:$REPLAY_PORT"; else say "REPLAY not running"; fi ;;
    *) say "Usage: genesis.sh replay [start [UTC time, e.g. 2026-12-02T14:30Z]|stop|status]"; exit 2 ;;
  esac
}

# Shows the TV's private address; --enable writes GENESIS_LAN_HOST into the env file (private RFC 1918 only), --disable removes it.
lan() {
  [ -f "$ENV_FILE" ] || setup >/dev/null
  local addr; addr="$(lan_address)"
  case "${1:-}" in
    --disable) sed -i '/^GENESIS_LAN_HOST=/d' "$ENV_FILE"; say "Phone access disabled; run 'genesis.sh restart'."; return 0 ;;
    --enable)
      [ -n "$addr" ] || { say "No private IPv4 address found (is the TV on Wi-Fi or Ethernet?)."; exit 1; }
      sed -i '/^GENESIS_LAN_HOST=/d' "$ENV_FILE"; echo "GENESIS_LAN_HOST=$addr" >> "$ENV_FILE"
      say "Phone access enabled on $addr. Run 'genesis.sh restart', press Start pairing in Settings on the TV, then open http://$addr:8814 on the iPhone (same Wi-Fi) and type the six-digit code." ;;
    *) if [ -n "$addr" ]; then say "TV private address: $addr"; say "Run 'genesis.sh lan --enable' and 'genesis.sh restart' to let the paired iPhone reach http://$addr:8814."; else say "No private IPv4 address found (is the TV on Wi-Fi or Ethernet?)."; fi ;;
  esac
}

case "${1:-}" in
  setup) setup ;;
  start) start ;;
  stop) shift; stop "${1:-}" ;;
  restart) stop; start ;;
  status) status ;;
  logs) tail -n "${2:-80}" "$LOG_FILE" ;;
  preflight) shift; load_env; (cd "$ROOT" && node scripts/alpaca-preflight.mjs "$@") ;;
  attest) attest ;;
  sec-contact) shift; sec_contact "${1:-}" ;;
  soak) shift; soak "${1:-report}" ;;
  sources) sources ;;
  langfuse-key) shift; langfuse_key "${1:-}" ;;
  attest-export) shift; attest_export "${1:-}" ;;
  langfuse-test) langfuse_test ;;
  depth) shift; depth "${1:-}" ;;
  stock-flow) shift; stock_flow "${1:-}" "${2:-}" ;;
  notify) shift; notify "${1:-}" "${2:-}" ;;
  internals) shift; internals "${1:-status}" "${2:-}" ;;
  voice) shift; voice "${1:-list}" "${2:-}" "${3:-}" ;;
  trade) shift; load_env; drain_input; (cd "$ROOT" && node --no-warnings scripts/trade-journal.mjs "${1:-summary}") ;;
  etoro-key) shift; etoro_key "${1:-}" ;;
  probe) load_env; (cd "$ROOT" && node scripts/alpaca-resource-probe.mjs --minutes="${2:-10}") ;;
  update) shift; update "${1:-}" ;;
  rollback) rollback ;;
  lan) lan "${2:-}" ;;
  dev) dev "${2:-start}" ;;
  replay) replay "${2:-start}" "${3:-}" ;;
  *) sed -n '2,27p' "$0"; exit 2 ;;
esac
