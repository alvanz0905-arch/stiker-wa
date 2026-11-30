# stiker-wa

Bikin stiker WhatsApp (gerak) dari link video — TikTok, Instagram, YouTube, X, Facebook, dan semua situs yang didukung **yt-dlp** — atau dari file video di laptop. Tanpa antrian, tanpa batas harian, jalan di laptop sendiri.

## Butuh
- [Node.js](https://nodejs.org) 18+
- [yt-dlp](https://github.com/yt-dlp/yt-dlp) dan [ffmpeg](https://ffmpeg.org) ada di PATH

## Pakai
```bash
node buat-stiker.mjs <link-atau-file> [mulai] [sampai] [crop|atas|bawah|fit] [nama]
```
| Argumen | Isi |
|---|---|
| `mulai` / `sampai` | detik atau `m:ss` (mis. `2`, `0:02`, `1:05`). Kosong = dari awal, 6 detik. Maks 8 detik per stiker |
| `crop` | potong tengah jadi kotak — bawaan |
| `atas` / `bawah` | potong kotak di bagian atas / bawah (video tegak berisi 2 bagian, mis. reaksi) |
| `fit` | gambar utuh, pinggir transparan |
| `nama` | nama file hasil (opsional) |

Contoh:
```bash
node buat-stiker.mjs "https://www.tiktok.com/@akun/video/123" 0:03 0:08 crop lucu
```
Hasil: `out/lucu.webp` — 512×512, animasi, ≤ 500 KB (syarat stiker gerak WhatsApp). Skrip otomatis menurunkan fps/kualitas sampai ukurannya muat.

## Catatan
- Stiker bersuara belum didukung (WhatsApp Web belum stabil untuk itu).
- Pakai hanya untuk video yang boleh kamu pakai; hormati hak cipta pembuat aslinya.

Lisensi: MIT
