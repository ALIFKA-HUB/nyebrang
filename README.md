# Nyebrang! — 3D Endless Voxel Hopper

Game web 3D *endless arcade* bergaya *voxel* bertema **Jalanan Kota Nusantara** (terinspirasi *Crossy Road*). Dibangun 100% tanpa file model 3D maupun audio eksternal (*procedural voxel geometry* + **Web Audio API**), dengan pemisahan ketat antara *pure game logic* (`src/core/`) dan renderer **Three.js**.

---

## Ringkasan Cepat

- **Genre:** 3D Endless Voxel Hopper (Orthographic Isometric)
- **Tema:** Siang tropis cerah — Jalanan Kota Nusantara (Ayam Kampung, Bebek, Kucing Oren, Abang Ojol, Robot Kardus vs Bajaj, Angkot, Truk Box, KRL, Rakit Bambu & Teratai)
- **Platform & Kontrol:** Desktop (`WASD` / `Arrow` / `Space` / `Enter`, `P`/`Esc` Pause, `M` Mute) + Mobile (`Tap` maju / `Swipe` 4 arah)
- **Tech Stack:** Vite + TypeScript + Three.js (Vanilla) + HTML/CSS HUD + Vitest
- **Penyimpanan:** `localStorage` (`nyebrang_save_v1`)

---

## Struktur Proyek & Indeks Dokumen

```text
nyebrang/
├── README.md                          # Dokumen ini
├── docs/
│   ├── 00-STANDARDS.md                # Standar arsitektur, game loop, audio, UI & testing
│   ├── 01-PRD.md                      # Visi produk, scope MVP, non-goals & kriteria sukses
│   ├── 02-GDD.md                      # Core loop, 4 jenis jalur, progresi, 5 kondisi kalah & koin
│   ├── 03-ART-AND-UI.md               # Kamera, cahaya siang, palet, resep voxel, audio & wireframe UI
│   ├── 04-ARCHITECTURE.md             # Pendekatan teknis, struktur src/, state machine & tipe data
│   ├── 05-QA-AND-EDGE-CASES.md        # Matriks edge case, rencana Vitest & checklist browser
│   └── 06-IMPLEMENTATION-PLAN.md      # (Dibuat lewat skill writing-plans sebelum ngoding)
└── src/                               # (Dibangun di fase implementasi)
```

### Indeks Dokumen
0. [00-STANDARDS.md](docs/00-STANDARDS.md)
1. [01-PRD.md](docs/01-PRD.md)
2. [02-GDD.md](docs/02-GDD.md)
3. [03-ART-AND-UI.md](docs/03-ART-AND-UI.md)
4. [04-ARCHITECTURE.md](docs/04-ARCHITECTURE.md)
5. [05-QA-AND-EDGE-CASES.md](docs/05-QA-AND-EDGE-CASES.md)

---

## Langkah Selanjutnya

1. Review dokumen `docs/00..05.md`.
2. Jalankan skill **`writing-plans`** untuk menulis `docs/06-IMPLEMENTATION-PLAN.md`.
3. Bangun proyek Vite + TypeScript + Three.js + Vitest langsung di root folder ini hingga lolos seluruh checklist `05-QA-AND-EDGE-CASES.md`.
