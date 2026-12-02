// Cifrado del backup (docs/arquitectura.md §8): AES-256-GCM con una clave derivada de la frase del
// usuario con PBKDF2-SHA256. Librerías @noble (JS puro y auditadas): corren igual en la app y en Jest.
import { gcm } from '@noble/ciphers/aes.js';
import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';

export const BACKUP_FORMAT = 'app-financiera-backup';
export const BACKUP_VERSION = 1;
/** iteraciones de PBKDF2; quedan en el archivo para poder subirlas sin romper backups viejos */
export const PBKDF2_ITERATIONS = 150_000;
export const MIN_PASSPHRASE_LENGTH = 8;

export interface EncryptedBackup {
  format: typeof BACKUP_FORMAT;
  version: number;
  createdAt: string;
  kdf: { name: 'PBKDF2-SHA256'; iterations: number; salt: string };
  cipher: { name: 'AES-256-GCM'; nonce: string };
  /** texto cifrado + etiqueta GCM, en base64 */
  data: string;
}

export type RandomBytes = (n: number) => Uint8Array;

export class BackupError extends Error {
  constructor(
    readonly code: 'formato' | 'version' | 'frase' | 'datos',
    message: string,
  ) {
    super(message);
  }
}

// ---------- base64 (btoa/atob existen en Hermes y en Node) ----------

export function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export function fromBase64(text: string): Uint8Array {
  const bin = atob(text);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// ---------- UTF-8 ----------
// Propio en vez de TextEncoder/TextDecoder: no hay garantía de que Hermes traiga TextDecoder.

export function utf8ToBytes(text: string): Uint8Array {
  const out: number[] = [];
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (cp < 0x80) out.push(cp);
    else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    else if (cp < 0x10000) out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    else out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
  }
  return Uint8Array.from(out);
}

export function bytesToUtf8(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; ) {
    const b = bytes[i];
    const n = b < 0x80 ? 1 : b >= 0xf0 ? 4 : b >= 0xe0 ? 3 : 2;
    let cp = n === 1 ? b : b & (0xff >> (n + 1));
    for (let k = 1; k < n; k++) cp = (cp << 6) | (bytes[i + k] & 0x3f);
    out += String.fromCodePoint(cp);
    i += n;
  }
  return out;
}

// ---------- cifrar / descifrar ----------

/** El encabezado va como datos asociados: si alguien lo cambia, el descifrado falla. */
function aad(version: number, createdAt: string): Uint8Array {
  return utf8ToBytes(`${BACKUP_FORMAT}:${version}:${createdAt}`);
}

function deriveKey(passphrase: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  return pbkdf2Async(sha256, utf8ToBytes(passphrase.normalize('NFC')), salt, { c: iterations, dkLen: 32 });
}

export async function encryptBackup(
  plaintext: string,
  passphrase: string,
  random: RandomBytes,
  opts: { iterations?: number; now?: Date } = {},
): Promise<EncryptedBackup> {
  if (passphrase.length < MIN_PASSPHRASE_LENGTH) {
    throw new BackupError('frase', `La frase debe tener al menos ${MIN_PASSPHRASE_LENGTH} caracteres`);
  }
  const iterations = opts.iterations ?? PBKDF2_ITERATIONS;
  const createdAt = (opts.now ?? new Date()).toISOString();
  const salt = random(16);
  const nonce = random(12);
  const key = await deriveKey(passphrase, salt, iterations);
  const sealed = gcm(key, nonce, aad(BACKUP_VERSION, createdAt)).encrypt(utf8ToBytes(plaintext));
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    createdAt,
    kdf: { name: 'PBKDF2-SHA256', iterations, salt: toBase64(salt) },
    cipher: { name: 'AES-256-GCM', nonce: toBase64(nonce) },
    data: toBase64(sealed),
  };
}

/** Lee y valida el archivo; lanza BackupError('formato') si no es un backup de la app. */
export function parseBackupFile(text: string): EncryptedBackup {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new BackupError('formato', 'El archivo no es un backup de la app');
  }
  const b = parsed as Partial<EncryptedBackup>;
  if (b?.format !== BACKUP_FORMAT || typeof b.data !== 'string' || !b.kdf?.salt || !b.cipher?.nonce) {
    throw new BackupError('formato', 'El archivo no es un backup de la app');
  }
  if (b.version !== BACKUP_VERSION) {
    throw new BackupError('version', 'Este backup es de otra versión de la app');
  }
  return b as EncryptedBackup;
}

export async function decryptBackup(backup: EncryptedBackup, passphrase: string): Promise<string> {
  const key = await deriveKey(passphrase, fromBase64(backup.kdf.salt), backup.kdf.iterations);
  let plain: Uint8Array;
  try {
    plain = gcm(key, fromBase64(backup.cipher.nonce), aad(backup.version, backup.createdAt)).decrypt(
      fromBase64(backup.data),
    );
  } catch {
    // GCM no distingue: frase equivocada o archivo alterado
    throw new BackupError('frase', 'La frase no es correcta o el archivo está dañado');
  }
  return bytesToUtf8(plain);
}
