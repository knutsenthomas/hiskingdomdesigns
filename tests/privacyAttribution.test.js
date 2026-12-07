import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { isAnalyticsAdmin } from '../src/lib/analyticsIdentity.js';
const source = fs.readFileSync(new URL('../public/privacy-consent.js', import.meta.url), 'utf8');
const consent = extra => JSON.stringify({version:1,analytics:true,marketing:false,savedAt:Date.now(),...extra});
function browser({url='https://hiskingdomdesigns.no/', referrer='', stored={}, gpc=false, blocked=false, wait=false, affiliate=false}={}) {
  const storage = new Map(Object.entries(stored));
  const listeners = {}, scripts = [], deletedCookies=[];
  let reloads=0, cookie='_ga=visitor';
  const location = {reload(){reloads++;}};
  function navigate(value) { const u=new URL(value,location.href); for(const key of ['href','origin','hostname','pathname','search','hash']) location[key]=u[key]; }
  navigate(url);
  const document = { currentScript:{dataset:{ga:'G-TEST',waitForIdentity:String(wait),...(affiliate?{affiliate:'test'}:{})}}, referrer,readyState:'loading',addEventListener(){},createElement(){return {};},head:{appendChild(s){scripts.push(s);}} };
  Object.defineProperty(document,'cookie',{get(){return cookie;},set(v){deletedCookies.push(v);}});
  const window={addEventListener(n,fn){listeners[n]=fn;},dispatchEvent(){}};
  const localStorage={getItem(k){if(blocked)throw Error('blocked');return storage.get(k)??null;},setItem(k,v){if(blocked)throw Error('blocked');storage.set(k,v);},removeItem(k){if(blocked)throw Error('blocked');storage.delete(k);}};
  const history={pushState(_s,_t,u){navigate(u);},replaceState(_s,_t,u){navigate(u);}};
  const context={window,document,localStorage,location,history,navigator:{globalPrivacyControl:gpc},URL,CustomEvent:class{},setInterval(){}};
  vm.runInNewContext(source,context);
  return {window,storage,scripts,history,location,deletedCookies,get reloads(){return reloads;},api:window.SitePrivacy,events:()=>window.dataLayer.filter(a=>a[0]==='event'),storageEvent(){listeners.storage({key:'hkd-exclude-analytics'});},pop(u){navigate(u);listeners.popstate();}};
}
test('no consent never loads a tracker or replays earlier events',()=>{
 const b=browser(); b.window.gtag('event','secret'); assert.equal(b.scripts.length,0); b.api.choose(true,false); assert.deepEqual(Array.from(b.events(),x=>x[1]),['page_view']);
});
test('identity gate waits for verified result even with saved consent',()=>{
 const b=browser({wait:true,stored:{'site-privacy-v1':consent()}}); assert.equal(b.scripts.length,0); b.api.setAnalyticsIdentity(true,false); assert.equal(b.scripts.length,1); assert.equal(b.events().length,1);
});
test('verified admin never sends first view and exclusion survives logout',()=>{
 const b=browser({wait:true,stored:{'site-privacy-v1':consent()}}); b.api.setAnalyticsIdentity(true,true); b.api.setAnalyticsIdentity(true,false); assert.equal(b.storage.get('hkd-exclude-analytics'),'1'); assert.equal(b.scripts.length,0);
});
test('admin exclusion works with unavailable storage without reloading',()=>{
 const b=browser({wait:true,blocked:true}); b.api.choose(true,false); b.api.setAnalyticsIdentity(true,true); assert.equal(b.scripts.length,0); assert.equal(b.reloads,0); assert.equal(b.api.allows('analytics'),false);
});
test('own browser excludes both analytics and cookies, across tabs',()=>{
 const b=browser({stored:{'site-privacy-v1':consent()}}); b.api.setInternalTraffic(true); assert.equal(b.window['ga-disable-G-TEST'],true); assert.ok(b.deletedCookies.some(v=>v.startsWith('_ga='))); const count=b.events().length;b.history.pushState({},'','/products');assert.equal(b.events().length,count);assert.equal(b.reloads,0);
 b.storage.delete('hkd-exclude-analytics');b.storageEvent();assert.equal(b.api.allows('analytics'),true);
});
test('saved opt-out prevents initial script load',()=>{const b=browser({stored:{'site-privacy-v1':consent(),'hkd-exclude-analytics':'1'}});assert.equal(b.scripts.length,0);});
for(const url of ['http://localhost:3000/','https://preview.vercel.app/','https://hiskingdomdesigns.no.evil.test/'])test('non-production stays excluded: '+url,()=>{const b=browser({url,stored:{'site-privacy-v1':consent()}});assert.equal(b.scripts.length,0);});
test('GPC overrides saved analytics and marketing consent',()=>{const b=browser({gpc:true,affiliate:true,stored:{'site-privacy-v1':consent({marketing:true})}});assert.equal(b.scripts.length,0);b.api.choose(true,true);assert.equal(b.api.allows('analytics'),false);assert.equal(b.api.allows('marketing'),false);});
for(const extra of [{savedAt:1},{savedAt:Date.now()+86400000},{version:9},{analytics:'true'}])test('invalid consent remains blocked '+JSON.stringify(extra),()=>{assert.equal(browser({stored:{'site-privacy-v1':consent(extra)}}).scripts.length,0);});
test('UTM allowlist retains campaign and removes secrets, fragments and unsafe values',()=>{
 const b=browser({url:'https://hiskingdomdesigns.no/?utm_source=newsletter&utm_medium=email&utm_campaign=Christmas-2026&utm_id=c1&utm_content=hero&utm_term=gift&email=private%40example.test&token=secret&gclid=secret#private',referrer:'https://www.google.com/search?q=private',stored:{'site-privacy-v1':consent()}});
 const p=b.events()[0][2]; assert.equal(p.page_referrer,'https://www.google.com/');assert.ok(p.page_location.includes('utm_source=newsletter'));assert.ok(!/private|secret|email=|gclid|#/.test(p.page_location));
 const unsafe=browser({url:'https://hiskingdomdesigns.no/?utm_source=private%40example.test&utm_campaign='+ 'a'.repeat(101),stored:{'site-privacy-v1':consent()}});assert.equal(unsafe.events()[0][2].page_location,'https://hiskingdomdesigns.no/');
});
for(const referrer of ['', 'https://www.hiskingdomdesigns.no/product/test', 'javascript:alert(1)'])test('direct/self/invalid referrer excluded '+referrer,()=>{assert.equal(browser({referrer,stored:{'site-privacy-v1':consent()}}).events()[0][2].page_referrer,'');});
test('SPA push, replace, back and forward emit once and use previous public URL',()=>{
 const b=browser({referrer:'https://google.com/search?q=secret',stored:{'site-privacy-v1':consent()}}); b.history.replaceState({},'','/?foo=secret');b.api.pageView();assert.equal(b.events().length,1);
 b.history.pushState({},'','/products?email=secret');assert.equal(b.events()[1][2].page_referrer,'https://hiskingdomdesigns.no/');assert.equal(b.events()[1][2].page_location,'https://hiskingdomdesigns.no/products');b.pop('/');b.pop('/products');assert.equal(b.events().length,4);assert.equal(b.reloads,0);
});
test('private routes disable GA before navigation, retain consent cookie and never reload shopping',()=>{
 const b=browser({affiliate:true,stored:{'site-privacy-v1':consent({marketing:true})}});const initial=b.events().length;
 for(const path of ['/admin','/profil?email=secret','/profile','/checkout','/kasse','/oauth-callback?code=secret','/products?edit=1']){b.history.pushState({},'',path);assert.equal(b.api.allows('analytics'),false);b.window.gtag('event','private');assert.equal(b.events().length,initial);assert.equal(b.window['ga-disable-G-TEST'],true);}
 assert.equal(b.reloads,0);assert.equal(b.deletedCookies.length,0);b.history.pushState({},'','/products');assert.equal(b.events().at(-1)[2].page_referrer,'');assert.equal(b.api.allows('analytics'),true);
});
test('withdrawal disables GA, clears optional cookies and reloads once without touching cart/auth',()=>{
 const b=browser({stored:{'site-privacy-v1':consent(),'wix_oauth_tokens':'auth','hkd-cart':'cart'}});b.api.choose(false,false);assert.equal(b.window['ga-disable-G-TEST'],true);assert.equal(b.reloads,1);assert.equal(b.storage.get('wix_oauth_tokens'),'auth');assert.equal(b.storage.get('hkd-cart'),'cart');
});
test('Vercel event sanitation strips query and rejects private URLs',()=>{const b=browser({stored:{'site-privacy-v1':consent()}});assert.equal(b.api.cleanEvent({url:'https://hiskingdomdesigns.no/products?email=secret#secret'}).url,'https://hiskingdomdesigns.no/products');assert.equal(b.api.cleanEvent({url:'https://hiskingdomdesigns.no/profil'}),null);});
test('only authenticated login identity or configured member ID matches admin',()=>{
 assert.equal(isAnalyticsAdmin({loginEmail:' THOMAS@TK-DESIGN.NO '}),true);assert.equal(isAnalyticsAdmin({_id:'18cf516e-0caa-430c-9bb5-6150854fcd6f'}),true);assert.equal(isAnalyticsAdmin({loginEmail:'customer@example.test',contactDetails:{emails:['thomas@tk-design.no']}}),false);assert.equal(isAnalyticsAdmin({role:'admin'}),false);assert.equal(isAnalyticsAdmin(null),false);
});

test('payment and login callbacks do not replace the original campaign with provider referrals',()=>{for(const referrer of ['https://checkout.wix.com/session/private','https://accounts.google.com/oauth?secret=token']){const b=browser({url:'https://hiskingdomdesigns.no/profil?code=secret',referrer,stored:{'site-privacy-v1':consent()}});assert.equal(b.events().length,0);b.history.pushState({},'','/products');assert.equal(b.events()[0][2].page_referrer,'');assert.equal(b.deletedCookies.length,0);}});
