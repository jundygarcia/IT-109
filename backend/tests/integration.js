const assert = require('node:assert/strict');
const fs = require('node:fs');
const {fork,execFileSync} = require('node:child_process');
const {once} = require('node:events');
const {setTimeout:wait} = require('node:timers/promises');
const {randomUUID} = require('node:crypto');
process.chdir(require('node:path').resolve(__dirname,'..'));
require('dotenv').config({quiet:true});
const env=process.env;
assert.equal(env.DB_NAME,'ecosync_test');
assert.ok(['localhost','127.0.0.1','::1'].includes(env.DB_HOST));
const schema='eco_'+randomUUID().replaceAll('-','');
const password='Test9'+randomUUID();
Object.assign(env,{PGOPTIONS:'-c search_path='+schema,JWT_SECRET:randomUUID(),PORT:'0',BIND_HOST:'127.0.0.1',
  ADMIN_EMAIL:'admin@example.com',ADMIN_PASSWORD:password,EMAIL_DELIVERY_ENABLED:'false',EMAIL_USER:'',EMAIL_APP_PASSWORD:''});
const db=require('../config/db');
let uploads,server,base,count=0;
async function start(){
  server=fork('server.js');
  const {port}=await Promise.race([once(server,'message').then(([m])=>m),
    once(server,'exit').then(()=>({}))]);
  assert.ok(port,'Startup failed');
  base='http://127.0.0.1:'+port;
}
async function stop(){
  if(server && server.exitCode===null && !server.signalCode){
    const done=once(server,'exit');
    server.kill();
    await done;
  }
}
async function api(token,path,method='GET',body,expected=200){
  const res=await fetch(base+'/api/'+path,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)});
  assert.equal(res.status,expected,method+' '+path+' returned '+res.status+' expected '+expected);
  count++;
  return res.headers.get('content-type').startsWith('image/')?Buffer.from(await res.arrayBuffer()):res.json();
}
async function run(){
  await db.query('CREATE SCHEMA '+schema);
  try {
    assert.equal((await db.query('select current_schema() s')).rows[0].s,schema);
    uploads=env.UPLOAD_DIR=fs.mkdtempSync(require('path').join(require('os').tmpdir(),'eco-photo-'));
    for(const file of ['schema.sql','migrations/ivan_resident_module.sql'])
      await db.query(fs.readFileSync('../database/'+file,'utf8'));
    for(let i=0;i<2;i++)execFileSync(process.execPath,['scripts/createAdmin.js']);
    await start();
    await api('','health');
    await api('','auth/me','GET',undefined,401);
    await api('bad','auth/me','GET',undefined,401);
    const login=async email=>(await api('','auth/login','POST',{email,password})).token;
    const a=await login(env.ADMIN_EMAIL);
    const barangay_id=(await api(a,'barangays','POST',{name:'Eco Test'},201)).id;
    const tokens=[],ids=[];
    for(const name of ['Alice','Bob','Chris','Dana']){
      const email=name.toLowerCase()+'@example.com';
      const collector=tokens.length>=2;
      const user=await api(a,collector?'users':'auth/register','POST',{email,password,full_name:name,barangay_id,role:collector?'collector':'admin'},201);
      assert.equal(user.role,collector?'collector':'resident');
      ids.push(user.id);
      tokens.push(await login(email));
    }
    const [r,b,c,d]=tokens;
    const rejected=require('node:child_process').spawnSync(process.execPath,['scripts/createAdmin.js'],{env:{...env,ADMIN_EMAIL:'alice@example.com'}});
    assert.equal(rejected.status,1);
    assert.equal((await api(r,'auth/me')).role,'resident');
    await api(a,'users/'+ids[1],'PUT',{is_active:false});
    await api(b,'auth/me','GET',undefined,401);
    await api(a,'users/'+ids[1],'PUT',{is_active:true});
    const invalid=await api('','auth/login','POST',{email:'alice@example.com',password:123},400);
    assert.ok(!('value' in invalid.errors[0]));
    await api('','auth/login','POST',{email:'alice@example.com',password:'wrong'},401);
    await api(r,'users','GET',undefined,403);
    const reports='dumping-reports',logs='waste-segregation';
    const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
    const report={barangay_id,title:'River',description:'Plastic',waste_type:'Plastic Waste',latitude:8.95,longitude:125.54,address:'Butuan',photo:'data:image/png;base64,'+png};
    const log={barangay_id,household_reference:'River',log_date:'2026-12-01',biodegradable_kg:1,recyclable_kg:2,residual_kg:3,special_waste_kg:0,compliance_status:'Compliant'};
    for(const bad of [{latitude:91},{photo:'fake'},{title:''},{barangay_id:999}])
      await api(r,reports,'POST',{...report,...bad},400);
    for(const bad of [{log_date:'2026-02-30'},{residual_kg:-1}])
      await api(r,logs,'POST',{...log,...bad},400);
    await api(r,reports,'POST',{...report,photo:'data:image/png;base64,'+Buffer.alloc(5242881).toString('base64')},400);
    await api(r,logs,'POST',{...log,notes:'a'.repeat(11000)},413);
    await api(r,reports+'?page=0','GET',undefined,400);
    const paths=[];
    for(const [path,data] of [[reports,report],[logs,log]]){
      await api(c,path,'POST',data,403);
      const item=await api(r,path,'POST',data,201);
      const url=path+'/'+item.id;
      paths.push(url);
      assert.equal((await api(r,path+'?search=River&limit=1')).total,1);
      assert.equal((await api(b,path)).total,0);
      for(const method of ['GET','PUT','DELETE'])await api(b,url,method,method==='PUT'?data:undefined,404);
      await api(r,url,'PUT',{...data,...(path===reports?{title:'Updated'}:{recyclable_kg:4})});
    }
    const [p,l]=paths;
    assert.equal(fs.readdirSync(env.UPLOAD_DIR).length,1);
    await api(b,p+'/history','GET',undefined,404);
    await api(a,p+'/status','PATCH',{},400);
    await api(a,p+'/status','PATCH',{status:'Unsupported'},400);
    await api(b,p+'/photo','GET',undefined,404);
    assert.equal((await api(r,reports+'/map')).length,1);
    await api(r,p+'/status','PATCH',{status:'Resolved'},403);
    await api(a,p+'/status','PATCH',{status:'Resolved',remarks:'Done'});
    await api(r,p,'PUT',report,409);
    await api(r,p,'DELETE',undefined,409);
    await stop();
    await start();
    assert.equal((await api(r,p)).title,'Updated');
    assert.deepEqual(await api(a,p+'/photo'),Buffer.from(png,'base64'));
    assert.equal((await api(r,l)).log_date,log.log_date);
    assert.equal((await api(r,p+'/history'))[0].new_status,'Resolved');
    assert.equal((await api(r,'resident/notifications')).length,1);
    assert.equal((await api(r,'resident/dashboard')).reports.resolved,1);
    assert.equal(Number((await api(r,'resident/monthly'))[0].total_kg),8);
    await api(r,logs+'/summary');
    await api(a,'analytics/summary');
    await api(a,'notifications');
    assert.equal((await api(a,'resident/government-analytics')).by_status[0].count,1);
    await api(r,'resident/government-analytics','GET',undefined,403);
    console.log('CRUD, restart, history, notifications and analytics passed');
    const schedule={barangay_id,assigned_collector_id:ids[2],route_name:'North',collection_day:'Monday',collection_time:'08:00'};
    const sid=(await api(a,'schedules','POST',schedule,201)).schedule.id;
    const tid=(await api(a,'tracking','POST',{schedule_id:sid},201)).tracking.id;
    await api(a,'tracking','POST',{schedule_id:sid},409);
    const status='tracking/'+tid+'/status';
    await api(d,status,'PATCH',{status:'ongoing'},403);
    await api(c,status,'PATCH',{status:'ongoing'});
    await api(a,'schedules/'+sid,'PUT',{...schedule,assigned_collector_id:ids[3]});
    await api(c,status,'PATCH',{status:'collected'},403);
    await api(d,status,'PATCH',{status:'collected'});
    assert.equal((await api(r,'resident/schedules'))[0].status,'collected');
    await api(a,'schedules','POST',{...schedule,assigned_collector_id:ids[0]},400);
    const event={barangay_id,title:'River cleanup',event_date:'2099-05-01',start_time:'08:00',location:'River'};
    const eid=(await api(a,'cleanup-events','POST',event,201)).event.id;
    const signup='cleanup-signups/'+eid+'/signup';
    await api(r,signup,'POST',{},201);
    assert.equal((await api(a,signup+'s')).length,1);
    await api(r,signup+'/cancel','PATCH',{});
    assert.equal((await api(r,'cleanup-signups/mine'))[0].status,'cancelled');
    await api(a,'cleanup-events/'+eid,'PUT',{...event,status:'scheduled',event_date:'2001-01-01'});
    await api(r,signup,'POST',{},400);
    await api(a,'cleanup-events/'+eid,'PUT',{...event,status:'scheduled'});
    await api(a,'cleanup-events','POST',{...event,barangay_id:999},400);
    await api(d,'schedules/'+sid);
    await api(c,'schedules/'+sid,'GET',undefined,403);
    await api(c,'tracking/'+tid,'GET',undefined,403);
    await api(r,'tracking','GET',undefined,403);
    console.log('Collection and cleanup passed');
    await api(r,'maps/reverse-geocode?lat=95&lon=0','GET',undefined,400);
    let mapFailures=0;
    if(env.LIVE_MAPS){
      for(const path of ['geocode?q=Butuan','reverse-geocode?lat=8.95&lon=125.54']){
        await wait(1200);
        const res=await fetch(base+'/api/maps/'+path,{headers:{Authorization:'Bearer '+r}});
        const data=await res.json();
        if(!res.ok || !(data[0]||data).display_name)mapFailures++;
        console.log(path,res.status,Boolean((data[0]||data).display_name));
      }
    }
    if(env.POSTMAN_TEST){
      const collection=require('../../postman/EcoSync_Resident.postman_collection.json');
      const vars={base_url:base,admin_token:a,resident_token:r,other_token:b,collector_token:d,barangay_id};
      for(const v of collection.variable)if(Object.hasOwn(vars,v.key))v.value=String(vars[v.key]);
      const result=await new Promise((resolve,reject)=>require('newman').run(
        {collection,reporters:[],timeoutRequest:12000},(err,summary)=>err?reject(err):resolve(summary.run)));
      for(const failure of result.failures)console.log('Failed:',failure.source.name,failure.error.name);
      console.log('Postman requests',result.stats.requests.total,'failures',result.failures.length);
      assert.equal(result.failures.length,0);
    }
    if(env.BROWSER_TEST)await require('./browser')(base,password);
    await api(a,'cleanup-events/'+eid,'DELETE');
    await api(a,'schedules/'+sid,'DELETE');
    await api(a,p+'/status','PATCH',{status:'Pending'});
    for(const url of paths){
      await api(r,url,'DELETE');
      await api(r,url,'GET',undefined,404);
    }
    assert.equal(fs.readdirSync(env.UPLOAD_DIR).length,0);
    assert.equal(mapFailures,0);
    console.log(count,'HTTP checks passed');
  } finally {
    await stop();
    await db.query('DROP SCHEMA '+schema+' CASCADE');
    if(uploads)fs.rmSync(uploads,{recursive:true});
  }
}
run().catch(e=>{console.error(e.code||e.name,e.code==='ERR_ASSERTION'?e.message:'',e.stack.split('\n').find(x=>x.includes('integration.js:')));process.exitCode=1}).finally(()=>db.end());
