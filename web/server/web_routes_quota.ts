// observatory web_routes_quota: Tri-Agent kotaları ve Çoklu Gmail hesapları REST API yönlendiricileri.
import {
  getTriQuotaTelemetry,
  getGoogleAccounts,
  addGoogleAccount,
  deleteGoogleAccount
} from '../../src/core/quota_telemetry.ts';

export const QUOTA_POST_PATHS = [
  '/api/accounts/google/add',
  '/api/accounts/google/delete'
];

export async function handleQuotaGet(
  url: URL,
  json: (status: number, body: unknown) => void
): Promise<boolean> {
  if (url.pathname === '/api/quota') {
    const data = await getTriQuotaTelemetry();
    json(200, { success: true, data });
    return true;
  }

  if (url.pathname === '/api/accounts/google') {
    json(200, { success: true, accounts: getGoogleAccounts() });
    return true;
  }

  return false;
}

export function handleQuotaPost(
  url: URL,
  b: any,
  json: (status: number, body: unknown) => void,
  fail: (status: number, code: string, error: string, params?: Record<string, unknown>) => boolean
): boolean {
  if (url.pathname === '/api/accounts/google/add') {
    if (!b || !b.email) return fail(400, 'missing_email', 'Email gerekli');
    const accounts = addGoogleAccount(b);
    json(200, { success: true, accounts });
    return true;
  }

  if (url.pathname === '/api/accounts/google/delete') {
    if (!b || !b.email) return fail(400, 'missing_email', 'Email gerekli');
    const accounts = deleteGoogleAccount(b.email);
    json(200, { success: true, accounts });
    return true;
  }

  return false;
}
