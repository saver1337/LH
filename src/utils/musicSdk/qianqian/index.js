import { toMD5 } from '../utils'
import {
  buildTypes,
  clampLimit,
  clampPage,
  getJson,
  makeSearchResult,
  normalizeUrl,
  secToInterval,
} from '../experimental/common'

const APP_ID = '16073360'
const APP_SECRET = '0b50b02fd0d73a9c4c8c3a781c30845f'
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36'
const REFERER = 'https://music.91q.com/player'
const API_BASE = 'https://music.91q.com'
const TIMEOUT = 12000

const RATE_QUALITY = {
  3000: 'flac',
  320: '320k',
  128: '128k',
  64: '128k',
}

const getHeaders = (cookie = '') => {
  const headers = {
    'User-Agent': USER_AGENT,
    Referer: REFERER,
  }
  if (cookie) headers.Cookie = cookie
  return headers
}

const encodeParams = (params) => {
  return Object.keys(params)
    .filter(key => params[key] != null && params[key] !== '')
    .sort()
    .map(key => `${encodeURIComponent(key)}=${encodeURIComponent(String(params[key]))}`)
    .join('&')
}

const requestApi = async(path, rawParams) => {
  const params = {
    ...rawParams,
    appid: APP_ID,
    timestamp: String(Math.floor(Date.now() / 1000)),
  }
  const keys = Object.keys(params)
    .filter(key => params[key] != null && params[key] !== '')
    .sort()
  const signSource = keys.map(key => `${key}=${params[key]}`).join('&') + APP_SECRET
  params.sign = toMD5(signSource).toLowerCase()
  const url = `${API_BASE}${path}?${encodeParams(params)}`
  const body = await getJson(url, { headers: getHeaders(), timeout: TIMEOUT })
  return body
}

const extractSinger = (artists) => {
  if (!Array.isArray(artists)) return ''
  return artists
    .map(artist => typeof artist == 'string' ? artist : artist?.name)
    .map(name => String(name ?? '').trim())
    .filter(Boolean)
    .join('、')
}

const parseTypes = (rateFileInfo) => {
  const entries = []
  if (rateFileInfo && typeof rateFileInfo == 'object') {
    const rates = ['3000', '320', '128', '64']
    for (const rate of rates) {
      const info = rateFileInfo[rate]
      if (!info || Number(info.size) <= 0) continue
      const quality = RATE_QUALITY[rate]
      if (entries.some(entry => entry.type == quality)) continue
      entries.push({ type: quality, size: info.size ?? null })
    }
  }
  if (!entries.length) entries.push({ type: '128k' })
  return buildTypes(entries)
}

const search = async(str, page = 1, limit) => {
  const keyword = String(str ?? '').trim()
  const p = clampPage(page)
  const l = clampLimit(limit, 30, 50)
  if (!keyword) return makeSearchResult({ list: [], page: p, limit: l, total: 0, allPage: 1, source: 'qianqian' })
  const body = await requestApi('/v1/search', {
    word: keyword,
    type: '1',
    pageNo: String(p),
    pageSize: String(l),
  })
  if (body?.state === false && body?.errno && body.errno != 22000) {
    throw new Error(body.errmsg || `千千音乐搜索失败(${body.errno})`)
  }
  const rawList = Array.isArray(body?.data?.typeTrack) ? body.data.typeTrack : []
  const list = []
  const seen = new Set()
  for (const item of rawList) {
    const tsid = String(item?.TSID ?? '').trim()
    if (!tsid || seen.has(tsid)) continue
    if (Number(item?.isVip) != 0) continue
    seen.add(tsid)
    const duration = Number(item?.duration) || 0
    const { types, _types } = parseTypes(item?.rateFileInfo)
    list.push({
      singer: extractSinger(item?.artist) || '未知歌手',
      name: String(item?.title ?? '').trim() || tsid,
      albumName: String(item?.albumTitle ?? '').trim(),
      albumId: String(item?.albumAssetCode ?? item?.albumAssetID ?? '').trim(),
      source: 'qianqian',
      interval: secToInterval(duration),
      songmid: tsid,
      img: normalizeUrl(item?.pic),
      lrc: null,
      types,
      _types,
      typeUrl: {},
    })
  }
  const total = Number(body?.data?.total ?? body?.data?.totalCount ?? 0) || list.length
  return makeSearchResult({ list, page: p, limit: l, total, source: 'qianqian' })
}

const getRateOrder = (type) => {
  if (type == 'flac' || type == 'flac24bit') return [3000, 320, 128, 64]
  if (type == '320k') return [320, 128, 64]
  return [128, 64]
}

const getMusicUrl = async(songInfo, type) => {
  const tsid = String(songInfo?.songmid ?? '').trim()
  if (!tsid) throw new Error('千千音乐歌曲ID为空')
  const rates = getRateOrder(type)
  for (const rate of rates) {
    let body
    try {
      body = await requestApi('/v1/song/tracklink', {
        TSID: tsid,
        rate: String(rate),
      })
    } catch (err) {
      continue
    }
    const path = normalizeUrl(body?.data?.path)
    if (!/^https?:\/\//i.test(path)) continue
    const quality = RATE_QUALITY[rate] ?? '128k'
    return { url: path, type: quality }
  }
  throw new Error('千千音乐暂未获取到可用播放链接')
}

const qianqian = {
  musicSearch: {
    limit: 30,
    total: 0,
    page: 0,
    allPage: 1,
    search,
  },
  getMusicUrl(songInfo, type) {
    return {
      canceleFn() {},
      promise: getMusicUrl(songInfo, type),
    }
  },
  getLyric() {
    return {
      promise: Promise.reject(new Error('千千音乐歌词暂不支持')),
    }
  },
  getPic(songInfo) {
    return songInfo?.img
      ? Promise.resolve(songInfo.img)
      : Promise.reject(new Error('千千音乐封面为空'))
  },
  getMusicDetailPageUrl(songInfo) {
    return `https://music.91q.com/song/${encodeURIComponent(String(songInfo?.songmid ?? ''))}`
  },
}

export default qianqian
