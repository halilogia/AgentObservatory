// Bilinen anahtar ve şifre biçimlerini kayda geçmeden `***` yapar. Her gizli bilgiyi yakalayamaz:
// biçimi tanınmayan bir parola düz metin içinde geçiyorsa olduğu gibi kalır.

const MASK = '***';

const RULES: Array<[RegExp, string]> = [
  [/-----BEGIN ([A-Z ]*PRIVATE KEY)-----[\s\S]*?(?:-----END \1-----|$)/g, `-----BEGIN $1----- ${MASK}`],
  // Sağlayıcı anahtarları: OpenAI/Anthropic, GitHub, GitLab, AWS, Google, Slack, npm, Hugging Face
  [/\bsk-(?=[A-Za-z0-9_-]*\d)[A-Za-z0-9_-]{20,}/g, `sk-${MASK}`],
  [/\b(gh[pousr]_|github_pat_|glpat-|npm_|hf_|GOCSPX-|ya29\.)[A-Za-z0-9_.-]{20,}/g, `$1${MASK}`],
  [/\b(AKIA|ASIA)[0-9A-Z]{16}\b/g, `$1${MASK}`],
  [/\bAIza[0-9A-Za-z_-]{30,}/g, `AIza${MASK}`],
  [/\b(xox[abeprs]-)[A-Za-z0-9-]{10,}/g, `$1${MASK}`],
  [/\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, `eyJ${MASK}`],
  [/\b(Bearer\s+)[A-Za-z0-9_.~+/-]{20,}=*/gi, `$1${MASK}`],
  // https://kullanici:parola@sunucu
  [/(\b[a-z][a-z0-9+.-]{1,20}:\/\/[^\s:/@"']{1,100}:)[^\s@/"']{3,200}@/gi, `$1${MASK}@`],
  // .env satırı: DB_PASSWORD=...
  [/(?<![A-Za-z0-9_])([A-Z0-9_]{0,60}(?:API_?KEY|SECRET(?:_KEY)?|ACCESS_KEY|PRIVATE_KEY|TOKEN|PASSWORD|PASSWD)=)(\\?["']?)[^\s"'\\;&|<>()$`{}]{8,}/g, `$1$2${MASK}`],
  // JSON / kod: "password": "..."; değişkene atama (tırnaksız) gizli bilgi sayılmaz
  [/((?:password|passwd|parola|şifre|api[_-]?key|client[_-]?secret|secret[_-]?key|access[_-]?token|refresh[_-]?token|auth[_-]?token)\\?["']?\s*[:=]\s*\\?["'])[^\s"'\\]{8,}(?=\\?["'])/gi, `$1${MASK}`]
];

export function redactText(text: string): string {
  if (text.length < 12) return text;
  for (const [re, to] of RULES) text = text.replace(re, to);
  return text;
}

/** Olay verisindeki bütün metinleri dolaşır; değişmeyen nesneyi aynen döner (kopyalama maliyeti olmasın). */
export function redactSecrets<T>(value: T, depth = 0): T {
  if (typeof value === 'string') return redactText(value) as T;
  if (value === null || typeof value !== 'object' || depth > 20) return value;
  let out: any = value;
  for (const [k, v] of Object.entries(value)) {
    const clean = redactSecrets(v, depth + 1);
    if (clean === v) continue;
    if (out === value) out = Array.isArray(value) ? [...value] : { ...value };
    out[k] = clean;
  }
  return out;
}
