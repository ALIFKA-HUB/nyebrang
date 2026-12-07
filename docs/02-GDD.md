# 02 — Game Design Document (GDD): **Nyebrang!**

Dokumen ini merinci seluruh aturan permainan, *core loop*, koordinat grid, perilaku 4 jenis jalur, kurva kesulitan, kondisi kalah, dan *game feel* untuk **Nyebrang!**.

---

## 1. Core Gameplay Loop

```mermaid
flowchart LR
    Ready["Title / Ready (Karakter di Trotoar Awal)"] --> Hop["Input 4 Arah -> Lompat 1 Petak"]
    Hop --> Judge{"Cek Landing & Hazard"}
    Judge -- "Aman (Baris Baru)" --> Score["Skor +1 & Kumpulkan Koin"]
    Score --> Gen["Generate Jalur Baru di Depan + Recycle di Belakang"]
    Gen --> Hop
    Judge -- "Kena Kendaraan / Air / Batas / Elang" --> Over["Efek Kalah -> Kartu Game Over"]
    Over -- "Main Lagi (Space / Tap)" --> Ready
    Over -- "Buka Karakter Baru" --> Shop["Pilih / Unlock Karakter Voxel"]
    Shop --> Ready
```

---

## 2. Sistem Koordinat & Pergerakan Grid

### 2.1 Grid Logika (`src/core/`)
- **Baris (`row`):** Bilangan bulat maju ke depan (`0, 1, 2, ...`). Karakter mulai di `(col: 0, row: 0)`.
- **Kolom (`col`):** Bilangan bulat horizontal.
  - Zona bermain aktif: `col ∈ [-4, +4]` (9 kolom).
  - Zona pembatas dekoratif (tidak bisa dimasuki, penuh pohon/pagar): `col ∈ [-7, -5]` dan `col ∈ [+5, +7]`.
- **Zona Aman Awal:** Baris `-6` sampai `+2` selalu berupa **Trotoar/Taman** bersih di kolom tengah (`-1, 0, +1`) agar pemain tidak pernah mati dalam 1 detik pertama sekaligus mengisi penuh jendela belakang kamera (`cameraRow - 6`).

### 2.2 Mekanik Lompat (*Hop Physics*)
- **Durasi lompat (`HOP_DURATION`):** `0.13 detik` (130 ms).
- **Kurva gerak:** Interpolasi linear posisi XZ + busur parabola tinggi `y(t) = 4 * HOP_HEIGHT * t * (1 - t)` dengan `HOP_HEIGHT = 0.55` unit grid.
- **Squash & Stretch:**
  - Saat mulai melompat (`t = 0..0.2`): skala sedikit memanjang vertikal `(0.85, 1.2, 0.85)`.
  - Saat mendarat (`t = 0.85..1.0`): memipih ringan `(1.18, 0.82, 1.18)` lalu kembali `(1, 1, 1)`.
- **Input Buffer (Antrean 1 Langkah):**
  - Jika pemain menekan arah baru saat karakter masih di udara (`t >= 0.35`), input disimpan dalam buffer 1 slot (`queuedDirection`) dan langsung dieksekusi pada frame pendaratan.
  - Jika pemain mencoba melompat ke petak yang berisi rintangan statis (pohon/gerobak) atau keluar batas `col < -4 || col > 4`, lompatan **dibatalkan** (karakter hanya menoleh ke arah tersebut + *bump feedback* ringan).

### 2.3 Kontrol Input
| Arah | Desktop | Mobile |
| --- | --- | --- |
| Maju (`+row`) | `W`, `ArrowUp`, `Space` | `Tap` singkat (`< 24px` geser) atau `Swipe Up` |
| Mundur (`-row`) | `S`, `ArrowDown` | `Swipe Down` |
| Kiri (`-col`) | `A`, `ArrowLeft` | `Swipe Left` |
| Kanan (`+col`) | `D`, `ArrowRight` | `Swipe Right` |

*Aturan Swipe Mobile:* Threshold minimum `24px`; arah ditentukan dari komponen dominan (`|dx|` vs `|dy|`).

---

## 3. Spesifikasi 4 Jenis Jalur (*Lane Types*)

### 3.1 Trotoar / Taman (`SAFE`)
- **Fungsi:** Tempat istirahat, mengatur napas, dan memilih kolom sebelum masuk jalan/sungai.
- **Rintangan Statis:** Pohon palem voxel, pot tanaman/tiang listrik, atau gerobak bakso dekoratif.
- **Aturan Keadilan (*Solvable Invariant*):**
  - Maksimal 4 rintangan per baris di dalam kolom `-4..+4` (minimal 5 kolom terbuka).
  - Minimal 2 kolom terbuka **wajib sejajar** dengan kolom terbuka dari baris sebelumnya (terutama jika baris sebelumnya adalah Sungai Teratai).

