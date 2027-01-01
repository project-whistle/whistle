// Run manually only after a restricted login is provisioned through a secure channel.
// Never in public CI, never with an owner credential, never writes fixture data.
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import pg from 'pg';
import {pilotDriverConfig} from '../src/pilot-driver-config.mjs';
let a,b;
try {
 const config=pilotDriverConfig(process.env,await readFile(process.env.WHISTLE_PILOT_CA_PATH,'utf8'));
 const p1=new pg.Pool(config),p2=new pg.Pool(config);
 try {
  a=await p1.connect();b=await p2.connect();
  const identity=async c=>(await c.query('select current_user as actor, pg_backend_pid() as pid')).rows[0];
  const x=await identity(a),y=await identity(b);
  assert.equal(x.actor,'whistle_pilot_login');
  for(const c of [a,b]){
   const socket=c.connection.stream;
   assert.equal(socket.encrypted,true);assert.equal(socket.authorized,true);
   const {rows:[role]}=await c.query("select rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls, rolinherit, rolconnlimit from pg_roles where rolname=current_user");
   assert.deepEqual(role,{rolsuper:false,rolcreatedb:false,rolcreaterole:false,rolreplication:false,rolbypassrls:false,rolinherit:false,rolconnlimit:2});
  }assert.equal(y.actor,x.actor);assert.notEqual(x.pid,y.pid);
  for(const c of [a,b]){
   await assert.rejects(c.query('SELECT * FROM whistle.events LIMIT 1'),{code:'42501'});
   await assert.rejects(c.query('SELECT whistle.lock_snapshot()'),{code:'42501'});
   await c.query('BEGIN');
   try{
    await c.query('SET LOCAL ROLE whistle_runtime');
    assert.equal((await identity(c)).actor,'whistle_runtime');
    assert.deepEqual((await c.query('SELECT whistle.lock_snapshot() AS state')).rows[0].state,{});
   }finally{await c.query('ROLLBACK')}
   assert.equal((await identity(c)).actor,x.actor);
  }
  console.log('PASS: two distinct restricted TLS sessions; direct access denied; transaction-local role and empty snapshot verified.');
 } finally {a?.release();b?.release();await Promise.all([p1.end(),p2.end()])}
} catch(e) {
 // Never print DSN, password, stack, raw SQL errors, host or connection parameters.
 console.error('FAIL: managed pilot smoke did not complete; inspect locally without exporting credentials.');
 process.exitCode=1;
}
