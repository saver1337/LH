import { memo, useRef } from 'react'
import { TouchableOpacity, View } from 'react-native'
import SubTitle from '../../components/SubTitle'
import CheckBoxItem from '../../components/CheckBoxItem'
import Text from '@/components/common/Text'
import { experimentalSources, type ExperimentalSourceMeta } from '@/config/experimentalSources'
import { useSetting } from '@/store/setting/hook'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import { updateSetting } from '@/core/common'
import { useBilibiliSession } from '@/store/bilibili/hook'
import BilibiliLoginModal, { type BilibiliLoginModalType } from './BilibiliLoginModal'
import { createStyle, tipDialog } from '@/utils/tools'

export default memo(() => {
  const t = useI18n()
  const theme = useTheme()
  const setting = useSetting()
  const session = useBilibiliSession()
  const modalRef = useRef<BilibiliLoginModalType>(null)

  const isBilibiliLoggedIn = Boolean(session.cookie && !session.expired && session.user)

  const setSourceEnabled = (meta: ExperimentalSourceMeta, enabled: boolean) => {
    switch (meta.id) {
      case 'qianqian':
        updateSetting({ 'search.experimentalSource.qianqian': enabled })
        break
      case 'fivesing':
        updateSetting({ 'search.experimentalSource.fivesing': enabled })
        break
      case 'bilibili':
        updateSetting({ 'search.experimentalSource.bilibili': enabled })
        break
      case 'jamendo':
        updateSetting({ 'search.experimentalSource.jamendo': enabled })
        break
      case 'soda':
        updateSetting({ 'search.experimentalSource.soda': enabled })
        break
      case 'ximalaya':
        updateSetting({ 'search.experimentalSource.ximalaya': enabled })
        break
    }
    // 实验源与快速换源同时开启时容易播放失败，开启时立刻提示
    if (enabled && setting['player.fastToggleSource']) {
      void tipDialog({
        message: t('experimental_source_fast_toggle_tip'),
        btnText: t('ok'),
      })
    }
  }

  const handleToggle = (meta: ExperimentalSourceMeta, checked: boolean) => {
    if (checked && meta.loginType == 'bilibili' && !isBilibiliLoggedIn) {
      modalRef.current?.open({
        requireDecision: true,
        onDecision(enabled) {
          if (enabled) setSourceEnabled(meta, true)
        },
      })
      return
    }
    setSourceEnabled(meta, checked)
  }

  const getBilibiliStatusLabel = () => {
    if (session.expired) return t('bilibili_login_status_expired')
    if (session.cookie && session.user) {
      const name = session.user.uname || '用户'
      const isVip = session.user.vipStatus == 1 && session.user.vipType > 0
      return t('bilibili_login_status_logged_in', { name }) + (isVip ? `（${t('bilibili_login_status_vip')}）` : '')
    }
    return t('bilibili_login_status_guest')
  }

  return (
    <SubTitle title={t('setting_search_experimental')}>
      <View style={styles.content}>
        <Text style={styles.tip} size={12} color={theme['c-500']}>{t('setting_search_experimental_tip')}</Text>
        {experimentalSources.map(meta => {
          const enabled = Boolean(setting[meta.settingKey])
          return (
            <View key={meta.id} style={styles.item}>
              <CheckBoxItem
                check={enabled}
                label={t(`experimental_source_${meta.id}`)}
                onChange={checked => { handleToggle(meta, checked) }}
              />
              <Text style={styles.desc} size={12} color={theme['c-500']}>
                {t(`experimental_source_${meta.id}_desc`)}
              </Text>
              {meta.loginType == 'bilibili' && enabled
                ? (
                  <View style={styles.biliRow}>
                    <Text style={styles.biliStatus} size={12} color={theme['c-500']}>{getBilibiliStatusLabel()}</Text>
                    <TouchableOpacity
                      style={styles.biliBtn}
                      onPress={() => { modalRef.current?.open({ requireDecision: false }) }}
                    >
                      <Text size={13} color={theme['c-primary']}>
                        {isBilibiliLoggedIn ? t('bilibili_login_btn_account') : t('bilibili_login_btn_scan')}
                      </Text>
                    </TouchableOpacity>
                  </View>
                  )
                : null}
              {meta.id == 'soda' && enabled
                ? (
                  <View style={styles.sodaOption}>
                    <CheckBoxItem
                      check={Boolean(setting['search.experimentalSource.soda.decrypt'])}
                      label={t('experimental_source_soda_decrypt')}
                      onChange={checked => { updateSetting({ 'search.experimentalSource.soda.decrypt': checked }) }}
                    />
                    <Text style={styles.desc} size={12} color={theme['c-500']}>
                      {t('experimental_source_soda_decrypt_desc')}
                    </Text>
                  </View>
                  )
                : null}
            </View>
          )
        })}
      </View>
      <BilibiliLoginModal ref={modalRef} />
    </SubTitle>
  )
})

const styles = createStyle({
  content: {
    paddingBottom: 10,
  },
  tip: {
    marginBottom: 8,
    lineHeight: 17,
  },
  item: {
    marginBottom: 4,
  },
  desc: {
    marginTop: -4,
    paddingLeft: 25,
    lineHeight: 17,
  },
  biliRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 25,
    marginTop: 2,
    marginBottom: 6,
  },
  biliStatus: {
    flexShrink: 1,
  },
  biliBtn: {
    marginLeft: 10,
    paddingTop: 2,
    paddingBottom: 2,
    paddingLeft: 6,
    paddingRight: 6,
  },
  sodaOption: {
    marginTop: 2,
    marginBottom: 4,
  },
})
