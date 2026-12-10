# DengarYuk — Web + Node/SQLite

Prototipe aplikasi listening flashcard anak usia 5–8 tahun. Frontend React/Vite memakai API Node lokal dengan database SQLite (`node:sqlite`), bukan lagi `localStorage` sebagai sumber data utama.

## Menjalankan

```bash
npm install
npm run dev
```

`npm run dev` menjalankan dua proses:

- API + server statis: `http://127.0.0.1:8787`
- Vite: `http://127.0.0.1:5173` (mem-proxy `/api` ke API)

Perintah lain:

```bash
npm run build
npm run start        # production: API + file dist pada port 8787
npm test
npm run typecheck
```

Node 22.23.5 terpakai saat pengembangan. Tidak ada paket database eksternal; server memakai modul bawaan `node:sqlite`.

## Akun

### Orang tua

Daftar/masuk dari Home. Registrasi membuat satu profil anak default; anak tambahan bisa dibuat di Mode Ortu.

### Admin lokal

Database lokal ini sudah dibuatkan satu akun admin demo:

- Email: `admin@dengaryuk.local`
- Password: `demo1234`

Akun itu hanya untuk database lokal pengembangan. Untuk membuat ulang pada database kosong:

```powershell
$env:ADMIN_EMAIL='admin@dengaryuk.local'
$env:ADMIN_PASSWORD='demo1234'
npm run admin:create
```

Di bash:

```bash
ADMIN_EMAIL='admin@dengaryuk.local' ADMIN_PASSWORD='demo1234' npm run admin:create
```

`ADMIN_PASSWORD` minimal 8 karakter. Password tidak disimpan sebagai teks asli; yang disimpan adalah hash `scrypt`.

Keamanan sesi: verifikasi password/PIN memakai scrypt async (tidak memblokir event loop) dengan hash dummy untuk email yang tidak terdaftar (anti-enumerasi timing); percobaan gagal yang sama dibatasi 10×/15 menit per IP+subjek dan **tersimpan di database** (`rate_attempts`, termasuk kegagalan register duplikat); hanya satu sesi login dan satu sesi unlock PIN yang aktif per pengguna (login baru mencabut sesi lama); cookie sesi `HttpOnly; SameSite=Lax` dan `Secure` otomatis aktif bila `COOKIE_SECURE=true` atau `NODE_ENV=production`. Registrasi bersifat atomik (user + profil anak dalam satu transaksi). Jawaban hanya diterima untuk kartu yang termasuk dalam sesi (`card_ids_json`), dan sesi tanpa satu jawaban pun tidak dapat diselesaikan. Status webhook pembayaran bersifat monoton: setelah `paid`, hanya `refunded` yang dapat mengubahnya (notifikasi tak berurutan tidak mencabut akses).

## Database

File default: `web/data/dengaryuk.db` (WAL mode). File database, `-wal`, dan `-shm` diabaikan Git melalui `.gitignore`.

| Tabel | Fungsi |
| --- | --- |
| `users` | Akun orang tua/admin, hash password, hash PIN |
| `auth_sessions` | Session login dan unlock PIN |
| `children` | Profil anak milik orang tua |
| `categories` | 6 materi dan target jumlah kartu PRD |
| `cards` | Soal, audio, pilihan, jawaban benar, pembahasan, ilustrasi, status terbit |
| `card_progress` | Percobaan, benar/salah, mastered, dan bintang per anak per kartu |
| `sessions` | Sesi bermain per anak/kategori |
| `session_answers` | Setiap percobaan jawaban |
| `purchases` | Transaksi gateway pembayaran |
| `entitlements` | Hak akses setelah pembelian terverifikasi |

Seed awal berisi **600 kartu: 100 kartu untuk masing-masing Matematika, Memory, Logika, Nilai Kehidupan, Kemandirian, dan Keamanan**. Kartu lama direvisi dan kartu baru dihasilkan secara deterministik oleh `server/generateSeed.mjs` dengan validasi jumlah per kategori, keunikan soal, pilihan, dan ilustrasi. Sumber seed server adalah `server/seedCards.json`. Setiap sesi bermain mengambil maksimal 10 kartu yang belum dikuasai.

Untuk mengembalikan database lokal ke seed:

