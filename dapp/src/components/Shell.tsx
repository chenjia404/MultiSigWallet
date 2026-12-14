import { useEffect, useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { useAccount, useSwitchChain } from 'wagmi'
import { insecureRpc } from '../config/chains'
import { explainError } from '../lib/errors'
import { setActiveChain } from '../storage/db'
import { useAppContext } from '../wallet/provider'
import { ConnectButton } from './ConnectButton'
import { Drawer } from './ui'

const links = [
  { to: '/', label: '钱包', icon: 'M4 8.5 12 4l8 4.5v7L12 20 4 15.5v-7Z' },
  { to: '/activity', label: '交易', icon: 'M5 7h14M5 12h14M5 17h9' },
  { to: '/book', label: '地址', icon: 'M12 21s7-4.4 7-10a7 7 0 1 0-14 0c0 5.6 7 10 7 10Z' },
  { to: '/settings', label: '设置', icon: 'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7ZM4 12h2.2M17.8 12H20M12 4v2.2M12 17.8V20' },
] as const

export function Shell() {
  const { chain, chains } = useAppContext()
  const { chainId, isConnected } = useAccount()
  const { switchChainAsync, isPending } = useSwitchChain()
  const [picking, setPicking] = useState(false)
  const [switchError, setSwitchError] = useState('')
  const walletKnown = chainId != null && chains.some((item) => item.id === chainId)
  const walletDiffers = isConnected && chainId != null && chainId !== chain.id
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const apply = () => {
      document.documentElement.style.setProperty('--vv-height', `${viewport.height}px`)
      document.documentElement.style.setProperty('--vv-offset', `${viewport.offsetTop}px`)
    }
    apply()
    viewport.addEventListener('resize', apply)
    viewport.addEventListener('scroll', apply)
    return () => {
      viewport.removeEventListener('resize', apply)
      viewport.removeEventListener('scroll', apply)
    }
  }, [])

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <img src="/icon.svg" alt="" width="36" height="36" />
          <div>
            <strong>QKI 多签</strong>
            <button type="button" className="chain-chip" onClick={() => { setSwitchError(''); setPicking(true) }}>
              {chain.name}
            </button>
          </div>
        </div>
        <ConnectButton />
      </header>
      {walletDiffers && !walletKnown ? (
        <p className="warn banner">钱包在链 {chainId}，这里还没有这条网络。页面仍显示 {chain.name}。点左上角网络名称可让钱包换回，或到设置里添加网络。</p>
      ) : null}
      {insecureRpc([...chain.rpcUrls.default.http]) ? <p className="warn banner">当前 RPC 不是 https。</p> : null}
      {picking ? (
        <Drawer title="切换网络" onClose={() => setPicking(false)}>
          <p className="note">
            {isConnected
              ? '选择后会打开钱包，确认切换到该网络。页面会跟着钱包走。'
              : '还没连接钱包，这里只改变本页读取的网络。连接后以钱包当前网络为准。'}
          </p>
          {chains.map((item) => (
            <button
              key={item.id}
              type="button"
              className={item.id === chain.id ? 'wallet-choice on' : 'wallet-choice'}
              disabled={isPending}
              onClick={() => {
                void (async () => {
                  setSwitchError('')
                  try {
                    if (isConnected && item.id !== chainId) await switchChainAsync({ chainId: item.id })
                    else setActiveChain(item.id)
                    setPicking(false)
                  } catch (err) {
                    setSwitchError(explainError(err))
                  }
                })()
              }}
            >
              <span>{item.name}</span>
              <span className="note">{item.id === chain.id ? '当前' : `链 ${item.id}`}</span>
            </button>
          ))}
          {switchError ? <p className="warn">{switchError}</p> : null}
        </Drawer>
      ) : null}
      <nav className="tabbar">
        {links.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.to === '/'}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={item.icon} />
            </svg>
            {item.label}
          </NavLink>
        ))}
      </nav>
      <main className="main">
        <Outlet />
      </main>
    </div>
  )
}
