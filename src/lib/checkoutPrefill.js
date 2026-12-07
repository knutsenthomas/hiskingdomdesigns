export const checkoutAddressFields = ['addressLine', 'postalCode', 'city', 'country', 'subdivision'];

export function mergeCheckoutDefaults(previous, defaults, editedFields) {
  const addressEdited = checkoutAddressFields.some(field => editedFields.has(field));
  let next = previous;
  for (const [field, value] of Object.entries(defaults)) {
    if (!value || editedFields.has(field) || (addressEdited && checkoutAddressFields.includes(field))) continue;
    if (value !== previous[field]) {
      if (next === previous) next = { ...previous };
      next[field] = value;
    }
  }
  return next;
}
