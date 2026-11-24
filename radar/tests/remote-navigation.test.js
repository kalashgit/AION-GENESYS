import test from 'node:test';
import assert from 'node:assert/strict';
import { createRemoteNavigation, handleRemoteNavigation } from '../remote-navigation.js';
const token = 'a'.repeat(48);
test('only allowlisted page commands; no broker mutation', () => {
  const remote = createRemoteNavigation(token);
  assert.equal(remote.navigate({action:'charts'}), true);
  assert.deepEqual(remote.read(), {revision:1,page:'charts'});
  for (const action of ['buy','draw','strategies','__proto__',null]) assert.equal(remote.navigate({action}),false);
  assert.equal(remote.navigate({action:'sources', extra:true}),false);
  assert.equal(remote.read().revision,1);
});
test('secret and expiry', () => {
  let t=0; const remote=createRemoteNavigation(token,{now:()=>t,ttlMs:100});
  assert.equal(remote.authorized('Bearer '+token),true);
  assert.equal(remote.authorized('Bearer '+ 'b'.repeat(48)),false);
  t=100; assert.equal(remote.authorized('Bearer '+token),false);
});
test('HTTP command success is empty; denied and invalid inputs do not change state', async () => {
  const remote=createRemoteNavigation(token);
  async function call(body,auth='Bearer '+token,method='POST',path='/api/remote/command',enabled=remote) {
    let status, result;
    const req={method,headers:{authorization:auth,'content-type':'application/json'},async *[Symbol.asyncIterator](){yield body;}};
    const res={writeHead(n){status=n;},end(){}};
    await handleRemoteNavigation(enabled,req,res,path,(n,b)=>{status=n;result=b;});
    return {status,result};
  }
  assert.equal((await call('{"action":"charts"}','wrong')).status,401);
  assert.equal((await call('{"action":"buy"}')).status,400);
  assert.equal((await call('{"action":"charts"}',undefined,'POST','/api/remote/command',null)).status,404);
  assert.equal((await call('{"action":"charts"}')).status,204);
  assert.deepEqual((await call('',undefined,'GET','/api/remote/state')).result,{revision:1,page:'charts'});
});
