import { execFile } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';

export interface GoogleAccountQuota {
  agent: string;
  account: string;
  label?: string;
  is_primary?: boolean;
  account_status: string;
  model: string;
  requests_today: number;
  rpd_limit?: number;
  daily_percent: number;
  requests_5h: number;
  step_limit_5h: number;
  five_hour_percent: number;
  reset_seconds?: number;
  reset_clock: string;
  countdown_text: string;
  daily_countdown_text?: string;
  status: string;
}

export interface QuotaData {
  claude: {
    agent: string;
    model: string;
    account: string;
    tier: string;
    tokens_5h: number;
    token_limit_5h: number;
    usage_percent: number;
    calls_5h: number;
    reset_clock: string;
    countdown_text: string;
    status: string;
  };
  codex: {
    agent: string;
    model: string;
    reasoning: string;
    tokens_5h: number;
    token_limit_5h: number;
    usage_percent_5h: number;
    tokens_7d: number;
    status: string;
    countdown_text: string;
  };
  antigravity: GoogleAccountQuota;
  antigravity_accounts?: GoogleAccountQuota[];
  timestamp: number;
}

let cachedQuota: { data: QuotaData; timestamp: number } | null = null;
const CACHE_TTL_MS = 5000; // 5s cache

const PYTHON_SCRIPT = path.join(
  os.homedir(),
  'Desktop',
  'GitHub',
  'tools',
  'TriQuotaWidget',
  'quota_engine.py'
);

export async function getTriQuotaTelemetry(): Promise<QuotaData | null> {
  const now = Date.now();
  if (cachedQuota && (now - cachedQuota.timestamp < CACHE_TTL_MS)) {
    return cachedQuota.data;
  }

  if (!fs.existsSync(PYTHON_SCRIPT)) {
    return null;
  }

  return new Promise((resolve) => {
    // Run python with json output
    const py = 'python';
    const scriptDir = path.dirname(PYTHON_SCRIPT).replace(/\\/g, '/');
    const code = `import json, sys; sys.path.insert(0, '${scriptDir}'); import quota_engine; print(json.dumps(quota_engine.get_all_quotas()))`;

    execFile(py, ['-c', code], { timeout: 3000 }, (err, stdout) => {
      if (err || !stdout) {
        return resolve(cachedQuota ? cachedQuota.data : null);
      }
      try {
        const data = JSON.parse(stdout.trim());
        cachedQuota = { data, timestamp: Date.now() };
        resolve(data);
      } catch {
        resolve(cachedQuota ? cachedQuota.data : null);
      }
    });
  });
}

const GOOGLE_ACCOUNTS_FILE = path.join(os.homedir(), '.agent-observatory', 'google_accounts.json');

export interface StoredGoogleAccount {
  email: string;
  label?: string;
  is_primary?: boolean;
  rpd_limit?: number;
  step_limit_5h?: number;
}

export function getGoogleAccounts(): StoredGoogleAccount[] {
  if (!fs.existsSync(GOOGLE_ACCOUNTS_FILE)) {
    return [
      {
        email: 'sevdalar1998@gmail.com',
        label: 'Birincil Hesap (Varsayılan)',
        is_primary: true,
        rpd_limit: 2000,
        step_limit_5h: 1000
      }
    ];
  }
  try {
    const raw = fs.readFileSync(GOOGLE_ACCOUNTS_FILE, 'utf-8');
    const accs = JSON.parse(raw);
    return Array.isArray(accs) ? accs : [];
  } catch {
    return [];
  }
}

export function saveGoogleAccounts(accounts: StoredGoogleAccount[]): void {
  const dir = path.dirname(GOOGLE_ACCOUNTS_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(GOOGLE_ACCOUNTS_FILE, JSON.stringify(accounts, null, 2), 'utf-8');
  cachedQuota = null; // bust cache
}

export function addGoogleAccount(acc: StoredGoogleAccount): StoredGoogleAccount[] {
  const accounts = getGoogleAccounts().filter(a => a.email.toLowerCase() !== acc.email.toLowerCase());
  accounts.push({
    email: acc.email.trim(),
    label: acc.label ? acc.label.trim() : 'Google Hesabı',
    is_primary: !!acc.is_primary,
    rpd_limit: acc.rpd_limit || 2000,
    step_limit_5h: acc.step_limit_5h || 1000
  });
  saveGoogleAccounts(accounts);
  return accounts;
}

export function deleteGoogleAccount(email: string): StoredGoogleAccount[] {
  const accounts = getGoogleAccounts().filter(a => a.email.toLowerCase() !== email.toLowerCase());
  saveGoogleAccounts(accounts);
  return accounts;
}
