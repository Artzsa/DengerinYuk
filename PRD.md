# PRD - APP LISTENING FLASHCARD ANAK
**Nama Produk:** DengarYuk
**Versi:** PRD v1.1 - MVP (revisi: konten, monetisasi, keamanan, aksesibilitas)
**Referensi:** IG @noerkholifah_hermanto - 1.060 Kartu Listening FlashCard Rp29.000
**Tanggal:** 9 Desember 2026

---

## 0. Keputusan MVP (revisi v1.1)

| Keputusan | Nilai | Alasan |
| --- | --- | --- |
| Kartu gratis | **20 kartu total** per pengguna (bukan per kategori) | Alur paywall konsisten di seluruh dokumen & lebih cepat teruji |
| Audio soal | **Di-pre-generate** saat produksi | Biaya sekali, cocok dengan harga sekali bayar, bisa diputar tanpa koneksi |
| Konten saat launch | **200 kartu** | Sesuai roadmap 6 minggu; 860 sisanya diproduksi bertahap |
| Platform | Flutter (Android + iOS) — **masih rekomendasi, belum keputusan final** | Perlu konfirmasi sebelum install dependensi |

Angka 1.060 kartu adalah **target akhir**, bukan janji saat launch. Semua teks paywall dan UI mengikuti angka 200.

## 1. Bedah Produk Asli

### Kenapa Laku?
- **Problem:** Ortu bingung stimulasi anak 5-8 tahun tanpa screen time pasif.
- **Solusi Lama:** Flashcard kertas, mahal, gampang hilang, harus print.
- **Solusi Baru:** Kartu digital di HP, ortu bacain, anak jawab. Interaksi 2 arah.
- **Harga:** Rp29.000 sekali bayar, dapet 1.060 kartu. Psikologis murah.

### Kelemahan Produk Asli (Celah Buat App Kita)
- Cuma file PDF / gambar, gak ada audio otomatis
- Gak ada tracking progress anak
- Gak ada gamifikasi, anak gampang bosen
- Gak bisa random / shuffle otomatis
- Ortu harus bacain terus, capek

### Peluang App Kita
Bikin jadi app beneran yang ada suaranya, ada skor, ada level, ada laporan ortu.

---

## 2. Tujuan Produk

- **Visi:** Jadi app stimulasi listening & logika anak 5-8 tahun No.1 di Indonesia.
- **Misi MVP:** Ortu buka app, pilih tema, pencet play, anak dengerin soal + jawab, app kasih feedback.
- **Target MVP:** 1.000 user bayar di 3 bulan pertama, harga Rp29.000 - Rp49.000 sekali bayar.
- **Catatan target:** dengan asumsi konversi 8% (§9), angka ini mensyaratkan ≈12.500 unduhan dalam 3 bulan. Rencana akuisisi belum ditentukan — ini target, bukan prediksi.

---

## 3. Target User

| Persona | Detail |
| --- | --- |
| Ortu Utama | Ibu 25-38 tahun, anak TK - SD kelas 2, aktif di IG / TikTok |
| Anak | Usia 5-8 tahun, belum lancar baca, suka tebak-tebakan |
| Ortu Kedua | Guru PAUD / SD, butuh bahan ajar listening di kelas |

---

## 4. Fitur Utama - MVP

### A. Mode Anak
- Home Anak: 6 kategori besar pake ikon gede, warna cerah
- Play Card: 1 kartu = 1 soal. Gambar + tombol speaker. Audio **di-pre-generate** (TTS id-ID) dengan gaya ramah anak
- **Jawab — 3 tipe soal:**
  - `PILIH_GAMBAR`: 3 pilihan ilustrasi, anak mengetuk satu.
  - `YA_TIDAK`: dua tombol besar "Ya" / "Tidak".
  - `LISAN`: anak menjawab dengan suara, orang tua menekan **Benar / Salah**. **Mode opsional**, bukan default — agar orang tua tidak kembali membacakan setiap kartu (lihat celah di §1).
