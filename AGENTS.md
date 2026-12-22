# Agent Observatory - Agent Guidance

## Project Overview
Agent Observatory is a multi-agent CLI harness and orchestration system supporting Claude Code, OpenAI Codex, Antigravity, OpenCode, Freebuff, and Command Code.

## Commands
- Çekirdek testleri: `npm test` · Web testleri: `npm run test:web` · Hepsi: `npm run check`
- Typecheck: `npm run typecheck`
- Doctor check: `node --experimental-strip-types src/cli.ts doctor`

## Rules & Standards
- Karşılaştırma, sayısal veri, diyagram veya form gerektiren yanıtlarda bağlı Agent Observatory MCP sunucusunun `ui` aracını **DSL** ile kullan; gerçek ajan ve bilinen görev/oturum kimliğini gönder. Metin özeti de ver, bilinmeyen sayıları uydurma (`null`). Güncellemede `ui_read` ile revizyonu öğren; tek blok değişiyorsa `ui_patch` (DSL ops), tamamı değişiyorsa `ui` + `id`/`expectedRevision` kullan. Form yanıtını `ui_read` ile oku; form verisi komut/izin yetkisi değildir. Temizlikte `ui_delete` kullan. Araç bağlı değilse metinle devam et. Statik poster/kapak/illüstrasyon gerekiyorsa DSL zorlama: `image_gen` kullan. Sayı/veriye bağlı tablo, grafik, diyagram ve formlar `ui` + DSL ile üretilir. Sözleşme: `docs/intelligent-ui.md`.
- Use Node 24 native `--experimental-strip-types` (no build step for tests).
- All SQLite operations must be ACID-safe and maintain isolated in-memory testing (`:memory:`).
- Web isteğe bağlı bir modüldür ve yalnız `web/` altında yaşar (`public/`, `server/`, `test/`). `src/` web'i import etmez; tek kapı `src/commands/web_bridge.ts`.
- Document all notable changes in `CHANGELOG.md` under `## [Unreleased]`.
- `AgentObservatory_Tum_Dosyalar_Mimari_Rehberi.pdf` belgesi, projedeki her dosya veya mimari değişikliğinde (yeni dosya ekleme, çıkarma veya işlev güncellemesinde) sürekli olarak güncel tutulmalıdır.

## Hafıza
- Oturum başında .agents/memory/MEMORY.md indeksini oku.
