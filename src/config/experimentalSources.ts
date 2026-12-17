export type ExperimentalSourceId = 'qianqian' | 'fivesing' | 'bilibili' | 'jamendo' | 'soda' | 'ximalaya'

export interface ExperimentalSourceMeta {
  id: ExperimentalSourceId
  settingKey: keyof LH.AppSetting
  batch: 1 | 2 | 3
  loginType?: 'bilibili'
}

export const experimentalSources: ExperimentalSourceMeta[] = [
  { id: 'qianqian', settingKey: 'search.experimentalSource.qianqian', batch: 1 },
  { id: 'fivesing', settingKey: 'search.experimentalSource.fivesing', batch: 1 },
  { id: 'bilibili', settingKey: 'search.experimentalSource.bilibili', batch: 2, loginType: 'bilibili' },
  { id: 'jamendo', settingKey: 'search.experimentalSource.jamendo', batch: 2 },
  { id: 'soda', settingKey: 'search.experimentalSource.soda', batch: 3 },
  { id: 'ximalaya', settingKey: 'search.experimentalSource.ximalaya', batch: 3 },
]

export const isExperimentalSource = (id: unknown): id is ExperimentalSourceId => {
  return typeof id == 'string' && experimentalSources.some(source => source.id == id)
}

export const getExperimentalSourceMeta = (id: string): ExperimentalSourceMeta | null => {
  return experimentalSources.find(source => source.id == id) ?? null
}

export const getEnabledExperimentalSourceIds = (setting: LH.AppSetting): ExperimentalSourceId[] => {
  return experimentalSources
    .filter(source => Boolean(setting[source.settingKey]))
    .map(source => source.id)
}

export const getExplSourceSettingKey = (id: LH.OnlineSource): keyof LH.AppSetting | null => {
  return experimentalSources.find(source => source.id == id)?.settingKey ?? null
}
