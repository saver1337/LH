import musicSdk, { findMusic } from '@/utils/musicSdk'
import {
  // getOtherSource as getOtherSourceFromStore,
  // saveOtherSource as saveOtherSourceFromStore,
  getMusicUrl as getStoreMusicUrl,
  getPlayerLyric as getStoreLyric,
} from '@/utils/data'
import { langS2T, toNewMusicInfo, toOldMusicInfo } from '@/utils'
import { assertApiSupport } from '@/utils/tools'
import settingState from '@/store/setting/state'
import { requestMsg } from '@/utils/message'
import BackgroundTimer from 'react-native-background-timer'
import { apis } from '@/utils/musicSdk/api-source'
import { findRaceError, staircaseRace, withTimeout, type RaceTask } from './dispatcher'


const getOtherSourcePromises = new Map()
export const existTimeExp = /\[\d{1,2}:.*\d{1,4}\]/
const otherSourceCache = new Map<LH.Music.MusicInfo | LH.Download.ListItem, LH.Music.MusicInfoOnline[]>()

export const getOtherSource = async(musicInfo: LH.Music.MusicInfo | LH.Download.ListItem, isRefresh = false): Promise<LH.Music.MusicInfoOnline[]> => {
  // if (!isRefresh) {
  //   const cachedInfo = await getOtherSourceFromStore(musicInfo.id)
  //   if (cachedInfo.length) return cachedInfo
  // }
  if (otherSourceCache.has(musicInfo)) return otherSourceCache.get(musicInfo)!
  let key: string
  let searchMusicInfo: {
    name: string
    singer: string
    source: string
    albumName: string
    interval: string
  }
  if ('progress' in musicInfo) {
    key = `local_${musicInfo.id}`
    searchMusicInfo = {
      name: musicInfo.metadata.musicInfo.name,
      singer: musicInfo.metadata.musicInfo.singer,
      source: musicInfo.metadata.musicInfo.source,
      albumName: musicInfo.metadata.musicInfo.meta.albumName,
      interval: musicInfo.metadata.musicInfo.interval ?? '',
    }
  } else {
    key = `${musicInfo.source}_${musicInfo.id}`
    searchMusicInfo = {
      name: musicInfo.name,
      singer: musicInfo.singer,
      source: musicInfo.source,
      albumName: musicInfo.meta.albumName,
      interval: musicInfo.interval ?? '',
    }
  }
  if (getOtherSourcePromises.has(key)) return getOtherSourcePromises.get(key)

  const promise = new Promise<LH.Music.MusicInfoOnline[]>((resolve, reject) => {
    let timeout: null | number = BackgroundTimer.setTimeout(() => {
      timeout = null
      reject(new Error('find music timeout'))
    }, 12_000)
    findMusic(searchMusicInfo).then((otherSource) => {
      if (otherSourceCache.size > 10) otherSourceCache.clear()
      const source = otherSource.map(toNewMusicInfo) as LH.Music.MusicInfoOnline[]
      otherSourceCache.set(musicInfo, source)
      resolve(source)
    }).catch(reject).finally(() => {
      if (timeout) BackgroundTimer.clearTimeout(timeout)
    })
  }).then((otherSource) => {
    // if (otherSource.length) void saveOtherSourceFromStore(musicInfo.id, otherSource)
    return otherSource
  }).finally(() => {
    if (getOtherSourcePromises.has(key)) getOtherSourcePromises.delete(key)
  })
  getOtherSourcePromises.set(key, promise)
  return promise
}


