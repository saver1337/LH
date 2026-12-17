import BackgroundTimer from 'react-native-background-timer'

/**
 * 阶梯并发抢答：候选按调用方给的顺序（匹配度）逐个发射，谁先成功用谁。
 *
 * 不用 Promise.any / AbortController 的原因：
 * - 音源取链跑在 QuickJS 沙箱里，宿主拿不到可中断的句柄（canceleFn 是空实现），
 *   落败的任务只能逻辑放弃，物理请求会跑到自然结束或超时；
 * - 定时器统一走 BackgroundTimer，原生 setTimeout 在 RN 后台会被冻结。
 */

/** 阶梯发射间隔，越小越快但多发请求 */
export const STAGGER_GAP = 250
/** 单个候选取链超时，比宿主 http 的 13s 略长，留出沙箱往返余量 */
export const TASK_TIMEOUT = 15_000
/**
 * 失败候选冷却期：足够吞掉播放器的"立即重试 + 2~6s 延迟重试"，
 * 又不至于让用户隔十几秒手动重播时被误判成冷却中。
 */
export const FAIL_COOLDOWN = 8_000

/** 冷却表上限，超过后惰性清理过期项 */
const COOLDOWN_LIMIT = 200

export interface RaceTask<T> {
  /** 冷却键，同键失败后在冷却期内不再发起 */
  key: string
  /** 返回 null 视为该候选失败，继续等其他候选 */
  run: () => Promise<T | null>
}

export interface RaceOptions {
  gap?: number
  timeout?: number
}

export interface RaceResult<T> {
  value: T
  /** 在入参数组中的下标，即匹配度排名 */
  index: number
}

export interface RaceError extends Error {
  /** 各候选的失败原因，供上层识别 429 等特殊错误 */
  errors?: unknown[]
}

const cooldownMap = new Map<string, number>()

const isCoolingDown = (key: string) => {
  const expireAt = cooldownMap.get(key)
  if (expireAt == null) return false
  if (expireAt > Date.now()) return true
  cooldownMap.delete(key)
  return false
}

const markFailed = (key: string) => {
  if (cooldownMap.size >= COOLDOWN_LIMIT) {
    const now = Date.now()
    for (const [itemKey, expireAt] of cooldownMap) {
      if (expireAt <= now) cooldownMap.delete(itemKey)
    }
  }
  cooldownMap.set(key, Date.now() + FAIL_COOLDOWN)
}

/** 从竞速失败结果里挑出指定消息的错误，供上层识别限流等特殊错误 */
export const findRaceError = (error: unknown, message: string): Error | null => {
  if (!(error instanceof Error)) return null
  const errors = (error as RaceError).errors ?? []
  const hit = errors.find(item => item instanceof Error && item.message == message)
  return hit instanceof Error ? hit : null
}

export const withTimeout = async<T>(promise: Promise<T>, timeout: number, key: string): Promise<T> => {
  return await new Promise<T>((resolve, reject) => {
    let timer: number | null = BackgroundTimer.setTimeout(() => {
      timer = null
      reject(new Error(`[${key}] timeout`))
    }, timeout)
    // 超时后再落定时不再重复清理
    const settle = () => {
      if (timer == null) return
      BackgroundTimer.clearTimeout(timer)
      timer = null
    }
    promise.then(
      (value) => {
        settle()
        resolve(value)
      },
      (err: unknown) => {
        settle()
        reject(err instanceof Error ? err : new Error(String(err)))
      },
    )
  })
}

/**
 * 并发抢答，返回第一个有效结果。全部失败时抛带 errors 的错误。
 * 已经进入冷却的候选会被跳过，不产生任何请求。
 */
export const staircaseRace = async<T>(tasks: Array<RaceTask<T>>, options: RaceOptions = {}): Promise<RaceResult<T>> => {
  const gap = options.gap ?? STAGGER_GAP
  const timeout = options.timeout ?? TASK_TIMEOUT
  const runnable = tasks
    .map((task, index) => ({ task, index }))
    .filter(({ task }) => !isCoolingDown(task.key))

  return await new Promise<RaceResult<T>>((resolve, reject) => {
    if (!runnable.length) {
      reject(new Error('no runnable task'))
      return
    }

    const errors: unknown[] = []
    let cursor = 0
    let active = 0
    let settled = false
    // 只保留一个待发定时器，避免阶梯堆积
    let nextTimer: number | null = null

    const clearNext = () => {
      if (nextTimer == null) return
      BackgroundTimer.clearTimeout(nextTimer)
      nextTimer = null
    }

    const tryFinish = () => {
      if (settled || active > 0 || cursor < runnable.length) return
      settled = true
      clearNext()
      const error: RaceError = new Error('all candidates failed')
      error.errors = errors
      reject(error)
    }

    const settleOk = (index: number, value: T) => {
      if (settled) return
      settled = true
      clearNext()
      resolve({ value, index })
    }

    // 阶梯泵：每 gap 推进一格，胜出后不再推进
    const pump = () => {
      nextTimer = null
      if (settled) return
      if (cursor >= runnable.length) {
        tryFinish()
        return
      }
      const { task, index } = runnable[cursor++]
      active++
      // run 同步抛错也转成 rejection，避免竞速挂死
      void withTimeout(Promise.resolve().then(async() => await task.run()), timeout, task.key).then((value) => {
        active--
        if (settled) return
        if (value == null) {
          errors.push(new Error(`[${task.key}] empty result`))
          markFailed(task.key)
          tryFinish()
          return
        }
        settleOk(index, value)
      }).catch((err: unknown) => {
        active--
        if (settled) return
        errors.push(err)
        markFailed(task.key)
        tryFinish()
      })
      if (cursor < runnable.length) nextTimer = BackgroundTimer.setTimeout(pump, gap)
    }

    pump()
  })
}
