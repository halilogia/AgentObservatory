# 🔭 Agent Observatory

[![License: GPL-3.0](https://img.shields.io/badge/License-GPLv3-blue.svg)](LICENSE)
[![Runtime](https://img.shields.io/badge/Node.js-v24%2B-green.svg)](https://nodejs.org/)
[![Architecture](https://img.shields.io/badge/Architecture-Event--First%20Hybrid-orange.svg)](ARCHITECTURE.md)
[![Status](https://img.shields.io/badge/Status-Active%20Sprint-brightgreen.svg)](TASKS.md)

> **Agent Observatory**, yerel yapay zekâ CLI ajanlarını (Claude Code, OpenAI Codex, Antigravity CLI, Hermes vb.) tek bir çatı altından yöneten, gerçek zamanlı olay akışlarını (native event streams) ve kancaları (hooks) normalize edip izleyen olay-öncelikli hibrit gözlem ve çalışma zamanı (Observatory & Runtime) platformudur.

---

## ⚡ Hızlı Başlangıç

### 1. Kurulum
```bash
git clone https://github.com/halilogia/AgentObservatory.git
cd AgentObservatory
npm install
```

### 2. Terminal UI (Canlı Telemetri İzleyici)
```bash
node bin/observatory.js watch
```

### 3. Ajan Çalıştırma (CLI / MCP)
```bash
node bin/observatory.js run claude "Dosya yapısını özetle"
node bin/observatory.js run codex "Unit testleri çalıştır"
```

### 4. İnteraktif CLI (tam ekran TUI)
```bash
node bin/observatory.js chat                                 # prompt döngüsü, /help ile komutlar
node bin/observatory.js chat --agent codex --lease worktree   # ajan + repo izolasyonu seçerek başla
```
Her satır ajanın kendi oturumunda devam eder (`sessionId` korunur). Slash komutları: `/agent`, `/model`, `/effort`, `/cwd`,
`/lease`, `/new`, `/sessions`, `/inspect`, `/help`, `/quit`. `chat <taskId|latest>` salt okunur döküm verir.
`/model` numaralı model listesi basar (OpenCode listesi `opencode models` çıktısından canlı okunur), `/effort` motorun desteklediği
çaba seviyelerini seçer, `/agent` ajanı değiştirir. Tab ile komutlar tamamlanır, geçmiş `~/.agent-observatory/cli_history` içinde tutulur.

Tam ekran arayüz: üstte motor/model/çaba, ortada kayan akış (kullanıcı promptu, asistan metni, araç çağrıları, sonuçlar),
altta giriş kutusu ve durum çubuğu. Tuşlar: `Enter` gönder · `Ctrl+J` yeni satır · `Ctrl+K` model · `Ctrl+A` ajan ·
`Ctrl+E` çaba · `Ctrl+U`/`Ctrl+W` satır temizle · `Esc` çalışan görevi iptal · `Ctrl+C` çıkış · `↑↓` geçmiş · `/` komut paleti.
Satır modu (kopyala-yapıştır/boru) için `chat --repl`, salt-okunur döküm için `chat <taskId|latest>`.


### 5. Tarayıcı içi terminal (xterm + PTY)
```bash
node bin/observatory.js web            # ofis HUD > "Tarayıcıda terminal"
OBS_TERMINAL=0 node bin/observatory.js web      # terminali kapat
OBS_TERMINAL=remote node bin/observatory.js web # eşleştirilmiş cihazlara da aç
```
Aynı oturuma gerçek TTY bağlanır (`node-pty`/ConPTY): resize, renkler ve Ctrl+C çalışır. Varsayılan yalnızca `127.0.0.1`; jeton ve
Origin denetimi zorunlu. "Terminalde aç" düğmesi Windows Terminal sekmesini açmaya devam eder.



---

## 🚀 Desteklenen Motorlar

| Motor | Tür | Yazma | Nasıl bağlanır |
| :--- | :--- | :---: | :--- |
| **Claude Code** | CLI (native `stream-json`) | ✅ | `run claude`, web sohbeti, hesap havuzu (çoklu hesap + kota devri) |
| **OpenAI Codex** | CLI (`exec --json`) | ✅ | `run codex`, web sohbeti |
| **Antigravity (agy)** | CLI (`stream-json`) | ⚠️ headless'ta kapalı | `run agy`, web sohbeti |
| **OpenCode** | CLI (`run --format json`) | ✅ (kabuk kapalı) | `run opencode`, model listesi `opencode models` ile canlı |
| **Command Code** | CLI | ⚠️ plan modu | `run commandcode` |
| **Cline** | CLI (`--json`) | ✅ | `run cline`, oturum devamı `--id` |
| **Freebuff** | CLI | ❌ | Yalnızca etkileşimli; headless istem reddedilir (açık hata) |
| **LM Studio** | Yerel HTTP (OpenAI uyumlu) | ❌ salt okunur | `OBS_LMSTUDIO_URL` (varsayılan `http://127.0.0.1:1234/v1`), modeller `/v1/models`'ten okunur |

**Kapsam notu:** Agent Observatory *CLI ajanlarını ve yerel model sunucularını* yönetir. Masaüstü uygulamaları (UIA/headless), tarayıcı otomasyonu (CDP) ve canvas/piksel doğrulaması bu deponun değil, çalıştığınız harness'in araçlarıdır (ör. `agent-desktop`, `chrome-devtools`); README'de motor olarak sayılmazlar. Yeni motor ekleme adımları: [`docs/wiki/04-motorlar-ve-adaptorler.md`](docs/wiki/04-motorlar-ve-adaptorler.md).

---


## 🖼️ Görsel Yanıtlar (Intelligent UI)

Bağlı her CLI ajanı, MCP üzerinden kart, tablo, grafik, form ve SVG diyagram yayınlayabilir. Kullanıcı formu doldurup gönderince ajan **aynı oturum ve izinlerle** devam edebilir.

```bash
node --experimental-strip-types src/cli.ts web    # http://127.0.0.1:8788
```

| Araç | Amaç |
| --- | --- |
| `ui_publish` | Yeni görsel yanıt |
| `ui_update` | Tam belgeyi güncelle (revizyon çakışma denetimi) |
| `ui_patch` | Yalnızca değişen blokları ekle/değiştir/sil |
| `ui_read` | Belgeyi ve form yanıtlarını oku |
| `ui_delete` | Yanıtı listelerden ve okumalardan kaldır |

Sözleşme ve örnekler: [`docs/intelligent-ui.md`](docs/intelligent-ui.md) · Wiki: [`docs/wiki/15-gorsel-yanitlar.md`](docs/wiki/15-gorsel-yanitlar.md)

---

## 🏛️ Mimari Özet (3 Kademeli Gözlem)

| Öncelik | Katman | Mekanizma | Kapsam |
| :---: | :--- | :--- | :--- |
| **Tier 1** | **Native Event Stream** | Doğrudan CLI `stdio` (`stream-json` / JSON-RPC) | Observatory tarafından başlatılan tüm görevler |
| **Tier 2** | **Hooks & Telemetry** | HTTP/IPC Kancaları (`PostToolUse`, `SessionStart`) | Harici terminallerde bağımsız başlatılan ajanlar |
| **Tier 3** | **File Watcher Fallback** | Yerel oturum disk tarayıcısı (`.jsonl`) | Kanca ve stream sunamayan arka plan oturumları |

---

### 🌐 Tetrad Autonomous Orchestration Workflow
Agent Observatory coordinates the multi-agent hierarchy across four specialized teams:

![Tetrad Multi-Agent Orchestration Workflow](docs/tetrad_orchestration_workflow.svg)

---

## 📚 Dokümantasyon İndeksi

| Doküman | Sorumluluk |
| :--- | :--- |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Katmanlar, Olay Modeli, Sorumluluk Ayrımı ve Mermaid diyagramı |
| [ROADMAP.md](ROADMAP.md) | Sürüm hedefleri, MVP ve gelecek vizyon |
| [CHANGELOG.md](CHANGELOG.md) | Sürüm geçmişi (SemVer & Keep a Changelog) |
| [](brain/knowledge.md) | Kalıcı mühendislik hafızası, tuzaklar ve ADR kararları |
| [](brain/tasks.md) | Aktif sprint görevleri ve backlog |
| [SKILL.md](.agent/skills/observatory-workflow/SKILL.md) | Proje iş akışı, güvenlik sınırları ve Definition of Done |
| [LICENSE](LICENSE) | GNU General Public License v3.0 (GPL-3.0) |

- [DESIGN.md](DESIGN.md) — Görsel tasarım sistemi ve bileşen spesifikasyonu
