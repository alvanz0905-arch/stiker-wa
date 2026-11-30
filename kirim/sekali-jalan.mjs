// SATU PERINTAH: video/link → stiker gerak (+kredit) → kirim ke WA, opsional dengan suara.
// node sekali-jalan.mjs <nomor> <link|file> <mulai> <sampai> [gaya] [suaraMulai] [suaraDurasi≤30]
//   gaya: crop | atas | bawah | fit | kotak:X:Y:S   (bawaan crop)
//   suaraMulai kosong = stiker tanpa suara; isi (mis. 0:00) + durasi (mis. 30) = stiker bersuara
// Catatan: butuh sesi Baileys di kirim/auth (lihat README). Di laptop abang sesinya ada di konektor/wa-stiker.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
const DIR = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const [nomor, src, mulai, sampai, gaya = 'crop', sMulai, sDur = '10'] = process.argv.slice(2);
if (!nomor || !src || !mulai || !sampai) {
  console.error('pakai: node sekali-jalan.mjs <nomor> <link|file> <mulai> <sampai> [gaya] [suaraMulai] [suaraDurasi]');
  process.exit(1);
}
const KIRIM = process.env.STIKER_KIRIM_DIR || DIR; // folder yang punya auth/ Baileys
const nama = `stiker-${Date.now()}`;
const out = execFileSync('node', [path.join(DIR, '..', 'buat-stiker.mjs'), src, mulai, sampai, gaya, nama]).toString();
const webp = (out.match(/HASIL (.+)/) || [])[1]?.trim();
if (!webp || !fs.existsSync(webp)) throw new Error('stiker gagal dibuat:\n' + out);
console.log(out.trim());
if (sMulai) {
  // suara diambil dari sumber yang sama; kalau link, pakai video yang sudah diunduh di tmp/
  const tmp = path.join(DIR, '..', 'tmp');
  const lokal = /^https?:\/\//i.test(src) ? path.join(tmp, fs.readdirSync(tmp).find((f) => f.startsWith(nama + '.'))) : src;
  console.log(execFileSync('node', [path.join(KIRIM, 'suara.mjs'), nomor, webp, lokal, sMulai, sDur], { cwd: KIRIM }).toString().split('\n').filter((l) => l.startsWith('TERKIRIM')).join('\n'));
} else {
  console.log(execFileSync('node', [path.join(KIRIM, 'stiker.mjs'), 'kirim', nomor, webp], { cwd: KIRIM }).toString().split('\n').filter((l) => l.startsWith('TERKIRIM')).join('\n'));
}
