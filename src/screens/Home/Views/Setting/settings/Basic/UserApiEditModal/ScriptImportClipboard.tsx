import { useRef, useImperativeHandle, forwardRef, useState, useMemo, useEffect, useCallback } from 'react'
import { View, ScrollView, TouchableOpacity, AppState } from 'react-native'

import Dialog, { type DialogType } from '@/components/common/Dialog'
import Button from '@/components/common/Button'
import Input from '@/components/common/Input'
import Text from '@/components/common/Text'
import { clipboardReadText, createStyle, toast } from '@/utils/tools'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import { state as userApiState } from '@/store/userApi'
import { extractScriptUrls, handleImportScripts } from './action'

// 与 user_api_max_tip 保持一致
const MAX_SOURCE_COUNT = 20

type Step = 'intro' | 'run'

// 链接太长会撑破弹窗，只留尾部用于辨认
const shortUrl = (url: string) => {
  const text = url.replace(/^https?:\/\//i, '')
  return text.length > 40 ? '…' + text.slice(-40) : text
}

// 系统剪贴板只保留最后一条，每次读到的链接并进草稿，避免后一次覆盖前一次
const mergeDraft = (draft: string, incoming: string) => {
  const exists = new Set(extractScriptUrls(draft))
  const fresh = extractScriptUrls(incoming).filter(url => !exists.has(url))
  if (!fresh.length) return draft
  return draft ? `${draft}\n${fresh.join('\n')}` : fresh.join('\n')
}

export interface ScriptImportClipboardType {
  import: () => void
}

export default forwardRef<ScriptImportClipboardType, {}>((props, ref) => {
  const t = useI18n()
  const theme = useTheme()
  const dialogRef = useRef<DialogType>(null)
  const [visible, setVisible] = useState(false)
  const [step, setStep] = useState<Step>('intro')
  const [chosen, setChosen] = useState(false)
  const [draft, setDraft] = useState('')
  const [importing, setImporting] = useState(false)
  const [progress, setProgress] = useState({ done: 0, total: 0 })

  const urls = useMemo(() => extractScriptUrls(draft), [draft])
  const remain = Math.max(MAX_SOURCE_COUNT - userApiState.list.length, 0)
  const targets = useMemo(() => urls.slice(0, remain), [urls, remain])

  const collect = useCallback(async() => {
    const text = await clipboardReadText()
    setDraft(prev => mergeDraft(prev, text))
  }, [])

  const openDialog = () => {
    setProgress({ done: 0, total: 0 })
    setImporting(false)
    if (visible) dialogRef.current?.setVisible(true)
    else {
      setVisible(true)
      requestAnimationFrame(() => {
        dialogRef.current?.setVisible(true)
      })
    }
  }

  const handleStart = () => {
    if (remain < 1) {
      toast(t('user_api_max_tip'), 'long')
      return
    }
    if (chosen) {
      setStep('run')
      openDialog()
      void collect()
      return
    }
    setStep('intro')
    openDialog()
  }

  useImperativeHandle(ref, () => ({
    import() {
      handleStart()
    },
  }))

  // 没有后台读取权限，只能在回到前台时补读一次剪贴板
  useEffect(() => {
    if (!visible || step != 'run') return
    const subscription = AppState.addEventListener('change', (next) => {
      if (next != 'active') return
      void collect()
    })
    return () => {
      subscription.remove()
    }
  }, [visible, step, collect])

  const agreeAndRun = () => {
    setChosen(true)
    setStep('run')
    void collect()
  }

  const handleImport = async() => {
    if (importing || !targets.length) {
      if (!targets.length) toast(t('user_api_clipboard_empty_tip'), 'long')
      return
    }
    setImporting(true)
    setProgress({ done: 0, total: targets.length })
    const { success, failed } = await handleImportScripts(targets, (done, total) => {
      setProgress({ done, total })
    })
    setImporting(false)
    setDraft('')
    dialogRef.current?.setVisible(false)
    toast(t('user_api_clipboard_result_tip', { success, failed }), 'long')
  }

  const closeDialog = () => {
    dialogRef.current?.setVisible(false)
  }

  return (
    visible
      ? <Dialog ref={dialogRef} title={t('user_api_btn_import_clipboard')}>
          {
            step == 'intro'
              ? <View style={styles.panel}>
                  <Text size={13} style={styles.desc}>{t('user_api_clipboard_watch_intro')}</Text>
                </View>
              : <ScrollView style={styles.content} keyboardShouldPersistTaps="handled">
                  <Text size={12} style={styles.watchTip}>{t('user_api_clipboard_watch_running')}</Text>
                  <Input
                    value={draft}
                    onChangeText={setDraft}
                    multiline
                    textAlignVertical="top"
                    placeholder={t('user_api_clipboard_draft_placeholder')}
                    style={{ ...styles.textarea, backgroundColor: theme['c-primary-input-background'] }}
                  />
                  <View style={styles.infoRow}>
                    <Text size={12}>{t('user_api_clipboard_confirm_tip', { count: targets.length })}</Text>
                    <TouchableOpacity onPress={() => { setDraft('') }}>
                      <Text size={12} color={theme['c-primary-font']}>{t('user_api_clipboard_clear')}</Text>
                    </TouchableOpacity>
                  </View>
                  {urls.length > targets.length
                    ? <Text size={12} style={styles.watchTip}>{t('user_api_clipboard_limit_tip', { count: targets.length })}</Text>
                    : null}
                  <View style={styles.urlList}>
                    {targets.slice(0, 5).map(url => (
                      <Text key={url} size={11} style={styles.urlItem} numberOfLines={1} ellipsizeMode="middle">{shortUrl(url)}</Text>
                    ))}
                    {targets.length > 5 ? <Text size={11} style={styles.urlItem}>…</Text> : null}
                  </View>
                </ScrollView>
          }
          <View style={styles.btns}>
            {
              step == 'intro'
                ? <>
                    <Button style={{ ...styles.btn, backgroundColor: theme['c-button-background'] }} onPress={closeDialog}>
                      <Text size={14} color={theme['c-button-font']}>{t('user_api_clipboard_watch_deny')}</Text>
                    </Button>
                    <Button style={{ ...styles.btn, backgroundColor: theme['c-button-background'] }} onPress={agreeAndRun}>
                      <Text size={14} color={theme['c-button-font']}>{t('user_api_clipboard_watch_agree')}</Text>
                    </Button>
                  </>
                : <>
                    <Button style={{ ...styles.btn, backgroundColor: theme['c-button-background'] }} onPress={closeDialog}>
                      <Text size={14} color={theme['c-button-font']}>{t('cancel')}</Text>
                    </Button>
                    <Button
                      style={{ ...styles.btn, backgroundColor: theme['c-button-background'] }}
                      disabled={importing || !targets.length}
                      onPress={() => { void handleImport() }}
                    >
                      <Text size={14} color={theme['c-button-font']}>
                        {importing ? t('user_api_clipboard_importing', progress) : t('user_api_btn_import_clipboard')}
                      </Text>
                    </Button>
                  </>
            }
          </View>
        </Dialog>
      : null
  )
})


const styles = createStyle({
  panel: {
    flexGrow: 0,
    flexShrink: 1,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 4,
    minWidth: 280,
    maxWidth: 340,
  },
  content: {
    flexGrow: 0,
    flexShrink: 1,
    flexDirection: 'column',
    paddingHorizontal: 12,
    paddingTop: 10,
    minWidth: 280,
  },
  desc: {
    lineHeight: 20,
  },
  watchTip: {
    marginBottom: 8,
    opacity: 0.75,
  },
  textarea: {
    height: 108,
    borderRadius: 4,
    paddingTop: 6,
    paddingBottom: 6,
    textAlignVertical: 'top',
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    marginBottom: 8,
  },
  urlList: {
    marginTop: 4,
    flexDirection: 'column',
    gap: 3,
  },
  urlItem: {
    opacity: 0.7,
  },
  btns: {
    flexDirection: 'row',
    justifyContent: 'center',
    paddingTop: 12,
    paddingBottom: 12,
    paddingLeft: 12,
  },
  btn: {
    flex: 1,
    padding: 9,
    alignItems: 'center',
    borderRadius: 4,
    marginRight: 12,
  },
})
