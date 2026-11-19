import { CDP, newPage, goto, evaluate, sleep } from './cdp.mjs';
const cdp = await CDP.connect();
cdp.on((m) => {
  if (m.method === 'Runtime.executionContextCreated') {
    const c = m.params.context;
    console.log('  [ctxCreated]', c.id, c.origin, c.name, 'auxData.frame=', c.auxData?.frameId, 'isDefault=', c.auxData?.isDefault);
  }
  if (m.method === 'Runtime.executionContextsCleared') console.log('  [ctxCleared]');
  if (m.method === 'Page.loadEventFired') console.log('  [loadEventFired]');
});
const { targetId, sessionId } = await newPage(cdp);
console.log('sessionId', sessionId, 'targetId', targetId);
await goto(cdp, sessionId, 'about:blank');
console.log('--- after goto about:blank ---');
console.log('typeof window.__qa =', await evaluate(cdp, sessionId, 'typeof window.__qa'));
console.log('install ->', await evaluate(cdp, sessionId, 'window.__probe = 42; 7', { awaitPromise: false }));
console.log('typeof window.__probe =', await evaluate(cdp, sessionId, 'typeof window.__probe'));
await sleep(1500);
console.log('after 1.5s, typeof window.__probe =', await evaluate(cdp, sessionId, 'typeof window.__probe'));
console.log('href =', await evaluate(cdp, sessionId, 'location.href'));
cdp.close();
