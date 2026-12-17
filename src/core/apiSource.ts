// import { setUserApi as setUserApiAction } from '@renderer/utils/ipc'
import musicSdk from '@/utils/musicSdk'
// import apiSourceInfo from '@renderer/utils/musicSdk/api-source-info'
import { updateSetting } from './common'
import settingState from '@/store/setting/state'
import { destroyUserApi, setUserApi } from './userApi'
import apiSourceInfo from '@/utils/musicSdk/api-source-info'
import { mergeExperimentalQualityList } from '@/utils/musicSdk/experimentalQuality'


export const setApiSource = (apiId: string) => {
  if (global.lh.apiInitPromise[1]) {
    global.lh.apiInitPromise[0] = new Promise(resolve => {
      global.lh.apiInitPromise[1] = false
      global.lh.apiInitPromise[2] = (result: boolean) => {
        global.lh.apiInitPromise[1] = true
        resolve(result)
      }
    })
  }
  if (/^user_api/.test(apiId)) {
    setUserApi(apiId).catch(err => {
      if (!global.lh.apiInitPromise[1]) global.lh.apiInitPromise[2](false)
      console.log(err)
      let api = apiSourceInfo.find(api => !api.disabled)
      if (!api) return
      if (api.id != settingState.setting['common.apiSource']) setApiSource(api.id)
    })
  } else {
    global.lh.qualityList = mergeExperimentalQualityList(musicSdk.supportQuality[apiId] ?? {})
    destroyUserApi()
    if (!global.lh.apiInitPromise[1]) global.lh.apiInitPromise[2](true)
    // apiSource.value = apiId
    // void setUserApiAction(apiId)
  }

  if (apiId != settingState.setting['common.apiSource']) {
    updateSetting({ 'common.apiSource': apiId })
    requestAnimationFrame(() => {
      global.state_event.apiSourceUpdated(apiId)
    })
  }
}

