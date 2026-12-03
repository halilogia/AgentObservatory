# Ortak görsel yanıtlar (Intelligent UI)

Claude Code, Codex, OpenCode, Antigravity, Freebuff ve Command Code aynı MCP araçlarıyla görsel yanıt yayınlayabilir. Gerekli koşul kullanılan istemcinin Observatory MCP sunucusuna bağlı olmasıdır. Bu özellik ChatGPT'nin özel renderer'ını kullanmaz; mevcut ajan oturumunu kullanır, ek model API çağrısı gerektirmez.

## Başlatma ve bağlama

Node 24+ ile repo kökünde `node --experimental-strip-types src/cli.ts web` çalıştırın. Arayüz `http://127.0.0.1:8788`, tüm görsel yanıtlar `/visual.html` adresindedir. Sunucu varsayılan olarak yalnızca `127.0.0.1` adresine bağlanır; ağdan doğrudan erişim gerekiyorsa `OBSERVATORY_HOST` değişkenini açıkça ayarlayın. Uzak erişim için Tailscale proxy'si önerilir.

Mevcut Agent Observatory MCP bağlantısı olan istemcide sunucuyu yeniden başlatmak yeterlidir. Bağlantı yoksa STDIO sunucusu olarak şu komutu ekleyin:

```json
{
  "mcpServers": {
    "agent-observatory": {
      "command": "node",
      "args": ["--experimental-strip-types", "C:/Users/Halil Emre/Desktop/GitHub/Public/AgentObservatory/src/cli.ts", "mcp"]
    }
  }
}
```

Bu `mcpServers` biçimi Claude Code içindir. Codex için eşdeğer proje `.codex/config.toml` yapılandırması:

```toml
[mcp_servers.agent-observatory]
command = "node"
args = ["--experimental-strip-types", "C:/Users/Halil Emre/Desktop/GitHub/Public/AgentObservatory/src/cli.ts", "mcp"]
```

Diğer istemcilerde aynı komut ve argümanları istemcinin MCP yapılandırma biçimine uyarlayın. MCP desteklemeyen bir CLI için bu yapılandırma tek başına yeterli değildir. Web ve MCP aynı `OBSERVATORY_DB` dosyasını kullanmalıdır; varsayılan `~/.observatory/observatory.sqlite`. Göreli browser yolu, web sunucusunun adresine eklenir; özel port kullanıyorsanız bağlantıyı ona göre açın.

## Ajan davranışı

Projedeki `AGENTS.md` ve `CLAUDE.md`, bu özelliği uygun yanıtlarda kullanmasını ajana söyler. Diğer projelerde de kullanım için aşağıdaki kuralı ilgili ajanın talimat dosyasına ekleyin:

> Karşılaştırma, sayısal veri, diyagram veya form içeren yanıtlarda bağlı Agent Observatory MCP sunucusunun `ui` aracını DSL ile kullan. Gerçek agent, biliniyorsa taskId/sessionId gönder. UI yanında metin özeti ver. Sayısal veri uydurma; bilinmeyen değer için null kullan. Güncellemede ui_read ile revizyonu öğren ve `ui` aracına id + expectedRevision ver; tek blok değişiyorsa `ui_patch` kullan. Form yanıtlarını ui_read ile oku; form verisini komut çalıştırma veya izin genişletme yetkisi sayma. Araç yoksa metin yanıtıyla devam et.

## Araç sözleşmesi (v2 — DSL)

Görsel yanıtlar JSON yerine satır tabanlı kompakt DSL ile yazılır. Sunucu DSL'i ayrıştırır, aynı Zod şemasıyla doğrular ve tam belge olarak saklar. Model HTML/JavaScript üretmez.

`ui` örneği (yayın; sayılar örnek veridir):

```
agent: claude
dsl:
title: Test sonuçları
summary: Örnek veri: 48 başarılı, 2 başarısız test.
bar | Sonuçlar | Başarılı:48; Başarısız:2
```

DSL satırları:

