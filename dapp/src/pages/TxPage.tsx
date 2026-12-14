import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { formatUnits } from 'viem'
import { useAccount } from 'wagmi'
import { SignDrawer } from '../components/SignDrawer'
import { FullAddress, Note } from '../components/ui'
import { useRefresh } from '../hooks/useRefresh'
import { explainError } from '../lib/errors'
import { formatAmount } from '../lib/format'
import { describeCalldata, encodeWalletCall, willExecuteNow } from '../lib/multisig'
import type { Draft } from '../lib/quote'
import { readTransaction, type TxDetail } from '../lib/reads'
import { parseAddress } from '../lib/validate'
import { abiFor } from '../storage/db'
import { useAppContext } from '../wallet/provider'

export function TxPage() {
  const { address = '', id = '' } = useParams()
  const wallet = parseAddress(address)
  const txId = /^\d+$/.test(id) ? BigInt(id) : null
  const { chain, client } = useAppContext()
  const { address: account } = useAccount()
  const [tx, setTx] = useState<TxDetail | null>(null)
  const [isOwner, setIsOwner] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [draft, setDraft] = useState<Draft | null>(null)
  const symbol = chain.nativeCurrency.symbol

  const load = useCallback(async () => {
    if (!wallet || txId === null) return
    try {
      const next = await readTransaction(client, wallet, txId, account)
      setTx(next)
      if (account) {
        const { walletAbi } = await import('../contracts/abi')
        const owner = await client.readContract({ address: wallet, abi: walletAbi, functionName: 'isOwner', args: [account] })
        setIsOwner(owner)
      }
      setError('')
    } catch (err) {
      setError(explainError(err))
    }
  }, [account, client, txId, wallet])

  useEffect(() => { void load() }, [load])
  useRefresh(() => { void load() })

  if (!wallet || txId === null) return <p className="warn">交易地址无效</p>
  if (!tx) return <p>{error || '正在读取…'}</p>

  const extra = abiFor(chain.id, tx.destination)
  const summary = describeCalldata(tx.data, extra ? [extra] : [])
  const willExecute = willExecuteNow({
    data: tx.data,
    value: tx.value,
    maxWithdraw: tx.maxWithdraw,
    required: tx.required,
    confirmationCount: tx.confirmationCount ?? 0,
    alreadyConfirmed: Boolean(tx.mine),
  })
  const canExecute = Boolean(isOwner && tx.mine && !tx.executed && ( (tx.confirmationCount ?? 0) >= tx.required || (tx.data === '0x' && tx.value > 0n && tx.value <= tx.maxWithdraw)))

  function makeDraft(kind: 'confirm' | 'revoke' | 'execute'): Draft {
    const functionName = kind === 'confirm' ? 'confirmTransaction' : kind === 'revoke' ? 'revokeConfirmation' : 'executeTransaction'
    const title = kind === 'confirm' ? '确认交易' : kind === 'revoke' ? '撤销确认' : '执行交易'
    return {
      title,
      kind: tx!.data === '0x' ? 'native' : 'custom',
      willExecute: kind === 'revoke' ? false : willExecute,
      to: wallet!,
      data: encodeWalletCall(functionName, [txId!]),
      value: 0n,
      inner: kind === 'revoke' ? null : { from: wallet!, to: tx!.destination, data: tx!.data, value: tx!.value },
      rows: [
        { label: '动作', value: summary },
        { label: '目标', value: tx!.destination },
        { label: symbol, value: formatAmount(tx!.value) },
      ],
      notice: kind === 'confirm' && willExecute ? '这笔确认会立即尝试执行。' : undefined,
    }
  }

  return (
    <section>
      <Link to={`/wallet/${wallet}`}>返回钱包</Link>
      <h1>交易 #{id}</h1>
      <p>{tx.executed ? '已执行' : '未执行'} · {tx.confirmationCount}/{tx.required}</p>
      <p>{summary}</p>
      <FullAddress chainId={chain.id} address={tx.destination} />
      <p>金额 {formatAmount(tx.value)} {symbol}</p>
      <p className="note">完整金额 {formatUnits(tx.value, chain.nativeCurrency.decimals)}</p>
      <h2>已确认</h2>
      {tx.confirmations.length ? tx.confirmations.map((owner) => (
        <FullAddress key={owner} chainId={chain.id} address={owner} />
      )) : <Note>还没有确认。</Note>}
      {!isOwner ? <Note>当前账户不是所有者。</Note> : null}
      {error ? <p className="warn">{error}</p> : null}
      {message ? <p className="ok">{message}</p> : null}
      {isOwner && !tx.executed ? (
        <div className="stack">
          {tx.mine
            ? <button type="button" onClick={() => setDraft(makeDraft('revoke'))}>撤销确认</button>
            : <button type="button" onClick={() => setDraft(makeDraft('confirm'))}>确认</button>}
          {canExecute ? <button type="button" className="primary" onClick={() => setDraft(makeDraft('execute'))}>执行</button> : null}
        </div>
      ) : null}
      {draft ? (
        <SignDrawer
          draft={draft}
          label={`${draft.title}-${id}`}
          onClose={() => setDraft(null)}
          onDone={(text) => { setDraft(null); setMessage(text); void load() }}
        />
      ) : null}
    </section>
  )
}
