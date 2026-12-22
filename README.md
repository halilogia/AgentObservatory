<div align="center">

# 🔭 Agent Observatory

**Event-first hybrid AI agent management, telemetry, and runtime orchestration platform.**  
Unify local AI coding CLI agents (`Claude Code`, `OpenAI Codex`, `Antigravity`, `OpenCode`, `Command Code`, `Cline`, `LM Studio`) under a single live TUI, Web HUD + xterm PTY, and MCP server.

[![Version](https://img.shields.io/badge/Version-1.0.0--rc.1-0ea5e9.svg)](package.json)
[![License: GPL-3.0](https://img.shields.io/badge/License-GPLv3%2B-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-v24%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![MCP](https://img.shields.io/badge/MCP-SDK%20%2B%20Intelligent%20UI-8b5cf6.svg)](docs/intelligent-ui.md)

<br>

<img src="screenshots/preview.png" alt="Agent Observatory Dashboard" width="820" />

</div>

---

> 🇹🇷 **Türkçe, tek dosyalık rehber:** [NASIL_CALISIR.md](NASIL_CALISIR.md)

## ✨ Overview & Features

- **Event-First Observation:**
  - **Tier 1 — Native Event Stream:** Direct CLI `stdio` (`stream-json` / JSON-RPC) for tasks launched by Observatory.
  - **Tier 3 — File Watcher Fallback:** Local disk `.jsonl` session scanner for sessions started outside Observatory (Tier 2 hooks are not implemented).
- **Full-Screen Interactive TUI (`chat`) & Telemetry Watcher (`watch`):**
  - Persistent `sessionId` per thread, command palette (`/agent`, `/model`, `/effort`, `/cwd`, `/lease`, `/new`, `/sessions`, `/inspect`, `/help`, `/quit`), and keyboard shortcuts (`Ctrl+K` model, `Ctrl+A` agent, `Ctrl+E` effort, `Esc` cancel).
  - Supports `--repl` line mode and read-only transcript inspection (`chat <taskId|latest>`).
- **Web Office HUD & In-Browser PTY (`web`):**
  - Real TTY attached to the same session via `node-pty` / ConPTY and `@xterm/xterm` (`127.0.0.1` by default with token & Origin checks; toggleable via `OBS_TERMINAL=0|remote`).
- **Intelligent UI over MCP:**
  - Connected agents can publish interactive cards, tables, charts, forms, and SVG diagrams (`ui`, `ui_patch`, `ui_read`, `ui_delete`) and resume with full session permissions upon form submission.
- **Multi-Agent Orchestration & Worktree Isolation:**
  - DAG task scheduling, repo lease gates, and Git worktree reconciliation (`--lease worktree`).

### Supported Engines

| Engine | Type | Write Access | Connection |
| :--- | :--- | :---: | :--- |
| **Claude Code** | CLI (native `stream-json`) | ✅ | `run claude`, web chat, multi-account quota pool |
| **OpenAI Codex** | CLI (`exec --json`) | ✅ | `run codex`, web chat |
| **Antigravity (`agy`)** | CLI (`stream-json`) | ✅ files (shell needs explicit opt-in) | `run agy`, web chat |
| **OpenCode** | CLI (`run --format json`) | ✅ (shell off) | `run opencode`, live models via `opencode models` |
| **Command Code** | CLI | ⚠️ plan mode | `run commandcode` |
| **Cline** | CLI (`--json`) | ✅ | `run cline`, session resume via `--id` |
| **Freebuff** | CLI | ❌ | Interactive only (headless rejected explicitly) |
| **LM Studio** | Local HTTP (OpenAI-compatible) | ❌ read-only | `OBS_LMSTUDIO_URL` (default `http://127.0.0.1:1234/v1`) |

### Tetrad Multi-Agent Orchestration

![Tetrad Multi-Agent Orchestration Workflow](docs/tetrad_orchestration_workflow.svg)

---

## 🛠️ Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Runtime & Language** | Node.js `24+` (`--experimental-strip-types`), TypeScript `7` |
| **Protocol & Validation** | `@modelcontextprotocol/sdk`, WebSockets (`ws`), `zod` |
| **Terminal & Web UI** | `node-pty`, `@xterm/xterm`, `@xterm/addon-fit` |

---

## 🚀 Installation & Quick Start

```bash
git clone https://github.com/halilogia/AgentObservatory.git
cd AgentObservatory
npm install
```

### Usage Commands

```bash
# Live telemetry TUI watcher
npm run watch                        # or: node bin/observatory.js watch

# Interactive full-screen agent chat TUI
node bin/observatory.js chat
node bin/observatory.js chat --agent codex --lease worktree

# One-shot agent execution
node bin/observatory.js run claude "Summarize the repository structure"
node bin/observatory.js run codex "Run unit tests"

# Web HUD & in-browser xterm PTY (http://127.0.0.1:8788)
node bin/observatory.js web

# Start MCP server
npm run mcp                          # or: node bin/observatory.js mcp
```

### Development & Verification

```bash
npm run typecheck          # TypeScript check (tsc --noEmit)
npm test                   # Full unit & subsystem test suite
npm run check              # Run typecheck + test
npm run test:integration   # Live cancellation integration test
```

---

## 📁 Project Structure

```text
AgentObservatory/
├── bin/
│   └── observatory.js      # CLI binary entrypoint
├── src/
│   ├── adapters/           # Engine adapters (Claude, Codex, Agy, OpenCode, Cline, LM Studio)
│   ├── commands/           # CLI subcommands (serve, doctor, lease-gate, web bridge)
│   ├── core/               # State machine, DAG scheduler, repo lease, worktree reconciler
│   ├── features/           # Intelligent UI, mission contracts, specialists
│   ├── ingest/             # Native stream, hook, and .jsonl file ingestion
│   ├── mcp/                # MCP server & tool handlers
│   ├── runtime/            # Direct runner & PTY process management
│   ├── telemetry/          # Metrics, transcript & event normalization
│   ├── ui/                 # TUI components & renderer
│   ├── cli.ts              # TypeScript CLI router
│   └── index.ts            # Library exports
├── web/                    # Optional web module (core never imports it)
│   ├── public/             # Web HUD & xterm.js frontend
│   ├── server/             # HTTP routes, PTY hub, remote access
│   └── test/               # Web tests (npm run test:web)
├── test/                   # Core unit, adapter, and integration tests (npm test)
├── docs/                   # Architecture, wiki, and workflow diagrams
└── screenshots/            # UI previews & demos
```

---

## 📚 Documentation & License

- [NASIL_CALISIR.md](NASIL_CALISIR.md) — How it works and every feature, in one file (Turkish)
- [ARCHITECTURE.md](ARCHITECTURE.md) — Event model, layers & separation of concerns
- [DESIGN.md](DESIGN.md) — Visual design system
- [ROADMAP.md](ROADMAP.md) · [CHANGELOG.md](CHANGELOG.md) · [TASKS.md](TASKS.md) · [KNOWLEDGE.md](KNOWLEDGE.md)
- [docs/intelligent-ui.md](docs/intelligent-ui.md) — Intelligent UI MCP contract

Licensed under the **GNU General Public License v3.0 or later** — see [LICENSE](LICENSE) for details.
