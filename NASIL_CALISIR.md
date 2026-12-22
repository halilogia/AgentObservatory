# Agent Observatory nasıl çalışır?

Programın bugünkü halini anlatan **tek dosya**. Yalnızca bunu okuman yeterli; ayrıntı isteyen `docs/wiki/` sayfalarına bakabilir.
Kodla karşılaştırılarak yazıldı: 2026-12-22, sürüm `1.0.0-rc.1`.

## Bir cümlede

Bir yapay zekâ ajanının başka bir ajana iş verip sonucunu almasını sağlar ve olan biten her şeyi kaydeder.
Örneğin Antigravity Codex'e, Claude da Antigravity'ye iş verebilir.

## Nasıl çalışır?

```
Sen ──> Antigravity / Claude / Codex          (iş veren ajan)
                 │  MCP: run_agent, start_task
                 ▼
          Agent Observatory ──> SQLite kayıt ──> terminal ekranları, web
                 │  programı başlatır, çıktısını okur
                 ▼
     claude · codex · agy · opencode · ...    (işi yapan ajan)
```

1. İş veren ajan MCP aracıyla görevi yollar: hangi ajan, ne yapacak, hangi klasörde.
2. Observatory o ajanın kendi programını bilgisayarında, senin hesabınla başlatır.
3. Çıktıyı canlı okur, ortak biçime çevirir ve kaydeder.
4. İş bitince rapor döner: durum, süre, kullanılan araçlar, değişen dosyalar, yanıt. Rapordaki oturum numarasıyla aynı konuşmaya devam edilebilir.

Ayrı bir yapay zekâ hesabı veya API anahtarı gerekmez; kurulu programların kendi girişleri kullanılır.

## Hangi ajanlar?

| Ajan | Dosya yazar | Kabuk komutu | "Salt okunur" isteği | MCP ile çağrılır |
|---|---|---|---|---|
| Claude Code (`claude`) | Evet | İzin gerektirenler reddedilir | Uygulanır | Evet |
| Codex (`codex`) | Evet | Evet, Codex'in kendi korumalı alanında | Uygulanır | Evet |
| Antigravity (`agy`) | Evet | Açık izin ister | Uygulanır | Evet |
| OpenCode (`opencode`) | Evet | Kapalı | Uygulanır | Evet |
| Cline (`cline`) | Evet | Evet, otomatik onaylı | Uygulanır | Evet |
| Command Code (`commandcode`) | Açık izin ister | Açık izin ister | Uygulanır | Evet |
| GitHub Copilot (`copilot`) | - | - | - | Hayır. Açık izin olmadan başlamaz; bu izni terminal ve web de vermediği için bugün pratikte kullanılamıyor |
| LM Studio (`lmstudio`) | Hayır, yalnız sohbet | Hayır | Zaten yazamaz | Evet |
| Freebuff (`freebuff`) | - | - | - | Arka planda çalışmaz, hata döner |

"Açık izin" = `dangerously_skip_permissions: true`. Varsayılan kapalıdır ve ajanın **bütün** onaylarını kaldırır.

## Özellikler

### 1. Ajanların birbirini kullanması: 22 MCP aracı

