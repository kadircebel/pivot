/**
 * Hermes uyumlu saf TypeScript kripto yardımcıları (WebCrypto / BigInt / TextEncoder gerektirmez).
 * ployan.me token şifreleme/çözme (PBKDF2-SHA256 1000 iter + AES-256-GCM) ve altyazı XOR karma üretimi için kullanılır.
 */

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

const AES_SBOX = new Uint8Array([
  0x63, 0x7c, 0x77, 0x7b, 0xf2, 0x6b, 0x6f, 0xc5, 0x30, 0x01, 0x67, 0x2b, 0xfe, 0xd7, 0xab, 0x76,
  0xca, 0x82, 0xc9, 0x7d, 0xfa, 0x59, 0x47, 0xf0, 0xad, 0xd4, 0xa2, 0xaf, 0x9c, 0xa4, 0x72, 0xc0,
  0xb7, 0xfd, 0x93, 0x26, 0x36, 0x3f, 0xf7, 0xcc, 0x34, 0xa5, 0xe5, 0xf1, 0x71, 0xd8, 0x31, 0x15,
  0x04, 0xc7, 0x23, 0xc3, 0x18, 0x96, 0x05, 0x9a, 0x07, 0x12, 0x80, 0xe2, 0xeb, 0x27, 0xb2, 0x75,
  0x09, 0x83, 0x2c, 0x1a, 0x1b, 0x6e, 0x5a, 0xa0, 0x52, 0x3b, 0xd6, 0xb3, 0x29, 0xe3, 0x2f, 0x84,
  0x53, 0xd1, 0x00, 0xed, 0x20, 0xfc, 0xb1, 0x5b, 0x6a, 0xcb, 0xbe, 0x39, 0x4a, 0x4c, 0x58, 0xcf,
  0xd0, 0xef, 0xaa, 0xfb, 0x43, 0x4d, 0x33, 0x85, 0x45, 0xf9, 0x02, 0x7f, 0x50, 0x3c, 0x9f, 0xa8,
  0x51, 0xa3, 0x40, 0x8f, 0x92, 0x9d, 0x38, 0xf5, 0xbc, 0xb6, 0xda, 0x21, 0x10, 0xff, 0xf3, 0xd2,
  0xcd, 0x0c, 0x13, 0xec, 0x5f, 0x97, 0x44, 0x17, 0xc4, 0xa7, 0x7e, 0x3d, 0x64, 0x5d, 0x19, 0x73,
  0x60, 0x81, 0x4f, 0xdc, 0x22, 0x2a, 0x90, 0x88, 0x46, 0xee, 0xb8, 0x14, 0xde, 0x5e, 0x0b, 0xdb,
  0xe0, 0x32, 0x3a, 0x0a, 0x49, 0x06, 0x24, 0x5c, 0xc2, 0xd3, 0xac, 0x62, 0x91, 0x95, 0xe4, 0x79,
  0xe7, 0xc8, 0x37, 0x6d, 0x8d, 0xd5, 0x4e, 0xa9, 0x6c, 0x56, 0xf4, 0xea, 0x65, 0x7a, 0xae, 0x08,
  0xba, 0x78, 0x25, 0x2e, 0x1c, 0xa6, 0xb4, 0xc6, 0xe8, 0xdd, 0x74, 0x1f, 0x4b, 0xbd, 0x8b, 0x8a,
  0x70, 0x3e, 0xb5, 0x66, 0x48, 0x03, 0xf6, 0x0e, 0x61, 0x35, 0x57, 0xb9, 0x86, 0xc1, 0x1d, 0x9e,
  0xe1, 0xf8, 0x98, 0x11, 0x69, 0xd9, 0x8e, 0x94, 0x9b, 0x1e, 0x87, 0xe9, 0xce, 0x55, 0x28, 0xdf,
  0x8c, 0xa1, 0x89, 0x0d, 0xbf, 0xe6, 0x42, 0x68, 0x41, 0x99, 0x2d, 0x0f, 0xb0, 0x54, 0xbb, 0x16,
]);

