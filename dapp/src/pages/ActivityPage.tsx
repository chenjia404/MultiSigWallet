import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { explainError } from '../lib/errors'
import { formatAmount } from '../lib/format'
import { describeCalldata } from '../lib/multisig'
import { readPending, readRecent, type TxRecord } from '../lib/reads'
import { useRefresh } from '../hooks/useRefresh'
import { useDb } from '../storage/db'
import { useAppContext } from '../wallet/provider'

export function ActivityPage() {
  const db = useDb()
  const { chain, client } = useAppContext()
  const wallets = db.wallets.filter((item) => item.chainId === chain.id)
  const [selected, setSelected] = useState(wallets[0]?.address ?? '')
  const [mode, setMode] = useState<'pending' | 'recent'>('pending')
  const [rows, setRows] = useState<TxRecord[]>([])
  const [error, setError] = useState('')
  const symbol = chain.nativeCurrency.symbol

  useEffect(() => {
    if (!wallets.some((item) => item.address === selected)) setSelected(wallets[0]?.address ?? '')
  }, [selected, wallets])

  const load = useCallback(async () => {
    if (!selected) return
    try {
      const next = mode === 'pending'
        ? await readPending(client, selected)
        : await readRecent(client, selected)
      setRows(next)
      setError('')
    } catch (err) {
      setError(explainError(err))
    }
  }, [client, mode, selected])

  useEffect(() => { void load() }, [load])
  useRefresh(() => { void load() })

  return (
    <section>
      <h1>交易</h1>
      {!wallets.length ? <p className="note">先添加一个多签。</p> : null}
      {wallets.length ? (
        <select aria-label="钱包" value={selected} onChange={(event) => setSelected(event.target.value as typeof selected)}>
          {wallets.map((wallet) => <option key={wallet.address} value={wallet.address}>{wallet.name}</option>)}
        </select>
      ) : null}
      <div className="segment">
        <button type="button" className={mode === 'pending' ? 'on' : ''} onClick={() => setMode('pending')}>待确认</button>
        <button type="button" className={mode === 'recent' ? 'on' : ''} onClick={() => setMode('recent')}>最近</button>
        <button type="button" onClick={() => void load()}>刷新</button>
      </div>
      {error ? <p className="warn">{error}</p> : null}
      {rows.map((tx) => (
        <Link key={tx.id.toString()} className="card" to={`/wallet/${selected}/tx/${tx.id.toString()}`}>
          <strong>#{tx.id.toString()} {tx.executed ? '已执行' : '待确认'}</strong>
          <p>{describeCalldata(tx.data)}</p>
          <p>{formatAmount(tx.value)} {symbol}{tx.confirmationCount !== undefined ? ` · ${tx.confirmationCount} 票` : ''}</p>
        </Link>
      ))}
      {selected && !rows.length && !error ? <p className="note">没有交易。</p> : null}
    </section>
  )
}
