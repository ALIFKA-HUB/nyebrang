# 03 — Art Direction, Voxel Specs & UI Wireframes: **Nyebrang!**

Dokumen ini mendefinisikan tampilan visual, kamera, pencahayaan, palet warna Nusantara siang hari, konstruksi model voxel prosedural, audio synth, serta layout HUD/Menu untuk **Nyebrang!**.

---

## 1. Arah Visual & Suasana

- **Tema:** *Sunny Nusantara Toy Diorama* — dunia kota tropis Indonesia versi mainan balok yang cerah, bersih, berbayangan lembut, dan langsung terbaca dalam sepersekian detik.
- **Prinsip Keterbacaan (Readability First):**
  - Warna lantai/latar (rumput, aspal, air) dibuat lebih tenang (*medium saturation*).
  - Warna karakter, koin, dan kendaraan dibuat lebih terang/kontras tinggi (*high contrast*) agar mata langsung menangkap ancaman dan posisi karakter.

---

## 2. Kamera & Pencahayaan Three.js

### 2.1 Kamera Orthographic Isometric
- Menggunakan `THREE.OrthographicCamera` (bukan Perspective) agar jarak antar petak di layar selalu konsisten dan pemain tidak pernah salah memperkirakan pendaratan di rakit.
- **Frustum Size:** `frustumSize = 14` unit vertikal (diadaptasi otomatis terhadap `aspect = width / height`; pada Mobile Portrait `aspect < 0.75`, frustum otomatis melebar sedikit agar 9 kolom playable tetap terlihat utuh!).
- **Posisi Offset Kamera relatif ke Target `(camX, 0, camZ)`:**
  - Offset: `(+7, +11, +8)` menghadap ke `(camX, 0, camZ)` — sudut isometrik 3/4 miring sedikit ala *Crossy Road* sehingga sisi samping kendaraan (panjang Bajaj/Angkot/Truk) dan jarak depan terlihat sama jelasnya.

### 2.2 Pencahayaan Siang Tropis
- **`HemisphereLight`:** Sky `#dff6ff` (biru langit terang), Ground `#b89c72` (pantulan tanah hangat), intensity `0.85`.
- **`DirectionalLight` (Matahari):** Warna `#fff6e0`, intensity `1.1`, posisi mengikuti kamera pada offset `(+12, +20, +10)` dengan `castShadow = true`, `shadow.mapSize = 1024x1024` (Desktop) / `512x512` (Mobile), `PCFSoftShadowMap`.
- **Material:** `MeshLambertMaterial` (ringan di GPU, shading *matte* ala mainan kayu/plastik tanpa kilau berlebih).

---

## 3. Palet Warna Resmi

| Elemen | Hex Utama | Hex Aksen / Shade | Catatan |
| --- | --- | --- | --- |
| Trotoar / Rumput | `#7cc957` | `#6ab847` (baris selang-seling) | Baris genap/ganjil beda tipis biar grid terasa |
| Pembatas Tepi | `#53993a` | `#3d752a` | Zona luar `col < -4` dan `col > 4` lebih gelap |
| Aspal Jalan | `#4a4e5c` | `#3e4250` + garis `#e8edf2` | Kontras tinggi dengan kendaraan |
| Air Sungai | `#38a3e8` | `#2b8fd1` (buih tipis `#a8e1ff`) | Sedikit lebih rendah `y = -0.18` dari tanah |
| Rel KRL | `#635a52` | Bantalan `#4a3728` + Besi `#aeb6bf` | Palang lampu merah `#ff3b30` |
| Koin Emas | `#ffd23f` | `#f5a623` | Berputar + sedikit emissive hangat |
| Bajaj | `#ff6b2b` | Atap `#2b2d42`, kaca `#a8e6ff` | Ikonik oranye terang |
| Angkot | `#2ec4f1` | Strip `#ffd23f`, ban `#222222` | Biru cerah mudah dikenali |
| Truk Box | `#f4f6f8` | Kepala `#f2b705`, strip `#e63946` | Kontainer panjang putih |
| Kereta KRL | `#d93829` | Strip `#ffd23f`, badan `#e5e9f0` | Rangkaian panjang 10 tile |

---

## 4. Konstruksi Model Voxel Prosedural (`VoxelBuilder`)

Semua model dibangun dari array spesifikasi kubus `VoxelPart = { x, y, z, w, h, d, color }` menggunakan helper `buildVoxelGroup(parts)` yang berbagi `BoxGeometry(1, 1, 1)` dan cache `MeshLambertMaterial` berdasarkan hex warna (meminimalkan *draw calls* & penggunaan memori).

