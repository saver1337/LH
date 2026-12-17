import he from 'he'
import {
  buildTypes,
  clampLimit,
  clampPage,
  getJson,
  makeSearchResult,
  normalizeUrl,
  secToInterval,
} from '../experimental/common'

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36'
const TIMEOUT = 12000

const getHeaders = () => ({
  'User-Agent': USER_AGENT,
  Accept: 'application/json, text/plain, */*',
})

const decodeText = (text) => {
  const raw = String(text ?? '').replace(/<[^>]*>/g, '').trim()
  try {
    return he.decode(raw)
  } catch (err) {
    return raw
  }
}

const getSearchUrl = (keyword, page) => {
  const params = {
    keyword,
    sort: '1',
    page: String(page),
    filter: '0',
    type: '0',
  }
  return `http://search.5sing.kugou.com/home/json?${Object.keys(params).map(key => `${key}=${encodeURIComponent(params[key])}`).join('&')}`
}

const search = async(str, page = 1, limit) => {
  const keyword = String(str ?? '').trim()
  const p = clampPage(page)
  const l = clampLimit(limit, 30, 50)
  if (!keyword) return makeSearchResult({ list: [], page: p, limit: l, total: 0, allPage: 1, source: 'fivesing' })
  const body = await getJson(getSearchUrl(keyword, p), { headers: getHeaders(), timeout: TIMEOUT })
  const rawList = Array.isArray(body?.list) ? body.list : []
  const { types, _types } = buildTypes([{ type: '128k' }, { type: '320k' }, { type: 'flac' }])
  const list = []
  const seen = new Set()
  for (const item of rawList) {
    const songId = String(item?.songId ?? '').trim()
    const songType = String(item?.typeEname ?? '').trim()
    if (!songId || !songType) continue
    const songmid = `${songId}|${songType}`
    if (seen.has(songmid)) continue
    seen.add(songmid)
    const songSize = Number(item?.songSize) || 0
    const duration = songSize > 0 ? Math.round((songSize * 8) / 320000) : 0
    list.push({
      singer: decodeText(item?.singer) || '未知歌手',
      name: decodeText(item?.songName) || songmid,
      albumName: '5sing',
      albumId: '',
      source: 'fivesing',
      interval: secToInterval(duration),
      songmid,
      img: '',
      lrc: null,
      types,
      _types,
      typeUrl: {},
    })
  }
  const total = Number(body?.total ?? 0) || list.length
  return makeSearchResult({ list, page: p, limit: l, total, source: 'fivesing' })
}

const parseSongMid = (songmid) => {
  const text = String(songmid ?? '').trim()
  const index = text.indexOf('|')
  if (index <= 0) throw new Error('5sing歌曲ID格式异常')
  return {
    songId: text.slice(0, index),
    songType: text.slice(index + 1),
  }
}

const pickUrl = (data) => {
  const sq = normalizeUrl(data?.squrl) || normalizeUrl(data?.squrl_backup)
  const hq = normalizeUrl(data?.hqurl) || normalizeUrl(data?.hqurl_backup)
  const lq = normalizeUrl(data?.lqurl) || normalizeUrl(data?.lqurl_backup)
  return { sq, hq, lq }
}

const getMusicUrl = async(songInfo, type) => {
  const { songId, songType } = parseSongMid(songInfo?.songmid)
  const url = `http://mobileapi.5sing.kugou.com/song/getSongUrl?songid=${encodeURIComponent(songId)}&songtype=${encodeURIComponent(songType)}`
  const body = await getJson(url, { headers: getHeaders(), timeout: TIMEOUT })
  if (Number(body?.code) !== 1000) {
    throw new Error(body?.msg || `5sing取链失败(${body?.code ?? 'unknown'})`)
  }
  const links = pickUrl(body?.data)
  const order = []
  if (type == 'flac' || type == 'flac24bit') {
    order.push({ url: links.sq, quality: 'flac' }, { url: links.hq, quality: '320k' }, { url: links.lq, quality: '128k' })
  } else if (type == '320k') {
    order.push({ url: links.hq, quality: '320k' }, { url: links.lq, quality: '128k' }, { url: links.sq, quality: 'flac' })
  } else {
    order.push({ url: links.lq, quality: '128k' }, { url: links.hq, quality: '320k' }, { url: links.sq, quality: 'flac' })
  }
  for (const item of order) {
    if (/^https?:\/\//i.test(item.url)) return item
  }
  throw new Error('5sing暂未获取到可用播放链接')
}

const fivesing = {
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
      promise: Promise.reject(new Error('5sing歌词暂不支持')),
    }
  },
  getPic(songInfo) {
    return songInfo?.img
      ? Promise.resolve(songInfo.img)
      : Promise.reject(new Error('5sing封面为空'))
  },
  getMusicDetailPageUrl(songInfo) {
    try {
      const { songId, songType } = parseSongMid(songInfo?.songmid)
      return `http://5sing.kugou.com/${encodeURIComponent(songType)}/${encodeURIComponent(songId)}.html`
    } catch (err) {
      return 'http://5sing.kugou.com/'
    }
  },
}

export default fivesing
