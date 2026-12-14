import { DEFAULT_COLLEGE_DOMAIN } from '../config/portalDefaults';

export const COLLEGE_EMAIL_ERROR = 'Please sign in with your college email.';

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidCollegeEmail(
  email: string | null | undefined,
  allowedDomain: string = DEFAULT_COLLEGE_DOMAIN
): boolean {
  if (!email) return false;
  const normalized = normalizeEmail(email);
  const parts = normalized.split('@');
  if (parts.length !== 2) return false;
  const [localPart, domainPart] = parts;
  if (!localPart || !/^[a-z0-9._%+-]+$/i.test(localPart)) return false;
  return domainPart === allowedDomain.trim().toLowerCase();
}

export function assertCollegeEmail(
  email: string | null | undefined,
  allowedDomain: string = DEFAULT_COLLEGE_DOMAIN
): string {
  if (!isValidCollegeEmail(email, allowedDomain)) {
    throw new Error(COLLEGE_EMAIL_ERROR);
  }
  return normalizeEmail(email!);
}

export function inferNameFromEmail(email: string): string {
  const local = normalizeEmail(email).split('@')[0] || 'Student';
  return local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}
