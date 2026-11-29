# Oracle Academy P5.5 — Chart Lab closeout

## Release
- Production URL: https://oracle-academy-candle-study.vercel.app/
- V5.5 route: https://oracle-academy-candle-study.vercel.app/v55.html
- Vercel deployment: dpl_4sRtrgYcemmG1cY9wT1NjdKUEWGd
- Previous V5.4 production deployment retained for rollback: dpl_Gm3ZfFr9EYAj1jjJQTy2nkHmMRHd
- The production domain was verified with HTTP 200 on root, /v55.html, /p5-core.js, /engine-v55.js, /p5-checks.json, /sw.js and the retained /v54.html route.

## Completed
1. Free chart workspace saves drawings locally, keyed by historical case id, and restores them on reopen.
2. Persisted drawing types: horizontal level, zone, trendline, plus pending second anchor.
3. Saved workspaces can be reopened, manually saved, deleted and cleared.
4. Save/restore is validated; invalid or corrupt drawings are dropped and storage quota failures do not crash the app.
5. The active P5 validator/grader was extracted to p5-core.js; the Academy engine calls the same functions used by the regression suite.
6. P5 results are visible as a separate evidence area in Chart Lab, Progress, Mastery Levels and Capability Graph.
7. Scored P5 exercises remain separate from P1/P2 core mastery and spaced retention; free drawings remain ungraded.

## Automated validation
Run:
```sh
node --check p5-core.js
node --check engine-v55.js
node --test tests/p5-regression.test.cjs
```
Result: 9 tests passed, 0 failed. Coverage includes OHLC/domain validation, boundary order/tolerance, trendline anchors, historical wick tolerance, cost-adjusted plan rubric, workspace save/restore, replace/clear, corrupt data/quota errors and a 24-workspace cap.

## Acceptance still required
Physical iPhone Safari touch acceptance must still be completed on the actual device. Do not mark the entire phase as device-certified until drawing, reload/restore, delete, undo/clear and mobile layout have been exercised there. Local workspace data is device-local and does not sync across devices.
