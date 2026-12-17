import { toMD5 } from '../utils'
import { BILIBILI_API } from './constant'
import { buildHeaders, fetchRaw } from './http'

const MIXIN_KEY_ENC_TAB = [
  46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35,
  27, 43, 5, 49, 33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41, 13,
  37, 48, 7, 16, 24, 55, 40, 61, 26, 17, 0, 1, 60, 51, 30, 4,
  22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11, 36, 20, 34, 44, 52,
]

const WBI_CACHE_TTL = 6 * 60 * 60 * 1000
const BUVID_CACHE_TTL = 6 * 60 * 60 * 1000
const BUVID_FALLBACK_TTL = 10 * 60 * 1000

let wbiCache = { mixinKey: '', expiresAt: 0 }
let wbiPending = null
let buvidCache = { value: '', expiresAt: 0 }
let buvidPending = null

export const clearBilibiliWbiCache = () => {
  wbiCache = { mixinKey: '', expiresAt: 0 }
  wbiPending = null
  buvidCache = { value: '', expiresAt: 0 }
  buvidPending = null
}

const randomUuid = () => {
  const hex = []
  for (let i = 0; i < 32; i++) hex.push(Math.floor(Math.random() * 16).toString(16))
  return `${hex.slice(0, 8).join('')}-${hex.slice(8, 12).join('')}-${hex.slice(12, 16).join('')}-${hex.slice(16, 20).join('')}-${hex.slice(20).join('')}`
}

const getMixinKey = (orig) => {
  let value = ''
  for (const index of MIXIN_KEY_ENC_TAB) {
    if (index < orig.length) value += orig[index]
  }
  return value.slice(0, 32)
}

export const getBuvid3 = async(force = false) => {
  if (!force && buvidCache.value && Date.now() < buvidCache.expiresAt) return buvidCache.value
  if (!force && buvidPending) return await buvidPending
  buvidPending = (async() => {
    try {
      const res = await fetchRaw(`${BILIBILI_API}/x/frontend/finger/spi`, {
        headers: buildHeaders(''),
        timeout: 8000,
      })
      const b3 = res.isJson ? res.body?.data?.b_3 : ''
      if (typeof b3 == 'string' && b3.trim()) {
        const value = b3.trim()
        buvidCache = { value, expiresAt: Date.now() + BUVID_CACHE_TTL }
        return value
      }
    } catch (err) {
      console.log('bilibili buvid3 fetch failed:', err?.message)
    }
    const fallback = randomUuid().toUpperCase() + 'infoc'
    buvidCache = { value: fallback, expiresAt: Date.now() + BUVID_FALLBACK_TTL }
    return fallback
  })().finally(() => {
    buvidPending = null
  })
  return await buvidPending
}

export const buildBilibiliCookie = async(loginCookie = '', forceBuvid = false) => {
  const buvid3 = await getBuvid3(forceBuvid)
  const base = String(loginCookie || '').trim()
  if (!base) return `buvid3=${buvid3}`
  if (/(?:^|;\s*)buvid3=/.test(base)) return base
  return `buvid3=${buvid3}; ${base}`
}

export const getWbiMixinKey = async(loginCookie = '', force = false) => {
  if (!force && wbiCache.mixinKey && Date.now() < wbiCache.expiresAt) return wbiCache.mixinKey
  if (!force && wbiPending) return await wbiPending
  wbiPending = (async() => {
    const res = await fetchRaw(`${BILIBILI_API}/x/web-interface/nav`, {
      headers: buildHeaders(loginCookie),
      timeout: 10000,
    })
    if (!res.isJson) {
      throw new Error(res.status == 412 ? 'B站接口触发风控，请稍后重试' : 'B站 WBI 密钥获取失败')
    }
    const wbiImg = res.body?.data?.wbi_img
    const imgUrl = typeof wbiImg?.img_url == 'string' ? wbiImg.img_url : ''
    const subUrl = typeof wbiImg?.sub_url == 'string' ? wbiImg.sub_url : ''
    const imgKey = /([^/]+)\.\w+$/.exec(imgUrl)?.[1] ?? ''
    const subKey = /([^/]+)\.\w+$/.exec(subUrl)?.[1] ?? ''
    if (!imgKey || !subKey) throw new Error('B站 WBI 密钥解析失败')
    const mixinKey = getMixinKey(imgKey + subKey)
    wbiCache = { mixinKey, expiresAt: Date.now() + WBI_CACHE_TTL }
    return mixinKey
  })().finally(() => {
    wbiPending = null
  })
  return await wbiPending
}

export const signWbiQuery = async(params, loginCookie = '') => {
  const mixinKey = await getWbiMixinKey(loginCookie)
  const signedParams = { ...params, wts: String(Math.floor(Date.now() / 1000)) }
  const keys = Object.keys(signedParams)
    .filter(key => signedParams[key] != null && signedParams[key] !== '')
    .sort()
  const query = keys.map(key => {
    const value = String(signedParams[key]).replace(/[!'()*]/g, '')
    return `${encodeURIComponent(key)}=${encodeURIComponent(value)}`
  }).join('&')
  const wRid = toMD5(query + mixinKey)
  return `${query}&w_rid=${wRid}`
}
