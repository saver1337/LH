export const BILIBILI_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36 Edg/121.0.0.0'
export const BILIBILI_REFERER = 'https://www.bilibili.com/'
export const BILIBILI_API = 'https://api.bilibili.com'
export const BILIBILI_PASSPORT_API = 'https://passport.bilibili.com'

export const BILIBILI_QUALITY_ID_MAP = {
  30251: 'flac24bit',
  30250: 'flac',
  30280: '320k',
  30232: '128k',
  30216: '128k',
}

export const BILIBILI_QUALITY_ORDER = ['flac24bit', 'flac', '320k', '128k']

export const REQUIRED_COOKIE_KEYS = ['SESSDATA', 'bili_jct', 'DedeUserID']
export const TRACKED_COOKIE_KEYS = ['SESSDATA', 'bili_jct', 'DedeUserID', 'DedeUserID__ckMd5', 'sid', 'buvid3']
