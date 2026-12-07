// A verified Wix member response is required; local roles and URL flags are not identity.
export function isAnalyticsAdmin(member) {
  if (!member) return false;
  if (member._id === '18cf516e-0caa-430c-9bb5-6150854fcd6f') return true;
  // Login email is the authenticated account identity, unlike editable contact emails.
  const email = typeof member.loginEmail === 'string' ? member.loginEmail.trim().toLowerCase() : '';
  return ['knutsenthomas@gmail.com', 'thomas@tk-design.no', 'thomas@hiskingdomministry.no',
    'thomas@hiskingdomministry', 'hildekarin@gmail.com', 'hildekarin@hiskingdomministry.no'].includes(email);
}
