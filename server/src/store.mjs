import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import {StateStore} from './state-store.mjs';
export {kinds} from './state-store.mjs';
export class Store extends StateStore {
  static async open(path) {
    const db=new PGlite(path); await db.waitReady;
    for(const migration of ['001.sql','002.sql','003.sql','004.sql'])await db.exec(await readFile(new URL('../sql/'+migration,import.meta.url),'utf8'));
    return new Store(db);
  }
}
