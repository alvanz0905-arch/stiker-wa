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
| `kotak:X:Y:S` | potong kotak S×S piksel mulai titik (X,Y) di video asli — buat fokus ke 1 orang (mis. penyanyi) |
| `nama` | nama file hasil (opsional) |

Contoh:
```bash
node buat-stiker.mjs "https://www.tiktok.com/@akun/video/123" 0:03 0:08 crop lucu
```
Hasil: `out/lucu.webp` — 512×512, animasi, ≤ 500 KB (syarat stiker gerak WhatsApp). Skrip otomatis menurunkan fps/kualitas sampai ukurannya muat.

## Kirim ke WhatsApp (stiker gerak & stiker BERSUARA)
WhatsApp Web tidak bisa mengirim stiker gerak dari file (hasilnya jadi gambar diam), jadi pengiriman pakai [Baileys](https://github.com/WhiskeySockets/Baileys) sebagai perangkat tertaut.
```bash
cd kirim && npm install
node stiker.mjs kode 62812xxxx            # kode tautan 8 huruf → HP: Perangkat tertaut → Tautkan dengan nomor telepon
node stiker.mjs kirim 62812xxxx ../out/lucu.webp                 # stiker gerak
node suara.mjs   62812xxxx ../out/lucu.webp video-atau-audio.mp4 0:29 4   # stiker BERSUARA (audio maks 30 detik, gambar tetap muter)
```
**Cara kerja stiker bersuara** (hasil bedah pesan asli, belum ada di library mana pun): `Message.134` (FutureProof) → `.1` Message → `.26` StickerMessage biasa yang di dalamnya ada field `26` = AudioMessage (ogg/opus + waveform). Byte field ini disusun manual karena proto Baileys belum mengenalnya. Alat bedahnya: `kirim/bedah-raw.mjs`.

Pelajaran dari uji coba (30 Nov 2026):
- **"Menunggu pesan ini"** = sesi enkripsi rusak (error "Bad MAC"). `suara.mjs` otomatis membuang `auth/session-*` & `sender-*` sebelum kirim dan tetap hidup 40 detik untuk menjawab permintaan kirim-ulang.
- **Stiker muncul tapi suara "tidak bisa diputar"** = file ogg dengan waktu mulai negatif (terjadi kalau dipotong dari detik 0). Diperbaiki dengan `asetpts=PTS-STARTPTS` + `-avoid_negative_ts make_zero`.
- Audio 10 detik terbukti bisa; panjang maksimal pastinya belum diuji ulang setelah perbaikan di atas.

⚠️ Baileys bukan API resmi WhatsApp. Pakai wajar, jangan untuk spam.

## Catatan
- Pakai hanya untuk video yang boleh kamu pakai; hormati hak cipta pembuat aslinya.

Lisensi: MIT
