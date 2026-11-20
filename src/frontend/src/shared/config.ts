// Build-time feature flags. Edit here and rebuild/redeploy.
export const config = {
  // Staff sign-in (business code + staff code + PIN pad) on the login page.
  // false: only the owner email/password form is shown. true: owner form first, with a switch to staff PIN login.
  // This hides the screen only; the API still accepts PIN logins.
  staffLogin: false,
} as const;
