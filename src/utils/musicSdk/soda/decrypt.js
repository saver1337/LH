// 汽水音乐加密音频解密：PlayAuth(spade_a) -> AES-128 密钥，再对 CENC(fMP4) 采样做 AES-CTR 解密
// 算法参考社区公开实现（soda-decrypt / music-lib），纯 JS 实现，不依赖原生模块

const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const B64_LOOKUP = (() => {
  const table = new Int16Array(128).fill(-1)
  for (let i = 0; i < B64_CHARS.length; i++) table[B64_CHARS.charCodeAt(i)] = i
  return table
})()

const SBOX = new Uint8Array([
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
])
const RCON = [0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80, 0x1b, 0x36]

const decodeBase64 = (input) => {
  const text = String(input ?? '').replace(/[^A-Za-z0-9+/=]/g, '')
  let padding = 0
  if (text.endsWith('==')) padding = 2
  else if (text.endsWith('=')) padding = 1
  const output = new Uint8Array(Math.max(0, Math.floor((text.length * 3) / 4) - padding))
  let outIndex = 0
  for (let i = 0; i < text.length; i += 4) {
    const c0 = text.charCodeAt(i)
    const c1 = text.charCodeAt(i + 1)
    const c2 = text.charCodeAt(i + 2)
    const c3 = text.charCodeAt(i + 3)
    const v0 = c0 < 128 ? B64_LOOKUP[c0] : -1
    const v1 = c1 < 128 ? B64_LOOKUP[c1] : -1
    const v2 = c2 === 61 ? 0 : (c2 < 128 ? B64_LOOKUP[c2] : -1)
    const v3 = c3 === 61 ? 0 : (c3 < 128 ? B64_LOOKUP[c3] : -1)
    if (v0 < 0 || v1 < 0 || v2 < 0 || v3 < 0) continue
    const triple = (v0 << 18) | (v1 << 12) | (v2 << 6) | v3
    if (outIndex < output.length) output[outIndex++] = (triple >> 16) & 0xff
    if (c2 !== 61 && outIndex < output.length) output[outIndex++] = (triple >> 8) & 0xff
    if (c3 !== 61 && outIndex < output.length) output[outIndex++] = triple & 0xff
  }
  return output
}

export const encodeBase64 = (bytes) => {
  const parts = []
  const chunkSize = 0x8000
  for (let start = 0; start < bytes.length; start += chunkSize) {
    const end = Math.min(start + chunkSize, bytes.length)
    const chars = new Array(Math.ceil((end - start) / 3) * 4)
    let ci = 0
    for (let i = start; i < end; i += 3) {
      const b0 = bytes[i]
      const has1 = i + 1 < end
      const has2 = i + 2 < end
      const b1 = has1 ? bytes[i + 1] : 0
      const b2 = has2 ? bytes[i + 2] : 0
      chars[ci++] = B64_CHARS[b0 >> 2]
      chars[ci++] = B64_CHARS[((b0 & 3) << 4) | (b1 >> 4)]
      chars[ci++] = has1 ? B64_CHARS[((b1 & 15) << 2) | (b2 >> 6)] : '='
      chars[ci++] = has2 ? B64_CHARS[b2 & 63] : '='
    }
    parts.push(chars.join(''))
  }
  return parts.join('')
}