- Feedback: Benar = "Yeay! Betul!" + confetti + bintang. Salah = "Yuk coba lagi" + hint. Confetti & goyangan dinonaktifkan saat `reduced motion` (§10).
- Streak & Bintang: Kumpulin bintang, buka badge baru

### B. Mode Ortu
- Dashboard Ortu: Liat anak udah main berapa kartu, berapa benar, tema mana yang lemah
- Atur Level: Level 1 (5-6 thn), Level 2 (7-8 thn)
- Lock Mode: Anak gak bisa keluar ke menu beli tanpa PIN ortu

### C. Konten — target akhir 1.060 kartu (MVP: 200 kartu)
- **Matematika:** 250 kartu - Penjumlahan, pengurangan, perbandingan
- **Memory:** 200 kartu - Ingat ciri, ingat urutan cerita
- **Logika:** 200 kartu - Cari yang janggal, sebab-akibat
- **Nilai Kehidupan:** 150 kartu - Empati, jujur, berbagi
- **Kemandirian:** 130 kartu - Minta tolong, berani ngomong
- **Keamanan:** 130 kartu - Bahaya kolam, orang asing, jalan raya

> **Keputusan revisi:** 1.060 adalah target akhir. Paywall saat launch **tidak boleh** menjanjikan 1.060 kartu — lihat §8 untuk rencana produksi bertahap.

### Struktur 1 Kartu
- ID: MAT-001
- Judul: Apel Ibu
- Soal Teks: Ibu punya 4 apel, yang baru ada 3, kurang berapa?
- Audio Script: Sama kayak teks, gaya cerita
- Gambar: Ilustrasi apel
- Pilihan Jawaban: 1, 2, 3
- Jawaban Benar: 1
- Tipe Jawaban: `PILIH_GAMBAR` | `YA_TIDAK` | `LISAN`
- Pembahasan: Karena 4 - 3 = 1
- Level: 1

---

## 5. User Flow

### Flow 1 - Pertama Kali Buka
Splash > Pilih Umur Anak > Pilih Nama Anak > Pilih Tema > Langsung Main (**20 kartu gratis total**, diambil dari 20 kartu pertama Matematika)

### Flow 2 - Main
Pilih Kategori > Pilih Play Random / Urut > Dengerin Soal > Jawab > Feedback > Kartu Berikutnya > Dapat Bintang

- Tombol jawaban mengikuti `Tipe Jawaban` pada kartu (§4).
- State tambahan: audio memuat → indikator; audio gagal → tombol "Dengerin Lagi" + teks soal tetap tampil; perangkat offline → audio yang sudah terunduh tetap bisa diputar.
- Teks soal adalah pendamping audio untuk orang tua, bukan satu-satunya sumber — anak usia 5–8 belum lancar baca.

### Flow 3 - Beli
Habis 20 kartu gratis > Muncul Paywall "Buka 200 Kartu Cuma Rp29.000" > Bayar via QRIS / VA > **receipt diverifikasi di backend** > Konten terbuka

- Gagal bayar: pesan "Pembayaran belum berhasil. Coba lagi." + tombol ulang. Akses **tidak** dibuka hanya karena client mengklaim sukses.

---

## 6. Tech Stack & Kebutuhan Teknis

- **App:** Flutter (Android + iOS sekali coding) — **rekomendasi, belum keputusan final**.
- **Backend:** Supabase atau Firebase — menyimpan progress, receipt pembayaran, dan validasi PIN.
- **Payment:** Midtrans atau Xendit (QRIS, VA, E-Wallet). **Verifikasi receipt wajib di backend**, bukan client-only.
- **Audio:** Semua audio script di-**pre-generate** sekali saat produksi (TTS id-ID). File dibundel/unduh sekali; TTS runtime **tidak dipakai di MVP** karena biaya per pemutaran vs model sekali bayar.
- **Gambar:** AI generate + ilustrator, 1 gaya konsisten.
- **Keamanan & privasi:** PIN orang tua divalidasi di server; data anak (nama, umur, progress) memerlukan persetujuan orang tua dan penanganan sesuai UU PDP.

---