const AES_RCON = [0x00, 0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40];

export function utf8ToBytes(str: string): Uint8Array {
  const bytes: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let code = str.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        code = 0x10000 + ((code - 0xd800) << 10) + (next - 0xdc00);
        i++;
        bytes.push(
          0xf0 | (code >> 18),
          0x80 | ((code >> 12) & 0x3f),
          0x80 | ((code >> 6) & 0x3f),
          0x80 | (code & 0x3f)
        );
      } else {
        bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
      }
    } else {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }
  return new Uint8Array(bytes);
}

export function bytesToUtf8(bytes: Uint8Array): string {
  let out = '';
  let i = 0;
  while (i < bytes.length) {
    const b0 = bytes[i++];
    if (b0 < 0x80) {
      out += String.fromCharCode(b0);
    } else if ((b0 & 0xe0) === 0xc0 && i < bytes.length) {
      const b1 = bytes[i++];
      out += String.fromCharCode(((b0 & 0x1f) << 6) | (b1 & 0x3f));
    } else if ((b0 & 0xf0) === 0xe0 && i + 1 < bytes.length) {
      const b1 = bytes[i++];
      const b2 = bytes[i++];
      out += String.fromCharCode(((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f));
    } else if ((b0 & 0xf8) === 0xf0 && i + 2 < bytes.length) {
      const b1 = bytes[i++];
      const b2 = bytes[i++];
      const b3 = bytes[i++];
      const cp =
        (((b0 & 0x07) << 18) | ((b1 & 0x3f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f)) - 0x10000;
      out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
    }
  }
  return out;
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    const h = bytes[i].toString(16);
    out += h.length === 1 ? `0${h}` : h;
  }
  return out;
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function randomBytes(len: number): Uint8Array {
  const buf = new Uint8Array(len);
  const cryptoRef = (globalThis as any).crypto;
  if (cryptoRef && typeof cryptoRef.getRandomValues === 'function') {
    cryptoRef.getRandomValues(buf);
    return buf;
  }
  for (let i = 0; i < len; i++) {
    buf[i] = Math.floor(Math.random() * 256);
  }
  return buf;
}

function rotr32(v: number, bits: number): number {
  return (v >>> bits) | (v << (32 - bits));
}

export function sha256(data: Uint8Array): Uint8Array {
  const bitLen = data.length * 8;
  const paddedLen = Math.ceil((data.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(data, 0);
  padded[data.length] = 0x80;

  const hiLen = Math.floor(bitLen / 0x100000000);
  const loLen = bitLen >>> 0;
  padded[paddedLen - 8] = (hiLen >>> 24) & 0xff;
  padded[paddedLen - 7] = (hiLen >>> 16) & 0xff;
  padded[paddedLen - 6] = (hiLen >>> 8) & 0xff;
  padded[paddedLen - 5] = hiLen & 0xff;
  padded[paddedLen - 4] = (loLen >>> 24) & 0xff;
  padded[paddedLen - 3] = (loLen >>> 16) & 0xff;
  padded[paddedLen - 2] = (loLen >>> 8) & 0xff;
  padded[paddedLen - 1] = loLen & 0xff;

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);

  for (let off = 0; off < paddedLen; off += 64) {
    for (let i = 0; i < 16; i++) {
      const idx = off + i * 4;
      w[i] =
        ((padded[idx] << 24) |
          (padded[idx + 1] << 16) |
          (padded[idx + 2] << 8) |
          padded[idx + 3]) >>>
        0;
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr32(w[i - 15], 7) ^ rotr32(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr32(w[i - 2], 17) ^ rotr32(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr32(e, 6) ^ rotr32(e, 11) ^ rotr32(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr32(a, 2) ^ rotr32(a, 13) ^ rotr32(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const words = [h0, h1, h2, h3, h4, h5, h6, h7];
  for (let i = 0; i < 8; i++) {
    out[i * 4] = (words[i] >>> 24) & 0xff;
    out[i * 4 + 1] = (words[i] >>> 16) & 0xff;
    out[i * 4 + 2] = (words[i] >>> 8) & 0xff;
    out[i * 4 + 3] = words[i] & 0xff;
  }
  return out;
}

export function hmacSha256(key: Uint8Array, msg: Uint8Array): Uint8Array {
  const blockSize = 64;
  const k = key.length > blockSize ? sha256(key) : key;
  const iKeyPad = new Uint8Array(blockSize + msg.length);
  const oKeyPad = new Uint8Array(blockSize + 32);

  for (let i = 0; i < blockSize; i++) {
    const kb = i < k.length ? k[i] : 0;
    iKeyPad[i] = kb ^ 0x36;
    oKeyPad[i] = kb ^ 0x5c;
  }
  iKeyPad.set(msg, blockSize);
  const inner = sha256(iKeyPad);
  oKeyPad.set(inner, blockSize);
  return sha256(oKeyPad);
}

export function pbkdf2Sha256(
  password: Uint8Array,
  salt: Uint8Array,
  iterations: number,
  dkLen: number
): Uint8Array {
  const out = new Uint8Array(dkLen);
  const blockCount = Math.ceil(dkLen / 32);
  const saltBlock = new Uint8Array(salt.length + 4);
  saltBlock.set(salt, 0);

  for (let blockIdx = 1; blockIdx <= blockCount; blockIdx++) {
    saltBlock[salt.length] = (blockIdx >>> 24) & 0xff;
    saltBlock[salt.length + 1] = (blockIdx >>> 16) & 0xff;
    saltBlock[salt.length + 2] = (blockIdx >>> 8) & 0xff;
    saltBlock[salt.length + 3] = blockIdx & 0xff;

    let u = hmacSha256(password, saltBlock);
    const t = new Uint8Array(u);
    for (let iter = 1; iter < iterations; iter++) {
      u = hmacSha256(password, u);
      for (let j = 0; j < 32; j++) {
        t[j] ^= u[j];
      }
    }

    const offset = (blockIdx - 1) * 32;
    const copyLen = Math.min(32, dkLen - offset);
    out.set(t.subarray(0, copyLen), offset);
  }
  return out;
}

function aes256KeyExpansion(key: Uint8Array): Uint8Array {
  // 256-bit key -> Nk=8, Nr=14 -> 60 words = 240 bytes
  const w = new Uint8Array(240);
  w.set(key.subarray(0, 32), 0);

  for (let i = 8; i < 60; i++) {
    let t0 = w[(i - 1) * 4];
    let t1 = w[(i - 1) * 4 + 1];
    let t2 = w[(i - 1) * 4 + 2];
    let t3 = w[(i - 1) * 4 + 3];

    if (i % 8 === 0) {
      const tmp = t0;
      t0 = AES_SBOX[t1] ^ AES_RCON[i / 8];
      t1 = AES_SBOX[t2];
      t2 = AES_SBOX[t3];
      t3 = AES_SBOX[tmp];
    } else if (i % 8 === 4) {
      t0 = AES_SBOX[t0];
      t1 = AES_SBOX[t1];
      t2 = AES_SBOX[t2];
      t3 = AES_SBOX[t3];
    }

    const prev = (i - 8) * 4;
    const cur = i * 4;
    w[cur] = w[prev] ^ t0;
    w[cur + 1] = w[prev + 1] ^ t1;
    w[cur + 2] = w[prev + 2] ^ t2;
    w[cur + 3] = w[prev + 3] ^ t3;
  }
  return w;
}

function xtime(a: number): number {
  return a & 0x80 ? ((a << 1) ^ 0x1b) & 0xff : (a << 1) & 0xff;
}

function aes256EncryptBlockWithSchedule(w: Uint8Array, input: Uint8Array): Uint8Array {
  const s = new Uint8Array(16);
  for (let i = 0; i < 16; i++) {
    s[i] = input[i] ^ w[i];
  }

  for (let round = 1; round <= 14; round++) {
    // SubBytes
    for (let i = 0; i < 16; i++) {
      s[i] = AES_SBOX[s[i]];
    }

    // ShiftRows (column-major layout)
    let tmp = s[1];
    s[1] = s[5];
    s[5] = s[9];
    s[9] = s[13];
    s[13] = tmp;

    tmp = s[2];
    s[2] = s[10];
    s[10] = tmp;
    tmp = s[6];
    s[6] = s[14];
    s[14] = tmp;

    tmp = s[15];
    s[15] = s[11];
    s[11] = s[7];
    s[7] = s[3];
    s[3] = tmp;

    // MixColumns (first 13 rounds)
    if (round < 14) {
      for (let col = 0; col < 4; col++) {
        const idx = col * 4;
        const a0 = s[idx];
        const a1 = s[idx + 1];
        const a2 = s[idx + 2];
        const a3 = s[idx + 3];
        const xorAll = a0 ^ a1 ^ a2 ^ a3;
        s[idx] = a0 ^ xorAll ^ xtime(a0 ^ a1);
        s[idx + 1] = a1 ^ xorAll ^ xtime(a1 ^ a2);
        s[idx + 2] = a2 ^ xorAll ^ xtime(a2 ^ a3);
        s[idx + 3] = a3 ^ xorAll ^ xtime(a3 ^ a0);
      }
    }

    // AddRoundKey
    const kOff = round * 16;
    for (let i = 0; i < 16; i++) {
      s[i] ^= w[kOff + i];
    }
  }

  return s;
}

function gf128Mul(x: Uint8Array, y: Uint8Array): Uint8Array {
  const z = new Uint8Array(16);
  const v = new Uint8Array(y);

  for (let i = 0; i < 128; i++) {
    if ((x[i >> 3] & (0x80 >> (i & 7))) !== 0) {
      for (let b = 0; b < 16; b++) {
        z[b] ^= v[b];
      }
    }
    const lsb = v[15] & 1;
    for (let b = 15; b > 0; b--) {
      v[b] = (v[b] >>> 1) | ((v[b - 1] & 1) << 7);
    }
    v[0] = v[0] >>> 1;
    if (lsb !== 0) {
      v[0] ^= 0xe1;
    }
  }
  return z;
}

function ghash(h: Uint8Array, ciphertext: Uint8Array): Uint8Array {
  let y: Uint8Array = new Uint8Array(16);
  const block = new Uint8Array(16);

  for (let off = 0; off < ciphertext.length; off += 16) {
    block.fill(0);
    const len = Math.min(16, ciphertext.length - off);
    for (let i = 0; i < len; i++) {
      block[i] = ciphertext[off + i];
    }
    for (let i = 0; i < 16; i++) {
      y[i] ^= block[i];
    }
    y = gf128Mul(y, h);
  }

  // Length block (AAD len = 0, CT bit len = ciphertext.length * 8)
  block.fill(0);
  const bitLen = ciphertext.length * 8;
  const hiLen = Math.floor(bitLen / 0x100000000);
  const loLen = bitLen >>> 0;
  block[8] = (hiLen >>> 24) & 0xff;
  block[9] = (hiLen >>> 16) & 0xff;
  block[10] = (hiLen >>> 8) & 0xff;
  block[11] = hiLen & 0xff;
  block[12] = (loLen >>> 24) & 0xff;
  block[13] = (loLen >>> 16) & 0xff;
  block[14] = (loLen >>> 8) & 0xff;
  block[15] = loLen & 0xff;

  for (let i = 0; i < 16; i++) {
    y[i] ^= block[i];
  }
  return gf128Mul(y, h);
}

function inc32(counterBlock: Uint8Array): void {
  for (let i = 15; i >= 12; i--) {
    counterBlock[i] = (counterBlock[i] + 1) & 0xff;
    if (counterBlock[i] !== 0) break;
  }
}

function gcmCtrCrypt(schedule: Uint8Array, iv: Uint8Array, input: Uint8Array): Uint8Array {
  const out = new Uint8Array(input.length);
  const cb = new Uint8Array(16);
  cb.set(iv.subarray(0, 12), 0);
  cb[15] = 2;

  for (let off = 0; off < input.length; off += 16) {
    const keystream = aes256EncryptBlockWithSchedule(schedule, cb);
    const len = Math.min(16, input.length - off);
    for (let i = 0; i < len; i++) {
      out[off + i] = input[off + i] ^ keystream[i];
    }
    inc32(cb);
  }
  return out;
}

export function aes256GcmEncrypt(
  key: Uint8Array,
  iv: Uint8Array,
  plaintext: Uint8Array
): Uint8Array {
  const schedule = aes256KeyExpansion(key);
  const h = aes256EncryptBlockWithSchedule(schedule, new Uint8Array(16));
  const j0 = new Uint8Array(16);
  j0.set(iv.subarray(0, 12), 0);
  j0[15] = 1;

  const ct = gcmCtrCrypt(schedule, iv, plaintext);
  const auth = ghash(h, ct);
  const ekJ0 = aes256EncryptBlockWithSchedule(schedule, j0);

  const out = new Uint8Array(ct.length + 16);
  out.set(ct, 0);
  for (let i = 0; i < 16; i++) {
    out[ct.length + i] = auth[i] ^ ekJ0[i];
  }
  return out;
}

export function aes256GcmDecrypt(
  key: Uint8Array,
  iv: Uint8Array,
  ctWithTag: Uint8Array
): Uint8Array {
  if (ctWithTag.length < 16) {
    throw new Error('AES-GCM ciphertext too short');
  }
  const ctLen = ctWithTag.length - 16;
  const ct = ctWithTag.subarray(0, ctLen);
  const tag = ctWithTag.subarray(ctLen);

  const schedule = aes256KeyExpansion(key);
  const h = aes256EncryptBlockWithSchedule(schedule, new Uint8Array(16));
  const j0 = new Uint8Array(16);
  j0.set(iv.subarray(0, 12), 0);
  j0[15] = 1;

  const auth = ghash(h, ct);
  const ekJ0 = aes256EncryptBlockWithSchedule(schedule, j0);
  let diff = 0;
  for (let i = 0; i < 16; i++) {
    diff |= tag[i] ^ (auth[i] ^ ekJ0[i]);
  }
  if (diff !== 0) {
    throw new Error('AES-GCM authentication failed');
  }

  return gcmCtrCrypt(schedule, iv, ct);
}

export function encryptPloyanToken(passphrase: string, plaintext: string): string {
  const salt = randomBytes(8);
  const iv = randomBytes(12);
  const key = pbkdf2Sha256(utf8ToBytes(passphrase), salt, 1000, 32);
  const ctWithTag = aes256GcmEncrypt(key, iv, utf8ToBytes(plaintext));
  return `${bytesToHex(salt)}-${bytesToHex(iv)}-${bytesToHex(ctWithTag)}`;
}

export function decryptPloyanHex(passphrase: string, hexTriple: string): string {
  const parts = hexTriple.split('-');
  if (parts.length !== 3) {
    throw new Error('Invalid Ployan encrypted payload format');
  }
  const salt = hexToBytes(parts[0]);
  const iv = hexToBytes(parts[1]);
  const ctWithTag = hexToBytes(parts[2]);
  const key = pbkdf2Sha256(utf8ToBytes(passphrase), salt, 1000, 32);
  const pt = aes256GcmDecrypt(key, iv, ctWithTag);
  return bytesToUtf8(pt);
}

export function xorPloyanSubHash(key: string, text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    let v = text.charCodeAt(i);
    for (let k = 0; k < key.length; k++) {
      v ^= key.charCodeAt(k);
    }
    const hex = (v & 0xff).toString(16);
    out += hex.length === 1 ? `0${hex}` : hex;
  }
  return out;
}
