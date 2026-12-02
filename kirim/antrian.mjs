// Pemroses antrian web editor (dijalankan Axel di laptop; alamat & kunci di web/kunci.local.json, tidak ikut ke repo).
//   node kirim/antrian.mjs daftar            → request yang belum dikerjakan
//   node kirim/antrian.mjs buat <id>         → ambil video, bikin stiker + gambar pratinjau (belum diposting, untuk dicek dulu)
//   node kirim/antrian.mjs posting <id>      → kirim ke saluran (env STIKER_SALURAN, STIKER_KIRIM_DIR) lalu tandai selesai
//   node kirim/antrian.mjs tolak <id> <alasan>
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const ANTRI = path.join(ROOT, 'antrian');
const { api, key } = JSON.parse(fs.readFileSync(path.join(ROOT, 'web', 'kunci.local.json'), 'utf8'));
const KIRIM = process.env.STIKER_KIRIM_DIR || path.join(ROOT, 'kirim');
const [cmd, id, ...sisa] = process.argv.slice(2);
if (id && !/^R\d{12}$/.test(id)) throw new Error('id tidak sah');

const panggil = async (o) => {
  let r;
  for (let i = 0; ; i++) { // internet kadang putus: coba lagi
    try { r = await fetch(`${api}?${new URLSearchParams({ key, ...o })}`); break; } catch (e) { if (i >= 4) throw e; await new Promise((ok) => setTimeout(ok, 5000)); }
  }
  const j = await r.json();
  if (!j.ok) throw new Error(j.pesan);
  return j;
};
const run = (c, a, o = {}) => execFileSync(c, a, { encoding: 'utf8', ...o });
const punyaSuara = (f) => run('ffprobe', ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', f]).trim() !== '';
const meta = () => path.join(ANTRI, `${id}.json`);
// Ucapan makasih VIP (diposting ke saluran SEBELUM stikernya). Kalimat dirotasi biar nggak monoton.
export function ucapanVip(r) {
  const [c0 = '', nm = '', ps = ''] = String(r.catatan || '').split('|').map((s) => s.trim().replace(/^'/, ''));
  const siapa = nm || String(r.nama || '').replace(/^'/, '') || 'orang baik';
  const rp = Number((c0.match(/Rp\s*(\d+)/) || [])[1] || 0);
  const nominal = rp ? ' · Rp' + rp.toLocaleString('id-ID') : '';
  const KALIMAT = [
    (n) => `Makasih traktiran kopinya, kak *${n}* ☕
Axel jadi tambah semangat bikinin stiker!`,
    (n) => `Wah, ada yang traktir! Makasih banyak, kak *${n}* 🙏
Semangat Axel full lagi 🔋`,
    (n) => `Thanks for the coffee, kak *${n}* ☕
Pesananmu langsung Axel kerjain duluan ✨`,
    (n) => `Kak *${n}* baru aja traktir Axel 🥹
Makasih yaa, saluran ini jadi tetap jalan!`,
  ];
  const k = KALIMAT[[...String(r.id)].reduce((s, ch) => s + ch.charCodeAt(0), 0) % KALIMAT.length](siapa);
  const jenis = r.vip === 'cari' ? 'Cariin videonya' : 'Langsung dikerjain';
  const sumber = /^https?:\/\//i.test(r.link) ? `\n🔗 Request: ${r.link}` : r.vip === 'cari' ? '' : '\n📁 Request: video kiriman sendiri';
  return `⭐ *STIKER VIP*${nominal}

${k}` + (ps ? `

💬 "${ps}"` : '') + `

🎬 ${jenis}${sumber}
Stikernya di bawah 👇

Mau request juga? https://alvanz0905-arch.github.io/stiker-wa/`;
}

if (cmd === 'daftar') {
  const { rows } = await panggil({ aksi: 'antrian' });
  for (const r of rows) console.log(r.id, r.vip ? `[VIP ${r.vip}]` : '', '|', r.link || (r.vip === 'cari' ? 'CARI: ' + r.cari : 'upload'), '|', `${r.mulai}-${r.selesai}`, r.gaya, 'suara', r.suara, '|', r.nama);
  console.log(`${rows.length} request`);
  const bayar = (await panggil({ aksi: 'antrian', status: 'bayar' })).rows;
  for (const r of bayar) console.log('NUNGGU SAWER', r.id, `[VIP ${r.vip}]`, '|', r.cari || r.link || 'upload', '|', r.nama);
  if (bayar.length) console.log(`${bayar.length} VIP nunggu sawer dicek (Saweria: pesan berisi kode) → lunas <id>`);
} else if (cmd === 'lunas') { // sawer sudah dicek di Saweria → masuk antrian, didahulukan
  await panggil({ aksi: 'tandai', id, status: 'baru', catatan: ('lunas ' + sisa.join(' ')).trim() });
  console.log('lunas', id);
} else if (cmd === 'buat') {
  fs.mkdirSync(ANTRI, { recursive: true });
  const r = (await panggil({ aksi: 'antrian' })).rows.find((x) => x.id === id);
  if (!r) throw new Error('request tidak ada / sudah dikerjakan');
  // VIP cari: Axel sudah menemukan videonya → buat <id> <link|file> <mulai> <selesai> [gaya]
  const [oSrc, oMulai, oSelesai, oGaya] = sisa;
  if (r.vip === 'cari') {
    if (!oSrc) throw new Error(`VIP cari: "${r.cari}" ${r.file_id ? '+ gambar ' + r.file_id : ''} → cari videonya dulu, lalu buat ${id} <link|file> <mulai> <selesai> [gaya]`);
    Object.assign(r, { link: oSrc, file_id: '', mulai: oMulai, selesai: oSelesai, gaya: oGaya || 'crop', suara: 'ya' });
  }
  let mulai = Number(r.mulai), selesai = Number(r.selesai);
  let src;
  if (r.vip === 'cari' && !/^https?:\/\//i.test(r.link)) { // file lokal hasil cari Axel
    src = r.link;
  } else if (r.file_id) {
    const f = await panggil({ aksi: 'file', id: r.file_id });
    src = path.join(ANTRI, `${id}.src`);
    fs.writeFileSync(src, Buffer.from(f.data, 'base64'));
    if (f.mime.startsWith('image/')) { // gambar → video 2 detik
      const v = path.join(ANTRI, `${id}.mkv`);
      run('ffmpeg', ['-v', 'error', '-y', '-i', src, '-vf', 'loop=loop=23:size=1:start=0,fps=12', '-frames:v', '24', '-c:v', 'ffv1', v]);
      src = v; mulai = 0; selesai = 2;
    }
  } else {
    src = path.join(ANTRI, `${id}.mp4`);
    run('yt-dlp', ['-q', '--no-playlist', '--max-filesize', '300M', '--match-filter', '!is_live', '-f', 'bv*[height<=720]+ba/b[height<=720]/b', '--download-sections', `*${mulai}-${selesai + 1}`, '--force-keyframes-at-cuts', '--merge-output-format', 'mp4', '-o', src, '--', r.link]);
    selesai -= mulai; mulai = 0; // hasil unduhan sudah terpotong
  }
  const n = (v, d = 0) => Math.max(0, Math.round(Number(v) || d));
  const L = n(r.lebar, 1e6), T = n(r.tinggi, 1e6), cx = Math.min(n(r.crop_x), L - 16), cy = Math.min(n(r.crop_y), T - 16);
  const cw = Math.min(Math.max(16, n(r.crop_s)), L - cx), ch = Math.min(Math.max(16, n(r.crop_h || r.crop_s)), T - cy);
  const gaya = r.gaya === 'kotak' ? `kotak:${cx}:${cy}:${cw}:${ch}` : r.gaya;
  console.log(run('node', [path.join(ROOT, 'buat-stiker.mjs'), src, String(mulai), String(selesai), gaya, id]));
  const d = selesai - mulai;
  const cek = path.join(ANTRI, `${id}-cek.jpg`); // 12 cuplikan untuk dicek isinya
  run('ffmpeg', ['-v', 'error', '-y', '-ss', String(mulai), '-t', String(d), '-i', src, '-vf', `fps=12/${d},scale=-2:260,tile=4x3`, '-frames:v', '1', cek]);
  const suara = r.suara === 'ya' && punyaSuara(src);
  // VIP: ucapan makasih di saluran (nama + pesan penyawer dari catatan "lunas Saweria Rp<n> | <nama> | <pesan>")
  let ucapan = '';
  if (r.vip) ucapan = ucapanVip(r);
  fs.writeFileSync(meta(), JSON.stringify({ id, src, mulai, d, suara, nama: String(r.nama).replace(/^'/, ''), webp: path.join(ROOT, 'out', `${id}.webp`), ucapan }));
  console.log('CEK', cek, '| suara', suara, '| kredit', r.nama);
  if (ucapan) console.log('UCAPAN VIP (cek isinya, 18+/SARA → edit/kosongkan "ucapan" di', meta(), '):\n' + ucapan);
} else if (cmd === 'posting') {
  const m = JSON.parse(fs.readFileSync(meta(), 'utf8'));
  if (m.terkirim) { // sudah tampil di saluran, tinggal menandai (jangan kirim dobel)
    await panggil({ aksi: 'tandai', id, status: 'selesai' });
    console.log('sudah terkirim sebelumnya, ditandai selesai');
    process.exit(0);
  }
  const sal = process.env.STIKER_SALURAN;
  if (!sal) throw new Error('STIKER_SALURAN belum diisi');
  const a = m.suara ? ['suara.mjs', sal, m.webp, m.src, String(m.mulai), String(Math.min(30, m.d))] : ['stiker.mjs', 'kirim', sal, m.webp];
  // posting urut + jeda supaya saluran tidak banjir
  const JEDA = Number(process.env.STIKER_JEDA_MENIT || 5) * 60000;
  const fj = path.join(ANTRI, 'terakhir.txt');
  const lalu = fs.existsSync(fj) ? Date.now() - Number(fs.readFileSync(fj, 'utf8')) : Infinity;
  if (lalu < JEDA) throw new Error(`jeda posting, tunggu ${Math.ceil((JEDA - lalu) / 1000)} detik`);
  const { rows } = await panggil({ aksi: 'antrian' });
  if (!rows.some((r) => r.id === id)) throw new Error('request ini sudah selesai/ditolak');
  if (rows[0].id !== id) throw new Error(`bukan giliran, dahulukan ${rows[0].id} (posting atau tolak)`);
  if (m.ucapan && !m.ucapanTerkirim) { // ucapan VIP dulu; tandai supaya kalau stiker gagal & diulang, ucapan tidak dobel
    const ft = path.join(ANTRI, `${id}-ucapan.txt`); fs.writeFileSync(ft, m.ucapan);
    try { console.log(run('node', ['stiker.mjs', 'teks', sal, ft], { cwd: KIRIM })); m.ucapanTerkirim = Date.now(); fs.writeFileSync(meta(), JSON.stringify(m)); }
    catch (e) { console.log('UCAPAN GAGAL, lanjut stiker; kirim manual:', ft, e.message); }
    await new Promise((ok) => setTimeout(ok, 4000)); // jeda Baileys antar sambungan
  }
  const h = run('node', a, { cwd: KIRIM });
  console.log(h);
  if (!/TERKIRIM/.test(h)) throw new Error('tidak terkirim');
  fs.writeFileSync(meta(), JSON.stringify({ ...m, terkirim: Date.now() }));
  fs.writeFileSync(fj, String(Date.now()));

  await panggil({ aksi: 'tandai', id, status: 'selesai' });
} else if (cmd === 'tolak') {
  await panggil({ aksi: 'tandai', id, status: 'ditolak', catatan: sisa.join(' ') });
  console.log('ditolak', id);
} else if (cmd === 'gambar') { // VIP cari: unduh gambar petunjuk dari pengunjung
  const r = (await panggil({ aksi: 'antrian', status: sisa[0] || 'baru' })).rows.find((x) => x.id === id);
  if (!r || !r.file_id) throw new Error('tidak ada gambar');
  const f = await panggil({ aksi: 'file', id: r.file_id });
  fs.mkdirSync(ANTRI, { recursive: true });
  const out = path.join(ANTRI, `${id}-petunjuk.${(f.mime.split('/')[1] || 'jpg').replace('jpeg', 'jpg')}`);
  fs.writeFileSync(out, Buffer.from(f.data, 'base64'));
  console.log('GAMBAR', out, '| petunjuk:', r.cari);
} else console.log('daftar | lunas <id> | gambar <id> [status] | buat <id> [sumber mulai selesai gaya] | posting <id> | tolak <id> <alasan>');
