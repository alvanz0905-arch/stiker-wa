# DESIGN.md — Web stiker suara (docs/index.html)

## Discovery
- Artefak: alat web satu halaman (form bertahap), dibuka di HP dari link WhatsApp.
- Pengguna: orang awam pengikut saluran STIKER alvan_zm; tujuan utama = kirim satu request stiker.
- Kata kunci: jelas, rapi, ringan, ramah, bisa dipercaya. Esensi: "loket stiker rapi".
- Permintaan pemilik (2 Des 2026): profesional minimalis, anti AI-slop, 4 pilihan berderet (Upload, Tempel link, VIP cari video, VIP tanpa antri), kalimat yang dimengerti orang awam.

## Arah & ciri khas
- Utilitas minimalis: satu kolom 560px, kartu putih bergaris 1px tanpa bayangan, latar abu kebiruan.
- Ciri khas: 4 pilihan sebagai baris "loket" (judul + satu kalimat + label harga Gratis/VIP), lalu langkah bernomor 1-2-3 (memang berurutan).

## Tipografi
- Judul: Bricolage Grotesque 700/800. Isi: Plus Jakarta Sans 500/600/700.
- Skala 1.25, dasar 16: 13 · 14 · 16 · 20 · 25 · 31–39 (clamp).

## Warna (OKLCH)
| peran | nilai |
|---|---|
| bg | oklch(96.8% .006 250) |
| surface | oklch(100% 0 0) |
| sunken | oklch(97.6% .004 250) |
| fg | oklch(23% .02 255) |
| muted | oklch(47% .02 255) |
| border / border-strong | oklch(88.5% .01 255) / oklch(70% .015 255) |
| accent (tombol utama, pilihan aktif) | oklch(58% .19 33) |
| vip (label VIP, kotak bayar) | oklch(84% .14 86), tinta oklch(36% .07 80) |
| success / error | oklch(47% .11 155) / oklch(50% .18 25) |

## Token lain
- Spasi dasar 4: 4 · 8 · 12 · 16 · 24 · 32 · 48 (rapat di dalam grup, lebar antar langkah).
- Radius: 10px (kartu, tombol utama), 6px (input, label).
- Bayangan: tidak ada; tepi tegas 1px.
- Gerak: hanya warna/tepi 150ms cubic-bezier(.2,.7,.2,1); tombol tekan turun 1px; reduced-motion dihormati.

## Komponen
- Pilihan (.opsi): aria-pressed; hover = tepi lebih gelap; aktif = tepi + bg accent-soft.
- Sub-pilihan VIP tanpa antri: segmen Upload/Tempel link.
- Tombol utama satu per halaman (Kirim); label berubah sesuai pilihan.
- Kotak bayar VIP: kode request + tombol "Buka Saweria".
- Fokus: cincin 2 lapis (surface + accent) di semua elemen interaktif; target ≥ 44px.

## Audit slop (2 Des 2026)
- Lolos: tanpa ungu/gradien, tanpa emoji sebagai ikon, tanpa kartu berbayang ganda, radius ≤ 10px, tanpa pola latar dekoratif, label nyata pada input, kontras AA, tidak ada scroll horizontal di 390px.
- Catatan: angka langkah 1-2-3 dipakai karena alurnya memang berurutan.

## Changelog
- 2026-12-02: rombak dari konsep "kertas alas stiker" ke loket minimalis + VIP (cari video, tanpa antri). Cadangan lama: docs/index.bak-0212-vip1.html.
- 2026-12-02 23.20: v3 (lokal, belum live) — permintaan pemilik "lebih hidup tetap minimalis": HP kotak 2×2 + ikon garis 1.8, desktop 2 kolom (kiri sticky), 3 contoh stiker gerak "ditempel" miring, warna lembut per pilihan (biru/toska/emas) + bayangan 2 lapis menggantikan garis tepi, latar gradasi langit (oklch 86%→97%, hue 225–235) + awan kecil di tepi atas, label VIP gradasi emas dengan bintang kedip + kilau 3,2 dtk. Semua gerak mati saat prefers-reduced-motion.
- 2026-12-03 00.24: v4 NEO-BRUTAL LIVE (pilihan pemilik dari 4 varian A–D): garis hitam 2,5px + bayangan keras 5px, tombol "nyungsep" saat ditekan, label VIP hitam-kuning. Papan traktir (aksi=papan, Apps Script v6).
- 2026-12-03 00.45: v4.2 LIVE dari sketsa pemilik: panel kiri "Traktir kopi" 1–50 fixed (≥1280px), pesawat narik spanduk alvan_zm kiri→kanan di strip langit atas, garis angin, 3 heli juara 1–3 (emas/perak/perunggu, nama dari papan) melintas kanan→kiri di depan konten (pointer-events none, ≥1280px), heli 3 oleng-muter-jatuh. Pilihan aktif = warna pekat + label "✓ dipilih". Semua gerak mati saat prefers-reduced-motion. Cadangan: docs/index.bak-0203-v4.html.
- 2026-12-03 00.50: heli 1–3 DIHAPUS (pemilik: "terlalu mengganggu"). Cadangan versi dengan heli: docs/index.bak-0203-heli.html.
