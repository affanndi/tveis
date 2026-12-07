# Tveis

Semua tools dalam satu aplikasi — versi **Android (APK)** dan **Web**.

| Bagian | Isi |
|---|---|
| **Download** | Video, foto, dan audio tanpa watermark dari TikTok, Douyin, Instagram (post/reel), YouTube*, X/Twitter, Facebook, RedNote (Xiaohongshu), Pinterest, Threads, Reddit, Bilibili, Vimeo, Bluesky, dan link video/gambar umum. Bisa "Bagikan" link langsung dari aplikasi sosmed ke Tveis. |
| **Profil** | Lihat profil publik Instagram, TikTok, X, YouTube, GitHub, Reddit cukup dengan username (tanpa login): foto profil HD, bio, pengikut, postingan terbaru. |
| **Gambar** | Kompres ke ukuran pas (KB), hapus objek, lokasi & info foto (EXIF), hapus latar (AI), edit & filter, sensor/blur, meme, kompres, HD-kan, potong & putar, ubah format, watermark, kolase, foto penuh IG, potong grid IG, palet & kode warna, hapus metadata GPS. |
| **Video & audio** | Rekam layar, rekam suara, kompres, HD-kan, potong video, video → GIF, ambil foto dari video, video → MP3, potong audio, teks ke suara, thumbnail YouTube. |
| **PDF** | Kompres, gabung, pisah, atur halaman, nomor halaman, watermark, tanda tangan, PDF → gambar, gambar → PDF. |
| **Teks & lainnya** | Buat & pindai QR code, pembuat password, alat teks (hitung kata, ubah huruf), gambar ⇄ Base64. |
| **Akun** | Daftar dengan email + kode verifikasi, masuk pakai username/email, lupa password lewat kode email, dashboard paket (Gratis/Pro), tukar kode hadiah. |
| **Pelajar & mahasiswa** | Teks jadi tulisan tangan, terjemahan cepat, ringkas teks, foto ke teks (OCR), scan dokumen ke PDF, kalkulator IPK, daftar pustaka (APA/IEEE/Harvard/MLA), timer belajar, konversi satuan, tanda tangan digital, pas foto siap cetak, hitung tanggal & umur. |
| **Kerja & dokumen** | Template surat (izin, lamaran, resign, permohonan), CV ATS PDF, kartu nama QR (vCard). |
| **UMKM & usaha** | Nota/invoice PDF, kwitansi + terbilang, HPP & harga jual, diskon/PPN/persen, link & QR WhatsApp, angka ke terbilang, barcode produk. |
| **Hitung & keuangan** | Tagihan listrik, biaya bensin, patungan/split bill, kalkulator ilmiah, cicilan & kredit, zakat, BMI, kurs mata uang. |
| **Sehari-hari** | Kalender Hijriah, weton Jawa, jadwal sholat, undian & bagi kelompok, stopwatch & timer, catatan, QR WiFi, teks keren untuk bio. |
| **Perangkat & internet** | Cek password bocor, waterpass digital, info perangkat (model, RAM, CPU, GPU, baterai, IP), tes kecepatan internet, tes layar, alat developer. |
| **Beli Pro (QRIS)** | Pilih paket → bayar QRIS bernominal unik (ShopeePay, GoPay, OVO, DANA, m-banking) → ketuk "Saya sudah bayar" → Pro aktif begitu admin konfirmasi. Ada flash sale dengan hitung mundur. |
| **Admin** | Atur akses tiap fitur (Gratis/Member/Pro), konfirmasi pembayaran & pendapatan, atur harga paket + flash sale + QRIS, statistik pengguna, hadiahkan Pro (7 hari–selamanya), kode hadiah, promo Pro untuk semua, pengumuman, nonaktifkan/reset/hapus akun, log aktivitas. |

Semua alat gambar/video/PDF diproses **di perangkat**, file tidak diunggah ke mana pun.

\* YouTube diambil langsung dari HP, jadi hanya jalan di **APK** (atau di web kalau kamu punya instance cobalt sendiri, lihat bawah).

---

## Musik, sensor & seru (baru)
- Tuner gitar/ukulele/bass, pengukur kebisingan (dB), metronom, tes pendengaran, kamera deteksi warna, cek kekuatan password, senter & SOS, penggaris layar, tes refleks, roda putar, cek plat nomor daerah, teleprompter, kalkulator THR, target nabung & dana darurat.

## Keamanan & privasi
- Cek kebocoran data email, cek link penipuan (phishing/APK undangan palsu), cek foto editan (forensik ELA), email sementara, brankas enkripsi AES-256, pesan rahasia di gambar, lacak IP & domain.
- Juga: cek operator nomor HP, arah kiblat & kompas, kode Morse, tes mengetik, foto jadi sketsa/kartun, QR estetik + logo, pemendek link.

## 1. Pasang backend Google Apps Script

1. Buka project Apps Script kamu di <https://script.google.com>.
2. Hapus isi `Code.gs`, lalu tempel seluruh isi file [`apps-script/Code.gs`](apps-script/Code.gs).
3. Pilih fungsi **`tesIzin`** di toolbar → **Run** → izinkan akses (diperlukan untuk mengambil data dari internet).
4. **Deploy → New deployment →** ikon gerigi → **Web app**
   - *Execute as*: **Me**
   - *Who has access*: **Anyone**
5. Salin **Web app URL** (berakhiran `/exec`).
6. Tempel URL itu ke `config.json` di repo ini pada `"backendUrl"` (edit lewat web GitHub). Semua HP & web langsung memakai URL baru tanpa build ulang.

