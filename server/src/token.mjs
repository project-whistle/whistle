import {fixtureId} from './core.mjs';
import {mockAuth} from './auth.mjs';
const n=Number(process.argv[2]??1);
if(!Number.isInteger(n)||n<1||n>16)throw Error('fixture 1..16');
console.log(mockAuth('synthetic-local-only',Date.now).issue(fixtureId(n)));
