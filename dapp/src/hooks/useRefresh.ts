import { useEffect, useRef } from 'react'

/** 从钱包返回、账户或网络变化时重新读取。 */
export function useRefresh(callback: () => void) {
  const saved = useRef(callback)
  saved.current = callback
  useEffect(() => {
    const run = () => saved.current()
    const onVisible = () => {
      if (document.visibilityState === 'visible') run()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.ethereum?.on?.('accountsChanged', run)
    window.ethereum?.on?.('chainChanged', run)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.ethereum?.removeListener?.('accountsChanged', run)
      window.ethereum?.removeListener?.('chainChanged', run)
    }
  }, [])
}