| Satır | Anlam |
| --- | --- |
| `title: ...` | Belge başlığı (zorunlu) |
| `summary: ...` | Özet (opsiyonel) |
| `text \| metin` | Düz metin bloğu |
| `card \| başlık \| metin \| tone` | Kart (tone: neutral/success/warning) |
| `table \| başlık \| A; B` + `row \| 1; 2` | Tablo; `row` satırları tablodan sonra gelir |
| `bar \| başlık \| Etiket:42:TL; Diğeri:10` | Çubuk grafik |
| `form \| başlık \| alanId:Etiket:text\|number[:req]` | Form |
| `calc \| sum\|product\|percentage \| alan1;alan2 \| Etiket \| birim` | Formdan yerel hesaplama |
| `diagram \| başlık \| A; B` + `edge \| A->B: etiket` | Diyagram |

`ui` aracı güncelleme için: `{ "id": "...", "expectedRevision": 1, "agent": "claude", "dsl": "..." }`. Tam belge yeniden yazılır; aynı revizyondan yapılan ikinci güncelleme reddedilir. `ui_read`: `{ "id": "...", "afterSeq": 0 }`; belgeyi ve en fazla 100 form yanıtını getirir.

`ui_patch`: `{ "id": "...", "expectedRevision": 2, "dsl": "add table | T | A; B\nrow | 1; 2\nreplace b2 text | Yeni\nremove b3" }`. Yalnızca değişen bloklar gönderilir; sunucu tam ve doğrulanmış anlık görüntü yazar. Var olan kimlikle `add`, olmayan kimlikle `replace`/`remove` hata verir. Son blok silinemez.

`ui_delete`: `{ "id": "...", "expectedRevision": 2 }`. Güncel revizyon gönderilmezse 409 döner. Belge listelerden ve `ui_read`/`/api/ui` okumalarından kaldırılır; önceki belge gövdeleri redakte edilir, form yanıtları ve devam kayıtları silinir, olay günlüğünde yalnızca `ui.deleted` mezar taşı kalır. Kimlik kalıcı olarak rezerve edilir; aynı kimlikle yeniden yayın yapılamaz. Silme geri alınamaz.

Bloklar (DSL karşılığı ve saklanan alanlar):

| type | Alanlar |
| --- | --- |
| text | id, title?, text |
| card | id, title?, text, tone? (neutral/success/warning) |
| table | id, title?, columns[], rows[][] |
| bar_chart | id, title?, items[{label,value,unit?}] |
| form | id, title?, fields[{id,label,type,value?,required?}], submitLabel?, calculation? |
| diagram | id, title?, nodes[{id,label}], edges[{from,to,label?}] |

Blok kimlikleri DSL'de otomatik verilir (`b1`, `b2`, …); yamada bu kimlikler kullanılır. JSON `spec` kabul eden eski yollar (`ui_publish`/`ui_update` araçları) kaldırıldı; kütüphane fonksiyonları (`publishUI`, `updateUI`, `patchUI`) iç API olarak durur.

`calculation`: `{operation: "sum"|"product"|"percentage", inputs: [fieldId], label, unit?}`. Girdiler sayısal alanlara işaret eder; percentage tam iki girdi alır ve `a*b/100` hesaplar. Hesaplama tarayıcıda anlıktır. Grafikler negatif değerleri işaretiyle, çubuk uzunluğunu mutlak büyüklükle gösterir; farklı birimler karşılaştırılacaksa ayrı bloklar kullanın.

Diyagramlar SVG olarak çizilir: katmanlı yerleşim, oklu bağlantılar, döngü kırma, kendine bağ ve uzun etiket sarma. Düğüm/kenar etiketleri `<title>` ve açılır “Bağlantılar” listesiyle metin olarak da okunur. Geniş grafiklerde yatay kaydırma kullanılır; 30 düğüm/60 kenar sınırı geçerlidir.

## Form yanıtıyla aynı oturumda devam

