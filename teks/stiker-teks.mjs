// Stiker TEKS bergerak (latar transparan): kata/kalimat memantul + goyang + ganti warna, 512×512, ≤ 450 KB, kredit otomatis.
// node teks/stiker-teks.mjs "PIU|PIU!" [nama] [detik=2]      ("|" = ganti baris)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { tempelKredit } from '../exif.mjs';

const DIR = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const [teks, nama = `teks-${Date.now()}`, detik = '2'] = process.argv.slice(2);
if (!teks) {
  console.error('pakai: node teks/stiker-teks.mjs "TEKS|BARIS 2" [nama] [detik]');
  process.exit(1);
}
const OUT = path.join(DIR, '..', 'out');
fs.mkdirSync(OUT, { recursive: true });
const hasil = path.join(OUT, `${nama}.webp`);

// tulis tiap baris ke file supaya karakter khusus tidak perlu di-escape di filter ffmpeg
const baris = teks.split('|');
const ukuran = Math.min(170, Math.floor(820 / Math.max(...baris.map((b) => b.length))));
const warna = ['#ff3b6b', '#ffd23f', '#3bd1ff'];
const font = 'C\\:/Windows/Fonts/impact.ttf';
const filter = [];
baris.forEach((b, i) => {
  const asli = path.join(OUT, `${nama}-baris${i}.txt`);
  fs.writeFileSync(asli, b);
  const f = asli.replace(/\\/g, '/').replace(/:/g, '\\:');
  const y = `(h-${baris.length}*${ukuran})/2+${i}*${ukuran}+14*sin(2*PI*t*3+${i})`;
  const x = `(w-text_w)/2+10*sin(2*PI*t*5+${i})`;
  warna.forEach((c, k) => {
    filter.push(`drawtext=fontfile='${font}':textfile='${f}':fontsize=${ukuran}:fontcolor=${c}:borderw=10:bordercolor=white:x=${x}:y=${y}:enable='between(mod(t,0.6),${k * 0.2},${k * 0.2 + 0.2})'`);
  });
});
const vf = `${filter.join(',')},format=rgba`;
for (const [fps, q] of [[15, 70], [12, 60], [10, 50]]) {
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `color=c=black@0.0:s=512x512:r=${fps}:d=${detik},format=rgba`, '-vf', vf, '-c:v', 'libwebp', '-lossless', '0', '-q:v', String(q), '-loop', '0', '-preset', 'picture', hasil]);
  if (fs.statSync(hasil).size <= 450 * 1024) break;
}
baris.forEach((_, i) => fs.rmSync(path.join(OUT, `${nama}-baris${i}.txt`), { force: true }));
tempelKredit(hasil);
console.log('HASIL', hasil, Math.round(fs.statSync(hasil).size / 1024) + ' KB');
