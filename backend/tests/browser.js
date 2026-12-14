const assert=require('node:assert/strict');
module.exports=async function browserTest(base,password){
  const browser=await require('playwright-core').chromium.launch({channel:'chrome',headless:true});
  try {
    const page=await browser.newPage({geolocation:{latitude:8.95,longitude:125.54},permissions:['geolocation']});
    page.setDefaultTimeout(12000);
    page.on('dialog',dialog=>dialog.accept());
    const errors=[];
    page.on('pageerror',e=>errors.push(e.name));
    for(const [name,role,match] of [['admin','admin','Alice'],['dana','collector','North'],['alice','resident','River cleanup']]){
      console.log('Browser',role);
      await page.goto(base);
      await page.fill('#email',name+'@example.com');
      await page.fill('#password',password);
      await page.locator('#loginForm button').last().click();
      await page.waitForURL('**/home.html');
      await page.waitForFunction(role=>document.querySelector('#role').textContent===role,role);
      await page.goto(base+'/'+role+'.html',{waitUntil:'domcontentloaded'});
      await page.getByText(match,{exact:false}).first().waitFor({state:'attached'});
      if(role==='admin'){
        for(const [kind,label] of [['schedule','Route QA'],['cleanup','Event QA']]){
          const form=page.locator('#'+kind+'Form');
          const rows=page.locator('#'+kind+'Rows');
          const field=form.locator('input').first();
          await field.fill(label);
          await form.locator('[name=barangay_id]').selectOption({label:'Eco Test'});
          if(kind==='schedule'){
            await form.locator('[name=assigned_collector_id]').selectOption({label:'Dana'});
          }else{
            await form.locator('[name=event_date]').fill('2099-01-01');
            await form.locator('[name=location]').fill('East');
          }
          await form.locator('[type=time]').fill('10:30');
          const save=form.getByText(/Save/);
          await save.click();
          const row=rows.locator('tr').filter({hasText:label});
          await row.getByText('Edit').click();
          await field.fill(label+' edited');
          await save.click();
          await row.getByText(label+' edited').waitFor();
          if(kind==='schedule'){
            await row.getByText('Start tracking').click();
            await row.getByText('pending').waitFor();
          }else{
            await row.getByText('Signups').click();
            await page.getByText('No active signups.').waitFor();
          }
          await row.getByText('Delete').click();
          await row.waitFor({state:'detached'});
          console.log(kind,'admin UI CRUD passed');
        }
      }
      if(role==='admin'){
        await page.goto(base+'/resident.html',{waitUntil:'domcontentloaded'});
        await page.locator('#government section').first().waitFor();
        await page.locator('#reportList select').selectOption('Under Review');
        await page.getByText('Update status').click();
        await page.locator('#government').getByText(/Under Review/).waitFor();
        await page.locator('#reportList select').selectOption('Resolved');
        await page.getByText('Update status').click();
        await page.locator('#government').getByText(/Resolved/).waitFor();
        console.log('Admin report status and analytics refresh passed');
      }
      if(role==='collector'){
        await page.selectOption('.status-select','ongoing');
        await page.click('.save-btn');
        await page.getByText(/updated successfully/i).waitFor();
      }
    }
    await page.locator('#stats .stat').first().waitFor();
    await page.locator('#notices p').first().waitFor();
    const formats=await page.evaluate(async()=>{
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=8;
      const headers={'Content-Type':'application/json',Authorization:'Bearer '+sessionStorage.token};
      const [source]=(await (await fetch('/api/dumping-reports',{headers})).json()).rows;
      const results=[];
      for(const type of ['image/jpeg','image/webp']){
        const photo=canvas.toDataURL(type);
        const res=await fetch('/api/dumping-reports',{method:'POST',headers,body:JSON.stringify({...source,photo})});
        if(res.status!==201)throw Error(type+' upload returned '+res.status);
        const url='/api/dumping-reports/'+(await res.json()).id;
        const image=await fetch(url+'/photo',{headers});
        const bitmap=await createImageBitmap(await image.blob());
        results.push([image.headers.get('content-type'),bitmap.width,(await fetch(url,{method:'DELETE',headers})).status]);
      }
      return results;
    });
    assert.deepEqual(formats,[['image/jpeg',8,200],['image/webp',8,200]]);
    console.log('JPEG and WebP upload, decode and deletion passed');
    await page.click('#gps');
    await page.waitForFunction(()=>document.querySelector('[name=latitude]').value==='8.95');
    console.log('Simulated GPS passed');
    if(await page.locator('#map.leaflet-container').count()){
      await page.waitForTimeout(1600);
      await page.locator('#map').click({position:{x:150,y:100}});
      await page.waitForFunction(()=>document.querySelector('[name=latitude]').value!=='8.95');
      console.log('Map click passed, loaded tiles',await page.locator('.leaflet-tile-loaded').count());
    }else throw Error('Map unavailable');
    await page.getByText('View photo').click();
    await page.waitForFunction(()=>document.querySelector('#reportList img')?.naturalWidth>0);
    await page.getByText('Status history').click();
    await page.locator('#reportList').getByText(/Pending.*Resolved/).waitFor();
    for(const [kind,label] of [['report','Browser report'],['seg','Browser log']]){
      const form=page.locator('#'+kind+'Form');
      const field=form.locator(kind==='report'?'[name=title]':'[name=household_reference]');
      await field.fill(label);
      if(kind==='report'){
        await form.locator('[name=description]').fill('Example');
        await form.locator('[name=address]').fill('Butuan');
      }else await form.locator('[name=log_date]').fill('2026-12-10');
      const save=form.getByText(/Save/);
      await save.click();
      const row=page.locator('#'+kind+'List article').filter({hasText:label});
      await row.getByText('Edit').click();
      await field.fill(label+' edited');
      await save.click();
      await row.getByText(label+' edited').waitFor();
      await row.getByText('Delete').click();
      await row.waitFor({state:'detached'});
      console.log(kind,'resident UI CRUD passed');
    }
    await page.getByText('Join cleanup').click();
    await page.getByText('Cancel signup').waitFor();
    await page.getByText('Cancel signup').click();
    await page.getByText('Join cleanup').waitFor();
    // Responsive smoke test, not a substitute for a physical mobile device.
    for (const width of [360,390,768]) {
      await page.setViewportSize({width,height:844});
      await page.waitForTimeout(150);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`Resident page overflows at ${width}px`);
      assert.ok(await page.locator('#gps').isVisible());
    }
    assert.deepEqual(errors,[]);
    console.log('Browser checks passed');
  } catch(e){
    console.log(e.name,e.message.split('\n').slice(0,3).join(' ').replaceAll(password,'[private]'),e.stack.split('\n').find(x=>x.includes('browser.js:')));
    throw e;
  } finally {await browser.close()}
};
