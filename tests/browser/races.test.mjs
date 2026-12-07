import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, origin, item, product, nav } from './helpers/storefront.mjs';

async function until(check, message = 'Expected request did not arrive') {
  for (let i = 0; i < 240; i++) {
    if (await check()) return;
    await new Promise(resolve => setTimeout(resolve, 25));
  }
  assert.fail(message);
}
const settle = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const savedCart = page => page.evaluate(() => JSON.parse(localStorage.getItem('hkd-cart-items') || '[]'));
async function replaceCart(page, items) {
  await page.evaluate(items => {
    const value = JSON.stringify(items);
    localStorage.setItem('hkd-cart-items', value);
    dispatchEvent(new StorageEvent('storage', { key: 'hkd-cart-items', newValue: value }));
  }, items);
  await settle(page);
}
const profile = { id: 'test-member', loginEmail: 'profile@example.test', contactDetails: {
  firstName: 'Profil', lastName: 'Etternavn', phones: ['90111111'],
  addresses: [{ address: { streetAddress: { name: 'Gammelgata', number: '9' }, postalCode: '0150', city: 'Oslo', country: 'NO', subdivision: 'NO-03' } }],
} };
const shippingResponse = (title, cost = 79) => ({
  priceSummary: { subtotal: { amount: '199' }, total: { amount: String(199 + cost) }, shipping: { amount: String(cost) }, tax: { amount: '0' } },
  shippingInfo: { carrierServiceOptions: [{ shippingOptions: [{ code: title, title, cost: { price: { amount: String(cost) } } }] }] },
});

test('late member data fills untouched checkout fields and preserves edited/cleared contact and address', async () => {
  const held = [];
  const b = await setup({ member: true, cart: true, onRequest: ({ route, url }) => {
    if (url.pathname.includes('/members/')) { held.push(route); return true; }
  } });
  try {
    await b.page.goto(origin + '/kasse');
    await b.page.getByRole('button', { name: 'Avslå valgfrie', exact: true }).click();
    await until(() => held.length);
    await b.page.locator('input[name=email]').fill('new@example.test');
    await b.page.locator('input[name=email]').fill('');
    await b.page.locator('input[name=firstName]').fill('Kundens navn');
    await b.page.locator('select[name=country]').selectOption('SE');
    await b.page.locator('input[name=addressLine]').fill('Ny gata 2');
    await b.page.locator('input[name=postalCode]').fill('11122');
    await b.page.locator('input[name=city]').fill('Stockholm');
    for (const route of held) await route.fulfill({ json: { member: profile } });
    await b.page.waitForFunction(() => document.querySelector('input[name=lastName]').value === 'Etternavn');
    assert.equal(await b.page.locator('input[name=email]').inputValue(), '');
    assert.equal(await b.page.locator('input[name=firstName]').inputValue(), 'Kundens navn');
    assert.equal(await b.page.locator('input[name=addressLine]').inputValue(), 'Ny gata 2');
    assert.equal(await b.page.locator('input[name=postalCode]').inputValue(), '11122');
    assert.equal(await b.page.locator('input[name=city]').inputValue(), 'Stockholm');
    assert.equal(await b.page.locator('select[name=country]').inputValue(), 'SE');
    assert.deepEqual(b.errors, []);
  } finally { await b.browser.close(); }
});

test('late member address never overwrites a manually edited cart shipping address', async () => {
  const held = [];
  const b = await setup({ member: true, cart: true, onRequest: ({ route, url }) => {
    if (url.pathname.includes('/members/')) { held.push(route); return true; }
  } });
  try {
    await b.page.goto(origin + '/handlekurv');
    await b.page.getByRole('button', { name: 'Avslå valgfrie', exact: true }).click();
    await until(() => held.length);
    await b.page.locator('select[name=countrySelect]').selectOption('SE');
    await b.page.locator('input[name=postalInput]').fill('11122');
    await b.page.locator('input[name=cityInput]').fill('Stockholm');
    for (const route of held) await route.fulfill({ json: { member: profile } });
    await settle(b.page);
    assert.equal(await b.page.locator('input[name=postalInput]').inputValue(), '11122');
    assert.equal(await b.page.locator('input[name=cityInput]').inputValue(), 'Stockholm');
    assert.equal(b.network.some(request => request.body?.shippingAddress?.postalCode === '0150'), false);
    assert.deepEqual(b.errors, []);
  } finally { await b.browser.close(); }
});

