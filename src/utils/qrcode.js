// 基于 Nayuki 算法思路的精简 QR 编码器：仅支持 Byte 模式、纠错等级 L、版本 1~10
// 只用于展示登录二维码，输入保持 ASCII/UTF-8 字节流

const ECC_PER_BLOCK = [0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18]
const NUM_BLOCKS = [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4]
const ALIGN_POSITIONS = [
  [],
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
]

const getBit = (value, index) => ((value >>> index) & 1) != 0

const utf8Bytes = (text) => {
  const out = []
  for (let i = 0; i < text.length; i++) {
    let code = text.codePointAt(i)
    if (code > 0xffff) i++
    if (code < 0x80) out.push(code)
    else if (code < 0x800) out.push(0xc0 | (code >> 6), 0x80 | (code & 63))
    else if (code < 0x10000) out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63))
    else out.push(0xf0 | (code >> 18), 0x80 | ((code >> 12) & 63), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63))
  }
  return out
}

const getNumRawDataModules = (ver) => {
  let result = (16 * ver + 128) * ver + 64
  if (ver >= 2) {
    const numAlign = Math.floor(ver / 7) + 2
    result -= (25 * numAlign - 10) * numAlign - 55
    if (ver >= 7) result -= 36
  }
  return result
}

const getNumDataCodewords = (ver) => {
  return Math.floor(getNumRawDataModules(ver) / 8) - ECC_PER_BLOCK[ver] * NUM_BLOCKS[ver]
}

const gfMultiply = (x, y) => {
  let z = 0
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d)
    z ^= ((y >>> i) & 1) * x
  }
  return z
}

const rsDivisor = (degree) => {
  const result = new Uint8Array(degree)
  result[degree - 1] = 1
  let root = 1
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      result[j] = gfMultiply(result[j], root)
      if (j + 1 < degree) result[j] ^= result[j + 1]
    }
    root = gfMultiply(root, 0x02)
  }
  return result
}

const rsRemainder = (data, divisor) => {
  const result = new Uint8Array(divisor.length)
  for (const byte of data) {
    const factor = byte ^ result[0]
    result.copyWithin(0, 1)
    result[result.length - 1] = 0
    for (let i = 0; i < divisor.length; i++) {
      result[i] ^= gfMultiply(divisor[i], factor)
    }
  }
  return result
}

const buildCodewords = (dataBytes, ver) => {
  const numBlocks = NUM_BLOCKS[ver]
  const blockEccLen = ECC_PER_BLOCK[ver]
  const rawCodewords = Math.floor(getNumRawDataModules(ver) / 8)
  const dataLen = rawCodewords - blockEccLen * numBlocks
  if (dataBytes.length > dataLen) throw new Error('QR data too long')
  const paddedData = dataBytes.slice()
  const padBytes = [0xec, 0x11]
  let padIndex = 0
  while (paddedData.length < dataLen) {
    paddedData.push(padBytes[padIndex])
    padIndex ^= 1
  }
  const numShortBlocks = numBlocks - (rawCodewords % numBlocks)
  const shortBlockLen = Math.floor(rawCodewords / numBlocks)
  const blocks = []
  const divisor = rsDivisor(blockEccLen)
  for (let i = 0, offset = 0; i < numBlocks; i++) {
    const datLen = shortBlockLen - blockEccLen + (i < numShortBlocks ? 0 : 1)
    const dat = paddedData.slice(offset, offset + datLen)
    offset += datLen
    const ecc = rsRemainder(dat, divisor)
    if (i < numShortBlocks) dat.push(0)
    blocks.push(dat.concat(Array.from(ecc)))
  }
  const result = []
  for (let i = 0; i < blocks[0].length; i++) {
    for (let j = 0; j < blocks.length; j++) {
      if (i != shortBlockLen - blockEccLen || j >= numShortBlocks) result.push(blocks[j][i])
    }
  }
  return result
}

