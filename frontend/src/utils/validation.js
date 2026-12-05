export const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const mobilePattern = /^[+]?[0-9\s-]{10,15}$/;

export const isEmail = (value = '') => emailPattern.test(value.trim());
export const isMobile = (value = '') => !value || mobilePattern.test(value.trim());

/** Mirrors the API policy: 10+ characters, upper and lower case, and a number. */
export function passwordStrength(password = '') {
  const checks = {
    length: password.length >= 10,
    letter: /[A-Za-z]/.test(password),
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    number: /\d/.test(password),
    long: password.length >= 14,
    symbol: /[^A-Za-z0-9]/.test(password),
  };
  const score = [checks.length, checks.upper, checks.lower, checks.number, checks.symbol].filter(Boolean).length;
  return {
    checks,
    score,
    valid: checks.length && checks.letter && checks.upper && checks.number,
    label: score >= 4 ? 'strong' : score >= 3 ? 'good' : score >= 2 ? 'fair' : 'weak',
  };
}

export function validateLogin({ identifier, password }, messages) {
  const errors = {};
  if (!identifier?.trim()) errors.identifier = messages.required;
  if (!password) errors.password = messages.required;
  return errors;
}

export function validateRegistration(values, messages) {
  const errors = {};
  if (!values.fullName?.trim()) errors.fullName = messages.required;
  if (!values.email?.trim()) errors.email = messages.required;
  else if (!isEmail(values.email)) errors.email = messages.invalidEmail;
  if (values.mobile && !isMobile(values.mobile)) errors.mobile = messages.invalidMobile;
  if (!values.password) errors.password = messages.required;
  else if (!passwordStrength(values.password).valid) errors.password = messages.passwordWeak;
  if (!values.confirmPassword) errors.confirmPassword = messages.required;
  else if (values.confirmPassword !== values.password) errors.confirmPassword = messages.passwordMismatch;
  if (!values.acceptPrivacy || !values.acceptTerms || !values.acceptHealth) {
    errors.consent = messages.consentRequired;
  }
  return errors;
}

export const hasErrors = (errors) => Object.keys(errors || {}).length > 0;

/** Trim strings and drop empty optional entries before sending to the API. */
export function cleanPayload(values) {
  return Object.fromEntries(
    Object.entries(values)
      .map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value])
      .filter(([, value]) => value !== '' && value !== undefined && value !== null)
  );
}
