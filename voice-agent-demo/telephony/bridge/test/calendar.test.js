const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {calendar}=require('../src/calendar');

for(const connection of [undefined,process.env.TEST_CALENDAR_URL].slice(0,process.env.TEST_CALENDAR_URL?2:1)){
  test((connection?'Postgres':'SQLite')+' calendar: concurrency, retries, ownership, conflict rollback, cancellation and expiry',async t=>{
    let now=Date.parse('2033-03-13T10:00:00+05:30');
    const db=calendar({connection,file:':memory:',clock:()=>now});
    t.after(()=>db.close());
    const date='2033-03-14',slot=date+'T11:00';
    const request=(key,action='read',fields={})=>db.run({key,date,action,request:randomUUID(),...fields});
    const a=randomUUID(),b=randomUUID();
    const invalid=await request(a,'book',{slot:date+'T11:05'});
    assert.equal(invalid.status,'invalid');
    const read=await request(a);
    assert.equal(read.available.length,20);
    const both=await Promise.all([request(a,'book',{slot}),request(b,'book',{slot})]);
    assert.deepEqual(both.map(r=>r.status).sort(),['conflict','saved']);
    const i=both.findIndex(r=>r.status==='saved');
    const owner=[a,b][i],other=[b,a][i],revision=both[i].current.revision;
    assert.equal((await request(owner,'book',{slot,request:revision})).status,'saved');
    assert.equal((await request(other,'cancel',{revision})).status,'conflict');
    const later=date+'T12:30';
    await request(other,'book',{slot:later});
    const conflict=await request(owner,'move',{slot:later,revision});
    assert.equal(conflict.status,'conflict');
    assert.equal(conflict.current.slot,slot);
    const moved=await request(owner,'move',{slot:date+'T14:00',revision});
    assert.equal(moved.status,'moved');
    assert.equal((await request(owner,'cancel',{revision})).status,'conflict');
    assert.equal((await request(owner,'cancel',{revision:moved.current.revision})).status,'cancelled');
    assert.equal((await request(owner)).current,null);
    now=Date.parse(date+'T15:00:00+05:30');
    const expired=await request(other);
    assert.equal(expired.current,null);
    assert.equal(expired.available[0],date+'T15:30');
  });
}