## 7. Monetisasi

- **Model:** Freemium + One-time Purchase
- **Gratis:** 20 kartu total untuk nyoba (bukan per kategori)
- **Bayar:** Rp29.000 sekali bayar, buka 200 kartu yang tersedia saat launch + update konten bulanannya. Target 1.060 kartu dicapai bertahap (§8).
- **Biaya:** audio di-pre-generate sekali; tidak ada biaya TTS per pemutaran.
- **Upsell V2:** Paket cerita baru Rp19.000 / bulan, Paket guru Rp99.000 untuk 30 murid

---

## 8. Roadmap

### MVP — 6 minggu

- **Minggu 1-2:** Finalisasi 200 kartu pertama (teks + audio pre-generate + ilustrasi) + desain UI.
- **Minggu 3-4:** Coding MVP — Play, 3 tipe jawaban, Bintang, Paywall, verifikasi pembayaran di backend.
- **Minggu 5:** Beta test ke 20 orang tua (uji alur anak, PIN, pembayaran sandbox).
- **Minggu 6:** Launch di Play Store + konten IG/TikTok. Paywall menjanjikan 200 kartu.

### Pasca-launch — target 1.060 kartu

- **Batch 2–6:** +860 kartu secara bertahap (≈172 kartu per batch). Jadwal pasti dan penulis/ilustrator belum ditentukan; tiap batch menjadi isi update bulanannya.
- **V2:** Mode Cerita Bersambung, Laporan Mingguan PDF, Multi-anak 1 akun.

---

## 9. KPI Sukses

- Conversion: Download ke beli > 8%
- Retention: Anak balik main hari ke-7 > 30%
- Rating: Play Store > 4.7
- NPS Ortu: Ortu mau rekomendasiin ke grup WA sekolah

> Angka di atas adalah target, bukan hasil pengukuran. Belum ada data analytics pada saat PRD ini ditulis.

---

## 10. WIREFRAME & DESIGN SYSTEM

### Design System
- **Primary:** Kuning cerah #FFC93C
- **Secondary:** Biru langit #4D96FF
- **Background:** Krem susu #FFF9E6
- **Card:** Putih #FFFFFF
- **Text:** Hitam lembut #2B2B2B
- **Benar:** Hijau #6BCB77
- **Salah:** Orange lembut #FF9F45
- **Font:** Baloo 2 / Nunito Rounded
- **Bentuk:** Tombol & kartu radius 24px - 32px, shadow lembut hanya saat menumpuk (mis. overlay feedback)
- **Tombol Anak:** Minimal tinggi 72px, font minimal 22px

#### Aturan kontras (wajib)

Semua warna aksen di atas terang. Teks putih di atasnya gagal kontras (perkiraan: `#FFC93C` ≈1.5:1, `#4D96FF` ≈2.9:1, `#6BCB77` ≈2.0:1, `#FF9F45` ≈2.0:1). **Gunakan teks hitam lembut `#2B2B2B` di atas aksen** (≈7–9:1). Status tidak boleh hanya dibedakan warna — sertakan teks/ikon ("Betul" / "Coba lagi").

#### Token yang belum didefinisikan

- Tipografi: skala heading/body/small + line-height. Font Baloo 2 / Nunito Rounded perlu dicek lisensi & glyph Bahasa Indonesia sebelum dipakai.
- Spacing: skala 4/8/12/16/24/32/48px, dipakai konsisten.
- Radius: 24px kartu, 32px tombol anak — tidak untuk semua elemen tanpa alasan.
- Elevasi: hanya untuk lapisan yang benar-benar menumpuk.
- Motion: transisi ≤200ms. Confetti hanya untuk feedback benar dan **dinonaktifkan** saat `reduced motion`.
- Ukuran pengujian: HP sempit 320–375, HP umum 390–430, tablet 768–1024, desktop 1280–1440 CSS px.

#### Ikon & ilustrasi

Avatar hewan dan logo telinga-headset dibuat sebagai vektor/ilustrasi berkonsistensi satu gaya. **Jangan pakai emoji sebagai ikon** (lihat `DESIGN_SYSTEM.md`).

