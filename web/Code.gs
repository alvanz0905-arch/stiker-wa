// Backend web editor stiker (Google Apps Script, di akun Google pemilik).
// Pasang: script.google.com → proyek baru → tempel file ini → ganti KUNCI → Deploy → Web app
//   (Execute as: Me, Who has access: Anyone) → salin URL /exec ke web/config.js.
// Request masuk: video disimpan di folder Drive "REQUEST STIKER", baris baru di sheet "ANTRIAN REQUEST STIKER".
// Axel (laptop) membaca antrian lewat doGet?key=KUNCI&aksi=antrian / file / tandai.

const KUNCI = 'GANTI_DENGAN_KUNCI_RAHASIA';
const NAMA_FOLDER = 'REQUEST STIKER';
const NAMA_SHEET = 'ANTRIAN REQUEST STIKER';
const BATAS_HARIAN = 2;           // request per perangkat per hari
const BATAS_TOTAL = 60;           // request semua orang per hari (jaga Drive tidak penuh)
const MAKS_DETIK = 30;
const BATAS_TUNGGU = 30;          // request yang boleh menunggu bersamaan (semua orang)
const MAKS_MB = 25;               // ukuran video upload
const SITUS = /^https:\/\/([\w-]+\.)*(tiktok\.com|youtube\.com|youtu\.be|instagram\.com|facebook\.com|fb\.watch|x\.com|twitter\.com)\//i;
const KOLOM = ['waktu', 'id', 'perangkat', 'nama', 'link', 'file_id', 'mulai', 'selesai',
  'crop_x', 'crop_y', 'crop_s', 'lebar', 'tinggi', 'gaya', 'suara', 'status', 'catatan', 'crop_h', 'vip', 'cari'];
// VIP (sawer Saweria min Rp1.000, kode request ditulis di pesan sawer):
//   vip='antri' = lewati antrian · vip='cari' = Axel yang cariin videonya dari gambar/petunjuk.
//   Request VIP masuk dengan status 'bayar'; Axel cek Saweria lalu tandai status 'baru' (diproses duluan).
const MENUNGGU = ['baru', 'bayar'];
// Webhook Saweria (otomatis): URL di Saweria → Integrasi → Webhook = <URL /exec>?saweria=TOKEN_WEBHOOK
// Apps Script tidak bisa membaca header tanda tangan Saweria, jadi pengamannya token rahasia di URL.
const TOKEN_WEBHOOK = 'GANTI_DENGAN_TOKEN_WEBHOOK';
const MIN_SAWER = 1000;

function saweran_() { // catatan semua saweran yang masuk (audit), sheet kedua di file antrian
  const ss = sheet_().getParent();
  let s = ss.getSheetByName('SAWERAN');
  if (!s) { s = ss.insertSheet('SAWERAN'); s.appendRow(['waktu', 'id_saweria', 'nama', 'nominal', 'pesan', 'kode', 'hasil']); s.setFrozenRows(1); }
  return s;
}

