import BackgroundTimer from 'react-native-background-timer'
import { BILIBILI_REFERER, BILIBILI_USER_AGENT } from './constant'

export const buildHeaders = (cookie, extra = {}) => {
  const headers = {
    'User-Agent': BILIBILI_USER_AGENT,
    Referer: BILIBILI_REFERER,
    Accept: 'application/json, text/plain, */*',
    ...extra,
  }
  if (cookie) headers.Cookie = cookie
  return headers
}

export const fetchRaw = async(url, { method = 'GET', headers = {}, timeout = 12000 } = {}) => {
  const controller = new global.AbortController()
  let timer = BackgroundTimer.setTimeout(() => {
    timer = null
    controller.abort()
  }, timeout)
  try {
    const resp = await global.fetch(url, {
      method,
      headers,
      signal: controller.signal,
      credentials: 'omit',
    })
    const text = await resp.text()
    let body = null
    let isJson = false
    if (text) {
      try {
        body = JSON.parse(text)
        isJson = body != null && typeof body == 'object'
      } catch (err) {
        isJson = false
      }
    }
    const headerMap = resp.headers?.map ?? {}
    const rawSetCookie = headerMap['set-cookie'] ?? headerMap['Set-Cookie'] ??
      (typeof resp.headers?.get == 'function' ? resp.headers.get('set-cookie') : null)
    return {
      status: resp.status,
      ok: resp.ok,
      body,
      text,
      isJson,
      headers: headerMap,
      setCookieRaw: rawSetCookie,
      url: resp.url,
    }
  } catch (err) {
    if (err?.name == 'AbortError' || err?.message == 'Aborted') throw new Error('请求超时')
    throw err instanceof Error ? err : new Error(String(err))
  } finally {
    if (timer != null) {
      BackgroundTimer.clearTimeout(timer)
      timer = null
    }
  }
}

/**
 * 从集合化的 Set-Cookie 响应头中提取已知 Cookie 字段
 */
export const extractCookies = (setCookieRaw, keys) => {
  const result = {}
  if (!setCookieRaw) return result
  const text = Array.isArray(setCookieRaw) ? setCookieRaw.join('\n') : String(setCookieRaw)
  const pattern = new RegExp(`(?:^|[;,\\s])(${keys.join('|')})=([^;,\\s]+)`, 'g')
  let match
  while ((match = pattern.exec(text)) != null) {
    result[match[1]] = match[2]
  }
  return result
}

export const serializeCookies = (cookieMap) => {
  return Object.keys(cookieMap)
    .filter(key => cookieMap[key] != null && cookieMap[key] !== '')
    .sort()
    .map(key => `${key}=${cookieMap[key]}`)
    .join('; ')
}
