import { httpFetch } from '../../request'
import { formatPlayTime } from '../../index'

export const DEFAULT_TIMEOUT = 12000

export const getJson = async(url, { headers = {}, timeout = DEFAULT_TIMEOUT } = {}) => {
  const request = httpFetch(url, {
    method: 'get',
    headers,
    timeout,
    credentials: 'omit',
  })
  const { statusCode, body } = await request.promise
  if (statusCode != null && (statusCode < 200 || statusCode >= 300)) {
    throw new Error(`HTTP ${statusCode}`)
  }
  if (body == null) throw new Error('接口返回为空')
  if (typeof body === 'string') {
    try {
      return JSON.parse(body)
    } catch (err) {
      throw new Error('接口返回格式异常')
    }
  }
  return body
}

export const clampLimit = (limit, fallback = 30, max = 50) => {
  const n = Number(limit)
  if (!Number.isFinite(n) || n <= 0) return fallback
  return Math.min(Math.floor(n), max)
}

export const clampPage = (page) => {
  const n = Number(page)
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1
}

export const isHttpUrl = (url) => typeof url == 'string' && /^https?:\/\//i.test(url.trim())

export const normalizeUrl = (url) => {
  if (typeof url != 'string') return ''
  const value = url.trim()
  if (value.startsWith('//')) return 'https:' + value
  return value
}

export const secToInterval = (seconds) => {
  const n = Number(seconds)
  return Number.isFinite(n) && n > 0 ? formatPlayTime(n) : '--/--'
}

const TYPE_ORDER = ['128k', '192k', '320k', 'flac', 'flac24bit', 'wav', 'ape']

export const buildTypes = (entries) => {
  const map = {}
  for (const entry of entries) {
    if (!entry?.type || map[entry.type]) continue
    const { type, ...rest } = entry
    map[type] = { size: rest.size ?? null, ...rest }
  }
  const ordered = TYPE_ORDER.filter(type => map[type])
    .concat(Object.keys(map).filter(type => !TYPE_ORDER.includes(type)))
  return {
    types: ordered.map(type => ({ type, size: map[type].size ?? null })),
    _types: map,
  }
}

export const makeSearchResult = ({ list, page, limit, total, allPage, source }) => {
  const p = clampPage(page)
  const l = clampLimit(limit)
  const count = list.length
  let maxPage = Number(allPage)
  if (!Number.isFinite(maxPage) || maxPage < p) {
    if (Number.isFinite(Number(total)) && Number(total) > 0) maxPage = Math.ceil(Number(total) / l)
    else maxPage = count >= l ? p + 1 : p
  }
  return {
    list,
    allPage: Math.max(p, maxPage),
    limit: l,
    total: Number.isFinite(Number(total)) && Number(total) >= 0 ? Number(total) : count,
    source,
  }
}

export const parseDurationSeconds = (duration) => {
  if (typeof duration == 'number') return Number.isFinite(duration) ? Math.max(0, Math.round(duration)) : 0
  if (typeof duration != 'string') return 0
  const text = duration.trim()
  if (!text) return 0
  if (/^\d+$/.test(text)) return Math.round(Number(text))
  const parts = text.split(':').map(part => Number(part))
  if (parts.some(part => !Number.isFinite(part))) return 0
  return parts.reduce((sum, part) => sum * 60 + part, 0)
}

export const sleep = async(ms) => {
  return await new Promise(resolve => setTimeout(resolve, ms))
}

