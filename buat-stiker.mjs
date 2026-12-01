#!/usr/bin/env node
// Pembuat stiker WhatsApp dari link video atau file lokal (dibuat 30 Nov 2026 untuk abang).
// Pemakaian:
//   node buat-stiker.mjs <link-atau-file> [mulai] [sampai] [crop|fit] [nama]
//   mulai/sampai: detik atau m:ss (mis. 2, 0:02, 1:05). Kosong = dari awal / sampai 6 detik.
//   crop = potong tengah jadi kotak, atas / bawah = potong kotak di bagian atas / bawah video tegak,
//   fit = utuh dengan pinggir transparan. kotak:X:Y:S = potong kotak S×S piksel mulai (X,Y) di video asli (fokus ke orang tertentu).
// Hasil: out/<nama>.webp (512×512, animasi, ≤ 500 KB — syarat stiker gerak WhatsApp).
// Butuh: yt-dlp & ffmpeg di PATH.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { tempelKredit } from './exif.mjs';

const DIR = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const OUT = path.join(DIR, 'out');
const TMP = path.join(DIR, 'tmp');
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(TMP, { recursive: true });

const [src, mulaiArg, sampaiArg, gayaArg = 'crop', namaArg] = process.argv.slice(2);
if (!src) {
  console.error('Pakai: node buat-stiker.mjs <link-atau-file> [mulai] [sampai] [crop|fit] [nama]');
  process.exit(1);
}
const detik = (s) => {
  if (s === undefined || s === '' || s === '-') return undefined;
  const p = String(s).split(':').map(Number);
  return p.reduce((a, b) => a * 60 + b, 0);
};
const mulai = detik(mulaiArg) ?? 0;
let sampai = detik(sampaiArg) ?? mulai + 6;
const MAKS = Number(process.env.STIKER_MAKS_DETIK || 30);
// ≤8 dtk muat 500 KB; yang panjang boleh sampai 950 KB (contoh stiker suara di saluran lain ±955 KB)
const MAKS_KB = Number(process.env.STIKER_MAKS_KB || 0);
if (sampai - mulai > MAKS) sampai = mulai + MAKS;
const gaya = ['fit', 'atas', 'bawah'].includes(gayaArg) || /^kotak:\d+:\d+:\d+(:\d+)?$/.test(gayaArg) ? gayaArg : 'crop';
const nama = (namaArg || `stiker-${Date.now()}`).replace(/[^\w.-]+/g, '_');

const run = (cmd, args) => execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] }).toString();

// 1) ambil video (link → yt-dlp; file lokal → langsung)
let video = src;
if (/^https?:\/\//i.test(src)) {
  const pola = path.join(TMP, `${nama}.%(ext)s`);
  run('yt-dlp', ['-q', '--no-playlist', '-f', 'bv*[height<=720]+ba/b[height<=720]/b', '--download-sections', `*${mulai}-${sampai + 1}`, '--force-keyframes-at-cuts', '-o', pola, src]);
  const f = fs.readdirSync(TMP).find((x) => x.startsWith(nama + '.'));
  if (!f) throw new Error('Video gagal diunduh');
  video = path.join(TMP, f);
}
const potongMulai = /^https?:\/\//i.test(src) ? 0 : mulai; // hasil yt-dlp sudah terpotong
const durasi = sampai - mulai;

// 2) ubah ke webp animasi 512×512, cari kualitas/fps yang muat ≤ 500 KB
const vf = (fps) =>
  gaya.startsWith('kotak:')
    ? (() => { const [, x, y, w, h = w] = gaya.split(':'); return w === h ? `fps=${fps},crop=${w}:${w}:${x}:${y},scale=512:512` : `fps=${fps},crop=${w}:${h}:${x}:${y},scale=512:512:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000`; })()
    : gaya === 'fit'
    ? `fps=${fps},scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000,format=rgba`
    : `fps=${fps},scale=512:512:force_original_aspect_ratio=increase,crop=512:512:(iw-512)/2:${gaya === 'atas' ? '0' : gaya === 'bawah' ? 'ih-512' : '(ih-512)/2'}`;
const hasil = path.join(OUT, `${nama}.webp`);
let ok = false;
const batas = MAKS_KB || (durasi > 8 ? 950 : 500);
const tangga = [[15, 60], [12, 50], [10, 40], [10, 30], [8, 25], [8, 15], [6, 12], [5, 8], [4, 5], [3, 3]].slice(durasi > 12 ? 1 : 0);
for (const [fps, q] of tangga) {
  run('ffmpeg', ['-v', 'error', '-y', '-ss', String(potongMulai), '-t', String(durasi), '-i', video, '-vf', vf(fps), '-an', '-c:v', 'libwebp', '-lossless', '0', '-q:v', String(q), '-compression_level', '6', '-loop', '0', '-preset', 'picture', hasil]);
  const kb = fs.statSync(hasil).size / 1024;
  console.log(`coba fps ${fps} q ${q}: ${kb.toFixed(0)} KB`);
  if (kb <= batas) {
    ok = true;
    break;
  }
}
tempelKredit(hasil, { paket: process.env.STIKER_PAKET || 'Stiker Axel', pembuat: process.env.STIKER_PEMBUAT || '@alvan_zm' });
if (!ok) console.warn(`PERINGATAN: masih > ${batas} KB, WhatsApp mungkin menolak. Pendekkan durasi.`);
console.log('HASIL', hasil);
