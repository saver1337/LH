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
// 汽水官方搜索接口已要求客户端签名，未签名返回 200 空 body；这里改走字节公开的免签名搜索接口
const PUBLIC_SEARCH_API = 'https://api-vehicle.volcengine.com/v2/search/type'
const TRACK_V2_API = 'https://api.qishui.com/luna/pc/track_v2'
const SEO_TRACK_API = 'https://beta-luna.douyin.com/luna/h5/seo_track'
const TIMEOUT = 12000
const QUALITY_ORDER = ['320k', '128k']

const qs = (params) => Object.keys(params)
  .map(key => `${encodeURIComponent(key)}=${encodeURIComponent(String(params[key] ?? ''))}`)
  .join('&')

const getHeaders = () => ({
  'User-Agent': USER_AGENT,
  Accept: 'application/json',
})

const cleanText = (text) => {
  const raw = String(text ?? '').replace(/<[^>]*>/g, '').trim()
  try {
    return he.decode(raw)
  } catch (err) {
    return raw
  }
}

const extractArtist = (item) => {
  const info = item?.author_info ?? item?.author
  if (typeof info == 'string') return cleanText(info)
  const direct = info?.name ?? info?.nickname ?? item?.author_name ?? item?.artist_name
  if (direct) return cleanText(direct)
  if (Array.isArray(item?.authors)) {
    return item.authors
      .map(author => typeof author == 'string' ? author : author?.name)
      .map(name => cleanText(name))
      .filter(Boolean)
      .join(' / ')
  }
  return ''
}

const extractCover = (item) => {
  const raw = item?.cover_url ?? item?.cover ?? item?.cover_uri ?? ''
  return normalizeUrl(typeof raw == 'string' ? raw : '')
}

const normalizeDuration = (duration) => {
  const value = Number(duration) || 0
  if (value <= 0) return 0
  return value > 1000 ? Math.round(value / 1000) : Math.round(value)
}

const search = async(str, page = 1, limit) => {
  const keyword = String(str ?? '').trim()
  const p = clampPage(page)
  const l = clampLimit(limit, 30, 30)
  if (!keyword) return makeSearchResult({ list: [], page: p, limit: l, total: 0, allPage: 1, source: 'soda' })
  if (p > 1) return makeSearchResult({ list: [], page: p, limit: l, total: 0, allPage: p, source: 'soda' })
  const query = qs({
    keyword,
    search_type: 'music',
    limit: String(Math.max(30, l)),
    real_offset: '0',
    search_source: 'qishui',
  })
  const body = await getJson(`${PUBLIC_SEARCH_API}?${query}`, { headers: getHeaders(), timeout: TIMEOUT })
  if (Number(body?.code) && Number(body.code) !== 200) {
    throw new Error(body?.msg || `汽水音乐搜索失败(${body?.code})`)
  }
  const rawList = Array.isArray(body?.data?.list) ? body.data.list : []
  const { types, _types } = buildTypes([{ type: '128k' }, { type: '320k' }])
  const list = []
  const seen = new Set()
  for (const item of rawList) {
    if (item?.media_type && item.media_type !== 'music') continue
    const id = String(item?.item_id ?? item?.id ?? '').trim()
    if (!id || seen.has(id)) continue
    seen.add(id)
    list.push({
      singer: extractArtist(item) || '未知歌手',
      name: cleanText(item?.title ?? item?.name) || `汽水音乐 ${id}`,
      albumName: cleanText(item?.collection_name ?? item?.album_name ?? item?.album?.name),
      albumId: String(item?.collection_id ?? item?.album_id ?? item?.album?.id ?? '').trim(),
      source: 'soda',
      interval: secToInterval(normalizeDuration(item?.duration)),
      songmid: id,
      img: extractCover(item),
      lrc: null,
      types,
      _types,
      typeUrl: {},
    })
  }
  return makeSearchResult({ list, page: p, limit: l, total: list.length, allPage: 1, source: 'soda' })
}

