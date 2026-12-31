import {StateStore} from './state-store.mjs';
// Driver adapter: used only with an isolated synthetic PostgreSQL database.
// Migrations run as a separate owner. The supplied pool must authenticate as
// a dedicated login role granted only whistle_runtime, not a superuser.
export class PgAdapter {
 constructor(pool){this.pool=pool}
 async transaction(fn){
   const c=await this.pool.connect();
   let broken=false;
   try{
     await c.query('BEGIN');
     const result=await fn({exec:sql=>c.query(sql),query:(sql,params)=>c.query(sql,params)});
     await c.query('COMMIT');return result;
   }catch(e){try{await c.query('ROLLBACK')}catch{broken=true}throw e}
   finally{c.release(broken)}
 }
 async close(){await this.pool.end()}
}
export const fromPostgresPool=pool=>new StateStore(new PgAdapter(pool));
