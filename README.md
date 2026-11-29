# Toko online (Vercel + Supabase)

1. Supabase: buat project, buka SQL Editor, jalankan isi `schema.sql`.
2. Google Sheets: buat spreadsheet, buat Service Account di Google Cloud (aktifkan Sheets API), download JSON-nya, lalu share spreadsheet ke email service account itu (Editor).
3. Ganti `public/qris.png` dengan gambar QRIS-mu.
4. Push semua file ke GitHub, import repo di Vercel.
5. Di Vercel, Settings > Environment Variables:
   - SUPABASE_URL
   - SUPABASE_SERVICE_KEY (service_role key, jangan dibagikan)
   - ADMIN_PASSWORD (pakai yang panjang)
   - GOOGLE_SERVICE_ACCOUNT (isi seluruh JSON-nya)
   - SHEET_ID (bagian panjang di URL spreadsheet)
6. Redeploy. Toko di `/`, admin di `/admin.html`.

## Update performa (WAJIB)
1. Jalankan `migration.sql` sekali di Supabase SQL Editor.
2. `vercel.json` sudah mengarahkan fungsi ke Singapura (sin1). Pastikan project Supabase juga di region Singapore (ap-southeast-1); kalau di US, tiap request terasa lambat dan tidak bisa diubah tanpa membuat project baru.
3. Upload ulang foto produk tidak perlu: foto lama otomatis tetap tampil.

## Update 2 (WAJIB, urutan)
1. Supabase SQL Editor: jalankan `migration.sql` (kalau belum), lalu `migration2.sql`.
2. Hapus pesanan uji coba sebelum jualan sungguhan (stok dikurangi saat pesanan MASUK, bukan saat lunas).
3. Push ke GitHub, tunggu Vercel deploy.
4. Buka `/admin.html` > Pengaturan: isi link grup WhatsApp dan upload QRIS.
5. Isi baris pertama Google Sheets kosong saja; header dibuat otomatis. Data 1 baris per item (mudah dibuat pivot rekap produksi).

## Update 3: mode ganda SATSET + KATRESNAN (satu repo, satu Supabase, satu Vercel)
1. Supabase SQL Editor: jalankan `migration3_store.sql` sekali (setelah migration & migration2). Data lama otomatis jadi milik SATSET.
2. Push semua file ke GitHub, tunggu Vercel deploy. Environment variable tidak berubah. Opsional: `SHEET_ID_KATRESNAN` kalau KATRESNAN mau spreadsheet sendiri (kalau kosong, otomatis dibuat tab `KATRESNAN` di spreadsheet SATSET).
3. Toko SATSET di `/`, toko KATRESNAN di `/katresnan`. Admin tetap di `/admin.html`, ganti mode lewat tombol SATSET / KATRESNAN di bagian atas.
4. Tiap mode punya produk, klaster, pesanan, rekap, stok, link WA, dan QRIS sendiri. Isi dulu Pengaturan (WA + QRIS) saat masuk mode KATRESNAN.
5. Nama, warna, teks, dan nomor WA toko ada di bagian `THEMES` di atas `public/index.html`. Logo KATRESNAN: ganti file `public/katresnan-logo.png`.

## Tampilan KATRESNAN (`/katresnan`)
- Tema gelap (coklat/teal/emas), splash "KATRESNAN" dengan tombol Mulai putih, lalu tanaman tumbuh + kupu-kupu (~2,4 detik).
- Produk tampil 2 kolom; tombol Order membuka pilihan varian. Keranjang, chat admin, dan cek pesanan ada di pojok atas.
- Musik: YouTube embed (`THEMES.katresnan.music.yt` di `public/index.html`). Pakai file sendiri: taruh di `public/` dan isi `file:'/musik.mp3'`.
