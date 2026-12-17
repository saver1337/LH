import music from '@/utils/musicSdk'
import { experimentalSources, isExperimentalSource } from '@/config/experimentalSources'

export declare interface ListInfo {
  list: LH.Music.MusicInfoOnline[]
  total: number
  page: number
  maxPage: number
  limit: number
  key: string | null
}

interface ListInfos extends Partial<Record<LH.OnlineSource, ListInfo>> {
  'all': ListInfo
}

export type Source = LH.OnlineSource | 'all'

export interface InitState {
  searchText: string
  source: Source
  sources: Source[]
  aggregateSources: LH.OnlineSource[]
  listInfos: ListInfos
  maxPages: Partial<Record<LH.OnlineSource, number>>
}

const createListInfo = (): ListInfo => ({
  page: 1,
  maxPage: 0,
  limit: 30,
  total: 0,
  list: [],
  key: '',
})

const state: InitState = {
  searchText: '',
  source: 'kw',
  sources: [],
  aggregateSources: [],
  listInfos: {
    all: {
      page: 1,
      maxPage: 0,
      limit: 30,
      total: 0,
      list: [],
      key: null,
    },
  },
  maxPages: {},
}

const stableSourceIds: LH.OnlineSource[] = []
for (const source of music.sources) {
  const id = source.id as LH.OnlineSource
  if (!music[id]?.musicSearch) continue
  stableSourceIds.push(id)
  state.listInfos[id] = createListInfo()
  state.maxPages[id] = 0
}
state.aggregateSources = [...stableSourceIds]
state.sources = [...stableSourceIds, 'all']
if (!state.sources.includes(state.source)) state.source = stableSourceIds[0] ?? 'kw'

/**
 * 根据设置同步实验性搜索源在搜索页的可用状态
 */
export const syncExperimentalSources = (enabledIds: string[]) => {
  const enabled = new Set(enabledIds.filter(id => isExperimentalSource(id) && music[id]?.musicSearch))
  const experimentalIds = experimentalSources
    .filter(source => enabled.has(source.id))
    .map(source => source.id)
  for (const source of experimentalSources) {
    if (enabled.has(source.id)) {
      if (!state.listInfos[source.id]) {
        state.listInfos[source.id] = createListInfo()
        state.maxPages[source.id] = 0
      }
    } else {
      const listInfo = state.listInfos[source.id]
      if (listInfo) {
        delete state.listInfos[source.id]
        delete state.maxPages[source.id]
      }
    }
  }
  state.sources = [...stableSourceIds, ...experimentalIds, 'all']
  if (state.source != 'all' && !state.sources.includes(state.source)) {
    state.source = stableSourceIds[0] ?? 'kw'
  }
  return state.sources
}

export default state
