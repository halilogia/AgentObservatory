# Otonom Görev Döngüsü (Autonomous Pipeline & Queue)

Bu sayfa, Agent Observatory'nin **Otonom Görev Döngüsü (Autonomous Task Queue)** sistemini anlatır.

---

## 1. Problem ve Çözüm

### Problem
Geliştirici yoğun çalışma temposundayken (örneğin işte 1 saat çalışıp 10 dakika mola verdiğinde) bir CLI ajanına görev verir. Ajan (Claude Code, Codex vb.) görevi ortalama 10-15 dakikada bitirir. Geliştirici sonraki molaya kadar (kalan 45 dakika) bilgisayar başında olamadığı için ajan boşta (idle) yatar ve değerli geliştirme süresi ziyan olur.

### Çözüm
Observatory Otonom Görev Döngüsü, tanımlanan kilometre taşlarını (**Milestones**) kuyruktan sırayla alır:
1. İlgili CLI ajanını paralel alt ajanlarla çalıştırır.
2. Kodlama bitince otomatik motor/headless testlerini (Godot, Vitest, Jest vb.) koşar.
3. Testler geçerse (`0 FAIL`), temiz bir Git commit'i atar.
4. **Geliştiriciden yeni bir prompt beklemeden doğrudan kuyruktaki bir sonraki kilometre taşına geçer.**

---

## 2. Bölmeler: TUI ve Web Arayüzü Ayrımı

Observatory bu sistemi iki bağımsız ama senkronize katmandan yönetir:

```
                  ┌──────────────────────────────┐
                  │ data/autonomous_queue.json   │
                  │   (Kilometre Taşları & Test) │
                  └──────────────┬───────────────┘
                                 │
                 ┌───────────────┴───────────────┐
                 │  src/core/autonomous_queue.ts │
                 │      (Çekirdek Durum & Süreç) │
                 └───────┬───────────────┬───────┘
                         │               │
        ┌────────────────┴─────┐   ┌─────┴──────────────────┐
        │ 1. Terminal UI (TUI) │   │ 2. Web Dashboard (HUD) │
        │   `observatory watch`│   │   `observatory web`    │
        │   Kısayol: [A] tuşu  │   │   Sekme: 🤖 Otonom     │
        └──────────────────────┘   └────────────────────────┘
```

---

## 3. Terminal UI (TUI) Bölmesi

`node bin/observatory.js watch` ile telemetri izleyici açıkken:

### Kullanım:
* **`[A]` tuşuna bas:** Canlı telemetri akışından **Otonom Görev Döngüsü** ekranına geçiş yapar.
* **TUI Ekranında Görünenler:**
  - **Başlık & Proje:** Aktif proje (`PixelVFX-Arena`) ve genel durum (`● ÇALIŞIYOR`, `✔ TAMAMLANDI`, `⏸ BOŞTA`).
  - **İlerleme Sayacı:** Tamamlanan / Toplam görev oranı ve yüzde çubuğu.
  - **Kaydırılabilir Görev Tablosu:**
    - `[✔ TAMAM]` — Başarıyla kodlandı, test edildi ve commit'lendi.
    - `[▶ ÇALIŞIYOR]` — Şu an alt ajanlar tarafından aktif yazılıyor.
    - `[⏳ BEKLİYOR]` — Sırada bekleyen kilometre taşları.
  - **Detay Alanı:** Seçili görevin test scripti (`tools/test_synergy.gd`), commit mesajı ve tamamlanma saati.
  - **Canlı Loglar:** `autonomous_loop.log` dosyasından son 3 satır anlık çıktı.

### TUI Kısayolları:
| Tuş | Eylem |
|---|---|
| `↑` / `↓` (veya `j` / `k`) | Görevler arasında gezin |
| `[B]` | Döngüyü arka planda başlat / sürdür |
| `[D]` | Çalışan döngüyü güvenle durdur |
| `[R]` | Kuyruğu ve durumları anlık yeniden oku |
| `[Esc]` / `[C]` / `[A]` | Canlı olay akışına geri dön |

---

## 4. Web Dashboard (Web HUD) Bölmesi

`node bin/observatory.js web` (`http://127.0.0.1:8788`) açıldığında:

### Kullanım:
1. Sağ üstteki **Operasyon Panosu (HUD)** ikonuna tıklanır.
2. Sekmeler arasından **`🤖 Otonom Görev Döngüsü`** seçilir.

### Web Ekranında Görünenler:
* **Canlı Kontrol Düğmeleri:**
  * `▶ Döngüyü Başlat` / `⏹ Döngüyü Durdur` (Tek tıkla arka plan daemon yönetimi).
  * `🔄 Yenile` (Sunucudan en taze durumu çeker).
* **Görev Kartları:**
  * Her bir kilometre taşı için renkli kart:
    - ID ve Görev Başlığı
    - Durum Rozeti (`✔ TAMAMLANDI`, `▶ ÇALIŞIYOR`, `⏳ BEKLİYOR`)
    - Test Dosya Etiketi (`🧪 tools/test_cursed_altar.gd`)
    - Git Commit Etiketi (`📌 feat(world): ...`)
    - Bitiş Zaman Damgası (`⏱ 2026-11-16 16:18:32`)
* **Canlı Log Konsolu:**
  * Tarayıcı içinden çıkmadan doğrudan arka plan orkestratörünün stdout loglarını izleme penceresi.

---

## 5. REST API Uç Noktaları

Web arayüzü ve harici otomasyonlar aşağıdaki uç noktaları kullanır:

| Metot | Yol | Görev |
|---|---|---|
| `GET` | `/api/autonomous/queue` | Kuyruk listesini, aktif görevi, ilerlemeyi ve son logları döner. |
| `POST` | `/api/autonomous/start` | Arka planda orkestratör sürecini başlatır. |
| `POST` | `/api/autonomous/stop` | Çalışan orkestratörü güvenle sonlandırır. |
| `POST` | `/api/autonomous/add` | Kuyruğa yeni bir kilometre taşı ekler (`{ id, title, prompt, test_script }`). |

---

## 6. Güvenlik ve Hata İzolasyonu (Self-Healing)

1. **İzole Süreç:** Orkestratör arka planda bağımsız bir süreç olarak çalışır; TUI kapansa dahi görevler çalışmaya devam eder.
2. **Otomatik Onarım (Self-Healing):** Test adımı başarısız olursa (`FAIL`), orkestratör hata logunu alarak ajana otomatik geri besleme yapar ve kodu düzeltmesini ister.
3. **Kalıcı Durum:** Tüm ilerleme `autonomous_queue.json` ve `autonomous_loop.log` içinde saklanır; sistem yeniden başlasa bile kaldığı yerden devam eder.
