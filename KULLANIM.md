# Vuslat GSM — Kullanım Kılavuzu

Stok, hızlı satış, teknik servis, 2. el / sıfır cihaz, müşteri-tedarikçi cari ve kasa takibi yapan masaüstü programı.

---

## 1. Programı açma

Masaüstündeki (ve Başlat menüsündeki) **Vuslat GSM** simgesine çift tıklayın. Program kendi siyah penceresinde açılır.
Pencereyi kapatınca program da tamamen kapanır.

- Görev çubuğuna sabitlemek için: açıkken görev çubuğundaki simgeye sağ tık → **Görev çubuğuna sabitle**.
- İlk açılışta Windows Güvenlik Duvarı izin sorarsa **"Özel ağlar"** için **İzin ver** deyin (telefondan bağlanmak için).

### Neden kurulum dosyası (.exe) yerine bu başlatıcı?
Bu bilgisayarda Windows **Akıllı Uygulama Denetimi** açık. Bu özellik dijital imzası olmayan her `.exe`
dosyasını engeller ve "Yine de çalıştır" seçeneği sunmaz. Başlatıcı, programı Windows'un güvendiği imzalı
**Node.js** ve **Microsoft Edge** (uygulama penceresi modu, adres çubuğu yok) üzerinden çalıştırır, bu yüzden engellenmez.

- Program `%LOCALAPPDATA%\Vuslat GSM\uygulama` klasörüne kurulur. Bu klasörü elle değiştirmeyin, güncellemeleri program kendisi yönetir.
- `dist\VuslatGSM-Kurulum-1.0.0.exe` sadece Akıllı Uygulama Denetimi **kapalı** bilgisayarlarda çalışır.
  (Her yerde çalışması için ücretli bir kod imzalama sertifikası gerekir.)

### Dükkan bilgisayarına kurulum (tek satır)
Dükkan bilgisayarında **Başlat → PowerShell** açın, aşağıdaki satırı yapıştırıp Enter'a basın:

```powershell
irm https://raw.githubusercontent.com/alangpt2/vuslat-gsm/main/launcher/kur.ps1 | iex
```

Kurulum Node.js'i resmi sitesinden indirir ve imzasını doğrular. Ardından programı kurar, masaüstüne
**Vuslat GSM** simgesini koyar ve programı açar. Yönetici yetkisi gerekmez. Tekrar çalıştırmak güvenlidir, verilere dokunmaz.

## Otomatik güncellemeler

- Program **açılışta** ve **gün içinde saatte bir** yeni sürüm var mı diye bakar.
- Açılışta yeni sürüm bulursa indirip **kendiliğinden kurar**, sonra açılır.
- Gün içinde bulursa arka planda indirir ve alt köşede **"Yeni sürüm hazır"** kartı çıkar.
  *Şimdi Güncelle* derseniz birkaç saniyede yeniden açılır. Demezseniz bir sonraki açılışta kendiliğinden kurulur.
  Satışın ortasında program asla kendi kendine kapanmaz.
- Güncellemeden sonra **"Yenilikler"** penceresi neyin değiştiğini gösterir.

**Verileriniz güvende:**
- Güncellemeler yalnızca program dosyalarını değiştirir. `vuslat.db` (satışlar, stok, müşteriler) ayrı klasörde durur ve silinmez.
- Her güncellemeden hemen önce veritabanının tam yedeği alınır: `Yedekler\vuslat-guncelleme-oncesi_...db`
- Veritabanına yeni alan gerekirse **sadece eklenir**. Tablo veya veri silen güncelleme yayınlanamaz, yayın aracı bunu engeller.
- Yeni sürüm açılmazsa program **otomatik olarak eski sürüme döner** ve o sürümü bir daha denemez.
- Her paket **dijital olarak imzalıdır**. İmzası tutmayan paket kurulmaz.
- İnternet yoksa program eski sürümle normal şekilde açılır.

Sürüm bilgisini görmek ve elle kontrol etmek için sol alttaki **✦ → Güncellemeleri kontrol et**.

## 2. İlk açılış

Program **tamamen boş** başlar. Ürün, fiyat, stok, müşteri ve satış kaydı yoktur, hepsini siz girersiniz.
Sadece boş kategori başlıkları (Kırılmaz Cam, Kılıf, Şarj Aleti…) hazır gelir. İstediğinizi silebilir, değiştirebilir veya ekleyebilirsiniz.

