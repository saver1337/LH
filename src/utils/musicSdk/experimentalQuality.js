export const experimentalSupportQuality = {
  qianqian: ['flac', '320k', '128k'],
  fivesing: ['flac', '320k', '128k'],
  bilibili: ['flac24bit', 'flac', '320k', '128k'],
  jamendo: ['flac', '320k', '128k'],
  soda: ['320k', '128k'],
  ximalaya: ['128k'],
}

/**
 * 实验性音源的取链由内置实现直接完成，不依赖自定义源，所以需要把它们的音质能力并入全局音质表
 * @param {any} qualityList
 * @returns {any}
 */
export const mergeExperimentalQualityList = (qualityList = {}) => {
  const merged = { ...qualityList }
  for (const [source, list] of Object.entries(experimentalSupportQuality)) {
    if (!merged[source]?.length) merged[source] = [...list]
  }
  return merged
}
