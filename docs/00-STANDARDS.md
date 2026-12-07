# Nusantara Arcade — Shared Engineering & Design Standards

Standar bersama ini berlaku untuk seluruh game di bawah `nusantara-arcade` (**Nyebrang!** dan **Ronda Malam!**) agar kode tetap sederhana, mudah diuji, konsisten, dan mulus di Desktop maupun Mobile.

---

## 1. Filosofi Kode & Arsitektur

### 1.1 Pemisahan Ketat `core` vs `adapters`
Setiap game **wajib** memakai 4 lapisan modul dengan arah dependensi satu arah:

```text
src/
├── core/      # 100% Pure TypeScript: state, physics/grid, rules, RNG, save codec
├── render/    # Three.js (Game 1) atau Canvas 2D (Game 2) — hanya membaca state & event
├── audio/     # Web Audio API procedural synth — bereaksi terhadap GameEvent
└── ui/        # DOM overlay tipis + input listeners (Keyboard & Touch)
```

**Aturan keras:**
- `src/core/` **DILARANG** meng-import `three`, `window`, `document`, `HTMLCanvasElement`, atau `AudioContext`.
- `src/core/` berkomunikasi dengan `render/` dan `audio/` lewat **event list per tick** (misalnya `HopEvent`, `HitEvent`, `CoinCollectedEvent`, `BossSpawnEvent`) atau *read-only state snapshot*.
- Hasilnya: seluruh aturan game bisa dites secara deterministik dan super cepat di Node menggunakan **Vitest**.

### 1.2 Simplicity First (Anti Over-Engineering)
- Tidak membuat ECS framework generik, dependency injection container, atau abstraksi yang hanya dipakai sekali.
- Proyek ini adalah proyek Vite + TypeScript mandiri yang bisa dijalankan langsung dari root folder dengan `npm run dev`.

---

## 2. Game Loop & Waktu Simulasi

- **Fixed/Clamped Timestep:** Setiap *frame* dari `requestAnimationFrame` wajib meng-clamp `dt = Math.min((now - last) / 1000, 0.05)` (maksimal 50ms) agar perpindahan tab atau lag sesaat tidak menyebabkan objek "teleportasi" menembus tembok/pemain.
- **Auto-Pause on Blur / Hidden:** Listener `document.addEventListener('visibilitychange', ...)` wajib memindahkan state `PLAYING` ke `PAUSED` saat tab tidak terlihat, sehingga pemain tidak mati mendadak saat berpindah aplikasi.
- **Seedable RNG:** Semua generator acak di `src/core/` menerima fungsi `rng: () => number` (default `Math.random`, bisa di-inject *seeded PRNG* seperti Mulberry32 saat unit test) supaya bug prosedural selalu bisa direproduksi.

---

## 3. Standar Input (Desktop + Mobile)

| Aksi Umum | Desktop | Mobile |
| --- | --- | --- |
| Gerak / Arah | `WASD` & `Arrow Keys` | Tap/Swipe (Game 1) atau Virtual Joystick (Game 2) |
| Konfirmasi / Start / Restart | `Space` atau `Enter` | Tap layar / tombol besar (minimal `48x48px`) |
| Pause / Resume | `P` atau `Escape` | Tombol ikon Pause di sudut kanan atas |
| Mute / Unmute Audio | `M` | Tombol ikon Speaker di sudut kanan atas |

- **Touch Hygiene:** Canvas menggunakan CSS `touch-action: none` dan `user-select: none` agar *swipe* atau *joystick* di HP tidak memicu scroll halaman, *pull-to-refresh*, atau seleksi teks.

---

## 4. Standar Audio Procedural (Web Audio API)

- **Zero External Audio Files:** Semua SFX dibangkitkan secara prosedural dengan oscillator (`square`, `triangle`, `sawtooth`, `sine`) + *noise buffer* + gain envelope (`linearRampToValueAtTime` / `exponentialRampToValueAtTime`).
- **Autoplay Unlock:** `AudioContext` dibuat/di-`resume()` pada interaksi user pertama (`pointerdown` / `keydown`).
- **Anti-Clipping:** Semua suara mengalir melalui satu `MasterGainNode` (default gain `0.35`) dan *throttling* SFX identik minimal `40ms` agar koleksi banyak gem/koin sekaligus tidak pecah (*distorted*).
- **Preferensi Mute Persisten:** Status mute tersimpan di `localStorage` sehingga tidak reset tiap reload.

---

## 5. Standar Penyimpanan Lokal (`localStorage`)

- Setiap game menggunakan **1 key terversi** (`nyebrang_save_v1`, `ronda_malam_save_v1`) dengan format JSON datar.
- Wajib ada fungsi `loadSave()` dan `saveProgress()` yang dibungkus `try/catch` serta validasi tipe field per-field.
- Jika browser dalam mode *private/blocked storage* atau JSON rusak/dimodifikasi manual, aplikasi **tidak boleh crash** — cukup fallback mulus ke default save di memori.

---

## 6. Standar Performa & Testing

### Target Performa
- **Desktop:** Stabil **60 FPS** tanpa stutter, *cold load* `< 1 detik`.
- **Mobile (mid-range):** Minimal **50–60 FPS**, memori stabil (tanpa kebocoran mesh/canvas saat restart berulang kali — tes wajib: restart 10x berturut-turut tanpa penambahan objek scene).

### Standar Pengujian
- **Unit Test (`vitest`):** Wajib mencakup seluruh invariants krusial di `src/core/` (collision, generator solvability, wave spawning, upgrade math, state transitions, save corruption fallback).
- **Typecheck & Build:** `npx tsc --noEmit` dan `npm run build` harus nol error & nol warning fatal sebelum sebuah milestone dinyatakan selesai.
- **Browser Verification:** Verifikasi visual & interaksi nyata di browser untuk layout Desktop (`1280x720`) dan Mobile (`390x844`).
