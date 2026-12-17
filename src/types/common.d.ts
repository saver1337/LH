// import './app_setting'

declare namespace LH {
  type OnlineSource = 'kw' | 'kg' | 'tx' | 'wy' | 'mg' | 'qianqian' | 'fivesing' | 'bilibili' | 'jamendo' | 'soda' | 'ximalaya'
  type Source = OnlineSource | 'local'
  type Quality = '128k' | '320k' | 'flac' | 'flac24bit' | '192k' | 'ape' | 'wav'
  type QualityList = Partial<Record<LH.Source, LH.Quality[]>>

  type ShareType = 'system' | 'clipboard'

  type UpdateStatus = 'downloaded' | 'downloading' | 'error' | 'checking' | 'idle'
  interface VersionInfo {
    version: string
    desc: string
  }
}