### Resep Komposisi Voxel (5 Karakter + Prop)
- **Ayam Kampung (`~0.75 tile`):** Badan kubus putih-krim + sayap samping + ekor kecil + kepala + jengger merah di atas + paruh oranye + 2 kaki kecil.
- **Bebek:** Badan kuning terang memanjang + sayap kecil + kepala kuning + paruh lebar oranye pipih + kaki oranye.
- **Kucing Oren:** Badan oranye + 2 belang cokelat di punggung + 2 kuping kecil + hidung pink + ekor berdiri.
- **Abang Ojol:** Badan jaket hijau-hitam + helm hijau + visor gelap + tas kotak hijau di punggung.
- **Robot Kardus:** Badan kubus cokelat kardus dengan lipatan lakban krem + kepala kotak + 2 mata LED cyan terang + antena kubus kecil di atas.
- **Pohon Palem / Pohon Kota:** Batang cokelat bertingkat (sedikit miring) + 3 lapis tajuk daun hijau cerah di puncak.
- **Rakit Bambu:** 4 batang bambu sejajar warna `#c9a24b` / `#b08a36` diikat 2 bilah melintang cokelat tua.

---

## 5. Audio Design (Web Audio API Procedural)

| Event | Resep Sintesis | Durasi |
| --- | --- | --- |
| `HOP` | Triangle wave *pitch sweep* sesuai nada karakter (default `440Hz -> 620Hz`) | `70ms` |
| `COIN` | Dua nada Square/Sine cepat `B5 (988Hz)` -> `E6 (1319Hz)` | `140ms` |
| `CRASH` | Filtered White Noise burst + low sawtooth drop `160Hz -> 45Hz` + klakson pendek | `240ms` |
| `SPLASH` | Bandpass Noise sweep turun `1200Hz -> 300Hz` | `220ms` |
| `TRAIN_BELL` | Metallic FM/Square ping `880Hz + 1320Hz` berulang tiap `250ms` selama warning | `1200ms` |
| `TRAIN_PASS` | Lowpass noise *whoosh* naik-turun saat KRL melintas | `650ms` |
| `EAGLE` | Sawtooth turun tajam `1400Hz -> 550Hz` | `300ms` |
| `WHOOSH` | Bandpass noise sweep cepat `900Hz -> 220Hz` (saat `SWEPT_OFF`) | `200ms` |
| `UNLOCK` | Arpeggio mayor 4 nada (`C5-E5-G5-C6`) | `350ms` |

---

## 6. UI & Wireframe Layar

Font UI menggunakan gaya *chunky arcade* sans-serif/pixel-bold yang bersih (CSS fallback system + opsional font web ringan dengan `font-display: swap`), tombol memiliki gaya *3D beveled button* (shadow bawah solid ala voxel) dengan ukuran sentuh minimal `48x48px`.

### 6.1 Layar Title / Ready (Overlay di atas Live 3D Scene)
```text
+--------------------------------------------------+
|  BEST: 42                             [Koin: 35] |
|                                       [Mute]     |
|                                                  |
|                 N Y E B R A N G !                |
|            Jalanan Kota Nusantara 3D             |
|                                                  |
|         ( Karakter berdiri di trotoar 3D )       |
|                                                  |
|      [ TAP / SPASI / ENTER UNTUK MULAI ]           |
|              [ Pilih Karakter (1/5) ]            |
+--------------------------------------------------+
```
*Catatan UX:* Pemain bisa **langsung tekan panah/WASD/Spasi/Enter/Tap** dari layar Title tanpa harus klik tombol "Play" dulu — `Space`/`Enter`/`Tap` melompat maju (`UP`), sedangkan arah lain langsung melompat ke arah tersebut!

### 6.2 HUD Saat Bermain (`PLAYING`)
```text
+--------------------------------------------------+
|  18                              [Koin: 38] [||] |
|  BEST 42                                    [M]  |
|                                                  |
|             ( 100% Area 3D Bersih )              |
|                                                  |
+--------------------------------------------------+
```

### 6.3 Kartu Game Over (`GAME_OVER`)
```text
+--------------------------------------------------+
|             +-----------------------+            |
|             |       GAME OVER       |            |
|             |  "Kena seruduk Angkot"|            |
|             |                       |            |
|             |   SKOR: 18   BEST: 42 |            |
|             |   KOIN SESI: +6       |            |
|             |                       |            |
|             |  [MAIN LAGI (Spasi/Enter)]|           |
|             |  [  PILIH KARAKTER   ] |           |
|             +-----------------------+            |
+--------------------------------------------------+
```
*Sentuhan humor:* Pesan kalah kontekstual sesuai penyebab & kendaraan (`deathEntityKind`): *"Kena seruduk Angkot!"*, *"Ketabrak Bajaj!"*, *"Kegiles Truk Box!"*, *"Diserempet KRL!"*, *"Nyemplung kali!"*, *"Hanyut sampai muara!"*, *"Disambar Elang karena bengong!"*.

### 6.4 Overlay Tambahan (`CHAR_SELECT` & `PAUSED`)
- **Pilih Karakter (`CHAR_SELECT`):** Modal/drawer di atas live scene menampilkan 5 kartu karakter (nama, badge warna voxel, status `DIPAKAI` / `PILIH` / `BUKA (N Koin)` + tombol Tutup). Saldo koin selalu tampil di header modal.
- **Pause (`PAUSED`):** Overlay gelap semi-transparan di tengah layar dengan judul `JEDA`, tombol **Lanjutkan** (`P`/`Esc`), **Ulangi Sesi**, dan toggle **Suara** (`M`).