7. **Admin**: dashboard admin hanya terbuka untuk akun Tveis yang memakai email **azzamfandy6@gmail.com** (sudah diverifikasi dengan kode email). Daftar akun di aplikasi dengan email itu, atau tambahkan email itu di Akun. Untuk mengganti pemilik, ubah `OWNER_EMAIL` di `Code.gs`.

8. Jalankan fungsi **`tesIzin`** sekali dan izinkan akses email. Dibutuhkan untuk mengirim kode daftar/lupa password dan notifikasi pesanan. Email dikirim dari akun Google pemilik Apps Script dengan nama pengirim "Tveis" (kuota Gmail biasa ±100 email/hari).

### Pembayaran QRIS

QRIS statis tidak mengirim notifikasi ke server, jadi Tveis memakai **nominal unik**: tiap pesanan = harga paket + kode 1–499 (mis. Rp15.000 → Rp15.137), dan aplikasi menampilkan QRIS dengan nominal itu sudah terisi (tetap bertipe statis, karena ShopeePay menolak QR dinamis buatan sendiri dengan pesan "pesanan kedaluwarsa"). Ada juga pilihan **QR tanpa nominal** sebagai cadangan. Pembeli bayar → ketuk "Saya sudah bayar" → kamu dapat email + tanda merah di menu Admin → cocokkan nominal di mutasi ShopeePay → **Admin → Pembayaran → Konfirmasi lunas** → Pro langsung aktif dan layar pembeli terbuka otomatis. Pesanan tanpa klaim bayar kedaluwarsa setelah 24 jam. Harga, flash sale, dan QRIS diatur di **Admin → Harga & flash sale**.

### Paket akun

| Paket | Cara dapat | Isi |
|---|---|---|
| Tamu | tanpa login | Fitur yang diatur **Gratis** |
| Member (gratis) | daftar dengan email | + fitur **Member** (bawaan: Profil, OCR) |
| Pro | beli lewat QRIS, hadiah admin, kode hadiah, promo, atau Pro sambutan | + fitur **Pro** (bawaan: HD gambar/video, potong video & audio, MP3, kolase, gabung PDF) |

Semua bisa diubah di **Admin → Fitur**.
| Admin | hanya akun dengan email pemilik (`OWNER_EMAIL`) | Selalu Pro + dashboard admin |

Data akun, kode, dan pengaturan disimpan di Script Properties (batas ±500 KB ≈ ±1.000 akun). Pengecekan Pro untuk alat dilakukan di aplikasi (alat berjalan di perangkat); fitur server seperti "Profil" dicek di server.

> Setiap kali mengubah `Code.gs`, pilih **Deploy → Manage deployments → Edit → Version: New version**, supaya URL tetap sama.

## 2. Dapatkan APK

Setiap push ke `main`, workflow **Build APK** berjalan otomatis (± 3–5 menit).
Setelah centang hijau, buka **Releases** → unduh `Tveis-1.0.X.apk` → buka di HP → izinkan "Instal dari sumber ini".

Kalau build gagal, detail error otomatis dibuat sebagai **Issue** di repo.

Aplikasi mengecek versi baru dari Releases tiap dibuka; tombol "Perbarui" muncul di halaman Akun.

## 3. Versi web (GitHub Pages)

1. Repo → **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. Buka tab **Actions → Deploy web → Run workflow** (atau push apa saja).
3. Web aktif di `https://affanndi.github.io/tveis/`.

## Catatan teknis

- **Di APK**, permintaan dikirim langsung dari HP (IP rumahan/seluler jarang diblokir), lalu jatuh ke server Apps Script kalau gagal. **Di web**, semua lewat server Apps Script karena browser membatasi CORS.
- **Instagram** sering membatasi server Google; kalau "Profil" IG gagal di web, coba di APK.
- **YouTube**: klien pemutar diambil dari `playerClients` di `config.json` (sama seperti Fayles). Kalau YouTube berubah, cukup update nilai itu. Video+suara dari YouTube maksimal 360p; resolusi lebih tinggi tersedia sebagai video tanpa suara + audio terpisah.
- **cobalt (opsional)**: untuk SoundCloud, Vimeo, Twitch, Bilibili, dll., atau YouTube di versi web, pasang instance [cobalt](https://github.com/imputnet/cobalt) milikmu sendiri lalu isi `"cobaltInstances": ["https://cobalt.domainmu.com"]` di `config.json`, atau Script property `COBALT_INSTANCES` (`url|apikey`).
- Kompres/HD video memakai perekam bawaan browser: diproses secepat video diputar. Hasilnya MP4 di Android/Chrome terbaru, atau WEBM di perangkat lama.
- Kunci tanda tangan APK (`app/tveis.jks.b64`, sandi `tveis123`) disertakan supaya APK baru bisa memperbarui yang lama tanpa uninstall. Ganti dengan kunci sendiri kalau mau dibagikan ke publik.

## Struktur

```
web/            aplikasi (HTML/CSS/JS) — dipakai web & dibundel ke APK
apps-script/    backend Google Apps Script (Code.gs)
app/            pembungkus Android (WebView + unduhan + share)
config.json     URL server, instance cobalt, klien YouTube (dibaca saat app dibuka)
ci/vendor.sh    unduh pustaka PDF/MP3/QR untuk mode offline
```

Gunakan untuk konten milikmu atau yang boleh diunduh, dan hormati hak cipta serta privasi orang lain. Ini memakai API tidak resmi yang bisa berubah sewaktu-waktu.
