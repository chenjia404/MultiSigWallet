import { useState } from 'react'
import { useAccount, useConnect, useDisconnect } from 'wagmi'
import { shortAddress } from '../lib/format'
import { explainError } from '../lib/errors'
import { useAppContext } from '../wallet/provider'
import { Drawer } from './ui'

export function ConnectButton() {
  const { chain, connectWalletConnect } = useAppContext()
  const { address, isConnected, chainId } = useAccount()
  const { connectors, connect, isPending } = useConnect()
  const { disconnect } = useDisconnect()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')

  async function walletConnect() {
    setError('')
    try {
      await connectWalletConnect()
      setOpen(false)
    } catch (err) {
      setError(explainError(err))
    }
  }

  return (
    <>
      <button type="button" className="connect" onClick={() => setOpen(true)}>
        {isConnected && address ? shortAddress(address) : '连接钱包'}
      </button>
      {open ? (
        <Drawer title="连接钱包" onClose={() => setOpen(false)}>
          {connectors.length ? connectors.map((connector) => (
            <button
              key={connector.uid}
              type="button"
              className="wallet-choice"
              disabled={isPending}
              onClick={() => {
                connect({ connector })
                setOpen(false)
              }}
            >
              {connector.icon ? <img src={connector.icon} alt="" width={28} height={28} /> : null}
              <span>{connector.name}</span>
            </button>
          )) : <p>没有发现浏览器里的钱包。可以在钱包自带浏览器中打开本页。</p>}
          <button type="button" onClick={() => void walletConnect()}>通过 WalletConnect 连接</button>
          {isConnected ? <button type="button" onClick={() => disconnect()}>断开</button> : null}
          {error ? <p className="warn">{error}</p> : null}
          <p className="note">连接后页面跟随钱包当前网络。换网络请点左上角的网络名称，会打开钱包确认。</p>
          {isConnected && chainId != null && chainId !== chain.id ? (
            <p className="warn">钱包在链 {chainId}，页面仍在 {chain.name}。这条链还没有 RPC，请在钱包里切换，或到设置里添加。</p>
          ) : null}
        </Drawer>
      ) : null}
    </>
  )
}
