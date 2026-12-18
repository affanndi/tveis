# AffanStore

Gunakan proyek Apps Script mandiri milik pemilik toko. Jangan gabungkan Code.gs dengan server Tveis. Tempel Code.gs di editor Apps Script. Daftarkan GitHub OAuth App dengan Homepage dan Authorization callback URL https://affanndi.github.io/tveis/store/ (termasuk garis miring akhir). Isi Script Properties CLIENT_ID dan CLIENT_SECRET. Jangan taruh secret di GitHub, HTML, atau chat.

Deploy sebagai Web App, dijalankan sebagai pemilik, akses Anyone. Setujui izin Drive, MailApp dan koneksi ke GitHub. Masukkan URL /exec pada apiURL di web/store/index.html. Login GitHub pemilik, tambah produk per durasi dan cek stok. Toko awalnya tutup. Uji QR di aplikasi penyedia sebelum peluncuran. QR statis dengan nominal tambahan dapat ditolak atau nominalnya diabaikan. Tidak ada webhook bank. Cocokkan mutasi, waktu, nominal dan referensi unik sebelum menyetujui. Jangan pakai bukti yang sama dua kali.

Database JSON dan bukti JPEG berada di Drive pemilik. Jangan bagikan file. Simpan cadangan dan arsipkan berkala sebelum JSON mencapai 10 MB. Tinjau serta hapus bukti yang tidak diperlukan sesuai kewajiban penyimpanan yang berlaku. MailApp bergantung kuota. Jika email gagal, pesanan tetap di dashboard. Akses pelanggan ke status disimpan di browser perangkat pemesan. WhatsApp membutuhkan klik kirim oleh pelanggan.

Uji dari folder ini dengan node verify.cjs dan salinan web/store/index.html di lokasi aslinya. Uji memakai layanan tiruan tanpa transaksi, email atau file Drive asli.
