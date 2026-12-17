import he from 'he'
import { BILIBILI_API, BILIBILI_QUALITY_ORDER } from './constant'
import { buildHeaders, fetchRaw } from './http'
import { buildBilibiliCookie, clearBilibiliWbiCache, signWbiQuery } from './wbi'
import { getBilibiliCookie, isBilibiliVip } from './session'
import {
  buildTypes,
  clampLimit,
  clampPage,
  makeSearchResult,
  parseDurationSeconds,
  secToInterval,
} from '../experimental/common'

const createRiskError = (status) => {
  const error = new Error(status == 412 ? 'B站搜索触发风控，请稍后重试或登录后再试' : 'B站搜索接口返回异常，请稍后重试')
  error.isRisk = true
  return error
}

const cleanTitle = (raw) => {
  const text = String(raw ?? '').replace(/<[^>]*>/g, '').trim()
  try {
    return he.decode(text)
  } catch (err) {
    return text
  }
}

const requestSearch = async(keyword, page, limit) => {
  const loginCookie = await getBilibiliCookie()
  const cookie = await buildBilibiliCookie(loginCookie)
  const query = await signWbiQuery({
    search_type: 'video',
    keyword,
    page: String(page),
    page_size: String(limit),
    tids: '3',
  }, cookie)
  const res = await fetchRaw(`${BILIBILI_API}/x/web-interface/wbi/search/type?${query}`, {
    headers: buildHeaders(cookie),
    timeout: 12000,
  })
  if (res.status == 412 || !res.isJson) throw createRiskError(res.status)
  const body = res.body
  if (!body || body.code !== 0) {
    const code = Number(body?.code)
    if (code == -101 || code == -311 || code == -352 || code == -403) throw createRiskError(res.status)
    throw new Error(body?.message || `B站搜索失败(${body?.code ?? 'unknown'})`)
  }
  return body
}

const fetchSearchBody = async(keyword, page, limit) => {
  try {
    return await requestSearch(keyword, page, limit)
  } catch (err) {
    if (!err?.isRisk) throw err
    clearBilibiliWbiCache()
    return await requestSearch(keyword, page, limit)
  }
}

const search = async(str, page = 1, limit) => {
  const keyword = String(str ?? '').trim()
  if (!keyword) return makeSearchResult({ list: [], page, limit, total: 0, allPage: 1, source: 'bilibili' })
  const p = clampPage(page)
  const l = clampLimit(limit, 30, 30)
  const body = await fetchSearchBody(keyword, p, l)
  const data = body.data || {}
  const rawList = Array.isArray(data.result) ? data.result : []
  const isVip = await isBilibiliVip()
  const typeEntries = [{ type: '128k' }, { type: '320k' }]
  if (isVip) {
    typeEntries.push({ type: 'flac' }, { type: 'flac24bit' })
  }
  const seen = new Set()
  const list = []
  for (const item of rawList) {
    const bvid = String(item?.bvid ?? '').trim()
    if (!bvid || seen.has(bvid)) continue
    seen.add(bvid)
    const duration = parseDurationSeconds(item?.duration)
    const { types, _types } = buildTypes(typeEntries)
    list.push({
      singer: cleanTitle(item?.author) || 'B站UP主',
      name: cleanTitle(item?.title) || bvid,
      albumName: 'B站视频',
      albumId: bvid,
      source: 'bilibili',
      interval: secToInterval(duration),
      songmid: bvid,
      img: (() => {
        const pic = String(item?.pic ?? '').trim()
        if (!pic) return ''
        return pic.startsWith('//') ? `https:${pic}` : pic
      })(),
      lrc: null,
      types,
      _types,
      typeUrl: {},
    })
  }
  const total = Number(data.numResults ?? list.length) || list.length
  const allPage = Number(data.numPages ?? 0) || Math.ceil(Math.max(total, list.length) / l)
  return makeSearchResult({ list, page: p, limit: l, total, allPage, source: 'bilibili' })
}

export default {
  limit: 30,
  total: 0,
  page: 0,
  allPage: 1,
  search,
  QUALITY_ORDER: BILIBILI_QUALITY_ORDER,
}
