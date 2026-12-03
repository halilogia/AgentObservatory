import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { globalAccountPool } from '../core/account_pool.ts';

/**
 * Registers multi-account pool management tools (`manage_accounts`).
 */
export function registerAccountTools(server: McpServer): void {
  // Tool 11: manage_accounts (Multi-account pool & auto-failover for agy and claude)
  server.tool(
    'manage_accounts',
    'Manages the multi-account pool and quota auto-failover for agy (Windows Credential Manager) and claude (CLAUDE_CONFIG_DIR). Actions: list, save, switch, clear_cooldown, remove.',
    {
      action: z.enum(['list', 'save', 'switch', 'clear_cooldown', 'remove']).describe('Action to perform'),
      agent: z.enum(['agy', 'claude']).optional().describe('Target agent (agy or claude)'),
      name: z.string().optional().describe('Account identifier (e.g. "pro1", "pro2")'),
      label: z.string().optional().describe('Optional human-readable label')
    },
    async ({ action, agent, name, label }) => {
      try {
        if (action === 'list') {
          const list = globalAccountPool.listAccounts(agent);
          if (list.length === 0) {
            return { content: [{ type: 'text', text: 'Havuzda kayıtlı hesap bulunamadı. Mevcut oturumu kaydetmek için `action="save", agent="agy", name="pro1"` kullanın.' }] };
          }
          const lines = ['| Ajan | Hesap Adı | Etiket | Aktif | Durum | Kalan Cooldown |', '|---|---|---|---|---|---|'];
          for (const a of list) {
            const remMin = a.remainingCooldownMs > 0 ? `${Math.ceil(a.remainingCooldownMs / 60000)} dk` : '-';
            lines.push(`| ${a.agent} | \`${a.name}\` | ${a.label || '-'} | ${a.isActive ? '✅ Evet' : 'Hayır'} | ${a.isAvailable ? '🟢 Uygun' : '⏳ Cooldown'} | ${remMin} |`);
          }
          return { content: [{ type: 'text', text: lines.join('\n') }] };
        }
        if (!agent || !name) {
          throw new Error('Bu işlem için `agent` ("agy" | "claude") ve `name` parametreleri zorunludur.');
        }
        if (action === 'save') {
          const saved = globalAccountPool.saveAccount(agent, name, label);
          return { content: [{ type: 'text', text: `✅ \`${agent}\` hesabı \`${saved.name}\` başarıyla havuza kaydedildi ve aktif hesap olarak işaretlendi.` }] };
        }
        if (action === 'switch') {
          const switched = globalAccountPool.switchAccount(agent, name);
          return { content: [{ type: 'text', text: `🔄 \`${agent}\` aktif hesabı \`${switched.name}\` olarak değiştirildi.` }] };
        }
        if (action === 'clear_cooldown') {
          const ok = globalAccountPool.clearCooldown(agent, name);
          return { content: [{ type: 'text', text: ok ? `🟢 \`${name}\` hesabının kota bekleme süresi sıfırlandı.` : `Hesap bulunamadı: \`${name}\`` }] };
        }
        if (action === 'remove') {
          const ok = globalAccountPool.removeAccount(agent, name);
          return { content: [{ type: 'text', text: ok ? `🗑️ \`${name}\` hesabı havuzdan silindi.` : `Hesap bulunamadı: \`${name}\`` }] };
        }
        return { content: [{ type: 'text', text: 'Bilinmeyen işlem.' }] };
      } catch (err: any) {
        return { isError: true, content: [{ type: 'text', text: `Hesap yönetimi hatası: ${err.message}` }] };
      }
    }
  );
}
