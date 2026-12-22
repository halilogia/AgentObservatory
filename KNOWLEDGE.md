# 🧠 Kalıcı Mühendislik Hafızası (KNOWLEDGE)

> Uzun biçimli, tarihli kayıtlar `brain/knowledge.md` içinde tutulur. Bu dosya
> tekrar eden tuzakları ve değişmez kararları tek ekranda toplar.

---

## Mimari Kararlar (ADR)

### ADR-001 — Dosya izlemeden Event-First akışa geçiş
`.jsonl` taraması gecikme, çift yönlü süreç kontrolü ve token doğruluğu
sorunları üretiyordu. Ana omurga CLI'ların kendi akışlarıdır (`stream-json`,
`exec --json`, stdio). Dosya izleme yalnızca Tier 3 yedeğidir.

### ADR-002 — Windows'ta `stdin` kapatılmalı
`claude.exe` / `codex.exe` non-interactive çalışırken `stdin` açık kalırsa ek
girdi bekleyip kilitleniyor. Süreç başlatırken `stdin: 'ignore'`
(`subprocess.DEVNULL`) zorunludur.

### ADR-003 — Masaüstü izolasyonu
Arka plan süreçlerinin açtığı pencereler `WinSta0\Default` üzerinde
`CREATE_NEW_CONSOLE` ile fiziksel masaüstüne taşınır; aksi halde kullanıcı
hiçbir pencere görmez.

### ADR-004 — Tier tekilliği
Bir oturum için Tier 1 (native stream) varsa, aynı oturumda Tier 3 mükerrer
olay üretmez. Normalizasyon `TaskEvent` şemasına göre tek noktada yapılır.

### ADR-005 — UI sözleşmesi DSL'dir
Görsel yanıtlar model tarafından HTML/JS olarak değil, satır tabanlı DSL ile
yazılır; sunucu Zod ile doğrular ve tam belge olarak saklar. Renderer
`textContent` ve sabit DOM kullanır. Dört araç sabittir: `ui`, `ui_patch`,
`ui_read`, `ui_delete`.

---

## Tekrarlayan tuzaklar

- **Ingest açılış maliyeti:** 24 saatlik backfill 350 sn CPU yakıyordu.
  Canlı kuyruk (`OBSERVATORY_INGEST_MINUTES=30`), tick başına 20 dosya ve
  asenkron ilk tarama kullanılır.
- **Tema varsayılanı:** Ürün açık temayla açılır (`data-theme="light"`).
  Kayıtlı seçim ilk boyamadan önce `theme.js` ile uygulanır; FOUC yasak.
- **Renk tokenları:** Tek kaynak `web/public/app.css` `:root` değişkenleridir.
  Bileşende hex yazmak tema paritesini bozar (`DESIGN.md` §3).
- **Sayı gösterimi:** Bilinmeyen değer `0` değil `—`; değişen sayılar
  `tabular-nums`.
- **MCP güven alanı:** Yerel istemciler aynı güven alanını paylaşır; belge
  kimliğini bilen istemci güncelleyebilir. Farklı güven düzeyleri için ayrı
  veritabanı izolasyonu gerekir.
- **Form devamı:** Form yanıtı komut/izin yetkisi değildir; devam isteği
  sunucuda da `continue: true` ile doğrulanır, `dangerouslySkipPermissions`
  daima `false`.
- **Windows 8.3 kısa yolları (`os.tmpdir()`):** Worktree doğrulaması (`worktree_git.ts`) ve kira yollarında `canonicalRepoPath` (`realpathSync.native`) kullanılmadan kısa/uzun yol karşılaştırması başarısız olur.
- **Token kullanım şeması (`usage.updated`):** `EventStore` ve `SqliteEvents` yalnızca `camelCase` (`inputTokens`, `cachedTokens`, `outputTokens`, `reasoningTokens`) okur; `snake_case` alanlar sessizce düşer.
- **Loopback ve uzak erişim sınırı:** `remote` tespiti ve `tailscale-user-login` güveni yalnızca `Host` başlığına değil, `req.socket.remoteAddress` loopback kontrolüne dayanmalıdır.

---

## Doğrulama komutları

```bash
npm run typecheck          # tsc --noEmit
npm test                   # çekirdek testleri, in-memory SQLite
npm run test:web           # web testleri
node --experimental-strip-types src/cli.ts doctor
node --experimental-strip-types web/test/verify_intelligent_ui_browser.mjs
```