function webhookSaweria_(e) {
  const d = JSON.parse(e.postData.contents || '{}');
  const log = saweran_();
  const idSaw = String(d.id || '');
  if (idSaw && log.getDataRange().getValues().some((r) => r[1] === idSaw)) return json_({ ok: true, dobel: true }); // dikirim ulang
  const nominal = Number(d.amount_raw != null ? d.amount_raw : d.amount) || 0;
  const pesan = String(d.message || '');
  const kode = (pesan.toUpperCase().replace(/\s+/g, '').match(/R\d{12}/) || [''])[0];
  let hasil = 'tanpa kode';
  let kodeCocok = kode;
  if (!kode && nominal >= MIN_SAWER) { // penyawer lupa tulis kode: cocokkan ke request VIP yang sedang nunggu bayar (3 Des 01.36)
    const data0 = sheet_().getDataRange().getValues();
    const batas = Date.now() - 3 * 3600 * 1000;
    const nunggu = data0.slice(1).filter((r) => r[15] === 'bayar' && new Date(r[0]).getTime() > batas);
    const nm = String(d.donator_name || '').replace(/^@/, '').trim().toLowerCase();
    const samaNama = nunggu.filter((r) => nm && String(r[3] || '').replace(/^@/, '').trim().toLowerCase() === nm);
    const pilih = samaNama.length === 1 ? samaNama[0] : (nunggu.length === 1 ? nunggu[0] : null);
    if (pilih) kodeCocok = pilih[1];
    else if (nunggu.length > 1) hasil = 'tanpa kode (' + nunggu.length + ' VIP nunggu, cek manual)';
  }
  if (kodeCocok) {
    const sh = sheet_(); const data = sh.getDataRange().getValues();
    const i = data.findIndex((r) => r[1] === kodeCocok);
    if (i < 1) hasil = 'kode tidak ada';
    else if (data[i][15] !== 'bayar') hasil = 'bukan menunggu bayar (' + data[i][15] + ')';
    else if (nominal < MIN_SAWER) hasil = 'kurang dari minimal';
    else {
      // format catatan dibaca antrian.mjs untuk ucapan VIP di saluran: lunas Saweria Rp<n> | <nama> | <pesan tanpa kode>
      const bersih = pesan.replace(/r\s*\d[\d\s]{10,}\d/gi, '').replace(/https?:\/\/\S+/g, '').replace(/[|]/g, '/').replace(/\s+/g, ' ').trim();
      sh.getRange(i + 1, 16, 1, 2).setValues([['baru', `lunas Saweria Rp${nominal} | ${teks_(String(d.donator_name || '').replace(/[|]/g, '/'), 40)} | ${teks_(bersih, 150)}`]]);
      hasil = kode ? 'lunas' : 'lunas (tanpa kode, dicocokkan otomatis)';
    }
  }
  log.appendRow([new Date(), idSaw, teks_(d.donator_name, 60), nominal, teks_(pesan, 200), kodeCocok || '', hasil]);
  return json_({ ok: true, hasil: hasil });
}

// urutan antrian: VIP duluan, lalu sesuai waktu masuk
function urut_(data) {
  const t = data.slice(1).filter((r) => r[15] === 'baru');
  return t.filter((r) => r[18]).concat(t.filter((r) => !r[18]));
}

function sheet_() {
  const p = PropertiesService.getScriptProperties();
  const id = p.getProperty('SHEET_ID');
  if (id) {
    const s = SpreadsheetApp.openById(id).getSheets()[0];
    if (s.getRange(1, KOLOM.length).getValue() !== KOLOM[KOLOM.length - 1]) s.getRange(1, 1, 1, KOLOM.length).setValues([KOLOM]);
    return s;
  }
  const ss = SpreadsheetApp.create(NAMA_SHEET);
  const sh = ss.getSheets()[0];
  sh.appendRow(KOLOM);
  sh.setFrozenRows(1);
  DriveApp.getFileById(ss.getId()).moveTo(folder_());
  p.setProperty('SHEET_ID', ss.getId());
  return sh;
}