export const buildLyricInfo = async(lyricInfo: MakeOptional<LH.Player.LyricInfo, 'rawlrcInfo'>): Promise<LH.Player.LyricInfo> => {
  if (!settingState.setting['player.isS2t']) {
    // @ts-expect-error
    if (lyricInfo.rawlrcInfo) return lyricInfo
    return { ...lyricInfo, rawlrcInfo: { ...lyricInfo } }
  }

  if (settingState.setting['player.isS2t']) {
    const tasks = [
      lyricInfo.lyric ? langS2T(lyricInfo.lyric) : Promise.resolve(''),
      lyricInfo.tlyric ? langS2T(lyricInfo.tlyric) : Promise.resolve(''),
      lyricInfo.rlyric ? langS2T(lyricInfo.rlyric) : Promise.resolve(''),
      lyricInfo.lxlyric ? langS2T(lyricInfo.lxlyric) : Promise.resolve(''),
    ]
    if (lyricInfo.rawlrcInfo) {
      tasks.push(lyricInfo.lyric ? langS2T(lyricInfo.lyric) : Promise.resolve(''))
      tasks.push(lyricInfo.tlyric ? langS2T(lyricInfo.tlyric) : Promise.resolve(''))
      tasks.push(lyricInfo.rlyric ? langS2T(lyricInfo.rlyric) : Promise.resolve(''))
      tasks.push(lyricInfo.lxlyric ? langS2T(lyricInfo.lxlyric) : Promise.resolve(''))
    }
    return Promise.all(tasks).then(([lyric, tlyric, rlyric, lxlyric, lyric_raw, tlyric_raw, rlyric_raw, lxlyric_raw]) => {
      const rawlrcInfo = lyric_raw ? {
        lyric: lyric_raw,
        tlyric: tlyric_raw,
        rlyric: rlyric_raw,
        lxlyric: lxlyric_raw,
      } : {
        lyric,
        tlyric,
        rlyric,
        lxlyric,
      }
      return {
        lyric,
        tlyric,
        rlyric,
        lxlyric,
        rawlrcInfo,
      }
    })
  }

  // @ts-expect-error
  return lyricInfo.rawlrcInfo ? lyricInfo : { ...lyricInfo, rawlrcInfo: { ...lyricInfo } }
}

export const getCachedLyricInfo = async(musicInfo: LH.Music.MusicInfo): Promise<LH.Player.LyricInfo | null> => {
  let lrcInfo = await getStoreLyric(musicInfo)
  // lrcInfo = {}
  if (existTimeExp.test(lrcInfo.lyric) && lrcInfo.tlyric != null) {
    // if (musicInfo.lrc.startsWith('\ufeff[id:$00000000]')) {
    //   let str = musicInfo.lrc.replace('\ufeff[id:$00000000]\n', '')
    //   commit('setLrc', { musicInfo, lyric: str, tlyric: musicInfo.tlrc, lxlyric: musicInfo.tlrc })
    // } else if (musicInfo.lrc.startsWith('[id:$00000000]')) {
    //   let str = musicInfo.lrc.replace('[id:$00000000]\n', '')
    //   commit('setLrc', { musicInfo, lyric: str, tlyric: musicInfo.tlrc, lxlyric: musicInfo.tlrc })
    // }

    // if (lrcInfo.lxlyric == null) {
    //   switch (musicInfo.source) {
    //     case 'kg':
    //     case 'kw':
    //     case 'mg':
    //       break
    //     default:
    //       return lrcInfo
    //   }
    // } else
    if (lrcInfo.rlyric == null) {
      if (!['wy', 'kg'].includes(musicInfo.source)) return lrcInfo
    } else return lrcInfo
  }
  return null
}

export const getOnlineOtherSourceMusicUrlByLocal = async(musicInfo: LH.Music.MusicInfoLocal, isRefresh: boolean): Promise<{
  url: string
  quality: LH.Quality
  isFromCache: boolean
}> => {
  if (!await global.lh.apiInitPromise[0]) throw new Error('source init failed')

  const quality = '128k'

  const cachedUrl = await getStoreMusicUrl(musicInfo, quality)
  if (cachedUrl && !isRefresh) return { url: cachedUrl, quality, isFromCache: true }

  let reqPromise
  try {
    reqPromise = apis('local').getMusicUrl(toOldMusicInfo(musicInfo), null).promise
  } catch (err: any) {
    reqPromise = Promise.reject(err)
  }

  return reqPromise.then(({ url }: { url: string }) => {
    return { url, quality, isFromCache: false }
  })
}

