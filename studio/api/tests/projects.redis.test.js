// Dedicated Redis test service. PostgreSQL reads are counted with a test double.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createClient } from 'redis';
import { once } from 'node:events';
process.env.DATABASE_URL='postgres://localhost/glowline_test';
process.env.JWT_SECRET=randomUUID();
process.env.REDIS_ENABLED='true';
process.env.REDIS_URL=process.env.TEST_REDIS_URL || 'redis://127.0.0.1:6379/15';
const { app }=await import('../server.js');
const { pool }=await import('../db/postgres.js');
const { redisCache }=await import('../db/redis-cache.js');
const { issueToken }=await import('../security.js');
test('GET /projects uses Redis, isolates owners, sets TTL and refreshes after invalidation',async t=>{
  const a=randomUUID(), b=randomUUID();
  const inspector=createClient({url:process.env.REDIS_URL, socket:{reconnectStrategy:false}});
  await inspector.connect();
  const server=app.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(async()=>{
    server.close();
    redisCache.close();
    await inspector.del(['projects:'+a,'projects:'+b]);
    inspector.destroy();
  });
  let reads=0;
  t.mock.method(pool,'query',async (sql,[id])=>{
    assert.ok(sql.includes('p.owner_id = $1'));
    return {rows:[{name:'రాత్రి 🎵 '+id,sessionCount:++reads}]};
  });
  async function list(id,status,count){
    const token=issueToken({id,role:'owner'},process.env.JWT_SECRET);
    const response=await fetch('http://127.0.0.1:'+server.address().port+'/api/projects',
      {headers:{authorization:'Bearer '+token}});
    assert.equal(response.status,200);
    assert.equal(response.headers.get('x-cache'),status);
    assert.deepEqual((await response.json()).projects,[{name:'రాత్రి 🎵 '+id,sessionCount:count}]);
  }
  await list(a,'MISS',1);
  await list(a,'HIT',1);
  const ttl=await inspector.ttl('projects:'+a);
  assert.ok(ttl>0 && ttl<=30);
  await list(b,'MISS',2);
  assert.equal(await redisCache.del('projects:'+a),true);
  await list(a,'MISS',3);
  await list(b,'HIT',2);
  assert.equal(reads,3);
});
