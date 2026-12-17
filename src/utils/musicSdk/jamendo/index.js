import {
  buildTypes,
  clampLimit,
  getJson,
  isHttpUrl,
  makeSearchResult,
  normalizeUrl,
  secToInterval,
} from '../experimental/common'
import { sha1Hex } from './sha1'

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36'
const REFERER = 'https://www.jamendo.com/search?q=musicdl'
const X_JAM_VERSION = '4rkl5f'
const SEARCH_API = 'https://www.jamendo.com/api/search'
const TRACK_API = 'https://www.jamendo.com/api/tracks'
const TIMEOUT = 12000

const makeXJamCall = (path) => {
  let rand = ''
  for (let i = 0; i < 5; i++) {
    rand = String(Math.random())
    if (!rand.includes('e')) break
  }
  return `$${sha1Hex(path + rand)}*${rand}~`
}

const getHeaders = (path) => ({
  'User-Agent': USER_AGENT,
  Referer: REFERER,
  'x-jam-call': makeXJamCall(path),
  'x-jam-version': X_JAM_VERSION,
  'x-requested-with': 'XMLHttpRequest',
  Accept: 'application/json, text/plain, */*',
})

const fetchApi = async(url, path) => {
  return await getJson(url, { headers: getHeaders(path), timeout: TIMEOUT })
}

const QUALITY_STREAM_KEYS = {
  flac: ['flac'],
  '320k': ['mp33', 'mp32', 'mp3'],
  '128k': ['ogg'],
}
const QUALITY_ORDER = ['flac', '320k', '128k']

const extractAvailableStreams = (item) => {
  const download = item?.download && typeof item.download == 'object' ? item.download : null
  const stream = item?.stream && typeof item.stream == 'object' ? item.stream : null
  for (const source of [download, stream]) {
    if (!source) continue
    const available = {}
    for (const quality of QUALITY_ORDER) {
      for (const key of QUALITY_STREAM_KEYS[quality]) {
        const url = normalizeUrl(source[key])
        if (isHttpUrl(url)) {
          available[quality] = url
          break
        }
      }
    }
    if (Object.keys(available).length) return available
  }
  return {}
}

const buildTrackItem = (item) => {
  const id = String(item?.id ?? '').trim()
  if (!id) return null
  const available = extractAvailableStreams(item)
  const entries = Object.keys(available).map(quality => ({ type: quality, url: available[quality] }))
  if (!entries.length) entries.push({ type: '128k' })
  const { types, _types } = buildTypes(entries)
  const cover = item?.cover?.big?.size300 ?? item?.cover?.big?.size600 ?? item?.cover?.small?.size100 ?? item?.image ?? ''
  return {
    singer: String(item?.artist?.name ?? item?.artist_name ?? '').trim() || 'Unknown Artist',
    name: String(item?.name ?? '').trim() || `Jamendo ${id}`,
    albumName: String(item?.album?.name ?? item?.album_name ?? '').trim(),
    albumId: String(item?.album?.id ?? item?.albumId ?? '').trim(),
    source: 'jamendo',
    interval: secToInterval(Number(item?.duration) || 0),
    songmid: id,
    img: normalizeUrl(cover),
    lrc: null,
    types,
    _types,
    typeUrl: {},
  }
}

const search = async(str, page = 1, limit) => {
  const keyword = String(str ?? '').trim()
  const l = clampLimit(limit, 30, 30)
  if (!keyword) return makeSearchResult({ list: [], page: 1, limit: l, total: 0, allPage: 1, source: 'jamendo' })
  const url = `${SEARCH_API}?query=${encodeURIComponent(keyword)}&type=track&limit=${l}&identities=www`
  let body
  try {
    body = await fetchApi(url, '/api/search')
  } catch (err) {
    if (err?.message == 'HTTP 500') throw new Error('Jamendo 搜索服务暂时不可用，请稍后再试')
    throw err
  }
  const rawList = Array.isArray(body) ? body : (Array.isArray(body?.results) ? body.results : [])
  const list = []
  const seen = new Set()
  for (const item of rawList) {
    const track = buildTrackItem(item)
    if (!track || seen.has(track.songmid)) continue
    seen.add(track.songmid)
    list.push(track)
  }
  return makeSearchResult({ list, page: 1, limit: l, total: list.length, allPage: 1, source: 'jamendo' })
}

const pickQualityStream = (available, type) => {
  const target = QUALITY_ORDER.includes(type) ? type : '128k'
  const targetIndex = QUALITY_ORDER.indexOf(target)
  if (available[target]) return { url: available[target], quality: target }
  for (let i = targetIndex + 1; i < QUALITY_ORDER.length; i++) {
    if (available[QUALITY_ORDER[i]]) return { url: available[QUALITY_ORDER[i]], quality: QUALITY_ORDER[i] }
  }
  for (let i = targetIndex - 1; i >= 0; i--) {
    if (available[QUALITY_ORDER[i]]) return { url: available[QUALITY_ORDER[i]], quality: QUALITY_ORDER[i] }
  }
  return null
}

const getMusicUrl = async(songInfo, type) => {
  const id = String(songInfo?.songmid ?? '').trim()
  if (!id) throw new Error('Jamendo 曲目ID为空')
  let available = {}
  try {
    const body = await fetchApi(`${TRACK_API}?id=${encodeURIComponent(id)}`, '/api/tracks')
    const item = Array.isArray(body) ? body[0] : body
    if (item) available = extractAvailableStreams(item)
  } catch (err) {
    console.log('jamendo track fetch failed:', err?.message)
  }
  if (!Object.keys(available).length && songInfo?._types) {
    for (const quality of QUALITY_ORDER) {
      const url = normalizeUrl(songInfo._types[quality]?.url)
      if (isHttpUrl(url)) available[quality] = url
    }
  }
  const chosen = pickQualityStream(available, type)
  if (!chosen) throw new Error('Jamendo 未获取到可用播放链接')
  return chosen
}

const jamendo = {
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
      promise: Promise.reject(new Error('Jamendo 歌词暂不支持')),
    }
  },
  getPic(songInfo) {
    return songInfo?.img
      ? Promise.resolve(songInfo.img)
      : Promise.reject(new Error('Jamendo 封面为空'))
  },
  getMusicDetailPageUrl(songInfo) {
    return `https://www.jamendo.com/track/${encodeURIComponent(String(songInfo?.songmid ?? ''))}`
  },
}

export default jamendo
