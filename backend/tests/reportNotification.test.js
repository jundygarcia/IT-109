const test = require('node:test');
const assert = require('node:assert/strict');
const {deliverReportNotification,retryDelay} = require('../services/reportNotification');
function fixture({locked=true,attempts=1,eligible=true}={}) {
  const calls=[]; let released=false;
  const client={async query(sql,args){calls.push({sql,args});if(sql.includes('try_advisory'))return {rows:[{locked}]};if(sql.includes('RETURNING'))return {rows:eligible?[{delivery_attempts:attempts,recipient_email:'test@example.invalid',subject:'test',message:'test'}]:[]};return {rows:[]};},release(){released=true;}};
  return {calls,db:{connect:async()=>client},released:()=>released};
}
test('disabled delivery never connects or sends',async()=>{await deliverReportNotification(1,{isEnabled:()=>false,db:{connect(){assert.fail('connected');}},send(){assert.fail('sent');}});});
test('successful delivery marks sent and releases lock',async()=>{const f=fixture();let sent=0;await deliverReportNotification(1,{...f,isEnabled:()=>true,send:async()=>{sent++;}});assert.equal(sent,1);assert.ok(f.calls.some(c=>c.sql.includes("status='sent'")));assert.ok(f.calls.some(c=>c.sql.includes('pg_advisory_unlock')));assert.ok(f.released());});
test('transient failure schedules bounded retry',async()=>{const f=fixture({attempts:2});await deliverReportNotification(1,{...f,isEnabled:()=>true,send:async()=>{throw Error('timeout');}});assert.deepEqual(f.calls.find(c=>c.sql.includes('status=$2')).args,[1,'pending',60]);assert.equal(retryDelay(20),3600);});
test('permanent failure and exhausted retries mark failed',async()=>{for(const [attempts,responseCode] of [[1,550],[4,421]]){const f=fixture({attempts});await deliverReportNotification(1,{...f,isEnabled:()=>true,send:async()=>{throw Object.assign(Error('SMTP'),{responseCode});}});assert.equal(f.calls.find(c=>c.sql.includes('status=$2')).args[1],'failed');}});
test('locked or ineligible rows never send',async()=>{for(const opts of [{locked:false},{eligible:false}]){const f=fixture(opts);await deliverReportNotification(1,{...f,isEnabled:()=>true,send:async()=>assert.fail('sent')});assert.ok(f.released());}});