- **İlk Kurulum** ekranında patron (yönetici) hesabını oluşturun.
- **Ayarlar** ekranından dükkan telefonu ve adresini girin (fişlerde çıkar) ve personel hesaplarını ekleyin.
- **Ürünler & Stok → Yeni Ürün** ile ürünlerinizi, alış/satış fiyatlarını ve mevcut stoklarınızı girin.
  Makine kesim cam için ürün eklerken **"Stok takibi yap"** kutusunu kapatın (sınırsız hizmet).

## 3. Günlük kullanım

| İş | Nereden |
|---|---|
| Aksesuar / cihaz satışı | **Hızlı Satış** (F2). Ürüne tıkla, ödeme yöntemini seç, *Satışı Tamamla* |
| Veresiye satış | Hızlı Satış → müşteri seç → *Veresiye* veya *Parçalı* (eksik kalan tutar borç yazılır) |
| Cihaz tamire alma | **Teknik Servis → Yeni Kayıt** (F4). Kabul fişi yazdırılır, WhatsApp ile bilgi gönderilir |
| Tamirde parça kullanma | Servis detayı → *Kullanılan Parçalar* (stoktan otomatik düşer) |
| Cihaz hazır | Servis detayı → durum *Hazır* → **"Cihazınız hazır" WhatsApp mesajı** |
| Teslim | Servis detayı → *Teslim Et* (ücret, ödeme, garanti; teslim fişi) |
| 2. el telefon alma | **Telefon Cihazları → Cihaz Alımı** (satan kişinin ad/TC/telefon + IMEI) |
| Toptancıdan mal gelince | **Mal Alımı → Yeni** (stok artar, maliyet güncellenir, kalan borç cariye yazılır) |
| Veresiye tahsilatı | **Müşteriler** → müşteri → *Tahsilat Al* |
| Kira, fatura vb. gider | **Kasa → Gider Ekle** |
| Kâr / ciro raporu | **Raporlar** (yalnızca yönetici) |

**Yetkiler:** Personel alış fiyatlarını, kârı, raporları, mal alımlarını ve tedarikçileri göremez.

## Barkod sistemi (etiket yazıcısı + barkod okuyucu)

Her ürüne ve her telefona kaydedilirken dükkanın kendi kodu verilir: **UV001, UV002…** (Ürünler ve Telefon Cihazları ekranında ismin altında görünür).

**Etiket basma** (Xprinter XP-480B, 60 x 40 mm etiket):
- Yeni ürün / cihaz kaydedince program "Etiket basılsın mı?" diye sorar. Adet, stoktaki miktar kadar dolu gelir.
- Mal alımı kaydedince gelen ürünlerin etiketlerini gelen adet kadar basmayı önerir.
- Sonradan basmak için: Ürünler & Stok listesinde **Etiket** butonu, ürün/cihaz detayında **Etiket Bas**.
- **Etiket Bas** sekmesi (sol menü, Stok altında): ürün/telefon ara ya da etiketi okut → listeye ekle. Listede adı ve fiyatı istediğin gibi değiştir (ürün kaydı değişmez), adet yaz, toplu bas. **Serbest etiket yaz** ile ürüne bağlı olmayan etiket de basılır.
- Ayarlar → **Etiket Yazıcısı**: yazıcı seçimi, etiket ölçüsü, başlık yazısı (DSN TEKNOLOJİ), kod ön eki ve sıradaki numara.
  Etiket kayarsa **Kağıdı tanıt (kalibrasyon)**, baş aşağı çıkarsa **180° çevir**, simsiyah çıkarsa **Renkleri ters çevir**.

**Barkod okutma:** Programın herhangi bir ekranında etiketi okutun. Ürün kartı açılır: ad, fiyat, **stokta kaç adet olduğu**.
**Satışa Ekle** deyince Hızlı Satış'a geçer. Ödeme alınıp satış tamamlanınca stoktan düşer ve kasaya işlenir.
Hızlı Satış ekranındayken okutulan ürün direkt sepete eklenir. Kutudaki fabrika barkodu ve telefonun IMEI'si de okutulabilir.

## 4. Telefondan / tabletten kullanma

