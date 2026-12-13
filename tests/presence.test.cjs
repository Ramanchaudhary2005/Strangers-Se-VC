const test = require('node:test');
const assert = require('node:assert/strict');
const handler = require('../api/presence.js');

test('valid same-origin requests count distinct live sessions, refresh one, expire old; fail closed', async () => {
  const ids = new Map();
  let now = 1_000_000;
  const actualFetch = global.fetch, actualNow = Date.now;
  const idA = 'a1234567-1234-4234-8234-123456789abc';
  const idB = 'b1234567-1234-4234-8234-123456789abc';
  process.env.UPSTASH_REDIS_REST_URL = 'https://example.invalid';
  process.env.UPSTASH_REDIS_REST_TOKEN = 'mock-token';
  Date.now = () => now;
  global.fetch = async (_, init) => {
    assert.equal(init.headers.Authorization, 'Bearer mock-token');
    const [cmd, script, n, key, time, window, id] = JSON.parse(init.body);
    assert.equal(cmd, 'EVAL'); assert.equal(n, 1);
    assert.match(script, /ZREMRANGEBYSCORE/);
    assert.match(script, /PEXPIRE/);
    assert.equal(window, 120000);
    for (const [k,v] of ids) if(v<=time-window) ids.delete(k);
    ids.set(id, time);
    return {ok: true, json: async () => ({result: ids.size})};
  };
  async function run(body, override = {}) {
    const req = {method:'POST',headers:{host:'strangers-se-vc.vercel.app',origin:'https://strangers-se-vc.vercel.app','content-type':'application/json'},body,...override};
    const response = {headers:{},setHeader(k,v){this.headers[k]=v},status(code){this.code=code;return this},json(data){this.data=data;return this}};
    await handler(req,response); return response;
  }
  try {
    assert.equal((await run({id:idA})).data.count,1);
    assert.equal((await run({id:idA})).data.count,1);
    assert.equal((await run({id:idB})).data.count,2);
    assert.equal((await run({id:'invalid'})).code,400);
    assert.equal((await run({id:idA},{method:'GET'})).code,405);
    assert.equal((await run({id:idA},{headers:{host:'strangers-se-vc.vercel.app',origin:'https://other.example','content-type':'application/json'}})).code,403);
    now += 90000; assert.equal((await run({id:idA})).data.count,2);
    now += 30001; const res = await run({id:idA});
    assert.equal(res.data.count,1);
    assert.match(res.headers['Cache-Control'],/no-store/);
    global.fetch=async()=>({ok:false});
    assert.equal((await run({id:idB})).code,503);
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    assert.equal((await run({id:idA})).code,503);
  } finally {
    global.fetch=actualFetch; Date.now=actualNow; delete process.env.UPSTASH_REDIS_REST_URL; delete process.env.UPSTASH_REDIS_REST_TOKEN;
  }
});
