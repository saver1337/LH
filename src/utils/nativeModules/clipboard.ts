import { NativeModules, NativeEventEmitter, type EmitterSubscription, type NativeModule } from 'react-native'

interface LhClipboardType {
  getTexts: () => Promise<string[]>
  startWatch: () => Promise<boolean>
  stopWatch: () => Promise<boolean>
}

const LhClipboard = NativeModules.LhClipboard as LhClipboardType | undefined

/**
 * 读取剪贴板全部文本条目
 * 第三方库只给第一条 item，这里走自建模块拿全；旧安装包没有该模块则返回空数组供调用方回退
 */
export const getClipboardTexts = async(): Promise<string[]> => {
  if (!LhClipboard) return []
  return LhClipboard.getTexts()
}

/**
 * 开始监听剪贴板变化
 * 只有持有 READ_CLIPBOARD 后台读取能力时，后台复制才能收到事件
 */
export const startClipboardWatch = async(): Promise<boolean> => {
  if (!LhClipboard) return false
  return LhClipboard.startWatch()
}

export const stopClipboardWatch = async() => {
  if (!LhClipboard) return
  await LhClipboard.stopWatch()
}

export const onClipboardChanged = (handler: (texts: string[]) => void): EmitterSubscription | null => {
  if (!LhClipboard) return null
  const emitter = new NativeEventEmitter(LhClipboard as unknown as NativeModule)
  return emitter.addListener('lhClipboardChanged', handler as (...args: any[]) => void)
}
