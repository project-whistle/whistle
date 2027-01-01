// A private, synthetic-only managed pilot configuration; not an API runtime.
// Do not supply a URI or a client-selected host. All values are operator config.
export function pilotDriverConfig(env,ca){
 const ref=env.WHISTLE_PILOT_REF,host=env.WHISTLE_PILOT_HOST;
 if(env.WHISTLE_PILOT_CONFIRM!=='isolated-synthetic-only'||!/^[a-z]{20}$/.test(ref??''))throw Error('Explicit isolated pilot required');
 const direct=host==='db.'+ref+'.supabase.co';
 if(!direct&&!/^(?:aws|gcp|azure)-[0-9]+-[a-z0-9-]+\.pooler\.supabase\.com$/.test(host??''))throw Error('Unexpected pilot host');
 if(typeof env.WHISTLE_PILOT_PASSWORD!=='string'||env.WHISTLE_PILOT_PASSWORD.length<24)throw Error('Dedicated random pilot password required');
 if(typeof ca!=='string'||!ca.includes('-----BEGIN CERTIFICATE-----'))throw Error('Trusted project CA required');
 return {host,port:5432,user:direct?'whistle_pilot_login':'whistle_pilot_login.'+ref,
  database:'postgres',password:env.WHISTLE_PILOT_PASSWORD,
  ssl:{ca,rejectUnauthorized:true,servername:host},max:1,connectionTimeoutMillis:5000,idleTimeoutMillis:2000,
  statement_timeout:5000,application_name:'whistle-synthetic-smoke'};
}
