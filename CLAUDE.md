# Agent Observatory - Claude Code Guidance

## Project Overview
Agent Observatory is a multi-agent CLI harness and orchestration system supporting Claude Code, OpenAI Codex, Antigravity, OpenCode, Command Code, Cline, and LM Studio.

## Güncel durum
- Programın bugünkü hali ve bütün özellikleri: `NASIL_CALISIR.md`. Kilometre taşları: `ROADMAP.md`, açık işler: `TASKS.md`.

## Commands
- Çekirdek testleri: `npm test` · Web testleri: `npm run test:web` · Hepsi: `npm run check`
- Typecheck: `npm run typecheck`
- Doctor check: `node --experimental-strip-types src/cli.ts doctor`

## Rules & Standards
- Use Node 24 native `--experimental-strip-types` (no build step for tests).
- All SQLite operations must be ACID-safe and maintain isolated in-memory testing (`:memory:`).
- Web isteğe bağlı bir modüldür ve yalnız `web/` altında yaşar (`public/`, `server/`, `test/`). `src/` web'i import etmez; tek kapı `src/commands/web_bridge.ts`.
- Özellik, komut veya MCP aracı değişince `NASIL_CALISIR.md` aynı değişiklikte güncellenir (`test/guide_sync.test.ts` eksik adları yakalar).
- Document all notable changes in `CHANGELOG.md` under `## [Unreleased]`.
- `AgentObservatory_Tum_Dosyalar_Mimari_Rehberi.pdf` belgesi, projedeki her dosya veya mimari değişikliğinde (yeni dosya ekleme, çıkarma veya işlev güncellemesinde) sürekli olarak güncel tutulmalıdır.

## Ortak kurallar
@AGENTS.md