export const getOnlineOtherSourceLyricByLocal = async(musicInfo: LH.Music.MusicInfoLocal, isRefresh: boolean): Promise<{
  lyricInfo: LH.Music.LyricInfo
  isFromCache: boolean
}> => {
  if (!await global.lh.apiInitPromise[0]) throw new Error('source init failed')

  const lyricInfo = await getCachedLyricInfo(musicInfo)
  if (lyricInfo && !isRefresh) return { lyricInfo, isFromCache: true }

  let reqPromise
  try {
    reqPromise = apis('local').getLyric(toOldMusicInfo(musicInfo)).promise
  } catch (err: any) {
    reqPromise = Promise.reject(err)
  }

  return reqPromise.then((lyricInfo: LH.Music.LyricInfo) => {
    return { lyricInfo, isFromCache: false }
  })
}

export const getOnlineOtherSourcePicByLocal = async(musicInfo: LH.Music.MusicInfoLocal): Promise<{
  url: string
}> => {
  if (!await global.lh.apiInitPromise[0]) throw new Error('source init failed')

  let reqPromise
  try {
    reqPromise = apis('local').getPic(toOldMusicInfo(musicInfo)).promise
  } catch (err: any) {
    reqPromise = Promise.reject(err)
  }

  return reqPromise.then((url: string) => {
    return { url }
  })
}

export const TRY_QUALITYS_LIST = ['flac24bit', 'flac', '320k'] as const
type TryQualityType = typeof TRY_QUALITYS_LIST[number]
export const getPlayQuality = (highQuality: LH.Quality, musicInfo: LH.Music.MusicInfoOnline): LH.Quality => {
  let type: LH.Quality = '128k'
  if (TRY_QUALITYS_LIST.includes(highQuality as TryQualityType)) {
    let list = global.lh.qualityList[musicInfo.source]

    let t = TRY_QUALITYS_LIST
      .slice(TRY_QUALITYS_LIST.indexOf(highQuality as TryQualityType))
      .find(q => musicInfo.meta._qualitys[q] && list?.includes(q))

    if (t) type = t
  }
  return type
}

export const getOnlineOtherSourceMusicUrl = async({ musicInfos, quality, onToggleSource, isRefresh, retryedSource = [] }: {
  musicInfos: LH.Music.MusicInfoOnline[]
  quality?: LH.Quality
  onToggleSource: (musicInfo?: LH.Music.MusicInfoOnline) => void
  isRefresh: boolean
  retryedSource?: LH.OnlineSource[]
}): Promise<{
  url: string
  musicInfo: LH.Music.MusicInfoOnline
  quality: LH.Quality
  isFromCache: boolean
}> => {
  if (!await global.lh.apiInitPromise[0]) throw new Error('source init failed')

  let musicInfo: LH.Music.MusicInfoOnline | null = null
  let itemQuality: LH.Quality | null = null
  // eslint-disable-next-line no-cond-assign
  while (musicInfo = (musicInfos.shift()!)) {
    if (retryedSource.includes(musicInfo.source)) continue
    retryedSource.push(musicInfo.source)
    if (!assertApiSupport(musicInfo.source)) continue
    itemQuality = quality ?? getPlayQuality(settingState.setting['player.playQuality'], musicInfo)
    if (!musicInfo.meta._qualitys[itemQuality]) continue

    console.log('try toggle to: ', musicInfo.source, musicInfo.name, musicInfo.singer, musicInfo.interval)
    onToggleSource(musicInfo)
    break
  }
  if (!musicInfo || !itemQuality) throw new Error(global.i18n.t('toggle_source_failed'))

  const cachedUrl = await getStoreMusicUrl(musicInfo, itemQuality)
  if (cachedUrl && !isRefresh) return { url: cachedUrl, musicInfo, quality: itemQuality, isFromCache: true }

  let reqPromise
  try {
    reqPromise = musicSdk[musicInfo.source].getMusicUrl(toOldMusicInfo(musicInfo), itemQuality).promise
  } catch (err: any) {
    reqPromise = Promise.reject(err)
  }
  // retryedSource.includes(musicInfo.source)
  // eslint-disable-next-line @typescript-eslint/promise-function-async
  return reqPromise.then(({ url, type }: { url: string, type: LH.Quality }) => {
    return { musicInfo, url, quality: type, isFromCache: false }
    // eslint-disable-next-line @typescript-eslint/promise-function-async
  }).catch((err: any) => {
    if (err.message == requestMsg.tooManyRequests) throw err
    console.log(err)
    return getOnlineOtherSourceMusicUrl({ musicInfos, quality, onToggleSource, isRefresh, retryedSource })
  })
}

