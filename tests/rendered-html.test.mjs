import assert from 'node:assert/strict';
import test from 'node:test';
import { demo, shared, validPaper } from '../lib/papers.ts';
test('connections are symmetric and expose exact shared tags',()=>{assert.deepEqual(shared(demo[0],demo[1]),['language-conditioned']);assert.deepEqual(shared(demo[1],demo[0]),['language-conditioned']);assert.equal(shared(demo[0],demo[5]).length,0)});
test('imports accept complete records and reject malformed or unsafe records',()=>{assert.ok(demo.every(validPaper));for(const patch of [{title:''},{year:NaN},{area:'unknown'},{tags:['']},{tags:[3]},{tags:['memory','memory']},{url:'javascript:alert(1)'},{status:'missing'},{notes:7}])assert.equal(validPaper({...demo[0],...patch}),false);assert.equal(validPaper(null),false)});