Ana program bilgisayarda **açıkken**, aynı Wi-Fi'ye bağlı telefonda tarayıcıyı açın ve adresi yazın.
Adres, sol alttaki **✦ (Görünüm)** düğmesinin altında yazar (örn. `http://192.168.1.37:8080`).

## 5. Görünüm ve performans

Sol alttaki **✦** düğmesi:
- **Tam şölen:** 3D arka plan, ışıma ve tüm animasyonlar.
- **Hafif:** Daha az nesne, 30 FPS. Eski bilgisayarlar için.
- **Kapalı:** 3D yok, sade koyu tema. En hızlı mod.
- Arayüz seslerini ve açılış gösterisini buradan açıp kapatabilirsiniz.

Kısayollar: **F2** Hızlı Satış · **F4** Yeni Servis · **F11** Tam ekran · **F5** Yenile

## 6. Verileriniz ve yedekler

- Canlı veriler: **%LOCALAPPDATA%\Vuslat GSM\vuslat.db**
  (Dosya Gezgini adres çubuğuna `%LOCALAPPDATA%\Vuslat GSM` yazıp Enter'a basın.)
  OneDrive eşitlemesi veritabanını bozmasın diye canlı veri bilgisayarın yerel klasöründe durur.
- Program **her gün otomatik yedek** alır ve iki yere koyar:
  - `%LOCALAPPDATA%\Vuslat GSM\Yedekler`
  - **OneDrive\Belgeler\Vuslat GSM Yedekler** (buluta da gider, bilgisayar bozulsa bile kurtulur)
- Elle yedek: **Ayarlar → Şimdi Yedekle** veya **Yedeği İndir**

**Yedekten geri dönmek için:** Programı kapatın, yedek klasöründeki istediğiniz `vuslat-yedek_....db`
dosyasını kopyalayın, `%LOCALAPPDATA%\Vuslat GSM` klasörüne yapıştırıp adını `vuslat.db` yapın (eskisinin üzerine yazın).
Varsa `vuslat.db-wal` ve `vuslat.db-shm` dosyalarını silin.

**Her şeyi sıfırlamak için:** Programı kapatın ve `%LOCALAPPDATA%\Vuslat GSM` klasöründeki `vuslat.db*` dosyalarını silin.

---

## Geliştirici notları

```
npm run baslat                                   # geliştirme modunda aç (güncelleme kapalı)
npm run yayinla -- patch "Yenilik notları"        # yeni sürüm yayınla (minor / major / x.y.z da olur)
npm run yayinla -- patch "..." --yerel           # GitHub'a yüklemeden sadece paketle
npm run dist                                     # Electron .exe (Akıllı Uygulama Denetimi kapalıysa)
```

**Yayın akışı:** `yayinla` sırasıyla şunları yapar: sürüm numarasını artırır, sözdizimini ve veri silen göç olup olmadığını kontrol eder,
`server/ public/ launcher/` klasörlerini `tar.gz` olarak paketler, SHA-256 hesaplar, Ed25519 ile imzalar (`latest.json`),
git commit, etiket ve push yapar, son olarak GitHub Release oluşturur.

**İmza anahtarı:** `%USERPROFILE%\.vuslat-gsm\imza-anahtari.pem`. **Mutlaka yedekleyin** (USB / şifreli bulut).
Kaybolursa kurulu programlar yeni güncellemeleri kabul etmez ve kurulumun yeniden yapılması gerekir. Asla depoya koymayın.

**Veritabanı değişikliği:** `server/db.js` içindeki `MIGRATIONS` listesine bir sonraki numarayla ekleyin.
Sadece ekleyici değişiklikler yapın, örn. `{ v: 2, up: () => addColumn('products', 'image', 'TEXT') }`.

**Kurulu düzen** (`%LOCALAPPDATA%\Vuslat GSM\uygulama`): `baslat.mjs` (başlatıcı/güncelleyici), `node\node.exe`,
`surumler\<sürüm>\` (etkin ve bir önceki sürüm), `durum.json`. Günlük: `%LOCALAPPDATA%\Vuslat GSM\baslatici.log`.

- `server/`: Node.js + yerleşik SQLite (node:sqlite) API sunucusu
- `public/`: arayüz (saf JS modülleri, `public/js/fx` = 3D efektler, three.js `public/vendor` altında)
- `electron/`: masaüstü penceresi, özel başlık çubuğu
