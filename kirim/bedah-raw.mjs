// Bedah protobuf mentah tanpa skema: cetak nomor field, tipe, panjang, dan isi singkat (rekursif untuk pesan bersarang).
import fs from 'node:fs';
const buf = fs.readFileSync(process.argv[2]);
// buang padding pesan WA (byte terakhir = jumlah padding)
const pad = buf[buf.length - 1];
const b = pad > 0 && pad < 16 ? buf.subarray(0, buf.length - pad) : buf;
const varint = (d, i) => { let r = 0n, s = 0n, c; do { c = d[i++]; r |= BigInt(c & 0x7f) << s; s += 7n; } while (c & 0x80); return [r, i]; };
const cetak = (d, ind = '') => {
  let i = 0;
  while (i < d.length) {
    let key; [key, i] = varint(d, i);
    const f = Number(key >> 3n), w = Number(key & 7n);
    if (w === 0) { let v; [v, i] = varint(d, i); console.log(`${ind}${f}: varint ${v}`); }
    else if (w === 2) {
      let len; [len, i] = varint(d, i); len = Number(len);
      const sub = d.subarray(i, i + len); i += len;
      const teks = sub.toString('utf8');
      const cetakable = /^[\x20-\x7e -￿\n\r\t]*$/.test(teks) && len < 300;
      if (cetakable && len > 0) console.log(`${ind}${f}: str(${len}) ${JSON.stringify(teks.slice(0, 140))}`);
      else {
        console.log(`${ind}${f}: bytes(${len})`);
        try { if (len > 1) cetak(sub, ind + '  '); } catch { console.log(`${ind}  (bukan pesan)`); }
      }
    } else if (w === 1) { i += 8; console.log(`${ind}${f}: fixed64`); }
    else if (w === 5) { i += 4; console.log(`${ind}${f}: fixed32`); }
    else throw new Error('wire ' + w);
  }
};
cetak(b);