const bitCount = (value) => {
  let current = value >>> 0
  current -= (current >>> 1) & 0x55555555
  current = (current & 0x33333333) + ((current >>> 2) & 0x33333333)
  return (((current + (current >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24
}

const decodeBase36 = (value) => {
  if (value >= 48 && value <= 57) return value - 48
  if (value >= 97 && value <= 122) return value - 97 + 10
  return 0xff
}

const decryptSpadeInner = (bytes) => {
  const result = new Uint8Array(bytes.length)
  const buff = new Uint8Array(bytes.length + 2)
  buff[0] = 0xfa
  buff[1] = 0x55
  buff.set(bytes, 2)
  for (let i = 0; i < bytes.length; i++) {
    const raw = (bytes[i] ^ buff[i]) - bitCount(i) - 21
    result[i] = raw >= 0 ? raw : ((raw % 255) + 255) % 255
  }
  return result
}

export const decodeSpade = (playAuth) => {
  const bytes = decodeBase64(playAuth)
  if (bytes.length < 3) throw new Error('playAuth 数据过短')
  const paddingLength = (bytes[0] ^ bytes[1] ^ bytes[2]) - 48
  if (paddingLength < 0 || bytes.length < paddingLength + 2) throw new Error('playAuth 填充长度非法')
  const tmpBuff = decryptSpadeInner(bytes.subarray(1, bytes.length - paddingLength))
  if (!tmpBuff.length) throw new Error('playAuth 解密失败')
  const endIndex = 1 + (bytes.length - paddingLength - 2) - decodeBase36(tmpBuff[0])
  if (endIndex > tmpBuff.length || endIndex < 1) throw new Error('playAuth 密钥索引越界')
  let keyStr = ''
  for (let i = 1; i < endIndex; i++) keyStr += String.fromCharCode(tmpBuff[i])
  if (!/^[0-9a-fA-F]{32}$/.test(keyStr)) throw new Error('playAuth 密钥提取失败')
  return keyStr.toLowerCase()
}

const hexToBytes = (hex) => {
  const bytes = new Uint8Array(hex.length / 2)
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.substr(i * 2, 2), 16)
  return bytes
}

const expandKey = (key) => {
  const roundKeys = new Uint8Array(176)
  roundKeys.set(key)
  let generated = 16
  let rconIndex = 0
  const temp = new Uint8Array(4)
  while (generated < 176) {
    for (let i = 0; i < 4; i++) temp[i] = roundKeys[generated - 4 + i]
    if (generated % 16 == 0) {
      const t = temp[0]
      temp[0] = SBOX[temp[1]] ^ RCON[rconIndex++]
      temp[1] = SBOX[temp[2]]
      temp[2] = SBOX[temp[3]]
      temp[3] = SBOX[t]
    }
    for (let i = 0; i < 4; i++) {
      roundKeys[generated] = roundKeys[generated - 16] ^ temp[i]
      generated++
    }
  }
  return roundKeys
}

const xtime = (value) => ((value << 1) ^ ((value & 0x80) ? 0x1b : 0)) & 0xff

const encryptBlock = (input, roundKeys, output) => {
  const s = new Uint8Array(16)
  for (let i = 0; i < 16; i++) s[i] = input[i] ^ roundKeys[i]
  for (let round = 1; round <= 10; round++) {
    for (let i = 0; i < 16; i++) s[i] = SBOX[s[i]]
    // ShiftRows
    let t = s[1]
    s[1] = s[5]
    s[5] = s[9]
    s[9] = s[13]
    s[13] = t
    t = s[2]
    s[2] = s[10]
    s[10] = t
    t = s[6]
    s[6] = s[14]
    s[14] = t
    t = s[15]
    s[15] = s[11]
    s[11] = s[7]
    s[7] = s[3]
    s[3] = t
    if (round != 10) {
      // MixColumns
      for (let c = 0; c < 4; c++) {
        const offset = c * 4
        const a0 = s[offset]
        const a1 = s[offset + 1]
        const a2 = s[offset + 2]
        const a3 = s[offset + 3]
        const total = a0 ^ a1 ^ a2 ^ a3
        s[offset] = a0 ^ total ^ xtime(a0 ^ a1)
        s[offset + 1] = a1 ^ total ^ xtime(a1 ^ a2)
        s[offset + 2] = a2 ^ total ^ xtime(a2 ^ a3)
        s[offset + 3] = a3 ^ total ^ xtime(a3 ^ a0)
      }
    }
    const keyOffset = round * 16
    for (let i = 0; i < 16; i++) s[i] ^= roundKeys[keyOffset + i]
  }
  output.set(s)
}

const createCtrStream = (roundKeys, iv) => {
  const counter = new Uint8Array(16)
  if (iv) counter.set(iv.subarray(0, Math.min(16, iv.length)))
  const keystream = new Uint8Array(16)
  let pos = 16
  const nextBlock = () => {
    encryptBlock(counter, roundKeys, keystream)
    pos = 0
    for (let i = 15; i >= 0; i--) {
      counter[i] = (counter[i] + 1) & 0xff
      if (counter[i] != 0) break
    }
  }
  return {
    xorInto(src, srcOffset, dst, dstOffset, length) {
      let remaining = length
      let si = srcOffset
      let di = dstOffset
      while (remaining > 0) {
        if (pos >= 16) nextBlock()
        const chunk = Math.min(16 - pos, remaining)
        for (let i = 0; i < chunk; i++) dst[di + i] = src[si + i] ^ keystream[pos + i]
        pos += chunk
        si += chunk
        di += chunk
        remaining -= chunk
      }
    },
  }
}

const readU16 = (data, offset) => ((data[offset] << 8) | data[offset + 1]) >>> 0
const readU32 = (data, offset) => ((data[offset] << 24) | (data[offset + 1] << 16) | (data[offset + 2] << 8) | data[offset + 3]) >>> 0
const readU64 = (data, offset) => {
  const value = readU32(data, offset) * 0x100000000 + readU32(data, offset + 4)
  if (!Number.isSafeInteger(value)) throw new Error('MP4 box 大小超出范围')
  return value
}

const parseBoxHeader = (data, pos, end) => {
  if (pos + 8 > end) return null
  let size = readU32(data, pos)
  let headerSize = 8
  const type = String.fromCharCode(data[pos + 4], data[pos + 5], data[pos + 6], data[pos + 7])
  if (size == 1) {
    if (pos + 16 > end) return null
    size = readU64(data, pos + 8)
    headerSize = 16
  } else if (size == 0) {
    size = end - pos
  }
  if (!Number.isSafeInteger(size) || size < headerSize || pos + size > end) return null
  return { type, offset: pos, size, headerSize, end: pos + size, dataStart: pos + headerSize }
}

const findBox = (data, type, start, end) => {
  const limit = Math.min(end, data.length)
  let pos = start
  while (pos + 8 <= limit) {
    const box = parseBoxHeader(data, pos, limit)
    if (!box) break
    if (box.type == type) return box
    pos = box.end
  }
  return null
}

const boxChildStart = (box) => {
  switch (box.type) {
    case 'moov':
    case 'trak':
    case 'mdia':
    case 'minf':
    case 'stbl':
    case 'sinf':
    case 'schi':
      return box.dataStart
    case 'stsd':
      return box.dataStart + 8
    case 'enca':
    case 'mp4a':
    case 'alac':
    case 'fLaC':
      return box.dataStart + 28
    default:
      return -1
  }
}

const findBoxDeep = (data, type, start, end) => {
  const limit = Math.min(end, data.length)
  let pos = start
  while (pos + 8 <= limit) {
    const box = parseBoxHeader(data, pos, limit)
    if (!box) break
    if (box.type == type) return box
    const childStart = boxChildStart(box)
    if (childStart >= 0 && childStart + 8 <= box.end) {
      const found = findBoxDeep(data, type, childStart, box.end)
      if (found) return found
    }
    pos = box.end
  }
  return null
}

const parseStsz = (data, box) => {
  if (box.end - box.dataStart < 12) return []
  const fixedSize = readU32(data, box.dataStart + 4)
  const sampleCount = readU32(data, box.dataStart + 8)
  if (sampleCount > 5000000) throw new Error('MP4 采样数量异常')
  const sizes = new Uint32Array(sampleCount)
  if (fixedSize != 0) {
    sizes.fill(fixedSize)
  } else {
    for (let i = 0; i < sampleCount; i++) {
      const offset = box.dataStart + 12 + i * 4
      if (offset + 4 > box.end) break
      sizes[i] = readU32(data, offset)
    }
  }
  return sizes
}

const parseSenc = (data, box, ivSize) => {
  if (box.end - box.dataStart < 8) return []
  const flags = readU32(data, box.dataStart) & 0x00ffffff
  const sampleCount = readU32(data, box.dataStart + 4)
  if (sampleCount > 5000000) throw new Error('MP4 senc 采样数量异常')
  const actualIvSize = ivSize == 8 || ivSize == 16 ? ivSize : 8
  const samples = []
  let ptr = box.dataStart + 8
  const hasSubsamples = (flags & 0x02) != 0
  for (let i = 0; i < sampleCount; i++) {
    if (ptr + actualIvSize > box.end) break
    const iv = data.slice(ptr, ptr + actualIvSize)
    ptr += actualIvSize
    const sample = { iv, subsamples: [] }
    if (hasSubsamples) {
      if (ptr + 2 > box.end) break
      const subCount = readU16(data, ptr)
      ptr += 2
      if (ptr + subCount * 6 > box.end) break
      for (let j = 0; j < subCount; j++) {
        sample.subsamples.push({
          clear: readU16(data, ptr),
          encrypted: readU32(data, ptr + 2),
        })
        ptr += 6
      }
    }
    samples.push(sample)
  }
  return samples
}

const getDefaultIvSize = (data, stbl) => {
  const tenc = findBoxDeep(data, 'tenc', stbl.dataStart, stbl.end)
  if (!tenc || tenc.end - tenc.dataStart < 8) return 8
  const size = data[tenc.dataStart + 7]
  return size == 8 || size == 16 ? size : 8
}

const decryptSample = (roundKeys, data, dataOffset, size, sample, decryptedMdat, writeOffset) => {
  const chunk = data.subarray(dataOffset, dataOffset + size)
  if (!sample || !sample.subsamples.length) {
    const ctr = createCtrStream(roundKeys, sample?.iv)
    ctr.xorInto(chunk, 0, decryptedMdat, writeOffset, size)
    return
  }
  const ctr = createCtrStream(roundKeys, sample.iv)
  let pos = 0
  for (const sub of sample.subsamples) {
    if (pos >= size) break
    const clearBytes = Math.min(sub.clear, size - pos)
    for (let i = 0; i < clearBytes; i++) decryptedMdat[writeOffset + pos + i] = chunk[pos + i]
    pos += clearBytes
    if (pos >= size) break
    const encryptedBytes = Math.min(sub.encrypted, size - pos)
    ctr.xorInto(chunk, pos, decryptedMdat, writeOffset + pos, encryptedBytes)
    pos += encryptedBytes
  }
  if (pos < size) {
    for (let i = pos; i < size; i++) decryptedMdat[writeOffset + i] = chunk[i]
  }
}

const findBytes = (data, target, start, end) => {
  const limit = Math.min(end, data.length) - target.length
  outer: for (let i = start; i <= limit; i++) {
    for (let j = 0; j < target.length; j++) {
      if (data[i + j] != target[j]) continue outer
    }
    return i
  }
  return -1
}

export const decryptM4aBytes = (encrypted, playAuth) => {
  if (!(encrypted instanceof Uint8Array)) throw new Error('待解密数据格式错误')
  const keyHex = decodeSpade(playAuth)
  const roundKeys = expandKey(hexToBytes(keyHex))
  const moov = findBox(encrypted, 'moov', 0, encrypted.length)
  if (!moov) throw new Error('MP4 缺少 moov box')
  const stbl = findBoxDeep(encrypted, 'stbl', moov.dataStart, moov.end)
  if (!stbl) throw new Error('MP4 缺少 stbl box')
  const stsz = findBoxDeep(encrypted, 'stsz', stbl.dataStart, stbl.end)
  if (!stsz) throw new Error('MP4 缺少 stsz box')
  const sampleSizes = parseStsz(encrypted, stsz)
  const senc = findBoxDeep(encrypted, 'senc', moov.dataStart, moov.end) ?? findBoxDeep(encrypted, 'senc', stbl.dataStart, stbl.end)
  if (!senc) throw new Error('MP4 缺少 senc box')
  const sencSamples = parseSenc(encrypted, senc, getDefaultIvSize(encrypted, stbl))
  const mdat = findBox(encrypted, 'mdat', 0, encrypted.length)
  if (!mdat) throw new Error('MP4 缺少 mdat box')
  const payloadLength = mdat.end - mdat.dataStart
  const decryptedMdat = new Uint8Array(payloadLength)
  let readPtr = 0
  let writePtr = 0
  for (let i = 0; i < sampleSizes.length; i++) {
    const size = sampleSizes[i]
    if (size <= 0 || readPtr + size > payloadLength) break
    decryptSample(roundKeys, encrypted, mdat.dataStart + readPtr, size, i < sencSamples.length ? sencSamples[i] : null, decryptedMdat, writePtr)
    writePtr += size
    readPtr += size
  }
  if (writePtr != payloadLength) throw new Error('MP4 解密数据长度不一致')
  const output = new Uint8Array(encrypted)
  output.set(decryptedMdat, mdat.dataStart)
  const stsd = findBoxDeep(encrypted, 'stsd', stbl.dataStart, stbl.end)
  if (stsd) {
    const encaIndex = findBytes(output, [0x65, 0x6e, 0x63, 0x61], stsd.dataStart, stsd.end) // 'enca'
    if (encaIndex >= 0) {
      let format = [0x6d, 0x70, 0x34, 0x61] // 'mp4a'
      const frmaIndex = findBytes(output, [0x66, 0x72, 0x6d, 0x61], stsd.dataStart, stsd.end) // 'frma'
      if (frmaIndex >= 4 && frmaIndex + 8 <= stsd.end) {
        const boxSize = readU32(output, frmaIndex - 4)
        if (boxSize >= 12 && frmaIndex - 4 + boxSize <= stsd.end) {
          format = Array.from(output.subarray(frmaIndex + 4, frmaIndex + 8))
        }
      }
      for (let i = 0; i < 4; i++) output[encaIndex + i] = format[i]
    }
  }
  return output
}

export const decryptM4aBase64 = (encryptedBase64, playAuth) => {
  const encrypted = decodeBase64(encryptedBase64)
  const decrypted = decryptM4aBytes(encrypted, playAuth)
  return encodeBase64(decrypted)
}
