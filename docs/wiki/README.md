# Agent Observatory Wiki

Agent Observatory, yerel yapay zekâ CLI ajanlarını (Claude Code, Codex, Antigravity `agy`, OpenCode, Freebuff) **başlatır, izler ve kaydeder**.

Benzetme: şantiyedeki kamera ve kayıt cihazı. Ustalar (ajanlar) işini yapar; kamera (Observatory) kimin ne zaman ne yaptığını kaydeder ve canlı gösterir.

**Buradan başla:** [NASIL_CALISIR.md](../../NASIL_CALISIR.md) programı ve bütün özelliklerini tek dosyada anlatır. Aşağıdaki sayfalar ayrıntı içindir.

## Sayfalar

| # | Sayfa | Ne öğrenirsin |
|---|---|---|
| 1 | [Nasıl çalışır](01-nasil-calisir.md) | Veri akışı, benzetme, gerçek örnek |
| 2 | [Kurulum ve kullanım](02-kurulum-ve-kullanim.md) | Komutlar, ilk görev, canlı izleme |
| 3 | [MCP araçları](03-mcp-araclari.md) | Claude Code / Antigravity'den çağırma |
| 4 | [Motorlar ve adaptörler](04-motorlar-ve-adaptorler.md) | Her ajanın bayrakları, modeller, izinler |
| 5 | [Olay modeli ve veritabanı](05-olay-modeli-ve-veritabani.md) | `TaskEvent`, SQLite tabloları, sorgu örnekleri |
| 6 | [Sorun giderme](06-sorun-giderme.md) | Bilinen hatalar ve çözümleri |
| 7 | [Geliştirme önerileri](07-gelistirme-onerileri.md) | Öncelikli yol haritası önerisi |
| 8 | [3D ofis ve izleme bağlantısı](08-3d-ve-izleme-baglantisi.md) | Olayları 3D sahneye ve Claude Code paneline taşıma |
| 9 | [Öğrenme kaynakları](09-ogrenme-kaynaklari.md) | Benzer GitHub projeleri |
| 10 | [HTTP + SSE API](10-http-sse-api.md) | `observatory serve` uç noktaları, güvenlik, örnekler |
| 11 | [Oturum görünümü](11-oturum-gorunumu.md) | `observatory chat`: oturumu ajanın CLI görünümünde izleme |
| 12 | [Elle başlatılan oturumlar](12-elle-baslatilan-oturumlar.md) | `observatory ingest`: terminalde elle açılan oturumları da kaydetme |
| 13 | [Sohbet arayüzü (web)](13-sohbet-arayuzu-web.md) | `observatory web`: model seçicili sohbet sayfası (Claude Code, Codex, OpenCode, agy) |
| 14 | [Telefondan erişim](14-telefondan-erisim.md) | Tailscale ile telefondan sohbet; CLI bilgisayarda çalışır; eşleştirme kodu, cihaz çerezi, yazma izni |
| 15 | [Görsel yanıtlar (Intelligent UI)](15-gorsel-yanitlar.md) | `ui` / `ui_patch` / `ui_read` / `ui_delete`; bloklar, form devamı, diyagram, güvenlik |
| 16 | [Otonom görev döngüsü](16-otonom-gorev-dongusu.md) | `autonomous_queue`: TUI [A] ekranı, Web HUD sekmesi, REST API, kesintisiz zincirleme kilometre taşları |

## Tek cümlede
Bir ajanı başlat → çıktısını satır satır oku → ortak "olay" biçimine çevir → SQLite dosyasına yaz → ekran, MCP ve 3D aynı dosyadan oku.

> Not: Bu wiki 2026-11-03 tarihli kod durumuna göre yazıldı; 1-4. ve 6. sayfalar 2026-12-22'de gözden geçirildi. Çelişki olursa `NASIL_CALISIR.md` geçerlidir. Örnekler gerçek çalıştırmalardan alındı.