test('out-of-order shipping responses retain the newest postcode, city, methods and price', async () => {
  const held = [];
  const b = await setup({ cart: true, onRequest: ({ route, url, body }) => {
    if (url.pathname.endsWith('/estimate-totals')) { held.push({ route, address: body.shippingAddress }); return true; }
  } });
  try {
    await b.page.goto(origin + '/kasse');
    await b.page.getByRole('button', { name: 'Avslå valgfrie', exact: true }).click();
    await b.page.locator('input[name=postalCode]').fill('0150');
    await b.page.locator('input[name=city]').fill('Oslo');
    await until(() => held.some(request => request.address?.postalCode === '0150'));
    await b.page.locator('input[name=postalCode]').fill('5003');
    await b.page.locator('input[name=city]').fill('Bergen');
    await until(() => held.some(request => request.address?.postalCode === '5003' && request.address?.city === 'Bergen'));
    for (const request of held.filter(r => r.address?.postalCode === '5003')) await request.route.fulfill({ json: shippingResponse('Ny frakt Bergen', 89) });
    await b.page.getByText('Ny frakt Bergen', { exact: true }).waitFor();
    for (const request of held.filter(r => r.address?.postalCode !== '5003')) await request.route.fulfill({ json: shippingResponse('Gammel frakt Oslo', 999) });
    await settle(b.page);
    assert.equal(await b.page.getByText('Gammel frakt Oslo', { exact: true }).count(), 0);
    assert.equal(await b.page.locator('input[name=postalCode]').inputValue(), '5003');
    assert.equal(await b.page.locator('input[name=city]').inputValue(), 'Bergen');
    assert.equal(await b.page.getByText('Ny frakt Bergen', { exact: true }).count(), 1);
    const methods = b.page.getByText('Ny frakt Bergen', { exact: true }).locator('..').locator('..').locator('..');
    assert.match(await methods.innerText(), /89/);
    assert.doesNotMatch(await b.page.locator('body').innerText(), /999/);
    assert.deepEqual(b.errors, []);
  } finally { await b.browser.close(); }
});

test('late auth cart response cannot resurrect a cart item removed during loading', async () => {
  let held;
  const b = await setup({ cart: true, onRequest: ({ route, url, request }) => {
    if (!held && url.pathname.endsWith('/carts/current') && request.method() === 'GET') { held = route; return true; }
  } });
  try {
    await b.page.goto(origin + '/handlekurv');
    await b.page.getByRole('button', { name: 'Avslå valgfrie', exact: true }).click();
    await b.page.evaluate(() => dispatchEvent(new Event('wix-auth-change')));
    await until(() => held);
    await b.page.getByRole('button', { name: 'Fjern', exact: true }).click();
    await held.fulfill({ json: { cart: { id: 'old-server-cart', lineItems: [{ id: 'old-line', catalogReference: { catalogItemId: item.id }, quantity: 4 }] } } });
    await settle(b.page);
    assert.deepEqual(await savedCart(b.page), []);
    assert.deepEqual(b.errors, []);
  } finally { await b.browser.close(); }
});

test('editing an address rejects an old shipping result before the new debounce has fired', async () => {
  const held = [];
  const b = await setup({ cart: true, onRequest: ({ route, url, body }) => {
    if (url.pathname.endsWith('/estimate-totals')) { held.push({ route, address: body.shippingAddress }); return true; }
  } });
  try {
    await b.page.goto(origin + '/kasse');
    await b.page.getByRole('button', { name: 'Avslå valgfrie', exact: true }).click();
    await b.page.locator('input[name=postalCode]').fill('0150');
    await b.page.locator('input[name=city]').fill('Oslo');
    await until(() => held.some(request => request.address?.postalCode === '0150'));
    await b.page.locator('input[name=postalCode]').fill('5003');
    await b.page.locator('input[name=city]').fill('Bergen');
    for (const request of held.filter(request => request.address?.postalCode !== '5003')) {
      await request.route.fulfill({ json: shippingResponse('Utdatert før debounce', 999) });
    }
    await settle(b.page);
    assert.equal(await b.page.getByText('Utdatert før debounce', { exact: true }).count(), 0);
    await until(() => held.some(request => request.address?.postalCode === '5003'));
    for (const request of held.filter(request => request.address?.postalCode === '5003')) {
      await request.route.fulfill({ json: shippingResponse('Gjeldende frakt', 89) });
    }
    await b.page.getByText('Gjeldende frakt', { exact: true }).waitFor();
    assert.deepEqual(b.errors, []);
  } finally { await b.browser.close(); }
});