| Araç | Ne yapar |
|---|---|
| `run_agent` | İşi verir, bitene kadar bekler, raporu döner |
| `start_task` | İşi arka planda başlatır, hemen görev numarası döner |
| `get_task`, `wait_task` | Görevin durumuna bakar / bitmesini bekler |
| `cancel_task` | Görevi ve açtığı tüm süreçleri kapatır |
| `list_tasks`, `list_agent_sessions` | Son görevleri ve devam edilebilecek oturumları listeler |
| `open_agent_session` | Bir oturumu masaüstünde gerçek pencerede açar |
| `launch_observatory_tui` | Canlı izleme penceresini açar |
| `manage_accounts` | Birden çok Claude / Antigravity hesabını yönetir |
| `schedule_task` | Başka bir ajana ileri bir saatte iş verir ("yarın 14:00", "her gün 09:00"), planları listeler, iptal eder |
| `run_fleet` | Birbirine bağlı işleri Claude, Codex ve agy arasında paylaştırır (en çok 4'ü aynı anda), sonuçları ayrı bir birleştirme dalında toplar |
| `repo_status`, `release_repo_lease` | Depoda kimin yazdığını gösterir / takılı kalan yazma hakkını bırakır |
| `list_worktrees`, `accept_worktree`, `cleanup_worktree`, `reconcile_worktrees` | Ayrı çalışma kopyalarını listeler, test edip birleştirir, siler, yarım kalanları kurtarır |
| `ui`, `ui_patch`, `ui_read`, `ui_delete` | Tablo, grafik ve form yayınlar; web arayüzünde görünür |

### 2. Güvenlik ve düzen (kendiliğinden çalışır)

- **Tek yazar kuralı:** Aynı depoda ikinci bir ajan yazmak isterse ona otomatik ayrı kopya (worktree) açılır. İki ajan birbirinin dosyasını ezmez.
- **Commit kapısı:** Kurulduğu depolarda, başka bir ajan yazarken commit ve push'u durdurur.
- **Süre sınırı:** Görev 30 dakikada (terminalden `run` ile 5 dakikada) veya **10 dakika hiç çıktı gelmezse** kapatılır.
- **Hesap yedeği:** Claude veya Antigravity hesabının kotası dolarsa ve kayıtlı başka hesap varsa iş onunla sürer.
- **Hata türü:** Kota, giriş, model ve izin hataları birbirinden ayrılır.

### 3. İzleme ve kayıt

- Observatory'nin başlattığı bütün görevler kaydedilir.
- Elle açtığın Claude, Codex, OpenCode, Antigravity, Command Code ve Cline oturumları da kayıt dosyalarından okunur.
- Bir ajanın başka bir ajanı çağırması alt görev olarak gösterilir.
- Oturumlara okunur başlıklar verilir.
- 30 günden eski adım ayrıntıları günde bir kez otomatik silinir; görev listesi, istekler ve son yanıtlar kalır. Temizlik `mcp`, `watch`, `tree`, `daemon` veya `web` açılınca arka planda başlar.

### 4. Terminal komutları

Hepsi `node bin/observatory.js <komut>` biçiminde çalışır.

| Komut | Ne yapar |
|---|---|
| `chat` | Tam ekran sohbet; ajanı ve modeli içeriden seçersin |
| `run` | Tek görev: `run codex "testleri çalıştır"`. Seçenekler: `--read-only`, `--model`, `--cwd`, `--timeout`, `--lease` |
| `watch` | Canlı olay akışı |
| `tree` | Görevleri ağaç olarak gösterir |
| `sessions`, `inspect`, `wait` | Oturum seçer / tek görevi açar / bitmesini bekler |
| `doctor` | Hangi ajan kurulu? `--live` ile gerçekten yanıt veriyor mu? |
| `accounts` | Hesap havuzu: `list`, `save`, `switch`, `clear`, `remove` |
| `fix` | Yarım kalan çalışma kopyalarını kurtarıp temizler; önce `--dry-run` ile bak |
| `lease-gate` | Commit kapısının durumu (`--status`) ve kurulumu (`--install`) |
| `ingest` | Elle açılan oturumları kayda alır |
| `schedule` | İleri saatte iş verir: `schedule add agy --at "yarın 14:00" --cwd <yol> -- "iş"`. Ayrıca `list`, `cancel` |
| `cleanup` | Eski ayrıntı kayıtlarının ne kadar yer tuttuğunu gösterir; `--apply` ile siler ve dosyayı küçültür. Görev özetleri kalır |
| `daemon` | Windows'a kaydedilemeyen zamanlanmış görevleri çalıştırır |
| `mcp` | Ajanların bağlandığı sunucu; genelde sen değil, ajan başlatır |
| `serve` | Kayıtları HTTP ile başka programlara açar |
| `web` | İsteğe bağlı web arayüzü |

**`watch` kısayolları:** `T` ağaç, `S` oturumlar, `A` otonom kuyruk, `P` planlar, `K` kotalar, `H` geçmiş, `C` canlı, `W` web, `Q` çıkış.
**`chat` kısayolları:** `Ctrl+A` ajan, `Ctrl+K` model, `Ctrl+E` düşünme çabası, `Esc` iptal, `/` tüm komutlar.

### 5. Web arayüzü (isteğe bağlı)

`web/` klasöründe ayrı bir modüldür; silinse de programın kalanı çalışır. Tarayıcıda sohbet, dosya değişiklikleri, kotalar, terminal, telefondan erişim ve ofis görünümü sunar. Adresi `http://127.0.0.1:8788`.

### 6. Yalnızca belirli durumda işe yarayanlar

- **Zamanlanmış görevler:** Windows Görev Zamanlayıcı'ya kaydedilir, Observatory veya ajan kapalı olsa da saatinde başlar. Bilgisayar açık ve oturumun açılmış olmalı; kaçırılan görev bilgisayar açılınca başlar. Varsayılan olarak dosya yazabilir, izin isteyen kabuk komutları reddedilebilir.
- **Otonom kuyruk:** Projede `data/autonomous_queue.json` ve `tools/autonomous_orchestrator.py` varsa çalışır.
- **Tercih öğrenme (taste):** `~/.gemini/config/taste_worker.py` dosyasına bağlıdır.

## Bilinen eksikler

- **Bağlanmamış kod:** Göreve göre en uygun ajanı kendisi seçen yönlendirici, "mission" planlayıcısı ve başarı istatistikleri kodda ve testlerde var, ama hiçbir komut veya MCP aracı bunları kullanmıyor. Ajanı iş veren seçer.
- **Klasör sınırı yok:** Antigravity yazma kipinde verilen klasörün dışına da yazabilir.
- **Gizli bilgi süzülmez:** İstemler ve araç girdileri olduğu gibi kaydedilir. Görev metnine şifre veya anahtar yazma.
- **Kancayla izleme (Tier 2) yok:** Elle açılan oturumlar yalnızca kayıt dosyalarından izlenir.

## Veriler nerede?

| Yol | İçerik |
|---|---|
| `~/.observatory/observatory.sqlite` | Bütün görev ve oturum kayıtları |
| `~/.agent-observatory/worktrees/` | Ajanların ayrı çalışma kopyaları, proje başına bir klasör |
| `~/.agent-observatory/` | Web ayarları, zamanlanmış görevler |

## Kodda ne nerede?

| Klasör | Görevi |
|---|---|
| `src/mcp` | Ajanlara sunulan araçlar |
| `src/adapters` | Her ajanı başlatma ve çıktısını anlama |
| `src/runtime` | Süreçler, süre sınırı, yazma hakkı, çalışma kopyaları |
| `src/core` | Kayıt, hesaplar, model listesi (`engines.ts`) |
| `src/ingest` | Elle açılan oturumları okuma |
| `src/ui` | Terminal ekranları |
| `src/commands` | `doctor`, `serve`, `lease-gate` ve web'e açılan tek kapı |
| `web` | İsteğe bağlı web arayüzü (`public`, `server`, `test`) |

## Bağlama ve deneme

Claude Code'a eklemek için (diğer ajanlarda aynı komut MCP ayarına yazılır):

```bash
claude mcp add agent-observatory --scope user -- node --experimental-strip-types "<proje yolu>/src/cli.ts" mcp
```

Bu bilgisayarda Claude Code, Codex ve Antigravity bağlı.

Sonra ajana şöyle diyebilirsin: *"Bu klasörü Codex'e salt okunur incelet, sonucu bana özetle."*

Kod değişince açık ajan oturumlarını yeniden başlat. Testler: `npm test` çekirdek, `npm run test:web` web, `npm run check` hepsi.
