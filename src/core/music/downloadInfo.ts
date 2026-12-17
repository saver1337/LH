import { handleGetOnlineMusicUrl } from './utils'
import { getDownloadContentLength, getDownloadExtension } from '@/utils/download'
import settingState from '@/store/setting/state'
import { getSodaDownloadInfo } from '@/utils/musicSdk/soda'

export interface DownloadSelection {
  quality: LH.Quality
  url: string
  ext: string
  size: number | null
  resolvedAt: number
  musicId: string
  source: LH.OnlineSource
  sodaPlayAuth?: string
  sodaEncrypted?: boolean
}

export const buildMusicDownloadHeaders = (musicInfo: LH.Music.MusicInfoOnline): Record<string, string> => {
  const referers: Record<LH.OnlineSource, string> = {
    wy: 'https://music.163.com/',
    kg: 'https://www.kugou.com/',
    kw: 'https://www.kuwo.cn/',
    tx: 'https://y.qq.com/portal/player.html',
    mg: 'https://music.migu.cn/v3',
    qianqian: 'https://music.91q.com/',
    fivesing: 'http://5sing.kugou.com/',
    bilibili: 'https://www.bilibili.com/',
    jamendo: 'https://www.jamendo.com/',
    soda: 'https://www.qishui.com/',
    ximalaya: 'https://www.ximalaya.com/',
  }
  // 喜马拉雅 CDN 对旧版 Mobile UA 返回 403，改用较新的桌面浏览器 UA
  const userAgents: Partial<Record<LH.OnlineSource, string>> = {
    ximalaya: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
  }
  return {
    'User-Agent': userAgents[musicInfo.source] ?? 'Mozilla/5.0 (Linux; Android 10; Pixel 3) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/79.0.3945.79 Mobile Safari/537.36',
    Referer: referers[musicInfo.source],
  }
}

export const resolveDownloadSelection = async(musicInfo: LH.Music.MusicInfoOnline, quality: LH.Quality, signal?: AbortSignal): Promise<DownloadSelection> => {
  if (signal?.aborted) throw new Error('cancelled')
  if (!global.lh.qualityList[musicInfo.source]?.includes(quality)) throw new Error(global.i18n.t('download_quality_unsupported'))
  // Downloads must keep the chosen source and quality, independent of playback fallback.
  let result: { url: string, quality: LH.Quality, sodaPlayAuth?: string, sodaEncrypted?: boolean }
  const sodaDecryptEnabled = Boolean(settingState.setting['search.experimentalSource.soda.decrypt'])
  try {
    if (musicInfo.source == 'soda' && sodaDecryptEnabled) {
      const trackId = String(musicInfo.meta.songId ?? '').trim()
      const sodaInfo = await getSodaDownloadInfo(trackId, quality)
      result = {
        url: String(sodaInfo.url ?? ''),
        quality: String(sodaInfo.quality ?? '') as LH.Quality,
        sodaPlayAuth: String(sodaInfo.playAuth ?? ''),
        sodaEncrypted: Boolean(sodaInfo.encrypted),
      }
    } else {
      result = await handleGetOnlineMusicUrl({
        musicInfo, quality, isRefresh: true, allowToggleSource: false, onToggleSource: () => {},
      })
    }
  } catch (error) {
    if (signal?.aborted) throw new Error('cancelled')
    const message = error instanceof Error ? error.message : String(error)
    throw new Error(global.i18n.t('download_source_failed', { message }))
  }
  if (signal?.aborted) throw new Error('cancelled')
  if (result.quality !== quality) throw new Error(global.i18n.t('download_quality_mismatch'))
  if (!/^https?:\/\//i.test(result.url)) throw new Error(global.i18n.t('download_failed'))
  const controller = new AbortController()
  const cancel = () => { controller.abort() }
  signal?.addEventListener('abort', cancel)
  const timer = setTimeout(cancel, 5000)
  let size: number | null = null
  let contentType = ''
  try {
    const response = await fetch(result.url, {
      method: 'HEAD', headers: buildMusicDownloadHeaders(musicInfo), signal: controller.signal,
    })
    if (response.ok) {
      size = getDownloadContentLength(response.headers)
      contentType = response.headers.get('content-type') ?? ''
    }
  } catch {
    // Some providers reject HEAD; an unknown size must not block the download.
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', cancel)
  }
  if (signal?.aborted) throw new Error('cancelled')
  if (/^(?:text\/|application\/(?:json|xml))/i.test(contentType)) throw new Error(global.i18n.t('download_failed'))
  return {
    quality,
    url: result.url,
    size,
    ext: musicInfo.source == 'soda' ? 'm4a' : getDownloadExtension(result.url, quality, contentType),
    resolvedAt: Date.now(),
    musicId: musicInfo.id,
    source: musicInfo.source,
    sodaPlayAuth: result.sodaPlayAuth ?? undefined,
    sodaEncrypted: result.sodaEncrypted,
  }
}