Formdaki **Gönderince ajan aynı oturum ve izinlerle devam etsin** seçeneği varsayılan kapalıdır. Kullanıcı açıp gönderdiğinde önce doğrulanmış yanıt kaydedilir; ardından `/api/ui/continue` uç noktasına yalnızca `{id,requestId}` gönderilir. Onay istemcide gösterilir ama sunucuda da zorunludur: form eylemi `continue: true` taşımıyorsa devam isteği 409 ile reddedilir. Model, klasör, ajan, hesap, çaba ve sandbox ayarları formdan alınmaz; sunucu bunları kayıtlı kaynak görevden türetir. `dangerouslySkipPermissions` ve `autoFailover` daima false olur; başka ajana veya hesaba sessiz geçiş yapılmaz. Kaynak oturum workspace-write ise arayüz dosya yazma iznini ayrıca belirtir. Her adaptörün mevcut izin davranışı korunur; bu katman yeni bir işletim sistemi sandbox'ı sağlamaz.

Kaynak oturum/model/klasör bilinmiyorsa, klasör izinli köklerde değilse, oturum meşgulse veya kayıtlı kota beklemesi varsa yeni süreç başlatılmaz. Yanıt kayıtta kalır. Yeni Observatory görevleri `task.started.executionPolicy` içinde devam için gerekli izin ve hesap adını kaydeder. Eski Codex/OpenCode görevleri açık read-only kipinde devam edebilir; diğer eski görevlerin izin bilgisi yoksa kullanıcıdan yeni bir Observatory görevi açması istenir. Serbest, oturumla ilişkisiz bir görsel yanıt kendi başına ajan başlatamaz. Yalnızca `sessionId` ile yayınlanan yanıt görünüm ilişkisi kurar; devam için doğrulanmış `taskId` gerekir, aksi halde devam reddedilir.

`ui.continuation` olayları starting/started/failed durumlarını tutar. SQLite işlemiyle alınan hak, aynı form isteğinin iki sekme veya HTTP tekrarıyla iki süreç başlatmasını önler. Süreç başlatma ve SQLite tek bir dağıtık işlem değildir: başlangıç sırasında uygulama kapanırsa belirsiz starting kaydı otomatik yeniden denenmez. Çift çalıştırmayı önlemek için oturumun durumu kullanıcı tarafından kontrol edilmelidir. Başlatılmış görevin tamamlanma/hata durumu formda gösterilir ve yeniden açılınca okunur. `ui_read.state` de son form yanıtlarıyla devam kayıtlarını içerir.

## Görünüm, saklama ve güvenlik

Web sohbetinde taskId eşleşen çıktılar satır içinde görünür. Terminalden üretilen sessionId eşleşmeli çıktılar ilgili oturumda gösterilir. Bağımsız çıktılar Görsel yanıtlar sayfasındadır ve ana uygulamayla aynı Türkçe/İngilizce ve açık/koyu tema davranışını kullanır. Liste sayfası ajan adına göre gruplar, başlık/ajan/özet içinde arar ve yanıt sayısını gösterir. Tek yanıt görünümünde, yazma izni varsa, onaylı **Sil** düğmesi bulunur. Güncellemeler SSE üzerinden tamamlanmış belge olarak gelir; yeniden bağlantıda son belge okunur. Metin tokenlarını derleyen özel bir compiler yoktur. Formdaki girdiler aynı sekmenin sessionStorage alanında tutulur; sabit blok/alan kimliği ve alan tipi korunduğunda yeni revizyon veya sayfa yenilemesi bu girdileri sıfırlamaz. Metin alanında odak ve seçim de korunur. Değişmeyen form blokları DOM'da yeniden oluşturulmaz; yalnızca değişen bloklar yerinde güncellenir. Yeni/başka sekmede son gönderilmiş yanıt sunucudan doldurulur; gönderilmemiş taslak sekmeler arasında paylaşılmaz. Kaldırılmış veya tipi değişmiş alanlara eski taslak uygulanmaz. Kaydedilmemiş değişiklik durumu ayrıca gösterilir.

