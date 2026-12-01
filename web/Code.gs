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
  'crop_x', 'crop_y', 'crop_s', 'lebar', 'tinggi', 'gaya', 'suara', 'status', 'catatan', 'crop_h'];

function sheet_() {
  const p = PropertiesService.getScriptProperties();
  const id = p.getProperty('SHEET_ID');
  if (id) return SpreadsheetApp.openById(id).getSheets()[0];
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
    const d = JSON.parse(e.postData.contents);
    const sh = sheet_();
    const perangkat = String(d.perangkat || '').replace(/[^a-z0-9]/gi, '').slice(0, 40);
    if (!perangkat) return json_({ ok: false, pesan: 'Perangkat tidak dikenali, muat ulang halaman.' });

    const hariIni = Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyy-MM-dd');
    const data = sh.getDataRange().getValues();
    // antrian: satu perangkat hanya boleh punya 1 request yang menunggu
    const tunggu = data.slice(1).filter((r) => r[15] === 'baru');
    const punyaku = tunggu.findIndex((r) => r[2] === perangkat);
    if (punyaku >= 0) return json_({ ok: false, pesan: `Request kamu yang tadi masih ngantri (nomor ${punyaku + 1}). Tunggu jadi dulu yaa 🙏`, id: tunggu[punyaku][1], antrian: punyaku + 1 });
    if (tunggu.length >= BATAS_TUNGGU) return json_({ ok: false, pesan: 'Antrian lagi penuh, coba beberapa saat lagi yaa 🙏' });
    const barisHariIni = data.slice(1).filter((r) => Utilities.formatDate(new Date(r[0]), 'Asia/Makassar', 'yyyy-MM-dd') === hariIni);
    if (barisHariIni.length >= BATAS_TOTAL) return json_({ ok: false, pesan: 'Antrian hari ini penuh, coba lagi besok yaa 🙏' });
    const jumlah = barisHariIni.filter((r) => r[2] === perangkat).length;
    if (jumlah >= BATAS_HARIAN) return json_({ ok: false, pesan: `Kuota hari ini habis (${BATAS_HARIAN}x). Coba lagi besok yaa 🙏` });

    const link = String(d.link || '').trim().slice(0, 500);
    let fileId = '';
    if (d.file) {
      const bytes = Utilities.base64Decode(d.file);
      if (bytes.length > MAKS_MB * 1024 * 1024) return json_({ ok: false, pesan: `Video kegedean, maks ${MAKS_MB} MB.` });
      const mime = String(d.mime || '');
      if (!/^(video\/(mp4|quicktime|webm|3gpp|x-matroska)|image\/(jpeg|png|webp|gif))$/.test(mime)) return json_({ ok: false, pesan: 'File harus video atau gambar yaa.' });
      const blob = Utilities.newBlob(bytes, mime, String(d.namaFile || 'video').replace(/[^\w.-]+/g, '_').slice(0, 80));
      fileId = folder_().createFile(blob).getId();
    } else if (!SITUS.test(link)) {
      return json_({ ok: false, pesan: 'Upload video atau tempel link TikTok/YouTube/IG/FB/X yaa.' });
    }

    if (!d.file && tunggu.some((r) => r[4] === link)) return json_({ ok: false, pesan: 'Link ini udah ada di antrian 😊' });

    const id = 'R' + Utilities.formatDate(new Date(), 'Asia/Makassar', 'MMddHHmmss') + Math.floor(Math.random() * 90 + 10);
    const mulai = angka_(d.mulai, 0, 36000) || 0;
    let selesai = angka_(d.selesai, 0, 36000);
    if (selesai === '' || selesai <= mulai) selesai = mulai + 6;
    if (selesai - mulai > MAKS_DETIK) selesai = mulai + MAKS_DETIK;
    const gaya = ['kotak', 'crop', 'atas', 'bawah', 'fit'].indexOf(d.gaya) >= 0 ? d.gaya : 'crop';
    sh.appendRow([new Date(), id, perangkat, teks_(d.nama, 60), d.file ? '' : link, fileId, mulai, selesai,
      angka_(d.cropX, 0, 10000), angka_(d.cropY, 0, 10000), angka_(d.cropS, 0, 10000),
      angka_(d.lebar, 0, 10000), angka_(d.tinggi, 0, 10000), gaya, d.suara ? 'ya' : 'tidak', 'baru', '', angka_(d.cropH, 0, 10000)]);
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
    const d = sheet_().getDataRange().getValues().slice(1);
    const r = d.find((x) => x[1] === p.id && x[2] === p.perangkat);
    if (!r) return json_({ ok: false });
    return json_({ ok: true, status: r[15], antrian: d.filter((x) => x[15] === 'baru').findIndex((x) => x[1] === p.id) + 1 });
  }
  if (p.aksi === 'status') {
    const n = sheet_().getDataRange().getValues().slice(1).filter((r) => r[15] === 'baru').length;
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
