import assert from 'node:assert/strict';
const base=process.env.TEST_BASE_URL||'http://localhost:3000';
const id=`smoke-${Date.now()}`;
const paper={id,title:'Smoke test',authors:'Test',year:2025,area:'VLA',tags:['memory','planning'],status:'To read',url:'',notes:'Initial note'};
async function call(method,body){const r=await fetch(`${base}/api/papers`,{method,headers:{'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()};}
try{
 const page=await fetch(base);assert.equal(page.status,200);assert.match(await page.text(),/Research map/);
 assert.equal((await call('POST',paper)).status,200);
 assert.ok((await call('GET')).data.papers.some(p=>p.id===id));
 assert.equal((await call('POST',{...paper,notes:'Updated note',status:'Read'})).status,200);
 assert.equal((await call('GET')).data.papers.find(p=>p.id===id).notes,'Updated note');
 assert.equal((await call('POST',[paper,{...paper,id:'bad',url:'javascript:alert(1)'}])).status,400);
 assert.equal((await call('GET')).data.papers.find(p=>p.id===id).notes,'Updated note');
 assert.equal((await call('DELETE',{id})).status,200);
 assert.ok(!(await call('GET')).data.papers.some(p=>p.id===id));
 console.log('PASS: page render, create, reload, update, invalid batch rejection, atomicity, delete.');
}finally{await call('DELETE',{id})}