const encodeData = (text) => {
  const dataBytes = utf8Bytes(text)
  let ver = 0
  for (let v = 1; v <= 10; v++) {
    const countBits = v <= 9 ? 8 : 16
    const neededBits = 4 + countBits + dataBytes.length * 8
    if (neededBits <= getNumDataCodewords(v) * 8) {
      ver = v
      break
    }
  }
  if (!ver) throw new Error('QR data too long')
  const countBits = ver <= 9 ? 8 : 16
  const bits = []
  const appendBits = (value, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((value >>> i) & 1)
  }
  appendBits(0b0100, 4)
  appendBits(dataBytes.length, countBits)
  for (const byte of dataBytes) appendBits(byte, 8)
  const capacityBits = getNumDataCodewords(ver) * 8
  appendBits(0, Math.min(4, capacityBits - bits.length))
  while (bits.length % 8 != 0) bits.push(0)
  const codewords = []
  for (let i = 0; i < bits.length; i += 8) {
    let value = 0
    for (let j = 0; j < 8; j++) value = (value << 1) | bits[i + j]
    codewords.push(value)
  }
  return { ver, codewords: buildCodewords(codewords, ver) }
}

const buildMatrix = (ver, codewords) => {
  const size = ver * 4 + 17
  const modules = Array.from({ length: size }, () => new Array(size).fill(false))
  const isFunction = Array.from({ length: size }, () => new Array(size).fill(false))

  const setFunctionModule = (x, y, dark) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return
    modules[y][x] = dark
    isFunction[y][x] = true
  }

  // 校正图形
  const drawAlignmentPattern = (cx, cy) => {
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        setFunctionModule(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) != 1)
      }
    }
  }
  // 定位图形
  const drawFinderPattern = (cx, cy) => {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const dist = Math.max(Math.abs(dx), Math.abs(dy))
        setFunctionModule(cx + dx, cy + dy, dist != 2 && dist != 4)
      }
    }
  }

  // 时序图形
  for (let i = 0; i < size; i++) {
    setFunctionModule(6, i, i % 2 == 0)
    setFunctionModule(i, 6, i % 2 == 0)
  }
  drawFinderPattern(3, 3)
  drawFinderPattern(size - 4, 3)
  drawFinderPattern(3, size - 4)

  const alignPos = ALIGN_POSITIONS[ver]
  for (let i = 0; i < alignPos.length; i++) {
    for (let j = 0; j < alignPos.length; j++) {
      if ((i == 0 && j == 0) || (i == 0 && j == alignPos.length - 1) || (i == alignPos.length - 1 && j == 0)) continue
      drawAlignmentPattern(alignPos[i], alignPos[j])
    }
  }

  const drawFormatBits = (mask) => {
    const data = (1 << 3) | mask
    let rem = data
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537)
    const bits = ((data << 10) | rem) ^ 0x5412
    for (let i = 0; i <= 5; i++) setFunctionModule(8, i, getBit(bits, i))
    setFunctionModule(8, 7, getBit(bits, 6))
    setFunctionModule(8, 8, getBit(bits, 7))
    setFunctionModule(7, 8, getBit(bits, 8))
    for (let i = 9; i < 15; i++) setFunctionModule(14 - i, 8, getBit(bits, i))
    for (let i = 0; i < 8; i++) setFunctionModule(size - 1 - i, 8, getBit(bits, i))
    for (let i = 8; i < 15; i++) setFunctionModule(8, size - 15 + i, getBit(bits, i))
    setFunctionModule(8, size - 8, true)
  }
  drawFormatBits(0)

  if (ver >= 7) {
    let rem = ver
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25)
    const bits = (ver << 12) | rem
    for (let i = 0; i < 18; i++) {
      const bit = getBit(bits, i)
      const a = size - 11 + (i % 3)
      const b = Math.floor(i / 3)
      setFunctionModule(a, b, bit)
      setFunctionModule(b, a, bit)
    }
  }

  // 数据区按 Z 字形填充
  let bitIndex = 0
  const totalBits = codewords.length * 8
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right == 6) right = 5
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j
        const upward = ((right + 1) & 2) == 0
        const y = upward ? size - 1 - vert : vert
        if (isFunction[y][x]) continue
        let dark = false
        if (bitIndex < totalBits) {
          dark = getBit(codewords[bitIndex >>> 3], 7 - (bitIndex & 7))
          bitIndex++
        }
        modules[y][x] = dark
      }
    }
  }

  // 固定使用掩码 0，减少实现复杂度；格式信息中已声明 mask=0
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!isFunction[y][x] && ((x + y) % 2 == 0)) modules[y][x] = !modules[y][x]
    }
  }

  return modules
}

export const generateQrMatrix = (text) => {
  if (typeof text != 'string' || !text) throw new Error('QR text is empty')
  const { ver, codewords } = encodeData(text)
  return buildMatrix(ver, codewords)
}
