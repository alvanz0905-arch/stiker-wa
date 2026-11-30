// Kirim STIKER GERAK asli ke WhatsApp lewat Baileys (perangkat tertaut terpisah dari jembatan WA Web). Dibuat 30 Nov 2026.
// Pemakaian:
//   node stiker.mjs tautkan                       → tampilkan QR (qr.png) untuk di-scan dari HP nomor Axel: WA > Perangkat tertaut
//   node stiker.mjs kode <nomor-axel>             → minta kode tautan 8 huruf (ketik di HP: Tautkan dengan nomor telepon)
//   node stiker.mjs kirim <nomor|jid> <file.webp> → kirim stiker (gerak kalau webp-nya animasi)
// Sesi disimpan di ./auth (JANGAN dibagikan / di-commit).
import fs from 'node:fs';
import path from 'node:path';
import { makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, Browsers } from '@whiskeysockets/baileys';
import QRCode from 'qrcode';
import pino from 'pino';

const DIR = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const [cmd, tujuan, file] = process.argv.slice(2);
const log = pino({ level: process.env.LOG || 'silent' });

const sambung = async () => {
  const { state, saveCreds } = await useMultiFileAuthState(path.join(DIR, 'auth'));
  const { version } = await fetchLatestBaileysVersion().catch(() => ({ version: undefined }));
  const sock = makeWASocket({ auth: state, logger: log, version, browser: Browsers.macOS('Chrome'), markOnlineOnConnect: false, syncFullHistory: false, qrTimeout: 60000 });
  sock.ev.on('creds.update', saveCreds);
  return sock;
};

const tunggu = (sock) =>
  new Promise((res, rej) => {
    sock.ev.on('connection.update', async (u) => {
      if (u.qr && cmd === 'kode' && !sock.__kodeDiminta) {
        sock.__kodeDiminta = true;
        const kode = await sock.requestPairingCode(tujuan.replace(/\D/g, ''));
        console.log('KODE', kode);
        return;
      }
      if (u.qr && cmd !== 'kode') {
        const out = path.join(DIR, 'qr.png');
        await QRCode.toFile(out, u.qr, { width: 520, margin: 2 });
        console.log('QR', out);
      }
      if (u.connection === 'open') res(sock);
      if (u.connection === 'close') {
        const code = u.lastDisconnect?.error?.output?.statusCode;
        rej(Object.assign(new Error('koneksi tutup ' + code), { code, restart: code === DisconnectReason.restartRequired }));
      }
    });
  });

const jidDari = (t) => (t.includes('@') ? t : `${t.replace(/\D/g, '')}@s.whatsapp.net`);

async function utama() {
  for (let coba = 0; coba < 3; coba++) {
    const sock = await sambung();
    try {
      await tunggu(sock);
      if (cmd === 'tautkan' || cmd === 'kode') {
        console.log('TERTAUT', sock.user?.id);
        await new Promise((r) => setTimeout(r, 4000));
      } else if (cmd === 'kirim') {
        if (!tujuan || !file) throw new Error('pakai: node stiker.mjs kirim <nomor> <file.webp>');
        await sock.sendMessage(jidDari(tujuan), { sticker: fs.readFileSync(file) });
        console.log('TERKIRIM', jidDari(tujuan), path.basename(file));
        await new Promise((r) => setTimeout(r, 3000));
      }
      sock.end(undefined);
      return;
    } catch (e) {
      sock.end(undefined);
      if (e.restart) continue; // setelah scan QR, WA minta sambung ulang sekali
      throw e;
    }
  }
}
utama().then(() => process.exit(0), (e) => { console.error('GAGAL', e.message); process.exit(1); });