const parseMaybeJson = (value) => {
  let current = value
  for (let i = 0; i < 3 && typeof current == 'string'; i++) {
    const text = current.trim()
    if (!text || !['[', '{', '"'].includes(text[0])) return null
    try {
      current = JSON.parse(text)
    } catch (err) {
      return null
    }
  }
  return current
}

const collectPlayInfos = (node, out, depth = 0) => {
  if (!node || depth > 12) return
  if (typeof node == 'string') {
    const parsed = parseMaybeJson(node)
    if (parsed && typeof parsed == 'object') collectPlayInfos(parsed, out, depth + 1)
    return
  }
  if (Array.isArray(node)) {
    for (const item of node) collectPlayInfos(item, out, depth + 1)
    return
  }
  if (typeof node != 'object') return
  const rawUrl = node.MainPlayUrl || node.main_play_url || node.MainPlayURL ||
    node.main_url || node.mainUrl || node.play_url || node.playUrl ||
    node.BackupPlayUrl || node.backup_play_url || node.BackupPlayURL ||
    node.backup_url || node.backupUrl
  if (isHttpUrl(rawUrl)) {
    const encryptInfo = node.encrypt_info ?? node.encryptInfo ?? null
    const rawAuth = node.PlayAuth ?? node.play_auth ?? node.playAuth ?? node.spade_a ?? node.spadeA ?? ''
    const hasEncryptInfo = Boolean(encryptInfo && typeof encryptInfo == 'object' && Object.keys(encryptInfo).length > 0) ||
      Boolean(String(node.encryption_method ?? node.encryptionMethod ?? '').trim())
    const rawEncryptAuth = encryptInfo && typeof encryptInfo == 'object'
      ? (encryptInfo.spade_a ?? encryptInfo.spadeA ?? encryptInfo.play_auth ?? encryptInfo.playAuth ?? '')
      : ''
    const playAuth = String(rawAuth || rawEncryptAuth || '').trim()
    out.push({
      url: normalizeUrl(rawUrl),
      playAuth,
      encrypted: Boolean(playAuth || hasEncryptInfo),
      quality: String(node.Quality ?? node.quality ?? '').trim(),
      bitrate: Number(node.Bitrate ?? node.bitrate ?? 0) || 0,
      format: String(node.Format ?? node.format ?? '').trim(),
    })
  }
  for (const value of Object.values(node)) {
    if (value && typeof value == 'object') collectPlayInfos(value, out, depth + 1)
  }
}

const fetchPlayInfo = async(trackId) => {
  const errors = []
  try {
    const body = await getJson(`${SEO_TRACK_API}?${qs({ track_id: trackId, device_platform: 'web' })}`, {
      headers: getHeaders(),
      timeout: TIMEOUT,
    })
    if (body && typeof body == 'object' && !body.status_code) return body
    if (body?.status_code === 0) return body
    errors.push(body?.status_info?.status_msg || `status_code=${body?.status_code}`)
  } catch (err) {
    errors.push(err?.message || 'seo_track failed')
  }
  try {
    const params = {
      track_id: trackId,
      media_type: 'track',
      aid: '386088',
      device_platform: 'web',
      channel: 'pc_web',
    }
    const body = await getJson(`${TRACK_V2_API}?${qs(params)}`, { headers: getHeaders(), timeout: TIMEOUT })
    if (body && typeof body == 'object' && !body.status_code) return body
    if (body?.status_code === 0) return body
    errors.push(body?.status_info?.status_msg || `status_code=${body?.status_code}`)
  } catch (err) {
    errors.push(err?.message || 'track_v2 failed')
  }
  throw new Error(`汽水音乐获取播放信息失败（${errors.join('；')}）`)
}

const mapCandidateQuality = (candidate) => {
  const quality = candidate.quality.toLowerCase()
  const format = candidate.format.toLowerCase()
  if (candidate.bitrate >= 192 || /320|high|higher|lose|flac|wav|alac/.test(quality) || /flac|wav|alac/.test(format)) {
    return '320k'
  }
  return '128k'
}

