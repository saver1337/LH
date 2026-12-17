import musicSearch from './musicSearch'
import { getBilibiliMusicUrl } from './musicUrl'

const bilibili = {
  musicSearch,
  getMusicUrl(songInfo, type) {
    return {
      canceleFn() {},
      promise: getBilibiliMusicUrl(songInfo, type),
    }
  },
  getLyric() {
    return {
      promise: Promise.reject(new Error('B站歌词暂不支持')),
    }
  },
  getPic(songInfo) {
    return songInfo?.img
      ? Promise.resolve(songInfo.img)
      : Promise.reject(new Error('B站封面为空'))
  },
  getMusicDetailPageUrl(songInfo) {
    return `https://www.bilibili.com/video/${encodeURIComponent(String(songInfo?.songmid ?? ''))}`
  },
}

export default bilibili
