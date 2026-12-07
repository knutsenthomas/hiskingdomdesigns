import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root=process.env.HKD_ROOT || process.cwd();
const launch=()=>chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{})});
const origin='https://hiskingdomdesigns.no';
const product={id:'test-product',name:'PR27 Test Mug',slug:'test-mug',productType:'physical',visible:true,price:{price:199,currency:'NOK',formatted:{price:'199 kr'}},stock:{inStock:true,inventoryStatus:'IN_STOCK'},media:{mainMedia:{image:{url:''}}},productOptions:[],manageVariants:false};
const item={id:'test-product',name:product.name,price:199,quantity:1,productOptions:[],manageVariants:false,selectedOptions:{},customTextFields:[]};
async function setup({member=false,admin=false,accept=false,cart=false,failLogin=false,failCheckout=false,failMember=false,mobile=false,gpc=false,productOverride={}}={}){
 const catalogProduct={...product,...productOverride};
 const browser=await launch();const context=await browser.newContext({locale:'nb-NO',...(mobile?{viewport:{width:390,height:844},isMobile:true,hasTouch:true}:{})});const page=await context.newPage();const network=[],errors=[];let check={id:'test-checkout',lineItems:[]};
 await context.addInitScript(({member,accept,cart,item})=>{localStorage.setItem('hkd-language','no');if(accept)localStorage.setItem('hkd-privacy-v1',JSON.stringify({version:2,analytics:true,marketing:false,offline:false,savedAt:Date.now()}));if(cart)localStorage.setItem('hkd-cart-items',JSON.stringify([item]));localStorage.setItem('wix_oauth_tokens',JSON.stringify({accessToken:{value:'test-access',expiresAt:Date.now()+3600000},refreshToken:{value:'test-refresh',role:member?'member':'visitor'}}));},{member,accept,cart,item});
 if(gpc)await context.addInitScript(()=>Object.defineProperty(navigator,'globalPrivacyControl',{value:true}));
 page.on('pageerror',e=>errors.push(e.message));
 await context.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());let body={};try{body=req.postDataJSON()||{};}catch{body=Object.fromEntries(new URLSearchParams(req.postData()||''));}
  const json=data=>route.fulfill({json:data});
  if(u.hostname==='hiskingdomdesigns.no'){
   if(u.pathname==='/oauth-test')return route.fulfill({contentType:'text/html',body:`<script>parent.postMessage({code:'test-code',state:${JSON.stringify(u.searchParams.get('state'))}},'*')</script>`});
   if(u.pathname==='/payment-test')return route.fulfill({contentType:'text/html',body:'<h1>Simulated secure payment</h1><a href="/profil">Complete simulated payment</a>'});
   if(u.pathname.startsWith('/_vercel/'))return route.fulfill({contentType:'text/javascript',body:''});
   if(u.pathname.startsWith('/api/'))return json({});
   let file=path.join(root,'dist',decodeURIComponent(u.pathname));if(!fs.existsSync(file)||fs.statSync(file).isDirectory())file=path.join(root,'dist/index.html');return route.fulfill({path:file});
  }
  network.push({url:u.href,method:req.method(),body});
  if(u.hostname==='www.googletagmanager.com')return route.fulfill({contentType:'text/javascript',body:''});
  if(u.hostname.endsWith('google-analytics.com'))return route.abort();
  if(u.hostname.includes('wixapis.com')){
   if(u.pathname.includes('/oauth2/token'))return json({access_token:'test-access',refresh_token:'test-refresh',expires_in:3600});
   if(u.pathname.includes('login'))return failLogin?json({state:'FAILURE',errorCode:'INVALID_PASSWORD'}):json({state:'SUCCESS',sessionToken:'session-from-login'});
   if(u.pathname.includes('redirect-session')){
    const auth=body.auth?.authRequest;
    if(auth){assert.equal(auth.sessionToken,'session-from-login');return json({redirectSession:{fullUrl:origin+'/oauth-test?state='+encodeURIComponent(auth.state),urlDetails:{endpoint:origin+'/oauth-test'}}});}
    if(body.logout)return json({redirectSession:{fullUrl:origin+'/'}});
    return json({redirectSession:{fullUrl:origin+'/payment-test'}});
   }
   if(u.pathname.includes('/members/')&&failMember)return route.fulfill({status:503,json:{message:'Simulated identity service unavailable'}});
   if(u.pathname.includes('/members/'))return json({member:{id:admin?'18cf516e-0caa-430c-9bb5-6150854fcd6f':'test-member',loginEmail:admin?'thomas@tk-design.no':'test@example.test',profile:{nickname:'PR27 Test'},contactDetails:{firstName:'Test',lastName:'Kunde'}}});
   if(u.pathname.includes('collections'))return json({collections:[],metadata:{total:0}});
   if(u.pathname.includes('products/query'))return json({products:[catalogProduct],metadata:{total:1},totalResults:1});
   if(u.pathname.includes('products/'))return json({product:catalogProduct});
   if(u.pathname.includes('/checkouts')){
    if(req.method()==='POST'){const lines=body.checkoutInfo?.lineItems||body.checkout?.lineItems||body.lineItems||[];check={id:'test-checkout',lineItems:failCheckout?[]:lines,priceSummary:{subtotal:{amount:'199'},total:{amount:'199'},tax:{amount:'0'},shipping:{amount:'0'}}};}
    if(req.method()==='PATCH')check={...check,...body.checkout};return json({checkout:check});
   }
   if(u.pathname.includes('/carts/'))return json({cart:{id:'test-cart',lineItems:[],currency:'NOK'}});
   if(u.pathname.includes('plans'))return json({plans:[],orders:[]});
   if(u.pathname.includes('orders'))return json({orders:[]});
   if(u.pathname.includes('reviews'))return json({reviews:[]});
   return json({});
  }
  if(u.hostname==='ipapi.co')return json({country_code:'NO'});
  if(u.hostname==='open.er-api.com')return json({rates:{NOK:1,USD:0.1,EUR:0.09,GBP:0.08}});
  if(u.hostname==='feeds.behold.so')return json({posts:[]});
  return route.abort();
 });
 return {browser,context,page,network,errors};
}
const views=page=>page.evaluate(()=>window.dataLayer.filter(a=>a[0]==='event'&&a[1]==='page_view').map(a=>({...a[2]})));
const nav=async(page,url)=>{await page.evaluate(url=>{history.pushState({},'',url);dispatchEvent(new PopStateEvent('popstate'));},url);};
test('built storefront: consent controls, UTM, navigation, private pages and own-browser exclusion',async()=>{
 const b=await setup();try{
 await b.page.goto(origin+'/?utm_source=newsletter&utm_medium=email&email=private%40example.test#secret');await b.page.getByRole('button',{name:'Avslå valgfrie',exact:true}).click();assert.equal((await views(b.page)).length,0);
 await b.page.getByRole('button',{name:'Informasjonskapsler',exact:true}).click();await b.page.getByRole('button',{name:'Godta alle',exact:true}).click();await b.page.waitForFunction(()=>window.SitePrivacy.allows('analytics'));assert.equal((await views(b.page)).length,1);assert.ok((await views(b.page))[0].page_location.includes('utm_source=newsletter'));assert.ok(!(await views(b.page))[0].page_location.includes('private'));
 await b.page.getByRole('link',{name:'Personvernerklæring',exact:true}).click();await b.page.waitForURL('**/personvern');await b.page.getByText('hkd-exclude-analytics',{exact:true}).waitFor();await b.page.goBack();await b.page.waitForURL('**/?utm_source*');
 const count=(await views(b.page)).length;await nav(b.page,'/profil');await b.page.locator('input[type=password]').waitFor();assert.equal(await b.page.evaluate(()=>window.SitePrivacy.allows('analytics')),false);assert.equal((await views(b.page)).length,count);
 await nav(b.page,'/products');await b.page.getByRole('button',{name:'Informasjonskapsler',exact:true}).click();await b.page.getByRole('button',{name:'Tilpass',exact:true}).click();await b.page.getByRole('checkbox',{name:'Ekskluder denne nettleseren fra besøksstatistikk'}).check();await b.page.getByRole('button',{name:'Lagre valg',exact:true}).click();assert.equal(await b.page.evaluate(()=>window.SitePrivacy.allows('analytics')),false);assert.equal(await b.page.evaluate(()=>localStorage.getItem('hkd-exclude-analytics')),'1');assert.deepEqual(b.errors,[]);
 }finally{await b.browser.close();}
});
test('verified administrator is excluded before first view in built application',async()=>{const b=await setup({member:true,admin:true,accept:true});try{await b.page.goto(origin+'/products');await b.page.waitForFunction(()=>localStorage.getItem('hkd-exclude-analytics')==='1');assert.equal((await views(b.page)).length,0);assert.equal(await b.page.evaluate(()=>window.SitePrivacy.allows('analytics')),false);assert.equal(b.network.some(r=>r.url.includes('googletagmanager')),false);}finally{await b.browser.close();}});
test('simulated successful login completes actual Wix SDK token exchange without losing cart',async()=>{const b=await setup({cart:true,accept:true});try{await b.page.goto(origin+'/profil');await b.page.locator('form').filter({has:b.page.locator('input[type=password]')}).locator('input[type=email]').fill('test@example.test');await b.page.locator('input[type=password]').fill('test-password');await b.page.locator('form').filter({has:b.page.locator('input[type=password]')}).locator('button[type=submit]').click();await b.page.waitForFunction(()=>JSON.parse(localStorage.getItem('wix_oauth_tokens')).refreshToken.role==='member',{},{timeout:12000});assert.equal((await views(b.page)).length,0);assert.ok(await b.page.evaluate(()=>localStorage.getItem('hkd-cart-items')));assert.ok(b.network.some(r=>(r.body?.grant_type||r.body?.grantType)==='authorization_code'));}finally{await b.browser.close();}});
test('simulated login rejection shows error and leaves customer logged out',async()=>{const b=await setup({failLogin:true});try{await b.page.goto(origin+'/profil');await b.page.getByRole('button',{name:'Avslå valgfrie',exact:true}).click();await b.page.locator('form').filter({has:b.page.locator('input[type=password]')}).locator('input[type=email]').fill('test@example.test');await b.page.locator('input[type=password]').fill('wrong-password');await b.page.locator('form').filter({has:b.page.locator('input[type=password]')}).locator('button[type=submit]').click();await b.page.getByText(/Feil e-postadresse eller passord|Feil ved pålogging/).waitFor();assert.equal(await b.page.evaluate(()=>JSON.parse(localStorage.getItem('wix_oauth_tokens')).refreshToken.role),'visitor');}finally{await b.browser.close();}});
async function fillCheckout(page){for(const [name,value]of Object.entries({email:'test@example.test',phone:'90000000',firstName:'Test',lastName:'Kunde',addressLine:'Testgata 1',postalCode:'0150',city:'Oslo'}))await page.locator(`input[name=${name}]`).fill(value);await page.locator('select[name=subdivision]').selectOption({index:1});}
for(const failCheckout of [false,true])test('simulated payment '+(failCheckout?'mismatch preserves cart':'redirect verifies items and buyer details'),async()=>{const b=await setup({cart:true,failCheckout});try{await b.page.goto(origin+'/kasse');await b.page.getByRole('button',{name:'Avslå valgfrie',exact:true}).click();await fillCheckout(b.page);await b.page.getByRole('button',{name:/Fullfør og gå til betaling/}).click();if(failCheckout){await b.page.getByText(/mangler varer|andre produktvalg/).waitFor();assert.ok(await b.page.evaluate(()=>localStorage.getItem('hkd-cart-items')));}else{await b.page.waitForURL('**/payment-test',{timeout:12000});assert.ok(b.network.some(r=>r.body?.checkout?.buyerInfo?.email==='test@example.test'));assert.ok(b.network.some(r=>r.body?.ecomCheckout?.checkoutId==='test-checkout'));await b.page.getByRole('link',{name:'Complete simulated payment'}).click();await b.page.waitForURL('**/profil');}assert.equal((await views(b.page)).length,0);}finally{await b.browser.close();}});