/**
 * 替代源取链（阶梯并发版）：候选按匹配度顺序发射，首个有效链接胜出。
 * 候选筛选与音质语义和串行版一致，只是把 N 次往返压成 1~2 次。
 */
export const getOnlineOtherSourceMusicUrlFast = async({ musicInfos, quality, onToggleSource, isRefresh, retryedSource = [] }: {
  musicInfos: LH.Music.MusicInfoOnline[]
  quality?: LH.Quality
  onToggleSource: (musicInfo?: LH.Music.MusicInfoOnline) => void
  isRefresh: boolean
  retryedSource?: LH.OnlineSource[]
}): Promise<{
  url: string
  musicInfo: LH.Music.MusicInfoOnline
  quality: LH.Quality
  isFromCache: boolean
}> => {
  const candidates: Array<{ musicInfo: LH.Music.MusicInfoOnline, quality: LH.Quality }> = []
  // 每个源只取匹配度最高的那一首，和串行版的 retryedSource 语义一致
  const tried = new Set<LH.OnlineSource>(retryedSource)
  for (const musicInfo of musicInfos) {
    if (tried.has(musicInfo.source)) continue
    tried.add(musicInfo.source)
    if (!assertApiSupport(musicInfo.source)) continue
    const itemQuality = quality ?? getPlayQuality(settingState.setting['player.playQuality'], musicInfo)
    if (!musicInfo.meta._qualitys[itemQuality]) continue
    candidates.push({ musicInfo, quality: itemQuality })
  }
  if (!candidates.length) throw new Error(global.i18n.t('toggle_source_failed'))

  const tasks: Array<RaceTask<{
    url: string
    musicInfo: LH.Music.MusicInfoOnline
    quality: LH.Quality
    isFromCache: boolean
  }>> = candidates.map(item => ({
    key: `${item.musicInfo.source}_${item.musicInfo.id}_${item.quality}`,
    run: async() => {
      const cachedUrl = await getStoreMusicUrl(item.musicInfo, item.quality)
      if (cachedUrl && !isRefresh) {
        return { url: cachedUrl, musicInfo: item.musicInfo, quality: item.quality, isFromCache: true }
      }

      let reqPromise
      try {
        reqPromise = musicSdk[item.musicInfo.source].getMusicUrl(toOldMusicInfo(item.musicInfo), item.quality).promise
      } catch (err: any) {
        reqPromise = Promise.reject(err)
      }
      return await reqPromise.then(({ url, type }: { url: string, type: LH.Quality }) => {
        // 空链接交给播放器会直接报错，按该候选失败处理
        if (typeof url != 'string' || !/^https?:/.test(url)) return null
        return { url, musicInfo: item.musicInfo, quality: type, isFromCache: false }
      })
    },
  }))

  const winner = await staircaseRace(tasks).catch((err: unknown): never => {
    // 撞上限流时优先上报，交给播放器延迟重试，不再继续打其他源
    const busy = findRaceError(err, requestMsg.tooManyRequests)
    if (busy) throw busy
    throw new Error(global.i18n.t('toggle_source_failed'))
  })

  onToggleSource(winner.value.musicInfo)
  return winner.value
}

