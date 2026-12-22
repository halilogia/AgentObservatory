# 4. Motorlar ve adaptörler

Adaptör = bir ajanın komutunu kuran (`buildCommand`) ve çıktı satırlarını olaya çeviren (`handleStdoutLine`) sınıf. Ortak taban: `src/adapters/base_adapter.ts`.

## Karşılaştırma

| Motor | Çıktı biçimi | Varsayılan model | Yazma izni | Not |
|---|---|---|---|---|
| **claude** | `stream-json` | Claude hesabı varsayılanı | `acceptEdits`: dosya yazar. `read-only`: `plan`. Tüm onaylar için `dangerously_skip_permissions` | Oturum devam ettirme (`--resume`) |
| **codex** | `exec --json` (JSONL) | `gpt-6-astra` | `sandbox: workspace-write` | `~/.codex/config.toml` varsayılanı (`gpt-6.1-sol`) ChatGPT hesabında 400 verdiği için adaptör modeli her zaman açıkça verir |
| **agy** | `--output-format stream-json` | Hesapta seçili model; adlar `agy models` ile listelenir | `--mode accept-edits`: dosya yazar, kabuk komutu reddedilir. `read-only`: `--mode plan`. Kabuk için `dangerously_skip_permissions` | Gerçek akış: `init`, `step_update`, `result`. Düzenleme kipi `cwd` dışına yazmayı **engellemez** |
| **opencode** | `run --format json` | `opencode/big-pickle` (web arayüzü modelleri `opencode models` ile canlı listeler: [sayfa 13](13-sohbet-arayuzu-web.md)) | `read-only`: yerleşik `plan` ajanı (dosya değiştiremez). Diğer: dosya düzenleme açık, **kabuk ve web kapalı** (`OPENCODE_CONFIG_CONTENT`). `dangerously_skip_permissions` OpenCode'da karşılıksızdır, otomatik onay bayrağı eklenmez | `opencode.exe` doğrudan çağrılır (`.cmd` Node'da `spawn EINVAL` verir); `--dir` açıkça verilir |
| **freebuff** | yok | -- | -- | **Headless çalışmaz** (0.2.29, gerçek denemeyle doğrulandı): CLI konumsal argüman olarak yalnızca `login` kabul eder, istem verilince hata verir. Adaptör bu yüzden açık bir hata fırlatır (`OBSERVATORY_FREEBUFF_EXPERIMENTAL=1` ile eski davranış). Freebuff'ı elle, etkileşimli kullan |
| **lmstudio** | OpenAI uyumlu SSE (`/v1/chat/completions`) | Sunucuda yüklü model (`/v1/models`) | **Yok**: salt okunur sohbet, dosya yazmaz, kabuk çalıştırmaz | Süreç başlatmaz: `transport = 'http'`, `AgentRunner.startHttpTask`. Adres `OBS_LMSTUDIO_URL` (varsayılan `http://127.0.0.1:1234/v1`, LM Link ile uzak olabilir). Model listesi web arayüzünde canlı okunur; sunucu kapalıysa motor "kurulu değil" görünür |

## Ajan programının bulunması
`resolveBinary(name)` (`src/core/paths.ts`) sırayla bakar:
1. `<AD>_BIN` ortam değişkeni
2. Bilinen kurulum yolları (ör. `%LOCALAPPDATA%\agy\bin\agy.exe`)
3. PATH

OpenCode için sıra: `~/.opencode/bin/opencode.exe`, ardından npm paketinin içindeki `opencode.exe`, sonra `opencode.cmd`.

## Yeni motor eklemek
1. `src/adapters/<ad>_adapter.ts` oluştur, `BaseAdapter`'dan türet.
2. `buildCommand` içinde komut, bayraklar, model ve `resolveBinary('<ad>')` döndür.
3. `handleStdoutLine` içinde gerçek çıktı satırlarını `createEvent` ile olaya çevir. **Önce motoru elle çalıştırıp gerçek çıktıyı kaydet**, tahmin etme.
4. `src/core/types.ts` içindeki `AgentType`'a ekle, `paths.ts`'e aday yolları yaz.
5. `test/` altına gerçek çıktıdan alınmış örnek satırlarla test ekle.

**Süreçsiz (HTTP) motor:** CLI yoksa `readonly transport = 'http'` ver ve `buildCommand` yerine sohbeti `src/core/lmstudio.ts` gibi bir istemcide yürüt. `AgentRunner`, `transport === 'http'` görünce `startHttpTask` ile `task.started → message.delta → task.completed/failed` olaylarını doğrudan yazar; lease/worktree/port/hesap havuzu devre dışıdır. İptal `AbortController` iledir.

## Bilinen farklar (gerçek denemeyle bulundu)
- agy `-p` çıktısı `PLANNER_RESPONSE` değil `event: step_update` biçimindedir; yanıt metni `text_delta` alanındadır.
- opencode `--format json` metni `part.text` içinde verir; `step_start` yalnızca adım işaretidir.
- Codex `--sandbox read-only` ile yazamaz; kod yazdıracaksan `workspace-write`.