test('same-ID and same-quantity variant/text changes synchronize after an older queued write', async () => {
  let serverLines = [], held;
  const writes = [];
  const seed = { ...item, selectedSize: 'M', selectedOptions: { Størrelse: 'M' }, customTextFields: [{ title: 'Navn', value: 'Før' }] };
  const b = await setup({ cart: true, cartSeed: seed, productOverride: { productOptions: [{ name: 'Størrelse', choices: [{ value: 'M', description: 'M' }, { value: 'L', description: 'L' }] }] }, onRequest: async ({ route, url, request, body }) => {
    if (url.pathname.endsWith('/carts/current') && request.method() === 'GET') { await route.fulfill({ json: { cart: { id: 'server', lineItems: serverLines } } }); return true; }
    if (url.pathname.endsWith('/add-to-cart')) {
      writes.push(body.lineItems);
      serverLines = body.lineItems.map((line, index) => ({ ...line, id: 'line-' + index }));
      if (!held) { held = { route, lines: serverLines }; return true; }
      await route.fulfill({ json: { cart: { id: 'server', lineItems: serverLines } } }); return true;
    }
    if (url.pathname.includes('/remove-line-items')) { serverLines = []; await route.fulfill({ json: { cart: { id: 'server', lineItems: [] } } }); return true; }
  } });
  try {
    await b.page.goto(origin + '/products');
    await until(() => held);
    const updated = { ...seed, selectedSize: 'L', selectedOptions: { Størrelse: 'L' }, customTextFields: [{ title: 'Navn', value: 'Etter' }] };
    await replaceCart(b.page, [updated]);
    await held.route.fulfill({ json: { cart: { id: 'server', lineItems: held.lines } } });
    await until(() => writes.some(lines => lines.some(line => line.catalogReference?.options?.options?.Størrelse === 'L')), 'Latest variant did not synchronize');
    const latest = writes.at(-1)[0];
    assert.equal(latest.catalogReference.options.options.Størrelse, 'L');
    assert.equal(latest.catalogReference.options.customTextFields.Navn, 'Etter');
    const saved = (await savedCart(b.page))[0];
    assert.equal(saved.selectedSize, 'L');
    assert.equal(saved.customTextFields[0].value, 'Etter');
    const writeCount = writes.length;
    await b.page.waitForTimeout(1800);
    assert.equal(writes.length, writeCount, 'Completed API updates must not requeue cart writes');
    assert.deepEqual(b.errors, []);
  } finally { await b.browser.close(); }
});

test('a newer login event supersedes an in-flight auth cart lookup', async () => {
  const lookups = [];
  const line = quantity => ({ id: 'server-line', catalogReference: { appId: '215238eb-22a5-4c36-9e7b-e7c08025e04e', catalogItemId: item.id }, quantity });
  const b = await setup({ onRequest: ({ route, url, request }) => {
    if (url.pathname.endsWith('/carts/current') && request.method() === 'GET') { lookups.push(route); return true; }
  } });
  try {
    await b.page.goto(origin + '/products');
    await b.page.getByRole('button', { name: 'Avslå valgfrie', exact: true }).click();
    await b.page.evaluate(() => dispatchEvent(new Event('wix-auth-change')));
    await until(() => lookups.length === 1);
    await b.page.evaluate(() => dispatchEvent(new Event('wix-auth-change')));
    await lookups[0].fulfill({ json: { cart: { id: 'old', lineItems: [line(9)] } } });
    await until(() => lookups.length === 2);
    await lookups[1].fulfill({ json: { cart: { id: 'current', lineItems: [line(2)] } } });
    await b.page.waitForFunction(() => JSON.parse(localStorage.getItem('hkd-cart-items') || '[]')[0]?.quantity === 2);
    assert.equal((await savedCart(b.page))[0].quantity, 2);
    assert.deepEqual(b.errors, []);
  } finally { await b.browser.close(); }
});

test('persistent auth failures exhaust bounded retries without a recursive synchronization loop', async () => {
  let lookups = 0;
  const b = await setup({ onRequest: async ({ route, url, request }) => {
    if (url.pathname.endsWith('/carts/current') && request.method() === 'GET') {
      lookups++;
      await route.fulfill({ status: 401, json: { message: 'Unauthorized 401', details: { applicationError: { code: 'UNAUTHENTICATED' } } } });
      return true;
    }
  } });
  try {
    await b.page.goto(origin + '/products');
    await b.page.getByRole('button', { name: 'Avslå valgfrie', exact: true }).click();
    await b.page.evaluate(() => dispatchEvent(new Event('wix-auth-change')));
    await until(() => lookups >= 3);
    // Includes the initial debounced background synchronization and its bounded recovery.
    await b.page.waitForTimeout(2600);
    const settled = lookups;
    await b.page.waitForTimeout(700);
    assert.ok(settled <= 9, `Unbounded retries: ${settled}`);
    assert.equal(lookups, settled);
    assert.deepEqual(b.errors, []);
  } finally { await b.browser.close(); }
});

