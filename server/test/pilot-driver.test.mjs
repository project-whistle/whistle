import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pilotDriverConfig} from '../src/pilot-driver-config.mjs';
test('pilot driver restricts host, login, TLS and pool; no implicit connection URI',()=>{
 const e={WHISTLE_PILOT_CONFIRM:'isolated-synthetic-only',WHISTLE_PILOT_REF:'abcdefghijklmnopqrst',WHISTLE_PILOT_HOST:'db.abcdefghijklmnopqrst.supabase.co',WHISTLE_PILOT_PASSWORD:'synthetic-password-only-123456'};
 const ca='-----BEGIN CERTIFICATE-----\nsynthetic-not-a-real-ca';
 const direct=pilotDriverConfig(e,ca);
 assert.equal(direct.user,'whistle_pilot_login');assert.equal(direct.port,5432);assert.equal(direct.max,1);assert.equal(direct.ssl.rejectUnauthorized,true);assert.equal(direct.ssl.servername,e.WHISTLE_PILOT_HOST);
 assert.equal(pilotDriverConfig({...e,WHISTLE_PILOT_HOST:'aws-0-us-west-2.pooler.supabase.com'},ca).user,'whistle_pilot_login.abcdefghijklmnopqrst');
 for(const patch of [{WHISTLE_PILOT_CONFIRM:'production'},{WHISTLE_PILOT_REF:'wrong'},{WHISTLE_PILOT_HOST:'db.other.supabase.co'},{WHISTLE_PILOT_HOST:'aws-0-us-west-2.pooler.supabase.com.example.org'},{WHISTLE_PILOT_PASSWORD:'test'}])assert.throws(()=>pilotDriverConfig({...e,...patch},ca));
 assert.throws(()=>pilotDriverConfig(e,''));
});
