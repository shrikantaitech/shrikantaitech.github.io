import test from 'node:test';
import assert from 'node:assert/strict';
import '../voice-agent-demo/dialogue.js';

const {interpret,request}=globalThis.AditiDialogue;
const ctx={clinic:{openHour:10,closeHour:20},ticket:{name:'Demo',reason:'cleaning',
  phone:'9876543210',slot:{day:'tomorrow',h:17,min:0}},history:[],
  confirmationAsked:true,latest:'मला तीच वेळ सोयीची आहे',lastQuestion:'उद्या पाच वाजता येणार?'};
const yes={lang:'mr',action:'accept',changes:{},evidence:ctx.latest};
const apply=(change={},context={})=>interpret(JSON.stringify({...yes,...change}),{...ctx,...context});

test('only a complete unchanged ticket and current confirmation can advance',()=>{
  assert.equal(apply().action,'accept');
  for (const context of [{ticket:{}},{confirmationAsked:false},{editing:'name'},
    {latest:'नको'},{lastQuestion:ctx.latest}]) assert.throws(()=>apply({},context));
  assert.throws(()=>apply({changes:{name:'Different'}}));
  assert.throws(()=>apply({evidence:''}));
});
test('correction, rejection and conditional answers do not submit',()=>{
  const talk={action:'talk',reply:'दुसरी वेळ सांगू शकाल?'};
  const result=apply({...talk,changes:{name:'Test',slot:{day:'today',h:18,min:30}}});
  assert.equal(result.step,'confirm');
  assert.equal(result.data.slot.min,30);
  assert.equal(apply({...talk,action:'decline'}).step,'slot');
  assert.equal(apply(talk).action,'talk');
  assert.equal(ctx.ticket.slot.h,17);
});
test('malformed changes and unknown actions fail closed',()=>{
  for (const changes of [{phone:'123'}, {slot:{day:'tomorrow',h:21,min:0}},
    {slot:{day:'today',h:10,min:60}}, {webhook:'fake'}])
    assert.throws(()=>apply({action:'talk',changes,reply:'ok'}));
  assert.throws(()=>apply({action:'send'}));
  assert.throws(()=>interpret('invalid',ctx));
});
test('oldest history is dropped before the Worker byte limit',()=>{
  const body=request({...ctx,history:Array(8).fill('हो'.repeat(600))},'model');
  assert.ok(Buffer.byteLength(body)<=12000);
  assert.equal(JSON.parse(JSON.parse(body).messages[1].content).latest,ctx.latest);
});
test('calendar dates beyond sample choices are accepted, invalid and past times rejected',()=>{
  const date=(day,h=11)=>apply({action:'talk',reply:'OK',changes:{slot:{day,h,min:0}}},
    {today:'2030-02-20',minute:720});
  assert.equal(date('2030-03-05').data.slot.day,'2030-03-05');
  for(const day of ['2030-02-30','2030-02-19','today']) assert.throws(()=>date(day));
});

test('anonymous demo needs only a slot and requires separate cancellation confirmation',()=>{
  const demo={...ctx,calendarMode:true,confirmationAsked:false,ticket:{},latest:'उद्या पाच वाजता'};
  const slot={day:'tomorrow',h:17,min:0};
  const scheduled=apply({action:'talk',changes:{slot},reply:''},demo);
  assert.equal(scheduled.step,'confirm');
  assert.throws(()=>apply({action:'cancel'},demo));
  const active={...demo,existingVisit:'2030-01-01T17:00',latest:'रद्द करा'};
  assert.equal(apply({action:'cancel'},active).action,'cancel');
  assert.throws(()=>apply({evidence:active.latest},active));
  const confirm={...active,confirmationAsked:true,ticket:{slot},pendingAction:'cancel',latest:'हो'};
  assert.equal(apply({evidence:'हो'},confirm).action,'accept');
  assert.throws(()=>apply({evidence:'नाही'},confirm));
});