1. Hentikan server.
2. Hapus `web/data/dengaryuk.db`, `web/data/dengaryuk.db-wal`, dan `web/data/dengaryuk.db-shm`.
3. Jalankan `npm run dev`.
4. Buat ulang admin dengan `npm run admin:create` bila diperlukan.

## Alur utama

- Home memuat kategori dan progres dari API.
- Setelah orang tua masuk dan profil anak dipilih, tombol tema membuat sesi di server.
- API sesi mengembalikan kartu publik **tanpa** `correctAnswer` dan tanpa pembahasan.
- Setiap pilihan dikirim ke server. Server menilai, mencatat percobaan, menghitung bintang, memperbarui progres, lalu mengembalikan pembahasan.
- Jawaban salah tetap bisa dicoba lagi pada kartu yang sama dengan urutan pilihan yang sama.
- Mode Ortu memakai PIN 4 digit yang diverifikasi server. Dashboard menampilkan total progres dan tema dengan ketepatan terendah. Dari Dashboard Ortu, orang tua juga dapat mengaktifkan **mode senyap per anak**: aplikasi tidak membacakan soal atau suara jawaban, tombol speaker disembunyikan, dan teks soal tetap tampil untuk dibacakan orang tua.
- Admin yang masuk sebagai role `admin` bisa membuat, mengubah, menghapus, menerbitkan/menyembunyikan kartu, dan memulihkan seed.
- Admin juga bisa **Export Excel** dan **Import Excel** dari halaman Kelola Kartu. Export menghasilkan `.xlsx` (sheet `Kartu` + `Petunjuk`) dari database server sesuai filter aktif; satu baris = satu kartu, kolom `options` dipisah `|`. Import menampilkan pratinjau validasi per baris sebelum diterapkan, dengan mode perbarui berdasarkan ID atau hanya kartu baru; import tidak menghapus kartu yang tidak ada di file, dan baris invalid menggagalkan seluruh import tanpa mengubah data. Kosongkan `audioUrl` agar MP3 dibuat otomatis oleh server.
- **Kuis Harian** di Home anak: satu sesi `daily` berisi tepat 10 soal acak yang deterministik per anak + tanggal (zona waktu Asia/Jakarta), mengutamakan kartu yang belum dikuasai, dan menghormati entitlement (pengguna gratis hanya dari 20 kartu gratis). Daftar kartu kuis tersimpan di sesi (`card_ids_json`) sehingga dibuka ulang pada hari yang sama tetap soal yang sama. Kuis Harian berjalan sebagai **ujian**: satu soal hanya bisa dijawab satu kali (pilihan langsung terkunci setelah menjawab, ditegakkan juga di server dengan `409`), jawaban salah menampilkan pembahasan singkat lalu **lanjut ke soal berikutnya** — tidak ada percobaan ulang seperti sesi biasa. Hasil akhir menampilkan **skor persen** (`correct/total`), **penilaian bintang 1–3** (9–10 benar = 3 bintang, 6–8 benar = 2 bintang, di bawah itu 1 bintang karena kuis selesai), dan **ringkasan jawaban per soal** (Benar/Salah) di layar “Kuis Harian Selesai!” tanpa tombol Main Lagi; skor tersimpan di sesi (`correct_count`/`cards_played` dari server) sehingga tetap tampil di banner Home (“Skor kamu hari ini …”) dan Dashboard Ortu setelah kuis selesai. Setelah selesai, kuis hari itu terkunci sampai besok; streak dihitung dari hari selesai berturut-turut dan tampil di Home serta Dashboard Ortu. Endpoint: `POST /api/children/:id/daily-quiz`, `GET /api/children/:id/daily`.
- **Mode Bahasa Inggris per anak** (Fase 1+2, **dibekukan**): sakelar “Bahasa soal” di Dashboard Ortu untuk sementara disembunyikan sehingga tidak dapat diaktifkan dari UI; dukungan server (`children.language_mode`, default `id`), kamus UI, dan konten Inggris yang sudah jadi dipertahankan di kode/database agar dapat dihidupkan kembali tanpa pengerjaan ulang. Layar anak (Home, Play, Result, Paywall) memakai kamus UI `src/i18n.ts`; nama kategori dan label pilihan benda ikut diterjemahkan (kunci jawaban internal tetap `kind:count`). Server mengirim teks soal/audio/pembahasan versi Inggris dari kolom `question_en`/`audio_text_en`/`explanation_en`/`audio_url_en` bila bahasa anak `en` (kartu tanpa teks Inggris jatuh ke Bahasa Indonesia). Konten Inggris tersedia untuk **Matematika + Memory (200 kartu)**: generator menerjemahkan pola templatnya secara terprogram (`server/generateSeed.mjs`, dengan audit sisa bahasa Indonesia di validasi seed) dan `npm run generate:audio:en` membuat MP3 Inggrisnya (`public/audio/cards-en/`, voice `en-US-AriaNeural`) plus feedback Inggris (`public/audio/feedback-en/`: “You are right!” / “Oops, that's wrong!”). Fallback TTS browser memakai `en-US` saat bahasa Inggris aktif. Mode Silent tetap mematikan semua suara di kedua bahasa, dan skor/progres tidak berubah hanya karena bahasa. Field Inggris di drawer Admin dan kolom Excel menyusul pada fase konten berikutnya. Mode ini dibekukan dari UI (lihat catatan di atas).
- **Mode Cerita**: 10 cerita bergambar × 5 adegan (50 kartu adegan `CER-001`–`CER-050` di `seedCards.json`, terbit sebagai kartu dengan `story_id`/`scene_order`/`narration_text`, di luar 600 kartu reguler). Anak memilih cerita dari daftar di Home (“Mode Cerita” → “Lihat Cerita”); semua cerita langsung terbuka, tetapi **memerlukan entitlement** (pengguna gratis diarahkan ke Paywall). Satu sesi cerita = 5 adegan berurutan, satu pertanyaan per adegan (tipe yang sudah ada: Pilih Gambar/Ya-Tidak/Lisan); teks narasi tampil di layar main dan terbaca sebagai bagian audio soal (`narration + question`), sehingga Mode Silent membuat orang tua membacakan narasi dan soal. Sesi yang belum selesai dilanjutkan dengan adegan yang sama (`card_ids_json`); selesai tercatat dan cerita berstatus **Selesai** di daftar. Adegan cerita dikecualikan dari sesi kategori reguler, Kuis Harian, daftar publik, export Excel, dan hitungan 600 kartu (health/dashboard tetap 600). Konten cerita dikelola lewat generator (`STORIES` di `server/generateSeed.mjs`), bukan drawer Admin. Endpoint: `GET /api/children/:id/stories`, `POST /api/children/:id/story-sessions`.

## Environment variable

| Variable | Default | Fungsi |
| --- | --- | --- |
| `DATABASE_PATH` | `web/data/dengaryuk.db` | Lokasi file SQLite, atau `:memory:` untuk test |
| `API_PORT` / `PORT` | `8787` | Port server Node |
| `HOST` | `127.0.0.1` | Antarmuka bind server |
| `ADMIN_EMAIL` | — | Email akun admin yang dibuat seed/script |
| `ADMIN_PASSWORD` | — | Password admin seed/script |
| `ADMIN_NAME` | `Administrator` | Nama tampilan admin hasil script |
| `COOKIE_SECURE` | `false` kecuali disetel `true` | Tambahkan flag `Secure` pada cookie |
| `MIDTRANS_SERVER_KEY` | — | Server key Midtrans (sandbox atau production). Checkout mengembalikan `501` bila kosong |
| `MIDTRANS_IS_PRODUCTION` | `false` | `true` untuk endpoint production Midtrans; selain itu sandbox |
| `PAYMENT_AMOUNT_IDR` | `29000` | Nominal transaksi entitlement |

## Deviasi dan batasan prototipe

| Hal | Status sekarang | Catatan |
| --- | --- | --- |
| Platform | React + Vite + Node API | Bukan Flutter; keputusan platform PRD masih terbuka |
| Database | SQLite lokal melalui `node:sqlite` | Modul masih experimental di Node 22; server default hanya loopback |
| Kartu | 600 kartu di database (100 per kategori) | Bukan 1.060 kartu produksi PRD; 20 kartu Matematika pertama tetap menjadi satu-satunya kartu gratis |
| Akses berbayar | Pengguna tanpa entitlement hanya dapat memainkan 20 kartu gratis (`is_free=1`, MAT-001–MAT-020); materi lain dan jawaban kartu non-gratis ditolak server. Checkout Midtrans Snap + webhook `settlement` terverifikasi signature mengisi `entitlements` | Sandbox/production membutuhkan `MIDTRANS_SERVER_KEY` dan URL publik untuk webhook; tanpa key checkout menjawab `501` |
| Audio | File MP3 pre-generate per kartu (`public/audio/cards/`) dan feedback (`public/audio/feedback/`) memakai voice Edge TTS `id-ID-GadisNeural`; `speechSynthesis` browser hanya fallback bila file gagal diputar. Menyimpan kartu baru atau mengubah teks audio di Admin men-generate MP3 secara otomatis di server, kecuali admin mengisi URL audio manual yang berbeda | Regenerasi massal seed: `node server/generateSeed.mjs` lalu `node server/generateAudio.mjs`, kemudian restart server dan reset seed dari Admin |
| Reset/migrasi | Seed awal dan reset admin tersedia | Progres `localStorage` prototipe lama tidak diimpor |
| Email | Belum ada verifikasi/lupa password | Akun lokal saja |
| Referensi visual | Placeholder vektor mengikuti deskripsi | Tidak ada gambar referensi; tidak diklaim pixel-perfect |

## Verifikasi yang sudah dijalankan

- `npm test` — lolos: seed 600 kartu, registrasi, sesi maksimal 10 kartu, jawaban salah → benar, bintang, kepemilikan antar-orang tua, PIN/dashboard, larangan akses admin untuk orang tua, CRUD admin, entitlement, checkout sandbox palsu + webhook signature benar/salah + status pembayaran, dan persistensi setelah database dibuka ulang.
- Browser: Paywall menampilkan tombol Bayar Rp29.000; tanpa `MIDTRANS_SERVER_KEY`, checkout menampilkan pesan konfigurasi gateway dengan jelas dan tidak membuka akses.
- `npm run build` — lolos (typecheck + Vite production build).
- Browser: registrasi orang tua → banner menunjukkan `0 dari 20 kartu selesai`, lima materi lain berlabel Terkunci → bermain Matematika → jawaban salah menampilkan pembahasan → jawaban benar memberi bintang → reload tetap menunjukkan `1 dari 20 kartu selesai`. Mengklik Memory membuka Paywall `Buka Semua 60 Kartu!` sesuai jumlah kartu terbit saat ini.
- Pemetaan tombol jawaban: untuk pilihan benda yang sama, angka yang terlihat adalah jumlah sebenarnya dari nilai pilihan; untuk pilihan benda berbeda, tombol menampilkan ilustrasi benda dan labelnya. Verifikasi MAT-004 menunjukkan tombol terlihat 3/4/1 sesuai label aksesibel 3/4/1 bola, dan menekan tombol terlihat “3” dinilai benar. MEM-001 menampilkan label 1 pisang/1 jeruk/1 apel dengan ikonnya, dan menekan jeruk dinilai benar.
- Browser: PIN baru tersimpan di server, dashboard menunjukkan ketepatan Matematika 50% dari 2 percobaan.
- Mode senyap: sakelar Dashboard Ortu menyimpan `silentMode` per anak di server; dengan stub `speechSynthesis`, bermain dalam mode senyap tidak mengucapkan soal maupun feedback benar/salah dan tidak menampilkan tombol speaker, sedangkan menonaktifkannya mengembalikan ucapan soal dan “Kamu Benar!”.
- Audio pre-generate: 600 file soal dan 2 file feedback MP3 berhasil dibuat, semua kartu memiliki `audioUrl`, build menyalin 600 file soal + 2 feedback ke `dist/audio`, dan browser terbukti meminta `/audio/cards/MAT-001.mp3` serta `/audio/feedback/benar.mp3` saat menjawab benar. Kartu Admin baru `CUSTOM-601` juga otomatis menghasilkan `/audio/cards/CUSTOM-601.mp3` saat disimpan (kartu uji kemudian dihapus).
- Review konten 600 kartu: konteks tempat yang bertabrakan dengan isi soal diganti konteks waktu, nama orang setelah “Di tempat apa” tetap kapital, dan bentuk “di mana” divariasikan secara gramatikal (mis. “Mira tidur di mana pada malam hari?”). Generator memvalidasi 100 kartu per kategori, keunikan soal, pilihan jawaban, dan batas ilustrasi. Ilustrasi hero Ya/Tidak dan Memory kini dipilih dari benda yang disebut di soal atau fallback kategori, bukan benda acak (235 ilustrasi diperbarui di database tanpa menghapus progres).
- Ilustrasi SVG gaya edukasi bersih: bentuk benda diperjelas (jeruk utuh tanpa garis irisan, bola berpanel, ikan bersirip, payung bergelombang, rumah beratap isi), wajah tempel generik dihapus, dan benda yang hilang digambar sebagai siluet putus-putus dari benda itu sendiri di atas garis dasar — bukan kotak kosong. Pisang diganti semangka utuh di seluruh generator, seed, database, dan audio yang terdampak (48 kartu).
- Progres Home: setelah jawaban benar, jumlah kartu selesai pada banner dan kategori bertambah tanpa reload (terverifikasi 14 → 15 dari 600 dan Matematika 6 → 7/100 setelah keluar dari permainan).
- Browser: login `admin@dengaryuk.local` menampilkan statistik 600 kartu; pencarian MAT-021 membuka kartu baru “Apel Sinta” dengan soal “Sinta punya 2 apel. Ibu memberi 1 apel lagi. Berapa apel yang dimiliki Sinta sekarang?” dan jawaban benar `apel:3`.
- QA viewport/aksesibilitas: Home dan Play diuji pada lebar 320, 375, 390, 430, 768, 1024, 1280, dan 1440px tanpa overflow dokumen; Admin di 320px diperbaiki dengan melonggarkan `body min-width` yang bertabrakan dengan scrollbar. Kontras teks utama/muted/link/status di atas 4.5:1, outline fokus diganti biru yang lebih kontras di latar terang dan kuning di sidebar gelap.
- Dashboard admin: halaman awal Dashboard berisi statistik, ringkasan materi per target, jenis jawaban, draft yang perlu diperhatikan, aksi cepat, dan reset seed. Halaman Kelola Kartu berisi pencarian, filter materi/tipe/status, tabel full-width, dan pagination 10 kartu per halaman (600 kartu = 60 halaman). Editor Tambah/Edit memakai drawer kanan dengan scroll internal dan footer aksi sticky, bukan panel permanen di samping tabel. Aksi baris mempunyai nama aksesibel per kartu, fokus berpindah ke editor saat dibuka dan kembali ke baris terkait setelah simpan/batal, error form terhubung ke field, dan sukses simpan/hapus/reset diumumkan melalui status. Pada 1280px dan 1440px tabel tidak lagi overflow horizontal; pada lebar HP tabel menjadi daftar bertumpuk tanpa overflow dokumen.
- Browser 375px: tidak ada overflow horizontal (`scrollWidth = clientWidth`).
- Export/import Excel: tombol Export Excel di Kelola Kartu mengunduh `dengaryuk-kartu.xlsx` (67.830 byte, 600 baris kartu); file uji 1 kartu (`IMP-UI-001`) berhasil melewati pratinjau “1 baris valid… 1 kartu baru” dan terimport lewat UI (“1 kartu baru, 0 diperbarui”) dengan MP3 otomatis `/audio/cards/IMP-UI-001.mp3`, lalu kartu uji dihapus sehingga health kembali ke 600 kartu terbit. Test integrasi juga membuktikan import baris invalid ditolak tanpa menulis data.
- Kuis Harian: test integrasi membuktikan kuis berisi 10 soal unik tanpa kunci jawaban, dibuka ulang hari yang sama mengembalikan sesi dan urutan soal yang sama, status `startedToday` tercatat, setelah selesai status menjadi `completedToday` dengan streak 1 dan percobaan membuat kuis lagi menjawab `daily_completed` dengan kartu kosong; test terpisah membuktikan tanggal berbeda menghasilkan susunan soal berbeda. Browser: banner “10 soal acak hari ini” tampil di Home untuk akun orang tua, tombol Mulai Kuis Harian membuka permainan “Soal 1/10” dan status harian tercatat pada tanggal Jakarta hari itu. Mode ujian terverifikasi di browser: setelah menjawab, semua pilihan terkunci dan tombol Lanjut muncul baik untuk jawaban benar (“Yeay! Betul!”) maupun salah (“Yah, kurang tepat.”), lalu Lanjut berpindah ke soal berikutnya (teramati 1/10 → 5/10); test integrasi membuktikan jawaban kedua pada soal yang sama ditolak server dengan `409`. Penyelesaian penuh satu kuis di browser menghasilkan layar “Kuis Harian Selesai!” dengan statistik 6 dari 10 benar / 60% skor kuis, ringkasan 10 jawaban, tanpa tombol Main Lagi, dan banner Home sesudahnya menampilkan “Skor kamu hari ini 60% (6 dari 10 benar)” dari status server (`scoreToday`/`lastScore`); penilaian bintang terverifikasi di browser pada penyelesaian lain: 7 dari 10 benar / 70% tampil sebagai label aksesibel “Skor 2 dari 3 bintang” dengan dua bintang terisi emas dan satu bintang kosong; test integrasi juga memverifikasi kompatibilitas skor pada status harian. Sesi uji kemudian dibersihkan dari database lokal.
- Mode Inggris: generator lolos validasi 200 kartu Matematika+Memory dengan teks Inggris dan tanpa sisa kosakata Indonesia; 202 file audio Inggris berhasil dibuat (4 percobaan pertama kena `429` dari layanan TTS lalu berhasil pada pengulangan). Test integrasi membuktikan sakelar bahasa tersimpan di server, sesi Matematika berbahasa Inggris mengirim soal/audio Inggris tanpa field `questionEn` di payload publik, pembahasan jawabannya Inggris, bahasa tidak valid (`fr`) ditolak `400`, kuis harian anak Inggris seluruhnya memakai `/audio/cards-en/`, dan kartu Logika di database contoh masih `question_en = null` (fallback Indonesia). Browser: Dashboard Ortu menampilkan pemilih “Bahasa soal”; setelah dipilih English, Home tampil “Hello, Kirana!”, “Choose a Theme”, kategori “Math/Memory/Logic/Life Values/Independence/Safety” dan banner “Daily Quiz”; bermain Matematika menampilkan soal Inggris (“Budi has 1 ball. 2 more are bought. How many are there in all?”), pilihan “Choose 3 balls”, permintaan audio `/audio/cards-en/MAT-004.mp3`, pembahasan Inggris (“1 plus 2 equals 3.”), petunjuk coba lagi Inggris, dan audio `/audio/feedback-en/salah.mp3` untuk jawaban salah. Bahasa anak demo dikembalikan ke `id` setelah uji. Sakelar bahasa kemudian dibekukan dari Dashboard Ortu (pemilihnya dihapus dari UI); verifikasi browser sesudahnya memastikan pemilih tidak lagi tampil, mode senyap tetap ada, dan bahasa anak demo tetap `id`.
- Mode Cerita: test integrasi membuktikan daftar berisi 10 cerita × 5 adegan, pengguna gratis terkunci ke Paywall (`entitlement_required`, tanpa sesi), pengguna full akses mendapat sesi 5 adegan berurutan dengan narasi di setiap kartu dan tanpa kunci jawaban, pembukaan ulang melanjutkan sesi yang sama, penyelesaian tercatat sebagai `completed` di daftar, dan kartu reguler (mis. Matematika) tetap 100 tanpa adegan cerita. Browser: daftar cerita tampil dari Home, adegan pertama menampilkan narasi (“Mentari pagi bersinar terang. Sinta bangun tidur lalu memakai baju sekolahnya.”) dan pertanyaan sesudahnya, lalu memainkan kelima adegan mencapai layar “Cerita Selesai!” (5 dari 5 benar) dengan tombol “Baca Lagi”; API daftar sesudahnya menandai cerita pertama `completed: true`. Sesi cerita uji kemudian dibersihkan dari database lokal.

Akun uji orang tua dan progres uji yang dibuat saat verifikasi berada di database lokal sesi tersebut; hapus file database mengikuti langkah reset di atas untuk kembali ke seed bersih.