/** 原源取链超时，超时/任意错误都触发换源 */
const ORIGINAL_URL_TIMEOUT = 8_000

/** 原源取链期间预取替代源搜索的延迟，正常播放（600ms 内出链）不会触发额外搜索 */
const SEARCH_PREFETCH_DELAY = 600

/**
 * 获取在线音乐URL
 */
export const handleGetOnlineMusicUrl = async({ musicInfo, quality, onToggleSource, isRefresh, allowToggleSource }: {
  musicInfo: LH.Music.MusicInfoOnline
  quality?: LH.Quality
  isRefresh: boolean
  allowToggleSource: boolean
  onToggleSource: (musicInfo?: LH.Music.MusicInfoOnline) => void
}): Promise<{
  url: string
  musicInfo: LH.Music.MusicInfoOnline
  quality: LH.Quality
  isFromCache: boolean
}> => {
  if (!await global.lh.apiInitPromise[0]) throw new Error('source init failed')
  // console.log(musicInfo.source)
  const targetQuality = quality ?? getPlayQuality(settingState.setting['player.playQuality'], musicInfo)

  let reqPromise: Promise<{ url: string, type: LH.Quality }>
  try {
    reqPromise = musicSdk[musicInfo.source].getMusicUrl(toOldMusicInfo(musicInfo), targetQuality).promise
  } catch (err: any) {
    reqPromise = Promise.reject(err)
  }
  // 下载取链（allowToggleSource=false）与关闭开关时保持原串行逻辑，行为完全不变
  if (!allowToggleSource || !settingState.setting['player.fastToggleSource']) {
    return reqPromise.then(({ url, type }: { url: string, type: LH.Quality }) => {
      return { musicInfo, url, quality: type, isFromCache: false }
    }).catch(async(err: any) => {
      console.log(err)
      if (!allowToggleSource || err.message == requestMsg.tooManyRequests) throw err
      onToggleSource()
      // eslint-disable-next-line @typescript-eslint/promise-function-async
      return getOtherSource(musicInfo).then(otherSource => {
        // console.log('find otherSource', otherSource.length)
        if (otherSource.length) {
          return getOnlineOtherSourceMusicUrl({
            musicInfos: [...otherSource],
            onToggleSource,
            quality,
            isRefresh,
            retryedSource: [musicInfo.source],
          })
        }
        throw err
      })
    })
  }

  // 快速换源：原源取链期间并行预取搜索结果，原源失败后直接进入阶梯竞速，省掉搜索等待
  let prefetchPromise: Promise<LH.Music.MusicInfoOnline[]> | null = null
  let prefetchTimer: number | null = null
  const startPrefetch = async() => {
    if (prefetchTimer != null) {
      BackgroundTimer.clearTimeout(prefetchTimer)
      prefetchTimer = null
    }
    // 搜索失败按"没有替代源"处理，把原始错误抛给上层更有意义
    if (!prefetchPromise) prefetchPromise = getOtherSource(musicInfo).catch((): LH.Music.MusicInfoOnline[] => [])
    return await prefetchPromise
  }
  prefetchTimer = BackgroundTimer.setTimeout(() => {
    prefetchTimer = null
    void startPrefetch()
  }, SEARCH_PREFETCH_DELAY)
  const clearPrefetch = () => {
    if (prefetchTimer == null) return
    BackgroundTimer.clearTimeout(prefetchTimer)
    prefetchTimer = null
  }

  return withTimeout(reqPromise, ORIGINAL_URL_TIMEOUT, `origin_${musicInfo.source}`)
    .then(({ url, type }: { url: string, type: LH.Quality }) => {
      clearPrefetch()
      // 空链接/非法链接同样按失败处理，触发换源
      if (typeof url != 'string' || !/^https?:/.test(url)) throw new Error(requestMsg.fail)
      return { musicInfo, url, quality: type, isFromCache: false }
    }).catch(async(err: unknown) => {
      // 任何错误（含超时、限流、空链接）都触发换源
      console.log(err)
      onToggleSource()
      const otherSource = await startPrefetch()
      if (!otherSource.length) throw err instanceof Error ? err : new Error(String(err))
      return getOnlineOtherSourceMusicUrlFast({
        musicInfos: [...otherSource],
        onToggleSource,
        quality,
        isRefresh,
        retryedSource: [musicInfo.source],
      })
    })
}


