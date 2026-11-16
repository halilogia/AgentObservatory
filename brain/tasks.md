# 📋 Aktif Görev Takibi (TASKS)

---

## 🚀 Aktif Sprint (v1.0.0-alpha)




### Web arayüzü (2026-10-24)
  - [x] Nexus AI 3D Ofisinin ana web paneline SPA olarak %100 entegre gömülmesi (`#officeView`, CSP frame-ancestors/frame-src).
  - [x] TUI [O] tuşu TrueColor 2D ofis açılışındaki çökme hatasının çözülmesi (ASCII başlık, `/D` flag, ESM yol koruması, error listener).

### Terminal, ingest ve LM Studio (2026-11-03)
  - [x] **Terminalde aç:** `POST /api/session/terminal` + görev detayında düğme. Aynı oturuma yeni TUI istemcisi (`opencode -s`, `claude --resume`, `codex resume`); süreç attach değil. Test: `test/web_terminal.test.ts`.
  - [x] **Event loop kilidi:** sunucu açılışta 24 saatlik derin backfill yapıp 350 sn CPU yakıyordu; artık canlı kuyruk (`OBSERVATORY_INGEST_MINUTES=30`), tick başına 20 dosya, asenkron ilk tarama, 1 MB tur sayımı. `/health` en kötü 66 ms.
  - [x] **LM Studio adaptörü:** yerel OpenAI uyumlu motor (web kartı, `/api/config`, MCP enum, `AgentType`, TUI derisi). `test/lmstudio.test.ts` 5/5 ve artık `npm test` zincirinde.
  - [x] **ui araç ad alanı notu:** `docs/intelligent-ui.md` → "statik poster → `image_gen`, veriye bağlı tablo/grafik/diyagram/form → `ui` + DSL"; `ui*` araç kümesi `test/mcp_server.test.ts` ile sabitlendi.

### CLI / REPL (2026-11-03)
  - [x] **İnteraktif REPL:** `observatory chat` TTY'de opencode tarzı sohbet döngüsü açar (`src/ui/chat_repl.ts`); `startTask` + `globalStore` `task:<id>` kanalı + `TranscriptRenderer`, `sessionId` devamı, `/agent /model /cwd /lease /new /sessions /inspect`, Ctrl+C ile `cancelTask`. Test: `test/chat_repl.test.ts` (5/5), `npm test` zincirinde.
  - [x] Binary adı korundu: tek `observatory` girişi (`run`, `chat`, `watch`, `web`, `serve`, `mcp`, `ingest`, `doctor`, `accounts`, `lease-gate`).

### Tarayıcı içi terminal (2026-11-03)
  - [x] **Tam ekran TUI:** `src/ui/cli_tui.ts` (alternatif ekran, kayan akış, giriş kutusu, palet, model/ajan/çaba seçici, `tokenizeKeys` ile paketli tuş girdisi). `chat` TTY'de TUI, `--repl`/boru hattında satır modu. Test 8/8 + gerçek PTY açılış testi.


  - [x] **REPL v2:** `/model` (canlı OpenCode listesi), `/agent` (numaralı), `/effort`, `ajan/model dizin >` istemi, tab tamamlama, `~/.agent-observatory/cli_history`. Açılış uyarı çöpü `--disable-warning=ExperimentalWarning` ile kaldırıldı. Test 6/6.


  - [x] **C yolu:** `src/commands/web_terminal.ts` (node-pty/ConPTY + ws) + `web/terminal.js` (xterm) + `POST /api/terminal/open|kill` + `/api/terminal/ws`. Varsayılan loopback-only, `OBS_TERMINAL=0|remote` ile kapatılır/açılır. Test: `test/web_terminal_pty.test.ts` 7/7, `npm test` zincirinde.
  - [ ] PTY oturumlarını `observatory web` yeniden başlatınca geri getirme (şu an süreç sunucuyla birlikte ölür).
  - [ ] Telefondan (eşleştirilmiş cihaz) terminal: `OBS_TERMINAL=remote` ile açık, mobil klavye testi yapılmadı.

### Orkestra: Claude orkestratör + küçük model sürüsü + Claude↔Codex GAN döngüsü (2026-10-24)
  - [ ] Pilot: küçük gerçek bir işte (kota harcayarak) denemek; onay bekliyor.
  - [ ] Observatory: tek çağrıda çok-model sürüsü (`run_swarm`) ve döngü kaydı; pilot sonucuna göre.

### Yetenekler, telefon, yerel yol kapısı (2026-10-24)
  - [ ] Projeler: sohbeti sonradan projeye taşıma; proje adıyla universal-memory bağlamı (opt-in, onay kararı bekliyor).
  - [x] DİKKAT (çözüldü 2026-11-03): `src/commands/web.ts` başka bir ajan tarafından değiştirilmişti (varsayılan kök kaldırıldı, Public/Private düzleştirme kalktı, liste 50); `test/web.test.ts` bu yüzden kırmızıydı. Test güncel kodla yeşil (`npm test` zinciri baştan sona geçiyor); kök seçimi artık `~/.agent-observatory/web.json` klasör listesinden geliyor.
  - [ ] Gerçek Tailscale + telefonla uçtan uca deneme (kullanıcı: Tailscale girişi, `tailscale serve --bg 8788`, HTTPS izni).
  - [ ] Eşleştirme için QR kod (bağımlılıksız üretici; şimdilik kod + adres metni).
  - [ ] Yerel yol kapısını mevcut 25 deponun `.git/hooks` klasörüne dağıtmak: toplu kanca değişikliği otomatik izne takıldı, kullanıcı çalıştıracak (`python ~/.git-template/rollout_path_gate.py --apply`).
  - [x] AgentObservatory test verilerindeki yerel yollar `Kullanici` ile değiştirildi (eski commit geçmişinde duruyor; geçmişi yeniden yazmak kullanıcı kararı).

---

## ⏳ Backlog

- [ ] Claude Code ve Antigravity için yerel HTTP/IPC Hook sunucusu (Tier 2).
- [x] Tier 3 Session File Fallback entegrasyonu (`src/ingest/`, Claude/Codex/OpenCode).
- [x] Web sohbet arayüzü (`observatory web`): aydınlık/koyu tema, TR/EN, geçmiş, markdown.
- [ ] Hermes Agent ve Ollama adaptörleri.

---

## ✅ Tamamlananlar

- [x] Mimari karar analizi ve Event-First yaklaşımının kararlaştırılması.
- [x] Eski prototiplerin güvenli şekilde arşivlenmesi.
