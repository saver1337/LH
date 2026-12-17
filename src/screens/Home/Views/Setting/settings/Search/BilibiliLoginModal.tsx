import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { Image, ScrollView, TouchableOpacity, View } from 'react-native'
import BackgroundTimer from 'react-native-background-timer'
import Dialog, { type DialogType } from '@/components/common/Dialog'
import Button from '@/components/common/Button'
import Text from '@/components/common/Text'
import Input from '@/components/common/Input'
import { useI18n } from '@/lang'
import { useTheme } from '@/store/theme/hook'
import { createStyle } from '@/utils/tools'
import { generateQrMatrix } from '@/utils/qrcode'
import {
  createQrLogin,
  loginWithCookie,
  logoutBilibili,
  pollQrLogin,
  refreshBilibiliSessionStatus,
} from '@/utils/musicSdk/bilibili/login'
import { useBilibiliSession } from '@/store/bilibili/hook'
import QrCodeView from './QrCodeView'

type Step = 'guide' | 'qrcode' | 'cookie' | 'account'
type QrState = 'loading' | 'waiting' | 'scanned' | 'expired' | 'success' | 'error'

interface OpenOptions {
  requireDecision?: boolean
  onDecision?: (enabled: boolean) => void
}

export interface BilibiliLoginModalType {
  open: (options?: OpenOptions) => void
  close: () => void
}

const POLL_INTERVAL = 2000
const MAX_NETWORK_FAILURES = 3

