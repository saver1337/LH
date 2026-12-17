import he from 'he'
import {
  buildTypes,
  clampLimit,
  clampPage,
  getJson,
  isHttpUrl,
  makeSearchResult,
  normalizeUrl,
  secToInterval,
} from '../experimental/common'

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36'
const REFERER = 'https://www.ximalaya.com/'
const SEARCH_API = 'https://www.ximalaya.com/revision/search'
const PLAY_API = 'https://www.ximalaya.com/revision/play/v1/audio'
const TIMEOUT = 12000

const qs = (params) => Object.keys(params)
  .map(key => `${encodeURIComponent(key)}=${encodeURIComponent(String(params[key] ?? ''))}`)
  .join('&')

const getHeaders = () => ({
  'User-Agent': USER_AGENT,
  Referer: REFERER,
  Accept: 'application/json, text/plain, */*',
})

const cleanText = (text) => {
  const raw = String(text ?? '').replace(/<[^>]*>/g, '').trim()
  try {
    return he.decode(raw)
  } catch (err) {
    return raw
  }
}

const normalizeDuration = (value) => {
  const duration = Number(value) || 0
  if (duration <= 0) return 0
  return duration > 100000 ? Math.round(duration / 1000) : Math.round(duration)
}

const search = async(str, page = 1, limit) => {
  const keyword = String(str ?? '').trim()
  const p = clampPage(page)
  const l = clampLimit(limit, 20, 50)
  if (!keyword) return makeSearchResult({ list: [], page: p, limit: l, total: 0, allPage: 1, source: 'ximalaya' })
  const query = qs({
    core: 'track',
    kw: keyword,
    page: String(p),
    spellchecker: 'true',
    rows: String(l),
    condition: 'relation',
    device: 'iPhone',
  })
  const body = await getJson(`${SEARCH_API}?${query}`, { headers: getHeaders(), timeout: TIMEOUT })
  if (Number(body?.ret) !== 200) {
    throw new Error(body?.msg || `喜马拉雅搜索失败(${body?.ret ?? 'unknown'})`)
  }
  const response = body?.data?.result?.response ?? {}
  const rawList = Array.isArray(response?.docs) ? response.docs : []
  const { types, _types } = buildTypes([{ type: '128k' }])
  const list = []
  const seen = new Set()
  for (const item of rawList) {
    const id = String(item?.id ?? item?.trackId ?? item?.track_id ?? '').trim()
    if (!id || seen.has(id)) continue
    seen.add(id)
    const cover = normalizeUrl(item?.cover_path ?? item?.coverPath ?? item?.album_cover ?? item?.cover_url ?? '')
    list.push({
      singer: cleanText(item?.nickname ?? item?.announcer_name ?? item?.user_name ?? item?.anchor_name ?? '喜马拉雅') || '喜马拉雅',
      name: cleanText(item?.title ?? item?.trackName ?? item?.custom_title) || `喜马拉雅 ${id}`,
      albumName: cleanText(item?.album_title ?? item?.albumTitle ?? item?.category_title ?? ''),
      albumId: String(item?.album_id ?? item?.albumId ?? '').trim(),
      source: 'ximalaya',
      interval: secToInterval(normalizeDuration(item?.duration ?? item?.time ?? item?.track_duration)),
      songmid: id,
      img: cover,
      lrc: null,
      types,
      _types,
      typeUrl: {},
    })
  }
  const total = Number(response?.numFound ?? 0) || list.length
  const allPage = Number(response?.totalPage ?? 0) || Math.ceil(Math.max(total, list.length) / l)
  return makeSearchResult({ list, page: p, limit: l, total, allPage, source: 'ximalaya' })
}

const getMusicUrl = async(songInfo, type) => {
  const id = String(songInfo?.songmid ?? '').trim()
  if (!id) throw new Error('喜马拉雅音频ID为空')
  const body = await getJson(`${PLAY_API}?${qs({ id, ptype: '1' })}`, {
    headers: { ...getHeaders(), Referer: `https://www.ximalaya.com/sound/${id}` },
    timeout: TIMEOUT,
  })
  if (Number(body?.ret) !== 200) {
    throw new Error(body?.msg || `喜马拉雅取链失败(${body?.ret ?? 'unknown'})`)
  }
  const data = body?.data || {}
  if (data.canPlay === false) throw new Error('喜马拉雅该音频暂不可播放')
  const url = normalizeUrl(data.src)
  if (!isHttpUrl(url)) throw new Error('喜马拉雅暂未获取到可用播放链接')
  return { url, type: '128k' }
}

const ximalaya = {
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
      promise: Promise.reject(new Error('喜马拉雅歌词暂不支持')),
    }
  },
  getPic(songInfo) {
    return songInfo?.img
      ? Promise.resolve(songInfo.img)
      : Promise.reject(new Error('喜马拉雅封面为空'))
  },
  getMusicDetailPageUrl(songInfo) {
    return `https://www.ximalaya.com/sound/${encodeURIComponent(String(songInfo?.songmid ?? ''))}`
  },
}

export default ximalaya