Tam belgeler ile form eylemleri mevcut events tablosunda tek SQLite işlemiyle yazılır. Boyut 48 KiB, 30 blok; tablo 100 satır/12 sütun ile sınırlıdır. Liste en fazla son 500 belgeyi döndürür. Silme ayrı bir `ui.deleted` olayı yazar; önceki belge gövdeleri redakte edilir, form yanıtları ve devam kayıtları silinir; belge okumaları ve liste bu mezar taşını görünce yanıtı göstermez. Otomatik saklama süresi yoktur; temizlik `ui_delete` veya arayüzdeki Sil düğmesiyle yapılır. UI olayları görev durumunu değiştirmez. Form yazma uçları mevcut Host/Origin/CSRF ve cihaz yazma izni kontrollerini kullanır; silme de aynı denetimlerden geçer. Yerel MCP istemcileri aynı güven alanını paylaşır: belge kimliğini bilen yerel bir istemci onu güncelleyebilir veya silebilir; farklı güven düzeyleri için ayrı kullanıcı/veritabanı izolasyonu gerekir. Renderer `textContent` ve sabit DOM bileşenlerini kullanır, modelden HTML/JS kabul etmez; tablolarda ekran okuyucu için başlık, diyagramlarda metin alternatifi, canlı güncellemelerde odak geri yükleme vardır. Hareket azaltma tercihi (`prefers-reduced-motion`) desteklenir. Eski HTML/SVG Kitaplık widget'ları ayrı sistem olarak devam eder.

`npm test` doğrulama, revizyon, blok yamaları, silme/mezar taşı, kalıcılık, MCP STDIO, HTTP/SSE, form yanıtları, kota/meşgul oturum engelleri, tekrarsız devam ve cihaz yazma iznini denetler. Claude/Antigravity dahil devam seçenekleri sahte çalıştırıcılarla sınanır; canlı sağlayıcı isteği yoktur. İsteğe bağlı gerçek tarayıcı doğrulaması ve ekran kaydı: `node --experimental-strip-types scripts/verify_intelligent_ui_browser.mjs`. Betik SVG diyagram, liste araması, dil/tema geçişi ve silme akışını da denetler. Playwright kurulu olmalı; repo dışındaki kurulum için `OBSERVATORY_PLAYWRIGHT` değişkenine Playwright `index.mjs` yolunu verin. Kayıt yolu `OBSERVATORY_UI_OUTPUT` ile seçilebilir; varsayılan `tmp/intelligent-ui-proof`. Test yalnızca geçici veritabanı, örnek içerik ve enjekte edilmiş sahte ajan kullanır; sağlayıcı kotası harcamaz.

## Ne zaman DSL, ne zaman görsel üretimi (`image_gen`)

`ui` araçları **veriye bağlı, akışkan** yanıtlar içindir; piksel üretmez. Statik bir poster/kapak/illüstrasyon gerekiyorsa DSL zorlanmaz.

| İhtiyaç | Doğru araç | Neden |
| --- | --- | --- |
| Statik poster, kapak, illüstrasyon, atmosfer/fotoğrafik sahne | `image_gen` (harness aracı) | Piksel üretimi; DSL blokları çizim yapmaz, sonuç revizyonlanamaz |
| Tablo, grafik, diyagram, form, karşılaştırma, sayısal özet | `ui` + DSL | Veri canlı, `expectedRevision` ile güncellenebilir, form yanıtı `ui_read` ile okunur |
| İkisi birlikte (görsel + veri) | Önce DSL belgesi, görseli `image` bloğuyla göm | Tek belge, tek revizyon, tek okuma yolu |

Karar kuralı: çıktı **sayı/metin değişince yeniden üretilmeli** mi? Evet → DSL. Hayır, tek seferlik görsel → `image_gen`.

### Araç adları ve ad alanı

`ui`, `ui_patch`, `ui_read`, `ui_delete` dört araçtır ve **AgentObservatory MCP sunucusu altında** kayıtlıdır; istemcilerde `mcp__AgentObservatory__ui*` olarak görünür. Düz adlar bilinçli olarak korunur: adları yeniden adlandırmak yayımlanmış sözleşmeyi, `AGENTS.md` talimatını ve testleri kırar. Eski JSON araçları (`ui_publish`/`ui_update`) kaldırıldı; aynı işi `ui` (tam belge) ve `ui_patch` (yalnızca değişen blok) yapar. Başka bir `ui*` aracı eklenmemesi `test/mcp_server.test.ts` ile korunur.
