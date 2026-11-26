// S02 host clock uncertainty: the one bound used by every intake and by the evidence store. A provider timestamp up to this
// far ahead of this host's own receipt clock is accepted as observed (receipt times stay unchanged, and nothing is
// back-dated); anything further ahead is refused or quarantined. It exists because a personal host clock runs behind: the
// founder's Android TV measured 1 s behind Coinbase on 25 Nov and 2.4 s behind on 26 Nov (drifting), which at the former
// 2 s bound rejected every live heartbeat and left the feed STALE although data arrived. A real latency of a few hundred
// milliseconds adds to that lead, so the bound keeps margin without admitting clearly wrong timestamps.
export const HOST_CLOCK_TOLERANCE_MS = 5000;