export default forwardRef<BilibiliLoginModalType, {}>((props, ref) => {
  const t = useI18n()
  const theme = useTheme()
  const session = useBilibiliSession()
  const dialogRef = useRef<DialogType>(null)
  const [step, setStep] = useState<Step>('guide')
  const [qrState, setQrState] = useState<QrState>('loading')
  const [qrMatrix, setQrMatrix] = useState<boolean[][]>([])
  const [qrMessage, setQrMessage] = useState('')
  const [cookieInput, setCookieInput] = useState('')
  const [cookieError, setCookieError] = useState('')
  const [busy, setBusy] = useState(false)

  const optionsRef = useRef<OpenOptions>({})
  const settledRef = useRef(false)
  const pollTimerRef = useRef<number | null>(null)
  const pollTokenRef = useRef(0)
  const qrKeyRef = useRef('')
  const pollFailuresRef = useRef(0)
  const qrStartedAtRef = useRef(0)

  const stopPolling = useCallback(() => {
    pollTokenRef.current++
    if (pollTimerRef.current != null) {
      BackgroundTimer.clearTimeout(pollTimerRef.current)
      pollTimerRef.current = null
    }
  }, [])

  const finish = useCallback((enabled: boolean, closeModal = true) => {
    if (settledRef.current) return
    settledRef.current = true
    const decision = optionsRef.current.onDecision
    if (decision) decision(enabled)
    if (closeModal) dialogRef.current?.setVisible(false)
  }, [])

  const handleDialogHide = useCallback(() => {
    stopPolling()
    if (!settledRef.current) {
      settledRef.current = true
      optionsRef.current.onDecision?.(false)
    }
  }, [stopPolling])

  const schedulePoll = useCallback((key: string, token: number) => {
    if (token != pollTokenRef.current) return
    if (Date.now() - qrStartedAtRef.current > 180000) {
      setQrState('expired')
      return
    }
    pollTimerRef.current = BackgroundTimer.setTimeout(() => {
      pollTimerRef.current = null
      if (token != pollTokenRef.current) return
      void pollQrLogin(key).then(result => {
        if (token != pollTokenRef.current) return
        pollFailuresRef.current = 0
        switch (result.status) {
          case 'waiting':
            setQrState('waiting')
            schedulePoll(key, token)
            break
          case 'scanned':
            setQrState('scanned')
            schedulePoll(key, token)
            break
          case 'expired':
            setQrState('expired')
            stopPolling()
            break
          case 'success':
            setQrState('success')
            stopPolling()
            setStep('account')
            void refreshBilibiliSessionStatus()
            if (optionsRef.current.requireDecision) {
              finish(true)
            } else {
              settledRef.current = true
              optionsRef.current.onDecision?.(true)
            }
            break
          default:
            setQrState('error')
            setQrMessage(String(result.message || ''))
            stopPolling()
            break
        }
      }).catch(err => {
        if (token != pollTokenRef.current) return
        pollFailuresRef.current++
        if (pollFailuresRef.current >= MAX_NETWORK_FAILURES) {
          setQrState('error')
          setQrMessage(String(err?.message || ''))
          stopPolling()
          return
        }
        schedulePoll(key, token)
      })
    }, POLL_INTERVAL)
  }, [finish, stopPolling])

  const startQrLogin = useCallback(async() => {
    stopPolling()
    const token = pollTokenRef.current
    pollFailuresRef.current = 0
    qrStartedAtRef.current = Date.now()
    qrKeyRef.current = ''
    setStep('qrcode')
    setQrState('loading')
    setQrMatrix([])
    setQrMessage('')
    try {
      const data = await createQrLogin()
      if (token != pollTokenRef.current) return
      qrKeyRef.current = data.key
      qrStartedAtRef.current = Date.now()
      let matrix: boolean[][] = []
      try {
        matrix = generateQrMatrix(data.url)
      } catch (err: any) {
        console.log('generate bilibili qr failed:', err)
      }
      setQrMatrix(matrix)
      setQrState('waiting')
      schedulePoll(data.key, token)
    } catch (err: any) {
      if (token != pollTokenRef.current) return
      setQrState('error')
      setQrMessage(String(err?.message || ''))
    }
  }, [schedulePoll, stopPolling])

  const refreshQrLogin = useCallback(() => {
    void startQrLogin()
  }, [startQrLogin])

  const open = useCallback((options: OpenOptions = {}) => {
    optionsRef.current = options
    settledRef.current = false
    pollFailuresRef.current = 0
    setCookieInput('')
    setCookieError('')
    setQrMessage('')
    setQrMatrix([])
    setBusy(false)
    stopPolling()
    if (session.cookie && !session.expired) {
      setStep('account')
      void refreshBilibiliSessionStatus()
    } else {
      setStep('guide')
    }
    dialogRef.current?.setVisible(true)
  }, [session.cookie, session.expired, stopPolling])

  useImperativeHandle(ref, () => ({
    open,
    close() {
      dialogRef.current?.setVisible(false)
    },
  }), [open])

  useEffect(() => {
    return () => {
      stopPolling()
    }
  }, [stopPolling])

  const handleGuest = () => {
    finish(Boolean(optionsRef.current.requireDecision))
    if (!optionsRef.current.requireDecision) dialogRef.current?.setVisible(false)
  }

  const handleCancel = () => {
    finish(false)
    if (!optionsRef.current.requireDecision) dialogRef.current?.setVisible(false)
  }

  const handleSaveCookie = async() => {
    if (busy) return
    setBusy(true)
    setCookieError('')
    try {
      await loginWithCookie(cookieInput)
      setBusy(false)
      setCookieInput('')
      if (optionsRef.current.requireDecision) {
        finish(true)
      } else {
        settledRef.current = true
        optionsRef.current.onDecision?.(true)
        setStep('account')
        void refreshBilibiliSessionStatus()
      }
    } catch (err: any) {
      setBusy(false)
      setCookieError(String(err?.message || ''))
    }
  }

  const handleLogout = async() => {
    if (busy) return
    setBusy(true)
    try {
      await logoutBilibili()
    } finally {
      setBusy(false)
      setStep('guide')
    }
  }

  const isLoggedIn = Boolean(session.cookie && !session.expired && session.user)
  const isVip = Boolean(session.user && session.user.vipStatus == 1 && session.user.vipType > 0)
  const accountLabel = isLoggedIn
    ? t('bilibili_login_status_logged_in', { name: session.user.uname || '用户' }) + (isVip ? `（${t('bilibili_login_status_vip')}）` : '')
    : session.expired
      ? t('bilibili_login_status_expired')
      : t('bilibili_login_status_guest')

  const renderQrContent = () => {
    if (qrState == 'loading') {
      return <Text style={styles.qrTip} color={theme['c-500']}>{t('bilibili_login_qr_loading')}</Text>
    }
    if (qrState == 'error') {
      return (
        <View style={styles.centerBlock}>
          <Text style={styles.qrTip} color={theme['c-500']}>
            {t('bilibili_login_qr_error', { message: qrMessage || '-' })}
          </Text>
          <Button style={{ ...styles.btn, backgroundColor: theme['c-button-background'] }} onPress={refreshQrLogin}>
            <Text color={theme['c-button-font']}>{t('bilibili_login_btn_refresh')}</Text>
          </Button>
        </View>
      )
    }
    if (qrState == 'expired') {
      return (
        <View style={styles.centerBlock}>
          <Text style={styles.qrTip} color={theme['c-500']}>{t('bilibili_login_qr_expired')}</Text>
          <Button style={{ ...styles.btn, backgroundColor: theme['c-button-background'] }} onPress={refreshQrLogin}>
            <Text color={theme['c-button-font']}>{t('bilibili_login_btn_refresh')}</Text>
          </Button>
        </View>
      )
    }
    return (
      <View style={styles.centerBlock}>
        {qrMatrix.length ? <QrCodeView matrix={qrMatrix} /> : null}
        <Text style={styles.qrTip} color={theme['c-500']}>
          {qrState == 'scanned' ? t('bilibili_login_qr_scanned') : t('bilibili_login_qr_waiting')}
        </Text>
        {qrState == 'scanned' ? null : (
          <TouchableOpacity style={styles.linkBtn} onPress={refreshQrLogin}>
            <Text size={13} color={theme['c-primary']}>{t('bilibili_login_btn_refresh')}</Text>
          </TouchableOpacity>
        )}
      </View>
    )
  }

  const renderContent = () => {
    if (step == 'qrcode') {
      return (
        <View style={styles.section}>
          {renderQrContent()}
          <View style={styles.footerBtns}>
            <Button
              style={{ ...styles.btn, ...styles.btnGap, backgroundColor: theme['c-button-background'] }}
              onPress={() => {
                stopPolling()
                setStep('guide')
              }}
            >
              <Text color={theme['c-button-font']}>{t('bilibili_login_btn_back')}</Text>
            </Button>
          </View>
        </View>
      )
    }
    if (step == 'cookie') {
      return (
        <View style={styles.section}>
          <Text style={styles.desc} size={13} color={theme['c-500']}>{t('bilibili_login_cookie_tip')}</Text>
          <Input
            value={cookieInput}
            onChangeText={text => {
              setCookieInput(text)
              if (cookieError) setCookieError('')
            }}
            placeholder={t('bilibili_login_cookie_placeholder')}
            multiline
            textAlignVertical="top"
            style={{ ...styles.cookieInput, backgroundColor: theme['c-primary-input-background'], color: theme['c-font'] }}
          />
          {cookieError ? <Text style={styles.errorText} size={13} color={theme['c-button-background']}>{t('bilibili_login_cookie_invalid', { message: cookieError })}</Text> : null}
          <View style={styles.footerBtns}>
            <Button
              style={{ ...styles.btn, ...styles.btnGap, backgroundColor: theme['c-button-background'] }}
              onPress={() => {
                setCookieError('')
                setStep('guide')
              }}
              disabled={busy}
            >
              <Text color={theme['c-button-font']}>{t('bilibili_login_btn_back')}</Text>
            </Button>
            <Button
              style={{ ...styles.btn, backgroundColor: theme['c-button-background'] }}
              onPress={() => { void handleSaveCookie() }}
              disabled={busy || !cookieInput.trim()}
            >
              <Text color={theme['c-button-font']}>{busy ? t('bilibili_login_processing') : t('bilibili_login_cookie_btn_save')}</Text>
            </Button>
          </View>
        </View>
      )
    }
    if (step == 'account' && isLoggedIn) {
      return (
        <View style={styles.section}>
          <View style={styles.accountRow}>
            {session.user.face
              ? <Image source={{ uri: session.user.face }} style={styles.avatar} />
              : <View style={{ ...styles.avatar, backgroundColor: theme['c-primary-alpha-300'] }} />}
            <View style={styles.accountInfo}>
              <Text size={16}>{session.user.uname || 'B站用户'}</Text>
              <Text size={13} color={theme['c-500']}>{isVip ? t('bilibili_login_status_vip') : t('bilibili_login_status_guest')}</Text>
            </View>
          </View>
          <Text style={styles.desc} size={13} color={theme['c-500']}>{t('bilibili_login_account_desc')}</Text>
          <View style={styles.footerBtns}>
            <Button
              style={{ ...styles.btn, ...styles.btnGap, backgroundColor: theme['c-button-background'] }}
              onPress={() => { void handleLogout() }}
              disabled={busy}
            >
              <Text color={theme['c-button-font']}>{t('bilibili_login_btn_logout')}</Text>
            </Button>
            <Button
              style={{ ...styles.btn, backgroundColor: theme['c-button-background'] }}
              onPress={() => { setStep('guide') }}
              disabled={busy}
            >
              <Text color={theme['c-button-font']}>{t('bilibili_login_btn_relogin')}</Text>
            </Button>
          </View>
        </View>
      )
    }
    return (
      <View style={styles.section}>
        <Text style={styles.title} size={15} color={theme['c-font']}>{t('bilibili_login_guide_title')}</Text>
        <Text style={styles.desc} size={13} color={theme['c-500']}>{t('bilibili_login_guide_desc')}</Text>
        <Text style={styles.statusLine} size={13} color={theme['c-500']}>{accountLabel}</Text>
        <View style={styles.footerBtns}>
          <Button
            style={{ ...styles.btn, ...styles.btnGap, backgroundColor: theme['c-button-background'] }}
            onPress={() => { void startQrLogin() }}
            disabled={busy}
          >
            <Text color={theme['c-button-font']}>{t('bilibili_login_btn_scan')}</Text>
          </Button>
          <Button
            style={{ ...styles.btn, backgroundColor: theme['c-button-background'] }}
            onPress={() => { setStep('cookie') }}
            disabled={busy}
          >
            <Text color={theme['c-button-font']}>{t('bilibili_login_btn_cookie')}</Text>
          </Button>
        </View>
        <View style={styles.footerBtns}>
          <Button
            style={{ ...styles.btn, ...styles.btnGap, backgroundColor: theme['c-button-background'] }}
            onPress={handleGuest}
            disabled={busy}
          >
            <Text color={theme['c-button-font']}>{t('bilibili_login_btn_guest')}</Text>
          </Button>
          <Button
            style={{ ...styles.btn, backgroundColor: theme['c-button-background'] }}
            onPress={handleCancel}
            disabled={busy}
          >
            <Text color={theme['c-button-font']}>{t('bilibili_login_btn_cancel')}</Text>
          </Button>
        </View>
      </View>
    )
  }

  return (
    <Dialog ref={dialogRef} title={t('bilibili_login_title')} onHide={handleDialogHide}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        {renderContent()}
      </ScrollView>
    </Dialog>
  )
})

