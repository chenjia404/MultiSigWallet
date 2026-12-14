import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { formatUnits } from 'viem'
import { explainError } from '../lib/errors'
import { formatAmount, shortAddress } from '../lib/format'
import { readWalletCards } from '../lib/reads'
import { useRefresh } from '../hooks/useRefresh'
import { removeWallet, saveSnapshot, useDb } from '../storage/db'
import { useAppContext } from '../wallet/provider'

export function WalletsPage() {
  const db = useDb()
  const { chain, client } = useAppContext()
  const wallets = db.wallets.filter((item) => item.chainId === chain.id)
  const walletKey = wallets.map((item) => item.address).join(',')
  const [error, setError] = useState('')
  const symbol = chain.nativeCurrency.symbol

  const load = useCallback(async () => {
    const addresses = walletKey ? walletKey.split(',') as typeof wallets[number]['address'][] : []
    const apply = (rows: Awaited<ReturnType<typeof readWalletCards>>) => {
      for (const row of rows) {
        if (row.balance === null || row.required === null || row.maxWithdraw === null) continue
        saveSnapshot({
          chainId: chain.id,
          address: row.address,
          balance: row.balance.toString(),
          required: String(row.required),
          maxWithdraw: row.maxWithdraw.toString(),
          at: Date.now(),
        })
      }
    }
    try {
      setError('')
      apply(await readWalletCards(client, addresses.slice(0, 8)))
      const rest = addresses.slice(8)
      if (rest.length) {
        const idle = window.requestIdleCallback ?? ((callback: () => void) => window.setTimeout(callback, 400))
        idle(() => {
          void readWalletCards(client, rest).then(apply).catch((err) => setError(explainError(err)))
        })
      }
    } catch (err) {
      setError(explainError(err))
    }
  }, [chain.id, client, walletKey])

  useEffect(() => { void load() }, [load])
  useRefresh(() => { void load() })

  return (
    <section>
      <div className="section-head">
        <div>
          <p className="eyebrow">当前网络</p>
          <h1>钱包</h1>
        </div>
        <div className="row-actions">
          <button type="button" className="ghost" onClick={() => void load()}>刷新</button>
          <Link className="button primary" to="/new">添加</Link>
        </div>
      </div>
      {error ? <p className="warn">{error}</p> : null}
      {!wallets.length ? (
        <div className="empty">
          <strong>还没有多签</strong>
          <p>导入已经部署的合约，或创建一个新的多签钱包。</p>
          <Link className="button primary" to="/new">添加多签</Link>
        </div>
      ) : null}
      <div className="cards">
        {wallets.map((wallet) => {
          const snap = db.snapshots.find((item) => item.chainId === chain.id && item.address === wallet.address)
          return (
            <article key={wallet.address} className="card wallet-card">
              <Link to={`/wallet/${wallet.address}`}>
                <div className="wallet-top">
                  <h2>{wallet.name}</h2>
                  <span className="chip">确认 {snap?.required ?? '…'}</span>
                </div>
                <p className="balance">
                  {snap ? formatAmount(BigInt(snap.balance)) : '…'}
                  <small>{symbol}</small>
                </p>
                <code>{shortAddress(wallet.address)}</code>
                <p className="meta">今日还可提取 {snap ? formatAmount(BigInt(snap.maxWithdraw)) : '…'} {symbol}</p>
                {snap ? <p className="note">完整余额 {formatUnits(BigInt(snap.balance), chain.nativeCurrency.decimals)}</p> : null}
              </Link>
              <button type="button" className="ghost" onClick={() => removeWallet(chain.id, wallet.address)}>从本机移除</button>
            </article>
          )
        })}
      </div>
    </section>
  )
}
