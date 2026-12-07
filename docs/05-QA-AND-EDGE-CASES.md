# 05 — QA, Edge Cases & Verification Plan: **Nyebrang!**

Dokumen ini mendefinisikan matriks *edge case*, strategi pengujian otomatis (Vitest), serta daftar cek verifikasi manual di browser sebelum **Nyebrang!** dinyatakan siap rilis (MVP Lock).

---

## 1. Matriks Edge Cases & Penanganannya

| Kategori | Skenario Edge Case | Perilaku yang Diharapkan | Modul Penanggung Jawab |
| --- | --- | --- | --- |
| **Generator Jalur** | 2 baris `RIVER_LILY` muncul berturut-turut tanpa daun sejajar | Generator wajib memastikan minimal 2 kolom teratai di baris baru sejajar (atau selisih `<= 1`) dengan kolom aman baris sebelumnya | `core/laneGenerator.ts` |
| **Generator Jalur** | Baris `SAFE` setelah `RIVER_LILY` menaruh pohon tepat di depan semua teratai | Setiap kolom teratai pada baris `row - 1` dikecualikan dari penempatan pohon pada baris `row` | `core/laneGenerator.ts` |
| **Sungai & Rakit** | Pemain berdiri di rakit lalu melompat ke darat saat posisi `x = 1.48` | Posisi target `col` dibulatkan via `Math.round(player.x)` dan di-clamp ke `[-4, +4]`, lalu dicek apakah petak target berisi pohon | `core/gameEngine.ts` |
| **Sungai & Rakit** | Pemain melompat dari rakit tepat di depan pohon di darat | Lompatan tetap ditolak (tidak tembus pohon), pemain tetap bertahan di rakit sambil mengikuti arus | `core/gameEngine.ts` |
| **Collision Fairness** | Pemain merasa terserempet ujung pixel kendaraan padahal terlihat aman | Hitbox kendaraan diperkecil **`12%`** (*forgiving hitbox*) dari ukuran visual mesh-nya | `core/collision.ts` |
| **Rel KRL** | Pemain tepat masuk ke rel saat lampu merah sudah menyala `1.1s` | Pemain tetap bisa melompat masuk & keluar jika cepat; tabrakan hanya terjadi jika AABB overlap dengan badan KRL saat fase `PASSING` | `core/collision.ts` |
| **Input Cepat** | Pemain menekan `W` 4 kali dalam 150ms | Hanya 1 input berikutnya yang masuk `queuedDirection` (timpa slot buffer terakhir); karakter tidak pernah "terbang" tak terkendali | `core/gameEngine.ts` |
| **Input Mobile** | Jari menyentuh tombol Pause/Mute di sudut kanan atas | Event tombol UI memanggil `e.stopPropagation()` sehingga tidak terbaca sebagai *Tap* untuk melompat | `ui/inputController.ts` |
| **Tab Switch / Lag** | User pindah tab 15 detik lalu kembali | `visibilitychange` memindah state `PLAYING -> PAUSED` + `dt` di-clamp `<= 0.05s`; pemain tidak mati mendadak | `main.ts` + `core/gameEngine.ts` |
| **Resize / Rotasi HP** | Layar diubah dari Portrait ke Landscape di tengah permainan | `sceneManager.resize()` memperbarui frustum Orthographic secara real-time tanpa menggeser logika koordinat | `render/sceneManager.ts` |
| **Storage Rusak** | `localStorage` diblokir (Incognito ketat) atau JSON dimodifikasi ilegal (`coins: "abc"`, `selectedCharacter: "hack"`) | `loadSave()` menangkap error, menormalisasi field yang rusak ke nilai default valid, dan game tetap jalan mulus | `core/saveStore.ts` |
| **Unlock Double-Click** | User klik tombol Beli Karakter 2x sangat cepat | `unlockCharacter()` bersifat idempoten: jika karakter sudah dimiliki, tidak memotong koin kedua kalinya | `core/saveStore.ts` |

---

## 2. Rencana Pengujian Otomatis (`Vitest`)

Seluruh test berjalan di Node tanpa browser (`npm run test`):

1. **`laneGenerator.test.ts`:**
   - Generate `1.000` baris berturut-turut dengan 5 seed berbeda: pastikan 0 baris `SAFE` yang menutup semua kolom, 0 transisi `RIVER_LILY -> RIVER_LILY` yang tak bisa diseberangi, dan 0 pohon memblokir pintu keluar teratai.
   - Pastikan baris `-6..+2` selalu zona aman bersih di tengah.
   - Pastikan jarak antar kendaraan di baris `ROAD` selalu `>= 2.4 tile`.
2. **`collision.test.ts`:**
   - Uji hitbox kendaraan (tepat tengah = tabrak, tepi luar *forgiving margin* = aman).
   - Uji pendaratan di `RIVER_LOG` (di atas rakit = aman + drift, di air = `DROWN`).
   - Uji `SWEPT_OFF` saat `x` melewati batas `[-4.8, +4.8]`.
   - Uji siklus `RAIL`: aman saat `IDLE` & `WARNING`, mati `HIT_TRAIN` saat overlap di `PASSING`.
3. **`gameEngine.test.ts`:**
   - Uji skor hanya bertambah saat mencapai `row` baru (mundur lalu maju lagi tidak menambah skor ganda).
   - Uji *input buffer*: menekan `RIGHT` saat `hopProgress = 0.6` otomatis mengeksekusi lompatan kanan tepat saat mendarat.
   - Uji `EAGLE` aktif saat `idleTime >= 7.0s` atau tertinggal di belakang kamera.
   - Uji koin hanya bisa diambil 1 kali per baris.
   - Uji transisi `DYING` (`0.65s`) -> `GAME_OVER` -> `READY` reset seluruh state dengan bersih.
4. **`saveStore.test.ts`:**
   - Uji simpan/muat normal, JSON rusak, tipe field salah, storage melempar `QuotaExceededError`, dan idempotensi `unlockCharacter()`.

---

## 3. Checklist Verifikasi Browser (Manual / Automated UI Check)

- [ ] **Cold Load:** Halaman terbuka tanpa console error/warning, karakter Ayam Kampung langsung terlihat di trotoar 3D.
- [ ] **Instant Start:** Menekan `W` / `Space` / `Tap` dari layar Title langsung memindahkan karakter maju ke baris 1.
- [ ] **Visual Check Desktop (`1280x720`) & Mobile (`390x844`):** Seluruh 9 kolom playable terlihat utuh tanpa terpotong tepi layar; HUD tidak menutupi karakter.
- [ ] **Audio Check:** Semua SFX berbunyi jelas pada interaksi pertama, tidak pecah, dan tombol Mute (`M`) mematikan suara serta bertahan setelah reload.
- [ ] **All 5 Death Conditions:** Verifikasi kelima penyebab kalah (`HIT_VEHICLE`, `HIT_TRAIN`, `DROWN`, `SWEPT_OFF`, `EAGLE`) memunculkan efek visual + pesan humor yang sesuai.
- [ ] **Character Unlock Flow:** Kumpulkan koin (atau uji saldo), buka karakter baru, reload halaman, pastikan karakter tetap terbuka & terpilih.
- [ ] **Memory & Restart Stability:** Main lalu restart 10 kali berturut-turut; cek jumlah objek `scene.children` tetap stabil dan FPS tidak turun.
