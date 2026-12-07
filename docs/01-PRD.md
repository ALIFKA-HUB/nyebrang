# 01 — Product Requirements Document (PRD): **Nyebrang!**

> **Game 1 dari Nusantara Arcade** · 3D Endless Voxel Hopper bertema Jalanan Kota Nusantara.

---

## 1. Visi Produk & Tujuan

**Nyebrang!** adalah game web 3D *endless arcade* bergaya *voxel* (terinspirasi *Crossy Road*) yang membawa pemain menyeberangi jalanan kota Nusantara yang ramai — menghindari Bajaj, Angkot, Truk, menyeberangi sungai pakai rakit bambu & daun teratai, serta melewati lintasan rel KRL.

**Kenapa game ini dibuat:**
- **Langsung bisa dimainkan dalam 3 detik:** Tanpa tutorial panjang, tanpa login, tanpa download aset berat.
- **Ber karakter & mudah diingat:** Tema Nusantara siang hari yang cerah dan humoris membuat game tampil unik dibanding klon generik.
- **Ringan di Desktop & Mobile:** Berjalan mulus di browser tanpa file 3D eksternal (100% geometri voxel prosedural + audio sintesis).

---

## 2. Target Pengguna & Platform

- **Target Pemain:** Pemain kasual web (usia bebas) yang ingin sesi singkat 1–3 menit untuk mengejar *high score* dan mengoleksi karakter voxel lucu.
- **Platform Utama:**
  - **Desktop Browser** (Chrome, Edge, Firefox, Safari modern) — kontrol Keyboard (`WASD`, `Arrow Keys`, `Space`).
  - **Mobile Browser** (iOS Safari, Android Chrome) — kontrol sentuh (`Tap` untuk maju, `Swipe` 4 arah).
- **Resolusi & Orientasi:** Responsif untuk Landscape Desktop (`1280x720+`) dan Portrait Mobile (`360x640+`).

---

## 3. Ruang Lingkup MVP (v1.0)

### 3.1 Fitur Wajib (*In-Scope*)
1. **Core Endless Crossing:**
   - Pergerakan berbasis grid 4 arah (maju, mundur, kiri, kanan) dengan lompatan animasi parabola + *input buffer* 1 langkah.
   - 4 jenis jalur prosedural tak terbatas: **Trotoar/Taman**, **Jalan Raya**, **Sungai**, dan **Rel KRL**.
   - Kamera *Orthographic Isometric* yang perlahan bergerak maju; pemain yang tertinggal atau diam terlalu lama disambar **Elang** (*Game Over*).
2. **Sistem Skor & Koin:**
   - Skor dihitung dari baris terjauh yang dicapai (`maxRowReached`).
   - Koin kuning berputar muncul di jalur aman, jalan raya, dan rakit bambu untuk dikumpulkan pemain.
3. **Koleksi 5 Karakter Voxel (*Unlockable* Lokal):**
   - **Ayam Kampung** — Gratis (terbuka sejak awal)
   - **Bebek** — 25 koin
   - **Kucing Oren** — 50 koin
   - **Abang Ojol** — 100 koin
   - **Robot Kardus** — 150 koin
   - *(Semua karakter memiliki hitbox & kecepatan identik di v1 agar skor tetap adil; perbedaan bersifat kosmetik + variasi suara hop).*
4. **Audio Procedural & Pengaturan:**
   - Efek suara Web Audio API (lompat, koin, klakson, splash air, bel palang KRL, elang/game over) + tombol Mute persisten.
5. **Penyimpanan Lokal (`localStorage`):**
   - Menyimpan `highScore`, `coins`, `unlockedCharacters`, `selectedCharacter`, dan `muted` pada key `nyebrang_save_v1`.
6. **UI Minimalis (3 State Utama):**
   - Overlay Start/Title (langsung main pada input pertama) + Drawer/Modal Pilih Karakter.
   - HUD saat bermain (Skor, Saldo Koin, Pause, Mute).
   - Kartu Game Over (Skor sesi, Best Score, Koin terkumpul, tombol Main Lagi & Ganti Karakter).

### 3.2 Batasan Tegas (*Non-Goals* v1.0)
- Tidak ada login, akun pengguna, backend database, atau *online leaderboard*.
- Tidak ada multiplayer real-time.
- Tidak ada sistem *power-up* aktif (shield/magnet/dash) atau pergantian *biome* iklim.
- Tidak ada file model 3D eksternal (`.glb`/`.obj`) maupun file audio `.mp3`/`.wav`.
- Tidak ada monetisasi / iklan / *in-app purchase*.

### 3.3 Anti-Goals (Yang Membuat Produk Gagal Meski Berjalan)
- **Jalur mustahil diseberangi (*dead-end*):** Munculnya barisan pohon menutup semua kolom atau dua baris daun teratai tanpa satu pun kolom sejajar.
- **Kontrol terasa "telat" atau macet:** Menekan tombol panah cepat tidak terbaca saat karakter masih di udara.
- **Salah kira jarak lompat:** Kamera perspektif yang menipu mata sehingga pemain merasa sudah tepat di atas rakit padahal jatuh ke sungai.

---

## 4. Kriteria Sukses & Definition of Done (DoD)

| Metrik / Kriteria | Target Verifikasi |
| --- | --- |
| **Time to First Hop** | `< 1.5 detik` dari halaman dibuka sampai karakter bisa melompat. |
| **Performa** | Stabil `60 FPS` di Desktop, `>= 50 FPS` di Mobile mid-range; tidak ada penambahan jumlah objek scene setelah 10x restart. |
| **Fairness Invariant** | 1.000 generasi jalur acak berturut-turut di unit test Vitest lulus 100% pengecekan *solvable path*. |
| **Responsivitas Input** | Desktop Keyboard dan Mobile Tap/Swipe berfungsi akurat tanpa memicu scroll halaman. |
| **Build & Test Hygiene** | `npx tsc --noEmit`, `npm run test`, dan `npm run build` lulus 100% tanpa error. |

---

## 5. Daftar Keputusan Default (*Design Calls*)

Hal-hal berikut ditetapkan sebagai default v1 agar builder tidak perlu menebak:
- **Semua karakter bersifat kosmetik (stat sama)** demi menjaga keadilan *high score* dan menghindari kompleksitas balancing karakter di v1.
- **Lebar arena playable = 9 kolom (`col -4..+4`)** ditambah 3 kolom dekorasi batas kanan-kiri (`-7..-5` dan `+5..+7`), total 15 kolom visual.
- **Jumlah koin awal = 0**, dengan laju drop koin rata-rata ~1 koin tiap 3–4 baris sehingga pemain bisa membuka karakter pertama (*Bebek*, 25 koin) dalam 2–3 sesi bermain singkat.
