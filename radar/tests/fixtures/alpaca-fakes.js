// Test doubles for the issue #105 Alpaca client and worker: a scripted WebSocket and deterministic timers.
export class FakeSocket {
  static sockets = [];
  constructor(url) { this.url = url; this.sent = []; this.listeners = {}; this.closed = false; FakeSocket.sockets.push(this); }
  addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); }
  send(text) { this.sent.push(JSON.parse(text)); }
  close() { if (this.closed) return; this.closed = true; this.fire('close'); }
  fire(type, data) { for (const fn of this.listeners[type] ?? []) fn(data === undefined ? {} : { data: typeof data === 'string' ? data : JSON.stringify(data) }); }
}

export function fakeTimers(start = 0) {
  let now = start, seq = 0;
  const jobs = new Map();
  return {
    now: () => now,
    setTimeout(fn, ms) { seq += 1; jobs.set(seq, { at: now + ms, fn }); return seq; },
    clearTimeout(id) { jobs.delete(id); },
    setInterval(fn, ms) { seq += 1; jobs.set(seq, { at: now + ms, fn, every: ms }); return seq; },
    clearInterval(id) { jobs.delete(id); },
    advance(ms) {
      const end = now + ms;
      for (;;) {
        const next = [...jobs.entries()].filter(([, job]) => job.at <= end).sort((x, y) => x[1].at - y[1].at)[0];
        if (!next) break;
        const [id, job] = next;
        now = job.at;
        if (job.every) job.at += job.every; else jobs.delete(id);
        job.fn();
      }
      now = end;
    },
    pending: () => jobs.size,
  };
}
