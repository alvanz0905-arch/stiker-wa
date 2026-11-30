// Tempel "kredit" ke stiker WebP (EXIF WhatsApp): nama paket & pembuat tampil saat orang menyimpan/melihat info stiker.
import fs from 'node:fs';
import crypto from 'node:crypto';
export function tempelKredit(file, { paket = 'Stiker Axel', pembuat = '@alvan_zm', emoji = ['😂'] } = {}) {
  const json = Buffer.from(JSON.stringify({ 'sticker-pack-id': crypto.randomUUID(), 'sticker-pack-name': paket, 'sticker-pack-publisher': pembuat, emojis: emoji }), 'utf8');
  // header TIFF little-endian dengan 1 tag 0x5741 (UNDEFINED) yang berisi JSON — format yang dipakai WhatsApp
  const exif = Buffer.concat([Buffer.from([0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00]), json]);
  exif.writeUInt32LE(json.length, 14);
  let d = fs.readFileSync(file);
  // buang chunk EXIF lama, nyalakan flag EXIF di VP8X, tambah chunk EXIF di akhir
  const chunks = [];
  for (let i = 12; i < d.length; ) {
    const tipe = d.toString('latin1', i, i + 4);
    const n = d.readUInt32LE(i + 4);
    const isi = Buffer.from(d.subarray(i, i + 8 + n + (n & 1)));
    if (tipe === 'VP8X') isi[8] |= 0x08;
    if (tipe !== 'EXIF') chunks.push(isi);
    i += 8 + n + (n & 1);
  }
  const head = Buffer.alloc(8);
  head.write('EXIF', 0, 'latin1');
  head.writeUInt32LE(exif.length, 4);
  chunks.push(Buffer.concat([head, exif, exif.length & 1 ? Buffer.alloc(1) : Buffer.alloc(0)]));
  const body = Buffer.concat(chunks);
  const riff = Buffer.alloc(12);
  riff.write('RIFF', 0, 'latin1');
  riff.writeUInt32LE(body.length + 4, 4);
  riff.write('WEBP', 8, 'latin1');
  fs.writeFileSync(file, Buffer.concat([riff, body]));
}
if (process.argv[1] && process.argv[1].endsWith('exif.mjs')) {
  const [f, paket, pembuat] = process.argv.slice(2);
  tempelKredit(f, { paket, pembuat });
  console.log('KREDIT', f);
}