const MD5_S = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
]
const MD5_K = new Uint32Array([
  0xd76aa478, 0xe8c7b756, 0x242070db, 0xc1bdceee, 0xf57c0faf, 0x4787c62a, 0xa8304613, 0xfd469501,
  0x698098d8, 0x8b44f7af, 0xffff5bb1, 0x895cd7be, 0x6b901122, 0xfd987193, 0xa679438e, 0x49b40821,
  0xf61e2562, 0xc040b340, 0x265e5a51, 0xe9b6c7aa, 0xd62f105d, 0x02441453, 0xd8a1e681, 0xe7d3fbc8,
  0x21e1cde6, 0xc33707d6, 0xf4d50d87, 0x455a14ed, 0xa9e3e905, 0xfcefa3f8, 0x676f02d9, 0x8d2a4c8a,
  0xfffa3942, 0x8771f681, 0x6d9d6122, 0xfde5380c, 0xa4beea44, 0x4bdecfa9, 0xf6bb4b60, 0xbebfbc70,
  0x289b7ec6, 0xeaa127fa, 0xd4ef3085, 0x04881d05, 0xd9d4d039, 0xe6db99e5, 0x1fa27cf8, 0xc4ac5665,
  0xf4292244, 0x432aff97, 0xab9423a7, 0xfc93a039, 0x655b59c3, 0x8f0ccc92, 0xffeff47d, 0x85845dd1,
  0x6fa87e4f, 0xfe2ce6e0, 0xa3014314, 0x4e0811a1, 0xf7537e82, 0xbd3af235, 0x2ad7d2bb, 0xeb86d391,
])

const toUtf8Bytes = (text) => {
  const out = []
  for (let i = 0; i < text.length; i++) {
    let code = text.codePointAt(i)
    if (code > 0xffff) i++
    if (code < 0x80) out.push(code)
    else if (code < 0x800) out.push(0xc0 | (code >> 6), 0x80 | (code & 63))
    else if (code < 0x10000) out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63))
    else out.push(0xf0 | (code >> 18), 0x80 | ((code >> 12) & 63), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63))
  }
  return Uint8Array.from(out)
}

/**
 * 纯 JS MD5（UTF-8 输入），避免不同运行环境的原生 md5 对非 ASCII 字符串处理不一致
 */
export const md5Hex = (input) => {
  const bytes = toUtf8Bytes(String(input ?? ''))
  const bitLength = bytes.length * 8
  const paddedLength = (((bytes.length + 8) >> 6) + 1) << 6
  const padded = new Uint8Array(paddedLength)
  padded.set(bytes)
  padded[bytes.length] = 0x80
  const low = bitLength >>> 0
  const high = Math.floor(bitLength / 0x100000000) >>> 0
  for (let i = 0; i < 4; i++) {
    padded[paddedLength - 8 + i] = (low >>> (i * 8)) & 0xff
    padded[paddedLength - 4 + i] = (high >>> (i * 8)) & 0xff
  }
  let a0 = 0x67452301
  let b0 = 0xefcdab89
  let c0 = 0x98badcfe
  let d0 = 0x10325476
  const words = new Uint32Array(16)
  for (let offset = 0; offset < paddedLength; offset += 64) {
    for (let i = 0; i < 16; i++) {
      const index = offset + i * 4
      words[i] = (padded[index] | (padded[index + 1] << 8) | (padded[index + 2] << 16) | (padded[index + 3] << 24)) >>> 0
    }
    let a = a0
    let b = b0
    let c = c0
    let d = d0
    for (let i = 0; i < 64; i++) {
      let f
      let g
      if (i < 16) {
        f = (b & c) | (~b & d)
        g = i
      } else if (i < 32) {
        f = (d & b) | (~d & c)
        g = (5 * i + 1) % 16
      } else if (i < 48) {
        f = b ^ c ^ d
        g = (3 * i + 5) % 16
      } else {
        f = c ^ (b | ~d)
        g = (7 * i) % 16
      }
      const sum = (a + (f >>> 0) + MD5_K[i] + words[g]) >>> 0
      const s = MD5_S[i]
      const rotated = ((sum << s) | (sum >>> (32 - s))) >>> 0
      const nextB = (b + rotated) >>> 0
      a = d
      d = c
      c = b
      b = nextB
    }
    a0 = (a0 + a) >>> 0
    b0 = (b0 + b) >>> 0
    c0 = (c0 + c) >>> 0
    d0 = (d0 + d) >>> 0
  }
  const wordToHex = (word) => {
    let out = ''
    for (let i = 0; i < 4; i++) out += ((word >>> (i * 8)) & 0xff).toString(16).padStart(2, '0')
    return out
  }
  return wordToHex(a0) + wordToHex(b0) + wordToHex(c0) + wordToHex(d0)
}
