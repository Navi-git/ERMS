export const STRICT_EMAIL_RE =
  /^[A-Za-z0-9](?:[A-Za-z0-9_+-]*[A-Za-z0-9])?@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/;

export function validateEmail(value) {
  if (!value) return 'Email address is required.';
  if (/\s/.test(value)) return 'Email address must not contain spaces.';
  if (/'/.test(value)) return 'Email address must not contain apostrophes.';
  const localPart = value.includes('@') ? value.split('@')[0] : value;
  if (localPart.includes('.')) {
    return 'Email username (before @) must not contain periods.';
  }
  if (!STRICT_EMAIL_RE.test(value)) {
    return "Enter a valid email (letters, numbers, '_', '+', '-' only before @; no spaces, periods, or apostrophes).";
  }
  return '';
}
