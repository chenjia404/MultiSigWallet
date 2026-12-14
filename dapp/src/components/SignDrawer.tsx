import { useEffect, useState } from 'react'
import { useAccount, useConfig } from 'wagmi'
import { getWalletClient, sendTransaction } from 'wagmi/actions'
import { explorerTx, formatAmount, formatGwei } from '../lib/format'
import { clearInflight, inflightKey, readInflight, writeInflight } from '../lib/inflight'
import { executionOutcome, outcomeText } from '../lib/multisig'
import { quoteWrite, type Draft, type Quote } from '../lib/quote'
import { explainError } from '../lib/errors'
import { useAppContext } from '../wallet/provider'
import { Drawer, FullAddress, Note } from './ui'

export function SignDrawer({
  draft,
  label,
  onClose,
  onDone,
}: {
  draft: Draft
  label: string
  onClose: () => void
  onDone: (message: string) => void
}) {
  const { chain, client } = useAppContext()
  const { address } = useAccount()
  const config = useConfig()
  const [quote, setQuote] = useState<Quote | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [stuck, setStuck] = useState<`0x${string}` | null>(null)
  const [copied, setCopied] = useState('')
  const key = address ? inflightKey(chain.id, address, label) : ''

  async function loadQuote() {
    if (!address) return
    setError('')
    try {
      setQuote(await quoteWrite(client, chain.id, address, draft))
    } catch (err) {
      setError(explainError(err))
    }
  }

  useEffect(() => {
    void loadQuote()
    if (!key) return
    const hash = readInflight(key)
    if (!hash) return
    let cancel = false
    void client.getTransaction({ hash }).then((tx) => {
      if (cancel) return
      if (!tx) setStuck(hash)
      else if (tx.blockNumber) {
        void client.getTransactionReceipt({ hash }).then((receipt) => {
          clearInflight(key)
          onDone(outcomeText(executionOutcome(receipt.logs)))
        })
      }
    }).catch(() => {
      if (!cancel) setStuck(hash)
    })
    return () => {
      cancel = true
    }
    // 打开抽屉时报价并接上未完成的交易
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, draft.title])

  async function sign() {
    if (!address || !quote) return
    setBusy(true)
    setError('')
    try {
      const fresh = await quoteWrite(client, chain.id, address, draft)
      setQuote(fresh)
      if (fresh.balance < fresh.reserve) throw new Error('余额不足以支付燃料上限')
      const wallet = await getWalletClient(config)
      if (!wallet) throw new Error('没有可用的钱包')
      if (await wallet.getChainId() !== chain.id) throw new Error('请先把钱包切换到当前网络')
      const hash = await sendTransaction(config, {
        account: address,
        to: draft.to,
        data: draft.data,
        value: draft.value,
        gas: fresh.gasLimit,
        gasPrice: fresh.gasPrice,
        type: 'legacy',
        chainId: chain.id,
      })
      writeInflight(key, hash)
      const receipt = await client.waitForTransactionReceipt({ hash })
      clearInflight(key)
      const outcome = executionOutcome(receipt.logs)
      const link = explorerTx(chain.blockExplorers?.default.url, hash)
      onDone(`${outcomeText(outcome)}${link ? ` ${link}` : ''}`)
    } catch (err) {
      setError(explainError(err))
    } finally {
      setBusy(false)
    }
  }

  async function copyUnsigned() {
    if (!address || !quote) return
    const nonce = await client.getTransactionCount({ address, blockTag: 'pending' })
    const text = JSON.stringify({
      chainId: chain.id,
      nonce: nonce.toString(),
      to: draft.to,
      value: draft.value.toString(),
      data: draft.data,
      gas: quote.gasLimit.toString(),
      gasPrice: quote.gasPrice.toString(),
    }, null, 2)
    await navigator.clipboard.writeText(text)
    setCopied('已复制未签名内容')
  }

  const symbol = chain.nativeCurrency.symbol
  return (
    <Drawer title={draft.title} onClose={onClose}>
      <p className="chain-line">网络 {chain.name} · {chain.id}</p>
      {draft.rows.map((row) => (
        <div key={row.label} className="row">
          <span>{row.label}</span>
          {row.value.startsWith('0x') && row.value.length === 42
            ? <FullAddress chainId={chain.id} address={row.value} />
            : <strong className="wrap">{row.value}</strong>}
        </div>
      ))}
      {draft.notice ? <Note>{draft.notice}</Note> : null}
      {quote?.preflight === 'revert' ? <p className="warn">预检回退：{quote.preflightMessage}。仍可以继续提交。</p> : null}
      {quote?.preflight === 'unavailable' ? <p className="warn">预检未完成。仍可以继续提交。</p> : null}
      {quote?.preflight === 'ok' ? <p className="ok">预检通过</p> : null}
      {quote ? (
        <div className="fee">
          <div>气价 {formatGwei(quote.gasPrice)}</div>
          <div>燃料上限 {quote.gasLimit.toString()}</div>
          <div>签名时至少需要 {formatAmount(quote.reserve)} {symbol}</div>
          <div>当前余额 {formatAmount(quote.balance)} {symbol}</div>
          <div>未使用的燃料会退回</div>
        </div>
      ) : <p>正在估算燃料…</p>}
      {stuck ? (
        <button type="button" onClick={() => { clearInflight(key); setStuck(null) }}>
          节点里查不到 {stuck.slice(0, 10)}…，清除未完成状态
        </button>
      ) : null}
      {error ? <p className="warn">{error}</p> : null}
      {copied ? <p className="ok">{copied}</p> : null}
      <div className="actions">
        <button type="button" className="primary" disabled={!address || !quote || busy || quote.balance < quote.reserve} onClick={() => void sign()}>
          {busy ? '等待钱包…' : '签名'}
        </button>
        <button type="button" onClick={() => void copyUnsigned()}>复制未签名内容</button>
      </div>
    </Drawer>
  )
}