### 3.2 Jalan Raya (`ROAD`)
- **Fungsi:** Tantangan *timing* menghindari lalu lintas bergerak.
- **Grup Jalur:** Muncul dalam klaster `1` sampai `4` baris aspal berturut-turut (jalur tengah diberi garis putus-putus putih).
- **Tipe Kendaraan Nusantara:**

| Kendaraan | Panjang (Tile) | Warna Khas | Base Speed (Tile/dtk) | Karakteristik |
| --- | --- | --- | --- | --- |
| **Bajaj** | `1.1` | Oranye + atap gelap | `2.6 – 3.4` | Lincah, pendek, celah rapat |
| **Angkot** | `1.6` | Biru muda + strip kuning | `3.2 – 4.2` | Paling cepat, menuntut refleks |
| **Truk Box** | `2.6` | Kuning/putih + bak kontainer | `1.7 – 2.4` | Panjang, pelan, menutup 2–3 petak |

- **Aturan Spawning Jalan:**
  - Setiap baris hanya memiliki 1 jenis kendaraan dan 1 arah (`+1` kanan atau `-1` kiri).
  - Kendaraan melakukan *wrap-around* di batas `x ∈ [-10, +10]` (di luar lebar visual 15 kolom) sehingga tidak pernah muncul/hilang mendadak di tengah layar.
  - Baris jalan yang bersebelahan diupayakan bergantian arah atau berbeda kecepatan agar tidak membentuk "tembok sinkron".
  - Jarak celah bersih antar kendaraan di satu baris minimal **`2.4 tile`** agar pemain selalu punya ruang menyeberang.

### 3.3 Sungai (`RIVER`)
- **Fungsi:** Tantangan presisi pendaratan di atas platform aman; jatuh ke air = langsung kalah.
- **Grup Jalur:** Muncul `1` sampai `3` baris berturut-turut.
- **Dua Sub-Tipe Sungai:**
  1. **Arus Rakit Bambu / Kayu (`RIVER_LOG`):**
     - Platform panjang `2.0` atau `3.0` tile bergerak horizontal (`speed 1.3 – 2.3 tile/dtk`).
     - **Mekanik Drift:** Saat pemain berdiri di atas rakit, koordinat kontinu `x` pemain bergeser mengikuti `log.speed * dt`. Ketika pemain melompat maju/mundur keluar dari sungai ke darat/teratai, posisi `col` di-`Math.round(x)` ke grid terdekat!
     - Baris `RIVER_LOG` yang bersebelahan **wajib berlawanan arah**.
  2. **Sungai Daun Teratai (`RIVER_LILY`):**
     - 3–4 daun teratai statis (ukuran `1 tile`) pada kolom integer.
     - **Solvable Invariant:** Tidak boleh ada 2 baris `RIVER_LILY` berturut-turut tanpa minimal **2 kolom teratai yang identik** atau berjarak `<= 1` kolom. Jika baris tepat sebelum/sesudah adalah `SAFE`, kolom yang sejajar dengan teratai dijamin tidak ada pohon!

### 3.4 Rel KRL (`RAIL`)
- **Fungsi:** Momen ketegangan tinggi ala perlintasan kereta kota.
- **Siklus Kereta:**
  1. **Idle:** `3.5 – 6.5 detik` rel kosong aman dilintasi.
  2. **Warning (`1.2 detik`):** Lampu palang di kedua sisi berkedip merah bergantian + bunyi bel *teng-teng-teng*.
  3. **Pass (`~0.95 detik`):** Kereta KRL (panjang `10 tile`, warna merah-putih-kuning) melesat dengan kecepatan `32 tile/dtk` mulai dari luar layar hingga ekornya melewati batas `|x| > 15` (melintasi penuh seluruh lebar visual 15 kolom tanpa *pop-in/out*).
- **Aturan Keadilan:** Maksimal 2 baris `RAIL` berturut-turut dan jadwal *warning* keduanya diberi *offset* minimal `1.5 detik` supaya pemain tidak terjebak di tengah.

---

## 4. Kurva Progresi Kesulitan (*Difficulty Scaling*)

Kesulitan naik mulus berdasarkan `row` (skor):

| Rentang Baris (`row`) | Multiplier Kecepatan | Bobot Jalur (`SAFE / ROAD / RIVER / RAIL`) | Panjang Klaster Hazard Maks |
| --- | --- | --- | --- |
| `3 – 15` (Pemanasan) | `1.00x` | `40% / 45% / 15% / 0%` | 2 baris |
| `16 – 40` (Kota Ramai) | `1.12x` | `28% / 42% / 22% / 8%` | 3 baris |
| `41 – 80` (Jam Sibuk) | `1.25x` | `22% / 42% / 24% / 12%` | 4 baris |
| `81+` (Macet Ekstrem) | `1.38x` *(cap)* | `18% / 44% / 24% / 14%` | 4 baris |

*Cap `1.38x` memastikan pada skor tinggi (150+) game tetap menantang namun tidak melanggar batas reaksi manusia maupun merusak celah aman kendaraan.*

