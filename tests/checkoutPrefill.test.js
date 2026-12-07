import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeCheckoutDefaults } from '../src/lib/checkoutPrefill.js';

test('late profile fills untouched contact fields without replacing customer edits', () => {
  const previous = { email: 'new@example.test', firstName: 'Ny', lastName: '' };
  assert.deepEqual(mergeCheckoutDefaults(previous, { email: 'old@example.test', firstName: 'Gammel', lastName: 'Profil' }, new Set(['email', 'firstName'])),
    { email: 'new@example.test', firstName: 'Ny', lastName: 'Profil' });
});
test('deliberately cleared fields remain empty when profile data arrives', () => {
  const previous = { email: '' };
  assert.equal(mergeCheckoutDefaults(previous, { email: 'old@example.test' }, new Set(['email'])), previous);
});
test('editing one address field protects the address as a group against late defaults', () => {
  const previous = { country: 'SE', postalCode: '11122', city: 'Stockholm', addressLine: '' };
  assert.equal(mergeCheckoutDefaults(previous, { country: 'NO', postalCode: '0150', city: 'Oslo', addressLine: 'Gammel gate 9' }, new Set(['country'])), previous);
});
test('unchanged defaults keep the current object and do not cause an effect feedback loop', () => {
  const previous = { email: 'same@example.test', city: 'Oslo' };
  assert.equal(mergeCheckoutDefaults(previous, { ...previous }, new Set()), previous);
});