const collectCandidates = async(trackId) => {
  const body = await fetchPlayInfo(trackId)
  const player = body?.track_player ?? body?.trackPlayer ?? body?.seo_track?.track_player ?? body?.seo_track?.trackPlayer ?? {}
  const collected = []
  if (player?.video_model) collectPlayInfos(parseMaybeJson(player.video_model) ?? player.video_model, collected)
  const playerInfoUrl = player?.url_player_info ?? player?.urlPlayerInfo ?? ''
  if (isHttpUrl(playerInfoUrl)) {
    try {
      const infoBody = await getJson(normalizeUrl(playerInfoUrl), { headers: getHeaders(), timeout: TIMEOUT })
      collectPlayInfos(infoBody, collected)
    } catch (err) {
      console.log('soda player info fetch failed:', err?.message)
    }
  }
  const candidates = []
  const seen = new Set()
  for (const item of collected) {
    if (!isHttpUrl(item.url)) continue
    const key = `${item.url}|${item.encrypted ? 'enc' : 'plain'}`
    if (seen.has(key)) continue
    seen.add(key)
    candidates.push({
      url: item.url,
      playAuth: item.playAuth,
      encrypted: item.encrypted,
      quality: mapCandidateQuality(item),
    })
  }
  return candidates
}

const selectByQuality = (candidates, type) => {
  const target = QUALITY_ORDER.includes(type) ? type : '128k'
  const targetIndex = QUALITY_ORDER.indexOf(target)
  let chosen = candidates.find(item => item.quality == target)
  if (!chosen) {
    for (let i = targetIndex + 1; i < QUALITY_ORDER.length && !chosen; i++) {
      chosen = candidates.find(item => item.quality == QUALITY_ORDER[i])
    }
  }
  if (!chosen) {
    for (let i = targetIndex - 1; i >= 0 && !chosen; i--) {
      chosen = candidates.find(item => item.quality == QUALITY_ORDER[i])
    }
  }
  return chosen ?? candidates[0]
}

const getMusicUrl = async(songInfo, type) => {
  const trackId = String(songInfo?.songmid ?? '').trim()
  if (!trackId) throw new Error('汽水音乐歌曲ID为空')
  const candidates = await collectCandidates(trackId)
  const plain = candidates.filter(item => !item.encrypted)
  if (!plain.length) {
    throw new Error(candidates.length ? '该汽水音乐歌曲为VIP或加密音源，暂不支持在线播放' : '未获取到汽水音乐音轨')
  }
  const chosen = selectByQuality(plain, type)
  return { url: chosen.url, quality: chosen.quality }
}

/**
 * 下载专用：允许返回加密流与解密凭证，由下载器在本地解密
 */
export const getSodaDownloadInfo = async(trackId, quality) => {
  const id = String(trackId ?? '').trim()
  if (!id) throw new Error('汽水音乐歌曲ID为空')
  const candidates = await collectCandidates(id)
  if (!candidates.length) throw new Error('未获取到汽水音乐音轨')
  const target = QUALITY_ORDER.includes(quality) ? quality : '128k'
  const sameQuality = candidates.filter(item => item.quality == target)
  if (!sameQuality.length) throw new Error('汽水音乐该音质暂不可用，请切换音质后重试')
  const chosen = sameQuality.find(item => !item.encrypted) ?? sameQuality.find(item => item.encrypted)
  if (!chosen) throw new Error('未获取到汽水音乐音轨')
  if (chosen.encrypted && !chosen.playAuth) {
    throw new Error('汽水音乐缺少解密凭证（spade_a），无法下载解密')
  }
  return {
    url: chosen.url,
    quality: chosen.quality,
    encrypted: Boolean(chosen.encrypted),
    playAuth: chosen.encrypted ? chosen.playAuth : '',
  }
}

const soda = {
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
      promise: Promise.reject(new Error('汽水音乐歌词暂不支持')),
    }
  },
  getPic(songInfo) {
    return songInfo?.img
      ? Promise.resolve(songInfo.img)
      : Promise.reject(new Error('汽水音乐封面为空'))
  },
  getMusicDetailPageUrl(songInfo) {
    return `https://www.qishui.com/track/${encodeURIComponent(String(songInfo?.songmid ?? ''))}`
  },
}

export default soda
