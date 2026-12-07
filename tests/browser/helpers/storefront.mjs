import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root=process.env.HKD_ROOT || process.cwd();
const launch=()=>chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{})});
export const origin='https://hiskingdomdesigns.no';
export const product={id:'test-product',name:'PR27 Test Mug',slug:'test-mug',productType:'physical',visible:true,price:{price:199,currency:'NOK',formatted:{price:'199 kr'}},stock:{inStock:true,inventoryStatus:'IN_STOCK'},media:{mainMedia:{image:{url:''}}},productOptions:[],manageVariants:false};
export const item={id:'test-product',name:product.name,price:199,quantity:1,productOptions:[],manageVariants:false,selectedOptions:{},customTextFields:[]};
export async function setup({member=false,admin=false,accept=false,cart=false,failLogin=false,failCheckout=false,failMember=false,mobile=false,gpc=false,productOverride={},cartSeed=null,onRequest=null}={}){
 const catalogProduct={...product,...productOverride};
 const browser=await launch();const context=await browser.newContext({locale:'nb-NO',serviceWorkers:'block',...(mobile?{viewport:{width:390,height:844},isMobile:true,hasTouch:true}:{})});const page=await context.newPage();const network=[],errors=[];let check={id:'test-checkout',lineItems:[]};
 await context.addInitScript(({member,accept,cart,item})=>{if(localStorage.getItem('hkd-test-seeded'))return;localStorage.setItem('hkd-test-seeded','1');localStorage.setItem('hkd-language','no');if(accept)localStorage.setItem('hkd-privacy-v1',JSON.stringify({version:2,analytics:true,marketing:false,offline:false,savedAt:Date.now()}));if(cart)localStorage.setItem('hkd-cart-items',JSON.stringify([item]));localStorage.setItem('wix_oauth_tokens',JSON.stringify({accessToken:{value:'test-access',expiresAt:Date.now()+3600000},refreshToken:{value:'test-refresh',role:member?'member':'visitor'}}));},{member,accept,cart,item:cartSeed||item});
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
  if(onRequest && await onRequest({route,url:u,body,request:req}))return;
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
export const views=page=>page.evaluate(()=>window.dataLayer.filter(a=>a[0]==='event'&&a[1]==='page_view').map(a=>({...a[2]})));
export const nav=async(page,url)=>{await page.evaluate(url=>{history.pushState({},'',url);dispatchEvent(new PopStateEvent('popstate'));},url);};
