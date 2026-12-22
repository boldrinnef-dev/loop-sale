// Staff sign-in for /admin. One passcode per role, set as environment
// variables, and a signed cookie. No user accounts, no extra service.
//
//   ADMIN_PASSCODE   full access, including price changes on listed units
//   SALES_PASSCODE   add units, edit them, change status
//   OPS_PASSCODE     same as sales
//   ADMIN_SESSION_SECRET  any long random string, signs the cookie

import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

export type Role = 'admin' | 'sales' | 'ops';

export const ROLE_LABEL: Record<Role, string> = {
  admin: 'Admin',
  sales: 'Sales',
  ops: 'Operations'
};

const COOKIE = 'nl_admin';
const MAX_AGE = 60 * 60 * 24 * 14; // two weeks, then sign in again

function secret(): string | null {
  const s = process.env.ADMIN_SESSION_SECRET;
  return s && s.length >= 16 ? s : null;
}

/** True only when the secret and at least the admin passcode are set. */
export function adminConfigured(): boolean {
  return setupProblems().length === 0;
}

/** Plain-language list of what is missing, shown on the login page. Never shows values. */
export function setupProblems(): string[] {
  const problems: string[] = [];
  const s = process.env.ADMIN_SESSION_SECRET ?? '';
  if (!s) problems.push('ADMIN_SESSION_SECRET is not set for this environment.');
  else if (s.length < 16)
    problems.push(`ADMIN_SESSION_SECRET is only ${s.length} characters. It needs at least 16.`);
  const a = process.env.ADMIN_PASSCODE ?? '';
  if (!a) problems.push('ADMIN_PASSCODE is not set for this environment.');
  else if (a.length < 6)
    problems.push(`ADMIN_PASSCODE is only ${a.length} characters. It needs at least 6.`);
  for (const key of ['SALES_PASSCODE', 'OPS_PASSCODE'] as const) {
    const v = process.env[key] ?? '';
    if (v && v.length < 6) problems.push(`${key} is only ${v.length} characters, so it will not work. It needs at least 6.`);
  }
  return problems;
}

function sign(value: string): string {
  return createHmac('sha256', secret()!).update(value).digest('hex');
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Which role a passcode belongs to, or null. */
export function roleForPasscode(passcode: string): Role | null {
  const entries: [Role, string | undefined][] = [
    ['admin', process.env.ADMIN_PASSCODE],
    ['sales', process.env.SALES_PASSCODE],
    ['ops', process.env.OPS_PASSCODE]
  ];
  for (const [role, code] of entries) {
    if (code && code.length >= 6 && same(passcode, code)) return role;
  }
  return null;
}

export async function startSession(role: Role, name: string) {
  const payload = `${role}|${encodeURIComponent(name)}|${Date.now() + MAX_AGE * 1000}`;
  const store = await cookies();
  store.set(COOKIE, `${payload}|${sign(payload)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: MAX_AGE
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

export type Session = { role: Role; name: string };

export async function getSession(): Promise<Session | null> {
  if (!secret()) return null;
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;
  const parts = raw.split('|');
  if (parts.length !== 4) return null;
  const [role, name, expires, mac] = parts;
  if (!same(mac, sign(`${role}|${name}|${expires}`))) return null;
  if (Number(expires) < Date.now()) return null;
  if (role !== 'admin' && role !== 'sales' && role !== 'ops') return null;
  return { role, name: decodeURIComponent(name) };
}

/** For pages and actions: signed in, or sent to the login page. */
export async function requireSession(): Promise<Session> {
  const session = await getSession();
  if (!session) redirect('/admin/login');
  return session;
}
