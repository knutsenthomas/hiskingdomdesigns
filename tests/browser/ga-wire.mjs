// Live Google tag verification. Collection requests are intercepted and aborted, never sent.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const source=fs.readFileSync(new URL('../../public/privacy-consent.js',import.meta.url),'utf8');
const index=fs.readFileSync(new URL('../../index.html',import.meta.url),'utf8');
const measurementId=index.match(/data-ga="(G-[A-Z0-9]+)"/)[1];
function events(requests){return requests.flatMap(r=>{const base=Object.fromEntries(new URL(r.url).searchParams);return r.body?r.body.split('\n').map(line=>({...base,...Object.fromEntries(new URLSearchParams(line))})):[base];});}
async function until(check){for(let i=0;i<200;i++){if(check())return;await new Promise(r=>setTimeout(r,50));}assert.fail('Google tag did not emit the expected intercepted event');}
test('actual configured Google tag: consent gate, sanitized attribution, single SPA views, private and own-device exclusions',async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{})});const context=await browser.newContext();const page=await context.newPage();const collected=[],tags=[];
 try{
 await context.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());
  if(u.hostname==='hiskingdomdesigns.no')return route.fulfill({contentType:'text/html',body:`<html lang="no"><body><script data-ga="${measurementId}" data-wait-for-identity="true">${source}</script></body></html>`});
  if(u.hostname==='www.googletagmanager.com'&&u.pathname.startsWith('/gtag/')){tags.push(u.href);return route.continue();}
  if(u.hostname.endsWith('google-analytics.com')&&u.pathname.includes('collect'))collected.push({url:u.href,body:req.postData()});
  return route.abort();
 });
 await page.goto('https://hiskingdomdesigns.no/?utm_source=pr27&utm_medium=test&utm_campaign=consent-check&email=private%40example.test#secret',{referer:'https://google.com/search?q=private'});
 assert.equal(tags.length,0);await page.evaluate(()=>window.SitePrivacy.choose(true,false));assert.equal(tags.length,0);
 await page.evaluate(()=>window.SitePrivacy.setAnalyticsIdentity(true,false));await until(()=>events(collected).some(e=>e.en==='page_view'));
 const initial=events(collected).find(e=>e.en==='page_view');assert.equal(initial.tid,measurementId);assert.equal(initial.dr,'https://google.com/');assert.equal(initial.dl,'https://hiskingdomdesigns.no/?utm_source=pr27&utm_medium=test&utm_campaign=consent-check');assert.equal(initial.npa,'1');
 await page.evaluate(()=>history.pushState({},'','/products?email=private%40example.test#secret'));await until(()=>events(collected).filter(e=>e.en==='page_view').length>=2);
 const second=events(collected).filter(e=>e.en==='page_view')[1];assert.equal(second.dl,'https://hiskingdomdesigns.no/products');assert.equal(second.dr,'https://hiskingdomdesigns.no/');assert.equal(second.cid,initial.cid);
 await page.evaluate(()=>history.replaceState({},'','/products?token=secret'));await page.waitForTimeout(1200);assert.equal(events(collected).filter(e=>e.en==='page_view').length,2);
 await page.evaluate(()=>history.pushState({},'','/profil?token=secret'));await page.waitForTimeout(1200);assert.equal(events(collected).filter(e=>e.en==='page_view').length,2);
 await page.evaluate(()=>{window.SitePrivacy.setInternalTraffic(true);history.pushState({},'','/products');});const count=collected.length;await page.waitForTimeout(1500);assert.equal(collected.length,count);
 for(const e of events(collected)){assert.ok(!/private|secret|email=|token=|#/.test(e.dl||''));assert.ok(!/search|private|secret|profil/.test(e.dr||''));}
 console.log(`Verified ${measurementId}: ${events(collected).filter(e=>e.en==='page_view').length} page views intercepted; all collection requests aborted.`);
 }finally{await browser.close();}
});