for (const valid of [true, false]) test('late same-product enrichment ' + (valid ? 'preserves valid choices/text/quantity' : 'replaces an invalid size but preserves text/quantity'), async () => {
  let query, detail, details = 0;
  const initial = { ...product, productOptions: [{ name: 'Størrelse', choices: [{ value: 'M', description: 'M' }, { value: 'L', description: 'L' }] }], customTextFields: [{ title: 'Navn', mandatory: true }], variants: [] };
  const b = await setup({ onRequest: async ({ route, url }) => {
    if (url.pathname.includes('products/query')) { query = route; return true; }
    if (url.pathname.includes('products/')) {
      details++;
      if (details === 1) await route.fulfill({ json: { product: initial } });
      else detail = route;
      return true;
    }
  } });
  try {
    // Reproduce the existing cached-catalog flow: usable data first, network enrichment later.
    await b.context.addInitScript(initial => {
      localStorage.setItem('hkd-privacy-v1', JSON.stringify({ version: 2, analytics: false, marketing: false, offline: true, savedAt: Date.now() }));
      localStorage.setItem('hkm-products-cache', JSON.stringify([{ ...initial, price: 199, sizes: ['M', 'L'], colorNames: [], image: '', description: '' }]));
    }, initial);
    await b.page.goto(origin + '/produkt/test-product');
    await b.page.getByPlaceholder('Navn', { exact: true }).fill('Behold meg');
    await b.page.getByRole('button', { name: 'L', exact: true }).click();
    await b.page.getByRole('button', { name: '+', exact: true }).click();
    await until(() => query);
    await query.fulfill({ json: { products: [initial], metadata: { total: 1 }, totalResults: 1 } });
    await until(() => detail);
    const sizes = valid ? ['M', 'L', 'XL'] : ['S', 'XL'];
    await detail.fulfill({ json: { product: { ...initial, description: 'Fullstendige produktdata', productOptions: [{ name: 'Størrelse', choices: sizes.map(value => ({ value, description: value })) }], customTextFields: [...initial.customTextFields, { title: 'Ny etikett' }] } } });
    await b.page.getByPlaceholder('Ny etikett', { exact: true }).waitFor();
    assert.equal(await b.page.getByPlaceholder('Navn', { exact: true }).inputValue(), 'Behold meg');
    await b.page.getByRole('button', { name: /Legg i handlekurv/i }).click();
    await until(async () => (await savedCart(b.page)).length); // storage assertion below also waits for React commit
    await b.page.waitForFunction(() => JSON.parse(localStorage.getItem('hkd-cart-items') || '[]').length === 1);
    const saved = (await savedCart(b.page))[0];
    assert.equal(saved.selectedSize, valid ? 'L' : 'S');
    assert.equal(saved.quantity, 2);
    assert.equal(saved.customTextFields.find(field => field.title === 'Navn').value, 'Behold meg');
    assert.deepEqual(b.errors, []);
  } finally { await b.browser.close(); }
});

test('late product response from a previous route cannot replace the currently open product', async () => {
  let old;
  const b = await setup({ onRequest: async ({ route, url }) => {
    if (url.pathname.includes('products/query')) { await route.fulfill({ json: { products: [], metadata: { total: 0 }, totalResults: 0 } }); return true; }
    if (url.pathname.includes('/products/test-product')) { old = route; return true; }
    if (url.pathname.includes('/products/new-product')) { await route.fulfill({ json: { product: { ...product, id: 'new-product', name: 'Nytt produkt', slug: 'new-product' } } }); return true; }
  } });
  try {
    await b.page.goto(origin + '/produkt/test-product');
    await b.page.getByRole('button', { name: 'Avslå valgfrie', exact: true }).click();
    await until(() => old);
    await nav(b.page, '/produkt/new-product');
    await b.page.getByRole('heading', { name: 'Nytt produkt', exact: true }).waitFor();
    await old.fulfill({ json: { product } });
    await settle(b.page);
    assert.equal(await b.page.getByRole('heading', { name: 'Nytt produkt', exact: true }).count(), 1);
    assert.equal(await b.page.getByRole('heading', { name: product.name, exact: true }).count(), 0);
    assert.deepEqual(b.errors, []);
  } finally { await b.browser.close(); }
});