function folder_() {
  const it = DriveApp.getFoldersByName(NAMA_FOLDER);
  return it.hasNext() ? it.next() : DriveApp.createFolder(NAMA_FOLDER);
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// teks dari pengunjung: cegah dibaca sebagai rumus sheet
function teks_(v, n) {
  const t = String(v || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
  return /^[=+\-@]/.test(t) ? "'" + t : t;
}

function angka_(v, min, max) {
  const n = Number(v);
  if (!isFinite(n)) return '';
  return Math.min(max, Math.max(min, Math.round(n * 100) / 100));
}

function doPost(e) {
  const kunci = LockService.getScriptLock();
  kunci.waitLock(20000);
  try {
    const q = e.parameter || {};
    if (q.saweria !== undefined) {
      if (TOKEN_WEBHOOK.indexOf('GANTI') === 0 || q.saweria !== TOKEN_WEBHOOK) return json_({ ok: false, pesan: 'tidak diizinkan' });
      return webhookSaweria_(e);
    }
    const d = JSON.parse(e.postData.contents);
    const sh = sheet_();
    const perangkat = String(d.perangkat || '').replace(/[^a-z0-9]/gi, '').slice(0, 40);
    if (!perangkat) return json_({ ok: false, pesan: 'Perangkat tidak dikenali, muat ulang halaman.' });

    const hariIni = Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyy-MM-dd');
    const data = sh.getDataRange().getValues();
    // antrian: satu perangkat hanya boleh punya 1 request yang menunggu
    const tunggu = urut_(data);
    const nunggu = data.slice(1).find((r) => MENUNGGU.indexOf(r[15]) >= 0 && r[2] === perangkat);
    if (nunggu) {
      const no = tunggu.findIndex((r) => r[1] === nunggu[1]) + 1;
      const p = nunggu[15] === 'bayar' ? `Request VIP kamu (kode ${nunggu[1]}) masih nunggu sawer dicek yaa 🙏` : `Request kamu yang tadi masih ngantri (nomor ${no}). Tunggu jadi dulu yaa 🙏`;
      return json_({ ok: false, pesan: p, id: nunggu[1], antrian: no, status: nunggu[15] });
    }
    const vip = ['antri', 'cari'].indexOf(d.vip) >= 0 ? d.vip : '';
    if (tunggu.length >= BATAS_TUNGGU) return json_({ ok: false, pesan: 'Antrian lagi penuh, coba beberapa saat lagi yaa 🙏' });
    const barisHariIni = data.slice(1).filter((r) => Utilities.formatDate(new Date(r[0]), 'Asia/Makassar', 'yyyy-MM-dd') === hariIni);
    if (barisHariIni.length >= BATAS_TOTAL) return json_({ ok: false, pesan: 'Antrian hari ini penuh, coba lagi besok yaa 🙏' });
    const jumlah = barisHariIni.filter((r) => r[2] === perangkat).length;
    if (jumlah >= BATAS_HARIAN) return json_({ ok: false, pesan: `Kuota hari ini habis (${BATAS_HARIAN}x). Coba lagi besok yaa 🙏` });

    const link = String(d.link || '').trim().slice(0, 500);
    const cari = vip === 'cari' ? teks_(d.cari, 400) : '';
    let fileId = '';
    if (vip === 'cari' && !d.file && cari.length < 4) return json_({ ok: false, pesan: 'Kasih gambar atau tulis petunjuknya dulu yaa (nama artis, kalimat yang dicari).' });
    if (d.file) {
      const bytes = Utilities.base64Decode(d.file);
      if (bytes.length > MAKS_MB * 1024 * 1024) return json_({ ok: false, pesan: `Video kegedean, maks ${MAKS_MB} MB.` });
      const mime = String(d.mime || '');
      if (!/^(video\/(mp4|quicktime|webm|3gpp|x-matroska)|image\/(jpeg|png|webp|gif))$/.test(mime)) return json_({ ok: false, pesan: 'File harus video atau gambar yaa.' });
      const blob = Utilities.newBlob(bytes, mime, String(d.namaFile || 'video').replace(/[^\w.-]+/g, '_').slice(0, 80));
      fileId = folder_().createFile(blob).getId();
    } else if (vip !== 'cari' && !SITUS.test(link)) {
      return json_({ ok: false, pesan: 'Upload video atau tempel link TikTok/YouTube/IG/FB/X yaa.' });
    }

    if (!d.file && link && tunggu.some((r) => r[4] === link)) return json_({ ok: false, pesan: 'Link ini udah ada di antrian 😊' });

    const id = 'R' + Utilities.formatDate(new Date(), 'Asia/Makassar', 'MMddHHmmss') + Math.floor(Math.random() * 90 + 10);
    const mulai = angka_(d.mulai, 0, 36000) || 0;
    let selesai = angka_(d.selesai, 0, 36000);
    if (selesai === '' || selesai <= mulai) selesai = mulai + 6;
    if (selesai - mulai > MAKS_DETIK) selesai = mulai + MAKS_DETIK;
    const gaya = ['kotak', 'crop', 'atas', 'bawah', 'fit'].indexOf(d.gaya) >= 0 ? d.gaya : 'crop';
    sh.appendRow([new Date(), id, perangkat, teks_(d.nama, 60), d.file ? '' : link, fileId, mulai, selesai,
      angka_(d.cropX, 0, 10000), angka_(d.cropY, 0, 10000), angka_(d.cropS, 0, 10000),
      angka_(d.lebar, 0, 10000), angka_(d.tinggi, 0, 10000), gaya, d.suara ? 'ya' : 'tidak', vip ? 'bayar' : 'baru', '', angka_(d.cropH, 0, 10000), vip, cari]);
    if (vip) return json_({ ok: true, id: id, vip: vip, status: 'bayar' });
    return json_({ ok: true, id: id, antrian: tunggu.length + 1 });
  } catch (err) {
    return json_({ ok: false, pesan: 'Server error: ' + err.message });
  } finally {
    kunci.releaseLock();
  }
}

function doGet(e) {
  const p = e.parameter || {};
  if (p.aksi === 'cek' && p.id && p.perangkat) { // pengunjung melihat status request-nya sendiri
    const all = sheet_().getDataRange().getValues();
    const r = all.slice(1).find((x) => x[1] === p.id && x[2] === p.perangkat);
    if (!r) return json_({ ok: false });
    return json_({ ok: true, status: r[15], vip: r[18] || '', antrian: urut_(all).findIndex((x) => x[1] === p.id) + 1 });
  }
  if (p.aksi === 'papan') { // papan traktir publik: 50 penyawer terbanyak (nama + total), data uji dibuang
    const rows = saweran_().getDataRange().getValues().slice(1);
    const kumpul = {};
    rows.forEach((r) => {
      const id = String(r[1] || ''), nama = String(r[2] || '').replace(/^'/, '').trim(), n = Number(r[3]) || 0;
      if (!id || /^TES-|^0{8}-/.test(id) || !nama || n <= 0) return;
      const k = nama.toLowerCase();
      if (!kumpul[k]) kumpul[k] = { nama: nama.slice(0, 30), total: 0, kali: 0 };
      kumpul[k].total += n; kumpul[k].kali += 1;
    });
    const papan = Object.values(kumpul).sort((a, b) => b.total - a.total || b.kali - a.kali).slice(0, 50);
    return json_({ ok: true, papan: papan });
  }
  if (p.aksi === 'status') {
    const n = urut_(sheet_().getDataRange().getValues()).length;
    return json_({ ok: true, antrian: n });
  }
  if (p.key !== KUNCI) return json_({ ok: false, pesan: 'tidak diizinkan' });
  const sh = sheet_();
  const data = sh.getDataRange().getValues();
  if (p.aksi === 'antrian') {
    const rows = data.slice(1).map((r, i) => {
      const o = { baris: i + 2 };
      KOLOM.forEach((k, j) => { o[k] = r[j] instanceof Date ? r[j].toISOString() : r[j]; });
      return o;
    }).filter((o) => o.status === (p.status || 'baru'));
    rows.sort((a, b) => (b.vip ? 1 : 0) - (a.vip ? 1 : 0)); // VIP duluan (sort stabil: sisanya tetap urut waktu)
    return json_({ ok: true, rows: rows });
  }
  if (p.aksi === 'file' && p.id) {
    if (!data.slice(1).some((r) => r[5] === p.id)) return json_({ ok: false, pesan: 'bukan file antrian' }); // hanya file request, bukan Drive lain
    const f = DriveApp.getFileById(p.id);
    return json_({ ok: true, nama: f.getName(), mime: f.getMimeType(), data: Utilities.base64Encode(f.getBlob().getBytes()) });
  }
  if (p.aksi === 'tandai' && p.id) {
    const i = data.findIndex((r) => r[1] === p.id);
    if (i < 1) return json_({ ok: false, pesan: 'id tidak ada' });
    sh.getRange(i + 1, 16, 1, 2).setValues([[p.status || 'selesai', String(p.catatan || '').slice(0, 200)]]);
    return json_({ ok: true });
  }
  return json_({ ok: false, pesan: 'aksi?' });
}
