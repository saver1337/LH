import { getData, removeData, saveData } from '@/plugins/storage'

const SESSION_STORAGE_KEY = '@bilibili_login_session_v1'

let session = {
  cookie: '',
  refreshToken: '',
  user: null,
  expired: false,
  updatedAt: 0,
}
let loaded = false
let loadingPromise = null
const listeners = new Set()

const notify = () => {
  for (const listener of listeners) {
    try {
      listener()
    } catch (err) {
      console.log('bilibili session listener error:', err)
    }
  }
}

export const subscribeBilibiliSession = (listener) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const getBilibiliSessionSnapshot = () => ({
  ...session,
  user: session.user ? { ...session.user } : null,
})

export const loadBilibiliSession = async() => {
  if (loaded) return session
  if (!loadingPromise) {
    loadingPromise = (async() => {
      try {
        const data = await getData(SESSION_STORAGE_KEY)
        if (data && typeof data.cookie == 'string' && data.cookie.trim()) {
          session = {
            cookie: data.cookie,
            refreshToken: typeof data.refreshToken == 'string' ? data.refreshToken : '',
            user: data.user && typeof data.user == 'object' ? data.user : null,
            expired: Boolean(data.expired),
            updatedAt: Number(data.updatedAt) || 0,
          }
        }
      } catch (err) {
        console.log('load bilibili session failed:', err?.message)
      } finally {
        loaded = true
        notify()
      }
      return session
    })().finally(() => {
      loadingPromise = null
    })
  }
  return await loadingPromise
}

export const getBilibiliSession = () => session

export const getBilibiliCookie = async() => {
  await loadBilibiliSession()
  if (!session.cookie || session.expired) return ''
  return session.cookie
}

export const isBilibiliVip = async() => {
  await loadBilibiliSession()
  return Boolean(session.cookie && !session.expired && session.user && session.user.vipStatus == 1 && session.user.vipType > 0)
}

const persistSession = async() => {
  try {
    await saveData(SESSION_STORAGE_KEY, session)
  } catch (err) {
    console.log('save bilibili session failed:', err?.message)
  }
}

export const saveBilibiliSession = async({ cookie, refreshToken = '', user = null }) => {
  session = {
    cookie: String(cookie || '').trim(),
    refreshToken: String(refreshToken || ''),
    user,
    expired: false,
    updatedAt: Date.now(),
  }
  loaded = true
  await persistSession()
  notify()
}

export const updateBilibiliUser = async(user) => {
  if (!session.cookie) return
  session = {
    ...session,
    user,
    expired: false,
    updatedAt: Date.now(),
  }
  await persistSession()
  notify()
}

export const markBilibiliSessionExpired = async() => {
  if (!session.cookie || session.expired) return
  session = { ...session, expired: true }
  await persistSession()
  notify()
}

export const clearBilibiliSession = async() => {
  session = {
    cookie: '',
    refreshToken: '',
    user: null,
    expired: false,
    updatedAt: 0,
  }
  loaded = true
  try {
    await removeData(SESSION_STORAGE_KEY)
  } catch (err) {
    console.log('remove bilibili session failed:', err?.message)
  }
  notify()
}
