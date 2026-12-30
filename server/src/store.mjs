import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
export const kinds='accounts settings credentials devices presence invites requests friends blocks events locations recipients responses approaches jobs outbox idem media parts holds grants exports checkins audits attempts'.split(' ');
const empty=()=>Object.fromEntries(kinds.map(k=>[k,{}]));
export class Store {
  static async open(path) {
    const db=new PGlite(path); await db.waitReady;
    for(const migration of ['001.sql','002.sql','003.sql','004.sql'])await db.exec(await readFile(new URL('../sql/'+migration,import.meta.url),'utf8'));
    return new Store(db);
  }
  constructor(db){this.db=db;this.tail=Promise.resolve();}
  run(fn){
    const job=this.tail.then(()=>this.db.transaction(async tx=>{
      await tx.exec('SET LOCAL ROLE whistle_runtime');
      const snap=(await tx.query('select whistle.lock_snapshot() as state')).rows[0].state;
      const before=Object.assign(empty(),snap), next=structuredClone(before);
      // These narrow ledger calls share the very same transaction as state changes.
      const ledger={
        reserve:async(day,owner,global,perOwner)=>(await tx.query('select whistle.reserve_push_attempt($1::bigint,$2::text,$3::integer,$4::integer) as allowed',[day,owner,global,perOwner])).rows[0].allowed,
        prune:async(day)=>{await tx.query('select whistle.prune_push_budget($1::bigint)',[day])}
      };
      const result=await fn(next,ledger);
      const changes=[];
      for(const kind of kinds) for(const key of new Set([...Object.keys(before[kind]),...Object.keys(next[kind])])){
        const a=before[kind][key],b=next[kind][key];
        if(JSON.stringify(a)!==JSON.stringify(b))changes.push({kind,key,doc:b??null});
      }
      if(changes.length)await tx.query('select whistle.apply_changes($1::jsonb)',[JSON.stringify(changes)]);
      return result;
    }));
    this.tail=job.catch(()=>{});return job;
  }
  async close(){await this.tail;await this.db.close();}
}