export const getOnlineOtherSourcePicUrl = async({ musicInfos, onToggleSource, isRefresh, retryedSource = [] }: {
  musicInfos: LH.Music.MusicInfoOnline[]
  onToggleSource: (musicInfo?: LH.Music.MusicInfoOnline) => void
  isRefresh: boolean
  retryedSource?: LH.OnlineSource[]
}): Promise<{
  url: string
  musicInfo: LH.Music.MusicInfoOnline
  isFromCache: boolean
}> => {
  let musicInfo: LH.Music.MusicInfoOnline | null = null
  // eslint-disable-next-line no-cond-assign
  while (musicInfo = (musicInfos.shift()!)) {
    if (retryedSource.includes(musicInfo.source)) continue
    retryedSource.push(musicInfo.source)
    // if (!assertApiSupport(musicInfo.source)) continue
    console.log('try toggle to: ', musicInfo.source, musicInfo.name, musicInfo.singer, musicInfo.interval)
    onToggleSource(musicInfo)
    break
  }
  if (!musicInfo) throw new Error(global.i18n.t('toggle_source_failed'))

  if (musicInfo.meta.picUrl && !isRefresh) return { musicInfo, url: musicInfo.meta.picUrl, isFromCache: true }

  let reqPromise
  try {
    reqPromise = musicSdk[musicInfo.source].getPic(toOldMusicInfo(musicInfo))
  } catch (err: any) {
    reqPromise = Promise.reject(err)
  }
  // retryedSource.includes(musicInfo.source)
  return reqPromise.then((url: string) => {
    return { musicInfo, url, isFromCache: false }
    // eslint-disable-next-line @typescript-eslint/promise-function-async
  }).catch((err: any) => {
    console.log(err)
    return getOnlineOtherSourcePicUrl({ musicInfos, onToggleSource, isRefresh, retryedSource })
  })
}

/**
 * 获取在线歌曲封面
 */
export const handleGetOnlinePicUrl = async({ musicInfo, isRefresh, onToggleSource, allowToggleSource }: {
  musicInfo: LH.Music.MusicInfoOnline
  onToggleSource: (musicInfo?: LH.Music.MusicInfoOnline) => void
  isRefresh: boolean
  allowToggleSource: boolean
}): Promise<{
  url: string
  musicInfo: LH.Music.MusicInfoOnline
  isFromCache: boolean
}> => {
  // console.log(musicInfo.source)
  let reqPromise
  try {
    reqPromise = musicSdk[musicInfo.source].getPic(toOldMusicInfo(musicInfo))
  } catch (err) {
    reqPromise = Promise.reject(err)
  }
  return reqPromise.then((url: string) => {
    return { musicInfo, url, isFromCache: false }
  }).catch(async(err: any) => {
    console.log(err)
    if (!allowToggleSource) throw err
    onToggleSource()
    // eslint-disable-next-line @typescript-eslint/promise-function-async
    return getOtherSource(musicInfo).then(otherSource => {
      // console.log('find otherSource', otherSource.length)
      if (otherSource.length) {
        return getOnlineOtherSourcePicUrl({
          musicInfos: [...otherSource],
          onToggleSource,
          isRefresh,
          retryedSource: [musicInfo.source],
        })
      }
      throw err
    })
  })
}


