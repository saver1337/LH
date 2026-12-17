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
