// Kirim STIKER BERSUARA ke WhatsApp (tipe pesan baru, dibedah dari stiker bersuara asli 30 Nov 2026).
// Struktur hasil bedah:  Message.134 (FutureProof) → .1 Message → .26 StickerMessage { …biasa…, 26: AudioMessage }.
// Proto Baileys belum mengenal field 134 & StickerMessage.26, jadi byte-nya disusun manual lalu ditempel saat encode.
// Pemakaian: node suara.mjs <nomor|jid> <stiker.webp> <audio (mp3/ogg/wav/mp4…)> [mulai] [durasi]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { makeWASocket, useMultiFileAuthState, Browsers, fetchLatestBaileysVersion, prepareWAMessageMedia, proto } from '@whiskeysockets/baileys';
import protobuf from 'protobufjs';
import pino from 'pino';

const DIR = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const [tujuan, webp, audioSrc, mulai = '0', durasi = '10'] = process.argv.slice(2);
if (!tujuan || !webp || !audioSrc) {
  console.error('pakai: node suara.mjs <nomor> <stiker.webp> <audio> [mulai] [durasi≤30]');
  process.exit(1);
}
const jid = tujuan.includes('@') ? tujuan : `${tujuan.replace(/\D/g, '')}@s.whatsapp.net`;

// 1) audio → ogg/opus mono, maks 30 detik
const ogg = path.join(DIR, `suara-${Date.now()}.ogg`);
execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(mulai), '-t', String(Math.min(30, Number(durasi))), '-i', audioSrc, '-vn', '-af', 'asetpts=PTS-STARTPTS', '-ac', '1', '-ar', '48000', '-c:a', 'libopus', '-b:a', '48k', '-avoid_negative_ts', 'make_zero', ogg]);
const detik = Math.round(Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', ogg]).toString()) || 1);

// 2) sambung — sesi enkripsi lama sering rusak (Bad MAC → "Menunggu pesan ini"), jadi dibuang dulu tiap kirim
for (const f of fs.readdirSync(path.join(DIR, 'auth'))) if (/^(session|sender)-/.test(f)) fs.unlinkSync(path.join(DIR, 'auth', f));
const { state, saveCreds } = await useMultiFileAuthState(path.join(DIR, 'auth'));
const { version } = await fetchLatestBaileysVersion().catch(() => ({}));
const terkirim = new Map(); // untuk balas permintaan kirim-ulang (retry) dari HP penerima
const sock = makeWASocket({ auth: state, logger: pino({ level: 'silent' }), version, browser: Browsers.macOS('Chrome'), markOnlineOnConnect: false, syncFullHistory: false, getMessage: async (k) => terkirim.get(k.id) });
sock.ev.on('creds.update', saveCreds);
await new Promise((res, rej) => sock.ev.on('connection.update', (u) => { if (u.connection === 'open') res(); if (u.connection === 'close') rej(new Error('koneksi tutup ' + u.lastDisconnect?.error?.output?.statusCode)); }));

// 3) unggah stiker & audio (terenkripsi) lewat Baileys
const up = { upload: sock.waUploadToServer };
const { stickerMessage } = await prepareWAMessageMedia({ sticker: fs.readFileSync(webp) }, up);
stickerMessage.isAnimated = true;
const { audioMessage } = await prepareWAMessageMedia({ audio: fs.readFileSync(ogg), mimetype: 'audio/ogg; codecs=opus' }, up);
audioMessage.seconds = detik;
// waveform 64 titik (0–100) — stiker bersuara asli punya field 19 ini; tanpa ini HP tidak menampilkan suara
const pcm = execFileSync('ffmpeg', ['-v', 'error', '-i', ogg, '-ac', '1', '-ar', '8000', '-f', 's16le', '-']);
const n = Math.floor(pcm.length / 2);
const per = Math.max(1, Math.floor(n / 64));
const rms = [];
for (let b = 0; b < 64; b++) {
  let sum = 0;
  for (let i = b * per; i < Math.min(n, (b + 1) * per); i++) { const v = pcm.readInt16LE(i * 2) / 32768; sum += v * v; }
  rms.push(Math.sqrt(sum / per));
}
const maks = Math.max(...rms, 1e-6);
audioMessage.waveform = Uint8Array.from(rms.map((v) => Math.round((v / maks) * 100)));

// 4) susun byte: StickerMessage + field 26 (AudioMessage) → Message.26 → FutureProof.1 → Message.134
const W = protobuf.Writer;
const stikerBytes = (() => {
  const w = proto.Message.StickerMessage.encode(stickerMessage);
  w.uint32((26 << 3) | 2).bytes(proto.Message.AudioMessage.encode(audioMessage).finish());
  return w.finish();
})();
const innerMsg = W.create().uint32((26 << 3) | 2).bytes(stikerBytes).finish();
const futureProof = W.create().uint32((1 << 3) | 2).bytes(innerMsg).finish();

// 5) tempel field 134 pada encode pesan placeholder (hanya messageContextInfo)
const asli = proto.Message.encode.bind(proto.Message);
let aktif = true;
proto.Message.encode = (m, w) => {
  const wr = asli(m, w);
  const kunci = Object.keys(m || {}).filter((k) => m[k] != null);
  if (aktif && kunci.length === 1 && kunci[0] === 'messageContextInfo') wr.uint32((134 << 3) | 2).bytes(futureProof);
  return wr;
};
const placeholder = { messageContextInfo: { deviceListMetadataVersion: 2, messageSecret: crypto.getRandomValues(new Uint8Array(32)) } };
const id = await sock.relayMessage(jid, placeholder, {});
terkirim.set(id, placeholder);
// tetap hidup ±40 dtk supaya permintaan retry dari HP penerima bisa dijawab (kalau tidak: "Menunggu pesan ini")
await new Promise((r) => setTimeout(r, 40000));
aktif = false;
console.log('TERKIRIM stiker bersuara', jid, path.basename(webp), `${detik}s`);
fs.unlinkSync(ogg);
await new Promise((r) => setTimeout(r, 3000));
sock.end(undefined);
process.exit(0);
