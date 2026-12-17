import { useEffect, useState } from 'react'
import {
  getBilibiliSessionSnapshot,
  loadBilibiliSession,
  subscribeBilibiliSession,
} from '@/utils/musicSdk/bilibili/session'

export const useBilibiliSession = () => {
  const [snapshot, setSnapshot] = useState(getBilibiliSessionSnapshot())

  useEffect(() => {
    let mounted = true
    void loadBilibiliSession().then(() => {
      if (mounted) setSnapshot(getBilibiliSessionSnapshot())
    })
    const unsubscribe = subscribeBilibiliSession(() => {
      if (mounted) setSnapshot(getBilibiliSessionSnapshot())
    })
    return () => {
      mounted = false
      unsubscribe()
    }
  }, [])

  return snapshot
}
