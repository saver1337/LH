import { BILIBILI_API, BILIBILI_QUALITY_ID_MAP, BILIBILI_QUALITY_ORDER } from './constant'
import { buildHeaders, fetchRaw } from './http'
import { buildBilibiliCookie } from './wbi'
import { getBilibiliCookie, isBilibiliVip } from './session'
import { normalizeUrl } from '../experimental/common'

const VIEW_CACHE_TTL = 60 * 60 * 1000
const viewCache = new Map()

const getCid = async(bvid, cookie) => {
  const cached = viewCache.get(bvid)
  if (cached && Date.now() < cached.expiresAt) return cached.cid
  const res = await fetchRaw(`${BILIBILI_API}/x/web-interface/view?bvid=${encodeURIComponent(bvid)}`, {
    headers: buildHeaders(cookie),
    timeout: 12000,
  })
  if (res.status == 412 || !res.isJson) throw new Error('B站视频信息获取失败，请稍后重试')
  const body = res.body
  if (!body || body.code !== 0 || !body.data) {
    throw new Error(body?.message || 'B站视频信息获取失败')
  }
  const pages = Array.isArray(body.data.pages) ? body.data.pages : []
  const cid = pages[0]?.cid ?? body.data.cid
  if (!cid) throw new Error('B站视频缺少分P信息')
  if (viewCache.size > 100) viewCache.clear()
  viewCache.set(bvid, { cid, expiresAt: Date.now() + VIEW_CACHE_TTL })
  return cid
}

const requestPlayUrl = async(bvid, cid, cookie, fnval) => {
  const params = [
    'qn=127',
    `fnval=${fnval}`,
    'fnver=0',
    'fourk=1',
    `bvid=${encodeURIComponent(bvid)}`,
    `cid=${encodeURIComponent(cid)}`,
  ].join('&')
  const res = await fetchRaw(`${BILIBILI_API}/x/player/playurl?${params}`, {
    headers: buildHeaders(cookie),
    timeout: 12000,
  })
  if (res.status == 412 || !res.isJson) throw new Error('B站播放链接获取失败，请稍后重试')
  const body = res.body
  if (!body || body.code !== 0) throw new Error(body?.message || 'B站播放链接获取失败')
  return body
}

const collectCandidates = (body) => {
  const data = body?.data || {}
  const dash = data.dash || {}
  const audioList = []
  const addAudio = (item) => {
    if (item && typeof item == 'object') audioList.push(item)
  }
  if (dash.flac?.audio) addAudio(dash.flac.audio)
  if (Array.isArray(dash.dolby?.audio)) dash.dolby.audio.forEach(addAudio)
  if (Array.isArray(dash.audio)) dash.audio.forEach(addAudio)

  const seen = new Set()
  const candidates = []
  for (const audio of audioList) {
    const quality = BILIBILI_QUALITY_ID_MAP[Number(audio.id)]
    if (!quality) continue
    const rawUrl = audio.baseUrl ?? audio.base_url ??
      (Array.isArray(audio.backupUrl) ? audio.backupUrl[0] : null) ??
      (Array.isArray(audio.backup_url) ? audio.backup_url[0] : null)
    const url = normalizeUrl(rawUrl)
    if (!/^https?:\/\//i.test(url)) continue
    const key = `${quality}|${url}`
    if (seen.has(key)) continue
    seen.add(key)
    candidates.push({ quality, url })
  }
  if (!candidates.length && Array.isArray(data.durl)) {
    for (const item of data.durl) {
      const url = normalizeUrl(item?.url)
      if (!/^https?:\/\//i.test(url)) continue
      candidates.push({ quality: '128k', url })
    }
  }
  return candidates
}

const pickCandidate = (candidates, requested) => {
  const order = BILIBILI_QUALITY_ORDER
  const target = order.includes(requested) ? requested : '128k'
  const targetIndex = order.indexOf(target)
  const find = (quality) => candidates.find(item => item.quality == quality)
  let chosen = find(target)
  if (!chosen) {
    for (let i = targetIndex + 1; i < order.length && !chosen; i++) chosen = find(order[i])
  }
  if (!chosen) {
    for (let i = targetIndex - 1; i >= 0 && !chosen; i--) chosen = find(order[i])
  }
  return chosen ?? null
}

export const getBilibiliMusicUrl = async(songInfo, type) => {
  const bvid = String(songInfo?.songmid ?? '').trim()
  if (!/^BV\w+/i.test(bvid)) throw new Error('无效的B站视频ID')
  const loginCookie = await getBilibiliCookie()
  const cookie = await buildBilibiliCookie(loginCookie)
  const isVip = await isBilibiliVip()
  const cid = await getCid(bvid, cookie)
  let body = await requestPlayUrl(bvid, cid, cookie, isVip ? 4048 : 80)
  let candidates = collectCandidates(body)
  if (!candidates.length && isVip) {
    body = await requestPlayUrl(bvid, cid, cookie, 80)
    candidates = collectCandidates(body)
  }
  if (!candidates.length) throw new Error('该B站视频没有可用音轨')
  const chosen = pickCandidate(candidates, type)
  if (!chosen) throw new Error('未找到合适音质的B站音轨')
  return { url: chosen.url, type: chosen.quality }
}
