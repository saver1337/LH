import { useRef, useEffect } from 'react'
import { type LayoutChangeEvent, View } from 'react-native'

// import music from '@/utils/musicSdk'
// import InsetShadow from 'react-native-inset-shadow'
// import TipList from './components/TipList'
// import MusicList from './components/MusicList'
import HeaderBar, { type HeaderBarProps, type HeaderBarType } from './HeaderBar'
import searchState, { type SearchType } from '@/store/search/state'
import searchMusicState, { syncExperimentalSources } from '@/store/search/music/state'
import searchSonglistState from '@/store/search/songlist/state'
import { getSearchSetting, saveSearchSetting } from '@/utils/data'
import { getEnabledExperimentalSourceIds, isExperimentalSource } from '@/config/experimentalSources'
import settingState from '@/store/setting/state'
import { useSettingValue } from '@/store/setting/hook'
import { createStyle, tipDialog } from '@/utils/tools'
import TipList, { type TipListType } from './TipList'
import List, { type ListType } from './List'
import { addHistoryWord } from '@/core/search/search'


interface SearchInfo {
  temp_source: LH.OnlineSource
  source: LH.OnlineSource | 'all'
  searchType: 'music' | 'songlist'
}

export default () => {
  const headerBarRef = useRef<HeaderBarType>(null)
  const searchTipListRef = useRef<TipListType>(null)
  const listRef = useRef<ListType>(null)
  const layoutHeightRef = useRef<number>(0)
  const searchInfo = useRef<SearchInfo>({ temp_source: 'kw', source: 'kw', searchType: 'music' })
  const timeoutRef = useRef<NodeJS.Timeout | null>(null)
  const enabledQianqian = useSettingValue('search.experimentalSource.qianqian')
  const enabledFivesing = useSettingValue('search.experimentalSource.fivesing')
  const enabledBilibili = useSettingValue('search.experimentalSource.bilibili')
  const enabledJamendo = useSettingValue('search.experimentalSource.jamendo')
  const enabledSoda = useSettingValue('search.experimentalSource.soda')
  const enabledXimalaya = useSettingValue('search.experimentalSource.ximalaya')
  const experimentalSourceKey = [
    enabledQianqian,
    enabledFivesing,
    enabledBilibili,
    enabledJamendo,
    enabledSoda,
    enabledXimalaya,
  ].map(enabled => enabled ? '1' : '0').join('')

  useEffect(() => {
    syncExperimentalSources(getEnabledExperimentalSourceIds(settingState.setting))
    void getSearchSetting().then(info => {
      // info.type = 'music'
      searchInfo.current.temp_source = info.temp_source
      searchInfo.current.searchType = info.type
      let source = info.source
      const isMusic = info.type == 'music'
      const availableSources: Array<LH.OnlineSource | 'all'> = isMusic ? searchMusicState.sources : searchSonglistState.sources
      if (!availableSources.includes(source)) {
        source = isMusic
          ? 'kw'
          : (searchSonglistState.sources.find(item => item != 'all') ?? 'kw')
        void saveSearchSetting({ source })
      }
      searchInfo.current.source = source
      if (isMusic) {
        if (!searchMusicState.sources.includes(searchInfo.current.temp_source)) {
          searchInfo.current.temp_source = 'kw'
        }
        headerBarRef.current?.setSourceList(searchMusicState.sources, source)
      } else {
        headerBarRef.current?.setSourceList(searchSonglistState.sources, source)
      }
      headerBarRef.current?.setText(searchState.searchText)
      listRef.current?.loadList(searchState.searchText, searchInfo.current.source, searchInfo.current.searchType)
    })

    const handleTypeChange = (type: SearchType) => {
      searchInfo.current.searchType = type
      void saveSearchSetting({ type })
      listRef.current?.loadList(searchState.searchText, searchInfo.current.source, type)
    }
    global.app_event.on('searchTypeChanged', handleTypeChange)

    return () => {
      global.app_event.off('searchTypeChanged', handleTypeChange)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [experimentalSourceKey])


  const handleLayout = (e: LayoutChangeEvent) => {
    layoutHeightRef.current = e.nativeEvent.layout.height
  }

  const handleSourceChange: HeaderBarProps['onSourceChange'] = (source) => {
    searchInfo.current.source = source
    void saveSearchSetting({ source })
    // 实验源与快速换源同时开启时容易播放失败，选中时立刻提示
    if (isExperimentalSource(source) && settingState.setting['player.fastToggleSource']) {
      void tipDialog({
        message: global.i18n.t('experimental_source_fast_toggle_tip'),
        btnText: global.i18n.t('ok'),
      })
    }
    listRef.current?.loadList(searchState.searchText, source, searchInfo.current.searchType)
  }
  const handleTipSearch: HeaderBarProps['onTipSearch'] = (text) => {
    setTimeout(() => {
      searchTipListRef.current?.search(text, layoutHeightRef.current)
    }, 500)
  }
  const handleHideTipList = () => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current)
      timeoutRef.current = null
    }
    searchTipListRef.current?.hide()
  }
  const handleSearch: HeaderBarProps['onSearch'] = (text) => {
    handleHideTipList()
    searchTipListRef.current?.search(text, layoutHeightRef.current)
    headerBarRef.current?.setText(text)
    headerBarRef.current?.blur()
    void addHistoryWord(text)
    listRef.current?.loadList(text, searchInfo.current.source, searchInfo.current.searchType)
  }
  const handleShowTipList: HeaderBarProps['onShowTipList'] = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    timeoutRef.current = setTimeout(() => {
      searchTipListRef.current?.show(layoutHeightRef.current)
    }, 500)
  }

  return (
    <View style={styles.container}>
      <HeaderBar
        ref={headerBarRef}
        onSourceChange={handleSourceChange}
        onTipSearch={handleTipSearch}
        onSearch={handleSearch}
        onHideTipList={handleHideTipList}
        onShowTipList={handleShowTipList}
      />
      <View style={styles.content} onLayout={handleLayout}>
        <TipList ref={searchTipListRef} onSearch={handleSearch} />
        <List ref={listRef} onSearch={handleSearch} />
      </View>
    </View>
  )
}

const styles = createStyle({
  container: {
    width: '100%',
    flex: 1,
  },
  content: {
    flex: 1,
  },
})