### Layar 1 - Splash Screen
- Background kuning #FFC93C
- Tengah: Logo telinga + headset lucu, nama "DengarYuk!"
- Bawah: Loading bar "Siap-siap dengerin..."
- Durasi: 1.5 detik

### Layar 2 - Onboarding (3 Slide)
- Slide 1: "Dengerin, Jawab, Jadi Pintar!" - 200 kartu soal buat anak 5-8 tahun (tambah tiap bulan)
- Slide 2: "Kumpulin Bintang, Buka Badge Baru!"
- Slide 3: "Ortu Bisa Liat Progress Anak"
- Tombol: "Mulai Petualangan!" + "Lewati"

### Layar 3 - Pilih Anak
- Judul: "Siapa yang mau main hari ini?"
- Card anak: Avatar bulat gede (8 avatar hewan), Nama, Umur
- Tombol: "+ Tambah Anak" + "Lanjut"

### Layar 4 - Home Anak
- Header: Avatar + "Halo, Kirana!" + "⭐ 120 Bintang". Kanan: Ikon Ortu (kunci)
- Banner: "Lanjutin Main Yuk! Matematika - Kartu 12/20" + Tombol Play (20 kartu gratis dari Matematika)
- Grid 2 kolom 6 kategori dengan progress bar

### Layar 5 - Play Card (Paling Penting)
- Atas: Tombol X kiri, Progress "Kartu 12/20" tengah, Bintang kanan
- Tengah: Gambar ilustrasi gede + Tombol Speaker GEDE 96px kuning + Teks soal + Tombol "Dengerin Lagi"
- Bawah: tombol jawaban mengikuti `Tipe Jawaban` — `PILIH_GAMBAR`: 3 gambar; `YA_TIDAK`: 2 tombol; `LISAN`: tombol "Benar"/"Salah" untuk orang tua (mode opsional). Tinggi 72px, font 28px.
- Feedback Benar: layar hijau, "YEAY! BETUL!" + tombol "Lanjut". Confetti hanya jika `reduced motion` tidak aktif.
- Feedback Salah: kartu goyang, orange, "Yuk Coba Lagi, Kamu Pasti Bisa!" + "Dengerin Lagi".
- State: audio memuat → indikator; audio gagal → "Dengerin Lagi" + teks tetap tampil; offline → audio terunduh tetap diputar. Tombol speaker kuning memakai ikon/teks hitam (lihat aturan kontras).

### Layar 6 - Hasil Sesi
- Piala gede, "Kamu Hebat!"
- Statistik: "18 Benar dari 20 Soal" + "Dapet 90 Bintang"
- Tombol: "Main Lagi" + "Balik ke Home"

### Layar 7 - Paywall
- Judul: "Buka Semua 200 Kartu!"
- Benefit: Semua kategori kebuka, Tanpa iklan, Laporan buat Bunda, Update tiap bulan
- Harga: Coret Rp99.000 -> Rp29.000 sekali bayar
- Tombol: "Buka Sekarang - Rp29.000"
- Payment: QRIS / GoPay / Transfer
- Gagal bayar: "Pembayaran belum berhasil. Coba lagi." — akses tetap tertutup sampai receipt terverifikasi di backend.

### Layar 8 - Dashboard Ortu (PIN)
- Minta PIN 4 digit
- Card: "Minggu ini main 45 menit, 120 kartu"
- Grafik batang: Benar per kategori
- List: "Tema yang perlu dilatih: Logika"
- Tombol: Atur Level, Tambah Anak, Keluar Mode Ortu

---

## 11. PROMPT BUAT AI CODING