const styles = createStyle({
  scroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  scrollContent: {
    padding: 15,
  },
  section: {
    flexGrow: 0,
  },
  title: {
    marginBottom: 8,
    fontWeight: 'bold',
  },
  desc: {
    marginBottom: 10,
    lineHeight: 18,
  },
  statusLine: {
    marginBottom: 12,
  },
  qrTip: {
    marginTop: 10,
    textAlign: 'center',
  },
  centerBlock: {
    alignItems: 'center',
  },
  linkBtn: {
    marginTop: 10,
    paddingTop: 5,
    paddingBottom: 5,
    paddingLeft: 10,
    paddingRight: 10,
  },
  footerBtns: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 10,
  },
  btn: {
    flex: 1,
    paddingTop: 9,
    paddingBottom: 9,
    paddingLeft: 10,
    paddingRight: 10,
    alignItems: 'center',
    borderRadius: 4,
  },
  btnGap: {
    marginRight: 10,
  },
  cookieInput: {
    height: 110,
    paddingTop: 6,
    paddingBottom: 6,
    paddingLeft: 8,
    paddingRight: 8,
    textAlignVertical: 'top',
    fontSize: 13,
  },
  errorText: {
    marginTop: 8,
  },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    marginRight: 12,
  },
  accountInfo: {
    flex: 1,
  },
})