*Aturan distribusi sub-jalur:*
- Klaster `SAFE` maksimal `1–2` baris berturut-turut.
- Saat kategori `RIVER` terpilih, pembagian sub-tipenya adalah **`65% RIVER_LOG`** dan **`35% RIVER_LILY`**.

---

## 5. Tekanan Kamera & 5 Kondisi Kalah (*Death Conditions*)

### 5.1 Kamera Maju & Batas Mundur
- Kamera mengikuti `cameraRow`:
  - Jika `player.row > cameraRow`, kamera mengejar halus (`lerp`).
  - Saat pemain diam di tempat setelah melewati `row >= 1`, `cameraRow` tetap merayap maju dengan kecepatan konstan **`0.45 row/dtk`** (naik hingga `0.70 row/dtk` di `row >= 80`).
  - Secara horizontal, target kamera `camX` mengikuti pemain secara lembut dengan clamp `clamp(player.x * 0.4, -1.8, 1.8)`.
- **Idle Timer:** `idleTime` hanya di-reset ke `0` setiap kali `maxRowReached` bertambah (mencegah pemain mondar-mandir kiri-kanan tanpa henti). Jika `idleTime >= 7 detik` atau `player.row < cameraRow - 3.2`, maka **Elang** muncul!

### 5.2 Konstanta Hitbox & Tabel 5 Kondisi Kalah
- `PLAYER_HALF_W = 0.30` tile; hitbox kendaraan diperkecil `12%` (*forgiving margin*); toleransi pendaratan rakit diperlonggar `+0.15` tile di tiap ujung rakit; radius ambil koin = `0.55` tile (termasuk koin yang menempel pada rakit bergerak).
- Selama melompat (`hopping === true`), baris aktif untuk pengecekan tabrakan berpindah dari `hopFrom.row` ke `hopTo.row` tepat pada `hopProgress >= 0.5`.

| ID (`DeathReason`) | Penyebab | Deteksi di `src/core/` | Efek Visual & Audio |
| --- | --- | --- | --- |
| `HIT_VEHICLE` | Overlap AABB pemain dengan Bajaj/Angkot/Truk di baris aktif | `abs(player.x - vehicle.x) < (PLAYER_HALF_W + vehicle.width * 0.44)` | Karakter memipih (*squash flat*) + partikel voxel + `CRASH` + *camera shake* |
| `HIT_TRAIN` | Overlap AABB pemain dengan badan KRL saat fase `PASSING` | `abs(player.x - krl.x) < (PLAYER_HALF_W + krl.width * 0.44)` | Karakter terpental/pecah voxel + `CRASH` + *camera shake* kuat |
| `DROWN` | Mendarat di baris `RIVER_LOG` / `RIVER_LILY` di luar semua rakit/teratai | Diperiksa tepat saat lompatan selesai mendarat (`hopProgress === 1`) | Karakter tenggelam + cipratan kubus biru (*splash*) + SFX `SPLASH` |
| `SWEPT_OFF` | Terbawa rakit melewati batas `x < -4.8` atau `x > +4.8` | Diperiksa setiap tick saat berdiri di atas rakit | Karakter menghilang ke tepi layar + SFX `WHOOSH` |
| `EAGLE` | Tertinggal di belakang kamera (`player.row < cameraRow - 3.2`) atau `idleTime >= 7s` | Diperiksa setiap tick dalam state `PLAYING` | Bayangan besar + Elang voxel menukik dari atas menyambar karakter + SFX `EAGLE` |

---

## 6. Sistem Koin & Koleksi Karakter

- **Spawn Koin:** Peluang `30%` per baris (di kolom terbuka jalur `SAFE`, di jalan `ROAD`, atau menempel di atas rakit `RIVER_LOG`). Nilai: `+1 koin`.
- **Feedback:** Koin berputar & melayang halus; saat disentuh langsung pecah jadi percikan kuning + SFX *ding!* bernada ceria.
- **Roster 5 Karakter Voxel:**

| ID | Nama | Harga (Koin) | Ciri Voxel Khas | Nada Hop Synth |
| --- | --- | --- | --- | --- |
| `ayam` | **Ayam Kampung** | `0` (Default) | Putih-cokelat, jengger merah, paruh oranye | Pendek ceria (`440→620 Hz`) |
| `bebek` | **Bebek** | `25` | Kuning terang, paruh oranye lebar | *Quack* nasal (`320→260 Hz`) |
| `kucing` | **Kucing Oren** | `50` | Oranye belang gelap, telinga lancip, ekor tegak | *Meow* lembut (`520→700 Hz`) |
| `ojol` | **Abang Ojol** | `100` | Jaket hijau-hitam, helm hijau, kotak tas belakang | Suara gas kecil (`280→460 Hz`) |
| `robot` | **Robot Kardus** | `150` | Cokelat kardus, mata LED cyan, antena kotak | *Bleep* retro (`600→880 Hz`) |