```text
Baca AGENTS.md, PRD.md, dan standar yang dirujuk (DESIGN_SYSTEM.md,
FRONTEND_RULES.md, UI_UX_WORKFLOW.md, QUALITY_ASSURANCE.md).
Periksa repository tanpa mengubah file. Laporkan: stack & versi terdeteksi,
struktur direktori, konvensi yang ada, perintah lint/typecheck/test/build,
serta gap atau konflik terhadap standar. Jangan install dependensi atau
mengedit file pada langkah ini.

Setelah direview dan disetujui, bangun vertical slice pertama:
Layar 5 Play Card -> Feedback Benar/Salah -> Kartu berikutnya.
Siapkan data kartu contoh untuk 3 tipe jawaban (PILIH_GAMBAR,
YA_TIDAK, LISAN). Audio memakai file yang sudah di-pre-generate,
bukan TTS runtime. Semua state (loading, audio gagal, offline,
success, error) harus terlihat dan punya jalan keluar.

Sebelum selesai: jalankan perintah yang benar-benar ada di repo,
periksa UI yang ter-render pada ukuran HP sempit dan umum, cek
keyboard/fokus serta reduced motion, lalu laporkan buktinya.
Jangan klaim "production-ready" tanpa bukti.
```

---

## 12. Keputusan Terbuka & Asumsi

### Sudah diputuskan (revisi v1.1)

- 20 kartu gratis total; paywall muncul setelah kartu ke-20.
- Audio di-pre-generate saat produksi; tidak ada TTS runtime di MVP.
- MVP launch dengan 200 kartu; 860 sisanya lewat update bertahap.
- 20 kartu gratis diambil dari 20 kartu pertama Matematika (asumsi agar banner "Lanjutin Main" punya target jelas).

### Masih terbuka — perlu diputuskan sebelum implementasi

- Platform final: Flutter (Android + iOS) atau prototype web dulu untuk validasi alur.
- Backend final: Supabase vs Firebase.
- Payment gateway final: Midtrans vs Xendit.
- Produksi 860 kartu sisanya: penulis/ilustrator dan jadwal per batch.
- Lisensi & glyph font Baloo 2 / Nunito Rounded untuk Bahasa Indonesia.
- Target 1.000 pembeli / 3 bulan: asumsi, bukan prediksi; rencana akuisisi belum ada.

## 13. Acceptance Criteria MVP & State Inventory

### Acceptance criteria

- [ ] Pengguna baru memainkan 20 kartu gratis tanpa pembayaran, lalu melihat paywall di kartu ke-21.
- [ ] Ketiga tipe jawaban (`PILIH_GAMBAR`, `YA_TIDAK`, `LISAN`) bisa diselesaikan dan memberi feedback Benar/Salah.
- [ ] Audio pre-generate diputar dari tombol speaker; "Dengerin Lagi" bekerja; kegagalan putar punya fallback teks.
- [ ] Benar → "Yeay! Betul!" + bintang; salah → "Yuk coba lagi" + hint; keduanya punya tombol lanjut/ulang.
- [ ] Bintang & streak tersimpan dan tampil di Home Anak.
- [ ] Mode Ortu hanya masuk setelah PIN benar; PIN divalidasi di backend, bukan client-only.
- [ ] Pembayaran hanya membuka konten setelah receipt terverifikasi di backend.
- [ ] Dashboard Ortu menampilkan kartu dimainkan, jumlah benar/salah, dan tema yang perlu dilatih.
- [ ] Confetti dan goyangan kartu dinonaktifkan saat `reduced motion`.
- [ ] Tidak ada teks putih di atas warna aksen terang (§10).

### State inventory

| Layar | Loading | Empty | Error | Success / lanjut |
| --- | --- | --- | --- | --- |
| Home Anak | Memuat progress | Belum ada anak profil | Gagal memuat → "Coba lagi" | Banner lanjut main + grid kategori |
| Play Card | Audio memuat | — | Audio gagal → "Dengerin Lagi" + teks | Feedback → kartu berikutnya |
| Hasil Sesi | — | — | — | Main Lagi / Balik ke Home |
| Paywall | Memuat harga | — | Gagal bayar → "Coba lagi", akses tertutup | Konten terbuka setelah verifikasi |
| Dashboard Ortu | Memuat laporan | Belum ada sesi | PIN salah / gagal memuat → "Coba lagi" | Grafik + tema yang perlu dilatih |