test('cart quantity, reload persistence and removal work with analytics rejected',async()=>{const b=await setup({cart:true});try{await b.page.goto(origin+'/handlekurv');await b.page.getByRole('button',{name:'Avslå valgfrie',exact:true}).click();await b.page.getByRole('button',{name:'+',exact:true}).click();await b.page.waitForFunction(()=>JSON.parse(localStorage.getItem('hkd-cart-items'))[0].quantity===2);await b.page.reload();await b.page.getByRole('button',{name:'-',exact:true}).click();await b.page.waitForFunction(()=>JSON.parse(localStorage.getItem('hkd-cart-items'))[0].quantity===1);await b.page.getByRole('button',{name:'Fjern',exact:true}).click();await b.page.waitForFunction(()=>!localStorage.getItem('hkd-cart-items'));assert.equal((await views(b.page)).length,0);}finally{await b.browser.close();}});

test('identity lookup failure keeps analytics blocked and storefront available',async()=>{const b=await setup({member:true,accept:true,failMember:true});try{await b.page.goto(origin+'/products');await b.page.getByRole('link',{name:'Personvernerklæring',exact:true}).waitFor();await b.page.waitForTimeout(300);assert.equal(await b.page.evaluate(()=>window.SitePrivacy.allows('analytics')),false);assert.equal((await views(b.page)).length,0);}finally{await b.browser.close();}});
test('mobile consent settings remain operable and GPC blocks optional tracking',async()=>{const b=await setup({mobile:true,gpc:true});try{await b.page.goto(origin+'/');await b.page.getByRole('button',{name:'Tilpass',exact:true}).click();await b.page.getByText('Global Privacy Control er aktivert.',{exact:false}).waitFor();assert.equal(await b.page.getByRole('checkbox',{name:/Besøksstatistikk/}).isDisabled(),true);await b.page.getByRole('button',{name:'Godta alle',exact:true}).click();assert.equal(await b.page.evaluate(()=>window.SitePrivacy.allows('analytics')),false);await b.page.getByRole('button',{name:'Informasjonskapsler',exact:true}).click();await b.page.getByRole('button',{name:'Tilpass',exact:true}).click();await b.page.getByRole('checkbox',{name:'Ekskluder denne nettleseren fra besøksstatistikk'}).check();await b.page.getByRole('button',{name:'Lagre valg',exact:true}).click();assert.equal(await b.page.evaluate(()=>localStorage.getItem('hkd-exclude-analytics')),'1');assert.equal((await views(b.page)).length,0);}finally{await b.browser.close();}});

test('product size changes preserve entered customization and add the chosen size to cart',async()=>{
 const b=await setup({productOverride:{productOptions:[{name:'Størrelse',choices:[{value:'M',description:'M'},{value:'L',description:'L'}]}],customTextFields:[{title:'Navn',mandatory:true,maxLength:100}]}});
 try{
  await b.page.goto(origin+'/produkt/test-product');
  await b.page.getByRole('button',{name:'Avslå valgfrie',exact:true}).click();
  const custom=b.page.getByPlaceholder('Navn',{exact:true});await custom.fill('Testnavn');
  await b.page.getByRole('button',{name:'L',exact:true}).click();
  assert.equal(await custom.inputValue(),'Testnavn');
  await b.page.getByRole('button',{name:/Legg i handlekurv/i}).click();
  await b.page.waitForFunction(()=>JSON.parse(localStorage.getItem('hkd-cart-items')||'[]').length===1);
  const saved=await b.page.evaluate(()=>JSON.parse(localStorage.getItem('hkd-cart-items'))[0]);
  assert.equal(saved.selectedSize,'L');assert.equal(saved.customTextFields[0].value,'Testnavn');assert.deepEqual(b.errors,[]);
 }finally{await b.browser.close();}
});
