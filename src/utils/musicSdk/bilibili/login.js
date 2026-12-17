import {
  BILIBILI_API,
  BILIBILI_PASSPORT_API,
  REQUIRED_COOKIE_KEYS,
  TRACKED_COOKIE_KEYS,
} from './constant'
import { buildHeaders, extractCookies, fetchRaw, serializeCookies } from './http'
import {
  clearBilibiliSession,
  getBilibiliSession,
  loadBilibiliSession,
  markBilibiliSessionExpired,
  saveBilibiliSession,
  updateBilibiliUser,
} from './session'

export const normalizeCookieInput = (input) => {
  let text = String(input || '').trim()
  if (!text) throw new Error('Cookie 不能为空')
  text = text.replace(/^cookie\s*:\s*/i, '').replace(/[\r\n]+/g, '; ')
  const cookieMap = {}
  for (const part of text.split(';')) {
    const index = part.indexOf('=')
    if (index <= 0) continue
    const key = part.slice(0, index).trim()
    const value = part.slice(index + 1).trim()
    if (!key || !value) continue
    cookieMap[key] = value
  }
  for (const key of REQUIRED_COOKIE_KEYS) {
    if (!cookieMap[key]) throw new Error(`Cookie 缺少必要字段：${key}`)
  }
  if (!/^\d+$/.test(cookieMap.DedeUserID)) throw new Error('Cookie 中的 DedeUserID 格式不正确')
  return serializeCookies(cookieMap)
}

const parseNavUser = (data) => {
  return {
    mid: String(data?.mid ?? ''),
    uname: String(data?.uname ?? ''),
    face: String(data?.face ?? ''),
    vipStatus: Number(data?.vipStatus) || 0,
    vipType: Number(data?.vipType) || 0,
    level: Number(data?.level_info?.current_level) || 0,
    isLogin: true,
  }
}

export const fetchNav = async(cookie) => {
  const res = await fetchRaw(`${BILIBILI_API}/x/web-interface/nav`, {
    headers: buildHeaders(cookie),
    timeout: 10000,
  })
  if (!res.isJson) {
    throw new Error(res.status == 412 ? 'B站接口触发风控，请稍后重试' : 'B站账号状态获取失败')
  }
  return res.body
}

export const verifyBilibiliCookie = async(cookie) => {
  const normalized = normalizeCookieInput(cookie)
  const body = await fetchNav(normalized)
  if (body?.code !== 0 || !body?.data?.isLogin) {
    const message = body?.code == -101 ? 'B站 Cookie 已失效，请重新登录' : 'B站 Cookie 校验失败'
    throw new Error(message)
  }
  return {
    cookie: normalized,
    user: parseNavUser(body.data),
  }
}

export const createQrLogin = async() => {
  const res = await fetchRaw(`${BILIBILI_PASSPORT_API}/x/passport-login/web/qrcode/generate`, {
    headers: buildHeaders(''),
    timeout: 12000,
  })
  if (!res.isJson) {
    throw new Error(res.status == 412 ? 'B站登录接口触发风控，请稍后重试' : 'B站登录二维码生成失败')
  }
  const body = res.body
  if (body?.code !== 0 || !body?.data?.url || !body?.data?.qrcode_key) {
    throw new Error(body?.message || 'B站登录二维码生成失败')
  }
  return {
    url: String(body.data.url),
    key: String(body.data.qrcode_key),
    expiresAt: Date.now() + 180000,
  }
}

const mapQrState = (code) => {
  switch (code) {
    case 0: return 'success'
    case 86101: return 'waiting'
    case 86090: return 'scanned'
    case 86038: return 'expired'
    default: return 'failed'
  }
}

export const pollQrLogin = async(key) => {
  const qrcodeKey = String(key || '').trim()
  if (!qrcodeKey) throw new Error('二维码 key 为空')
  const res = await fetchRaw(`${BILIBILI_PASSPORT_API}/x/passport-login/web/qrcode/poll?qrcode_key=${encodeURIComponent(qrcodeKey)}`, {
    headers: buildHeaders(''),
    timeout: 12000,
  })
  if (!res.isJson) {
    throw new Error(res.status == 412 ? 'B站登录接口触发风控，请稍后重试' : 'B站登录状态查询失败')
  }
  const body = res.body
  if (body?.code !== 0) {
    throw new Error(body?.message || 'B站登录状态查询失败')
  }
  const data = body.data || {}
  const status = mapQrState(Number(data.code))
  if (status != 'success') {
    return {
      status,
      message: String(data.message || ''),
      refreshToken: '',
      user: null,
    }
  }
  const cookies = extractCookies(res.setCookieRaw, TRACKED_COOKIE_KEYS)
  for (const cookieKey of REQUIRED_COOKIE_KEYS) {
    if (!cookies[cookieKey]) {
      throw new Error('登录成功但未获取到完整 Cookie，请改用粘贴 Cookie 登录')
    }
  }
  const cookie = serializeCookies(cookies)
  let user
  try {
    const verified = await verifyBilibiliCookie(cookie)
    user = verified.user
  } catch (err) {
    throw new Error(`登录态校验失败：${err?.message || '未知错误'}`)
  }
  await saveBilibiliSession({
    cookie,
    refreshToken: typeof data.refresh_token == 'string' ? data.refresh_token : '',
    user,
  })
  return {
    status: 'success',
    message: '',
    refreshToken: typeof data.refresh_token == 'string' ? data.refresh_token : '',
    user,
  }
}

export const loginWithCookie = async(cookieInput) => {
  const verified = await verifyBilibiliCookie(cookieInput)
  await saveBilibiliSession({ cookie: verified.cookie, user: verified.user })
  return verified.user
}

export const logoutBilibili = async() => {
  await clearBilibiliSession()
}

export const refreshBilibiliSessionStatus = async() => {
  await loadBilibiliSession()
  const snapshot = getBilibiliSession()
  if (!snapshot.cookie || snapshot.expired) return snapshot
  try {
    const body = await fetchNav(snapshot.cookie)
    if (body?.code === 0 && body?.data?.isLogin) {
      const user = parseNavUser(body.data)
      const changed = !snapshot.user ||
        snapshot.user.uname != user.uname ||
        snapshot.user.face != user.face ||
        snapshot.user.vipStatus != user.vipStatus ||
        snapshot.user.vipType != user.vipType ||
        snapshot.user.mid != user.mid
      if (changed) await updateBilibiliUser(user)
      return user
    }
    if (body?.code == -101 || (body?.code === 0 && !body?.data?.isLogin)) {
      await markBilibiliSessionExpired()
    }
  } catch (err) {
    console.log('refresh bilibili session failed:', err?.message)
  }
  return null
}
