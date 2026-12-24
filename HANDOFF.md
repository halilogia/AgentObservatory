# Devir notu

Son güncelleme: 2026-12-24

## Durum
- Claude Code uygun işleri `run_agent` / `start_task` ile Antigravity'ye kendiliğinden verir. Model ve çaba tablosu ortak `CLAUDE.md` içinde, "Antigravity'ye iş verme" bölümünde.
- Canlı denendi: Neon salt okunur incelerken Helium aynı depoda yerinde yazdı.

## Bilinen sınırlar
- `agy` açık izin olmadan kabuk ve MCP kullanamaz, dosya araması da yapamaz. Yollar istemde verilmeli.
- Her çağrı en az 20 bin token girdi harcar, küçük işte verimsizdir.
- `agy` en fazla `xhigh` çaba kabul eder, `max` otomatik `xhigh` olur.

## Sırada
- Birkaç gün gerçek kullanımda hangi işlerin iyi veya kötü sonuç verdiğine bakılıp tablo ayarlanacak.