export const getOnlineOtherSourceLyricInfo = async({ musicInfos, onToggleSource, isRefresh, retryedSource = [] }: {
  musicInfos: LH.Music.MusicInfoOnline[]
  onToggleSource: (musicInfo?: LH.Music.MusicInfoOnline) => void
  isRefresh: boolean
  retryedSource?: LH.OnlineSource[]
}): Promise<{
  lyricInfo: LH.Music.LyricInfo | LH.Player.LyricInfo
  musicInfo: LH.Music.MusicInfoOnline
  isFromCache: boolean
}> => {
  let musicInfo: LH.Music.MusicInfoOnline | null = null
  // eslint-disable-next-line no-cond-assign
  while (musicInfo = (musicInfos.shift()!)) {
    if (retryedSource.includes(musicInfo.source)) continue
    retryedSource.push(musicInfo.source)
    // if (!assertApiSupport(musicInfo.source)) continue
    console.log('try toggle to: ', musicInfo.source, musicInfo.name, musicInfo.singer, musicInfo.interval)
    onToggleSource(musicInfo)
    break
  }
  if (!musicInfo) throw new Error(global.i18n.t('toggle_source_failed'))

  if (!isRefresh) {
    const lyricInfo = await getCachedLyricInfo(musicInfo)
    if (lyricInfo) return { musicInfo, lyricInfo, isFromCache: true }
  }

  let reqPromise
  try {
    // TODO: remove any type
    reqPromise = (musicSdk[musicInfo.source].getLyric(toOldMusicInfo(musicInfo))).promise
  } catch (err: any) {
    reqPromise = Promise.reject(err)
  }
  // retryedSource.includes(musicInfo.source)
  return reqPromise.then(async(lyricInfo: LH.Music.LyricInfo) => {
    return existTimeExp.test(lyricInfo.lyric) ? {
      lyricInfo,
      musicInfo,
      isFromCache: false,
    } : Promise.reject(new Error('failed'))
    // eslint-disable-next-line @typescript-eslint/promise-function-async
  }).catch((err: any) => {
    console.log(err)
    return getOnlineOtherSourceLyricInfo({ musicInfos, onToggleSource, isRefresh, retryedSource })
  })
}

/**
 * 获取在线歌词信息
 */
export const handleGetOnlineLyricInfo = async({ musicInfo, onToggleSource, isRefresh, allowToggleSource }: {
  musicInfo: LH.Music.MusicInfoOnline
  onToggleSource: (musicInfo?: LH.Music.MusicInfoOnline) => void
  isRefresh: boolean
  allowToggleSource: boolean
}): Promise<{
  musicInfo: LH.Music.MusicInfoOnline
  lyricInfo: LH.Music.LyricInfo | LH.Player.LyricInfo
  isFromCache: boolean
}> => {
  // console.log(musicInfo.source)
  let reqPromise
  try {
    // TODO: remove any type
    reqPromise = (musicSdk[musicInfo.source].getLyric(toOldMusicInfo(musicInfo))).promise
  } catch (err) {
    reqPromise = Promise.reject(err)
  }
  return reqPromise.then(async(lyricInfo: LH.Music.LyricInfo) => {
    return existTimeExp.test(lyricInfo.lyric) ? {
      musicInfo,
      lyricInfo,
      isFromCache: false,
    } : Promise.reject(new Error('failed'))
  }).catch(async(err: any) => {
    console.log(err)
    if (!allowToggleSource) throw err

    onToggleSource()
    // eslint-disable-next-line @typescript-eslint/promise-function-async
    return getOtherSource(musicInfo).then(otherSource => {
      // console.log('find otherSource', otherSource.length)
      if (otherSource.length) {
        return getOnlineOtherSourceLyricInfo({
          musicInfos: [...otherSource],
          onToggleSource,
          isRefresh,
          retryedSource: [musicInfo.source],
        })
      }
      throw err
    })
  })
}
