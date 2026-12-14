import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { formatUnits, isHex, type Address } from 'viem'
import { useAccount, useConfig } from 'wagmi'
import { getWalletClient } from 'wagmi/actions'
import { SignDrawer } from '../components/SignDrawer'
import { Drawer, Field, FullAddress, Note, Qr, shareText } from '../components/ui'
import { useRefresh } from '../hooks/useRefresh'
import { adminSubmit, customSubmit, depositDraft, nativeSubmit, parseAmount, tokenSubmit } from '../lib/drafts'
import { explainError } from '../lib/errors'
import { formatAmount } from '../lib/format'
import { describeCalldata } from '../lib/multisig'
import type { Draft } from '../lib/quote'
import { readPending, readTokenMeta, readWalletDetail, type TxRecord, type WalletDetail } from '../lib/reads'
import { canRemoveOwner, parseAddress, requiredAfterRemove } from '../lib/validate'
import { abiFor, removeToken, upsertAbi, upsertToken, useDb } from '../storage/db'
import { useAppContext } from '../wallet/provider'

type FormName = 'deposit' | 'withdraw' | 'token' | 'custom' | 'add' | 'remove' | 'replace' | 'required' | 'limit' | 'add-token' | 'abi' | null

export function WalletPage() {
  const { address = '' } = useParams()
  const wallet = parseAddress(address)
  const db = useDb()
  const { chain, client } = useAppContext()
  const { address: account } = useAccount()
  const config = useConfig()
  const record = db.wallets.find((item) => item.chainId === chain.id && wallet && item.address === wallet)
  const tokens = db.tokens.filter((item) => item.chainId === chain.id && wallet && item.wallet === wallet)
  const [detail, setDetail] = useState<WalletDetail | null>(null)
  const [pending, setPending] = useState<TxRecord[]>([])
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [form, setForm] = useState<FormName>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [text, setText] = useState('')
  const [text2, setText2] = useState('')
  const [amount, setAmount] = useState('')
  const [data, setData] = useState('0x')
  const symbol = chain.nativeCurrency.symbol

  const load = useCallback(async () => {
    if (!wallet) return
    try {
      const [nextDetail, nextPending] = await Promise.all([
        readWalletDetail(client, wallet, account, tokens.map((item) => item.address)),
        readPending(client, wallet, account),
      ])
      setDetail(nextDetail)
      setPending(nextPending)
      setError('')
    } catch (err) {
      setError(explainError(err))
    }
  }, [account, client, tokens.map((item) => item.address).join(','), wallet])

  useEffect(() => { void load() }, [load])
  useRefresh(() => { void load() })
  useEffect(() => {
    const timer = window.setInterval(() => { void load() }, 15_000)
    return () => window.clearInterval(timer)
  }, [load])

  if (!wallet) return <p className="warn">地址无效</p>
  if (!record) return <p className="warn">这个网络下没有该钱包。<Link to="/new">去导入</Link></p>

  const isOwner = detail?.isOwner === true
  const locked = detail?.isOwner === false
  const required = detail?.required ?? 0
  const maxWithdraw = detail?.maxWithdraw ?? 0n

  function open(next: FormName) {
    setForm(next)
    setText('')
    setText2('')
    setAmount('')
    setData('0x')
    setError('')
  }

  function fail(value: Draft | string) {
    if (typeof value === 'string') setError(value)
    else {
      setDraft(value)
      setForm(null)
    }
  }

  function requireState(): string | null {
    if (!detail || detail.required === null || detail.maxWithdraw === null) return '还在读取钱包状态'
    if (!isOwner) return '当前账户不是所有者'
    return null
  }

  async function watchToken(token: Address, tokenSymbol: string, decimals: number) {
    try {
      const walletClient = await getWalletClient(config)
      await walletClient?.request({
        method: 'wallet_watchAsset',
        params: { type: 'ERC20', options: { address: token, symbol: tokenSymbol, decimals } },
      })
    } catch {
      // 钱包不支持时，代币仍保存在本机
    }
  }

  return (
    <section>
      <div className="hero">
        <div className="wallet-top">
          <div>
            <p className="eyebrow">多签钱包</p>
            <h1>{record.name}</h1>
          </div>
          <Qr text={wallet} />
        </div>
        <p className="balance">
          {detail ? formatAmount(detail.balance ?? 0n) : '…'}
          <small>{symbol}</small>
        </p>
        <p className="note">完整余额 {detail ? formatUnits(detail.balance ?? 0n, chain.nativeCurrency.decimals) : '读取中'}</p>
        <div className="stats">
          <div>
            <span>确认</span>
            <strong>{detail?.required ?? '…'}/{detail?.owners.length ?? '…'}</strong>
          </div>
          <div>
            <span>今日可提</span>
            <strong>{detail ? formatAmount(maxWithdraw) : '…'} {symbol}</strong>
          </div>
        </div>
        {detail ? (
          <p className="note">
            每日限额 {detail.dailyLimit === null ? '…' : formatAmount(detail.dailyLimit)} {symbol}
            {detail.lastDay ? `，${new Date((Number(detail.lastDay) + 86_400) * 1000).toLocaleString()} 重置` : ''}
          </p>
        ) : null}
        <FullAddress chainId={chain.id} address={wallet} />
        <div className="row-actions">
          <button type="button" className="ghost" onClick={() => void navigator.clipboard.writeText(wallet)}>复制</button>
          <button type="button" className="ghost" onClick={() => void shareText(wallet)}>分享</button>
          <button type="button" className="ghost" onClick={() => void load()}>刷新</button>
        </div>
      </div>
      {locked ? <p className="warn">当前账户不是所有者，只能存入和查看。</p> : null}
      {error ? <p className="warn">{error}</p> : null}
      {message ? <p className="ok">{message}</p> : null}
      <div className="stack">
        <button type="button" className="primary" onClick={() => open('deposit')}>存入 {symbol}</button>
        <button type="button" disabled={locked} onClick={() => open('withdraw')}>转出 {symbol}</button>
        <button type="button" disabled={locked} onClick={() => open('token')}>转出代币</button>
        <button type="button" disabled={locked} onClick={() => open('custom')}>自定义调用</button>
      </div>
      <h2>所有者</h2>
      <ul className="plain">
        {(detail?.owners ?? []).map((owner) => (
          <li key={owner}><FullAddress chainId={chain.id} address={owner} /></li>
        ))}
      </ul>
      <div className="stack">
        <button type="button" disabled={locked || (detail?.owners.length ?? 0) >= 50} onClick={() => open('add')}>添加所有者</button>
        <button type="button" disabled={locked || !canRemoveOwner(detail?.owners.length ?? 0)} onClick={() => open('remove')}>移除所有者</button>
        <button type="button" disabled={locked} onClick={() => open('replace')}>替换所有者</button>
        <button type="button" disabled={locked} onClick={() => open('required')}>修改确认数</button>
        <button type="button" disabled={locked} onClick={() => open('limit')}>修改每日限额</button>
      </div>
      {detail && !canRemoveOwner(detail.owners.length) ? <Note>只剩一名所有者时不能再移除。</Note> : null}
      <h2>代币</h2>
      {tokens.map((token) => {
        const balance = detail?.tokens.find((item) => item.address === token.address)?.balance
        return (
          <article key={token.address} className="card">
            <strong>{token.symbol}</strong>
            <p>{token.name}</p>
            <p>{balance === null || balance === undefined ? '…' : formatAmount(balance, token.decimals)} {token.symbol}</p>
            <button type="button" onClick={() => removeToken(chain.id, wallet, token.address)}>移除</button>
          </article>
        )
      })}
      <button type="button" onClick={() => open('add-token')}>添加代币</button>
      <h2>待确认</h2>
      {!pending.length ? <p className="note">没有待确认交易。</p> : null}
      {pending.map((tx) => (
        <Link key={tx.id.toString()} className="card" to={`/wallet/${wallet}/tx/${tx.id.toString()}`}>
          <strong>#{tx.id.toString()}</strong>
          <p>{describeCalldata(tx.data, tx.destination ? [abiFor(chain.id, tx.destination) ?? []] : [])}</p>
          <p>{tx.confirmationCount ?? 0}/{detail?.required ?? '?' } {tx.mine ? '你已确认' : '你未确认'}</p>
        </Link>
      ))}

      {form ? (
        <Drawer title="填写" onClose={() => setForm(null)}>
          {form === 'deposit' || form === 'withdraw' || form === 'limit' ? (
            <Field label={`数量（${symbol}）`}>
              <input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" />
            </Field>
          ) : null}
          {form === 'withdraw' || form === 'token' || form === 'custom' ? (
            <Field label="收款或目标地址">
              <input value={text} onChange={(event) => setText(event.target.value)} />
            </Field>
          ) : null}
          {form === 'token' ? (
            <Field label="数量">
              <input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" />
            </Field>
          ) : null}
          {form === 'token' || form === 'add-token' || form === 'abi' ? (
            <Field label="合约地址">
              <input value={text2 || (form === 'token' ? text2 : text)} onChange={(event) => (form === 'token' ? setText2(event.target.value) : setText(event.target.value))} />
            </Field>
          ) : null}
          {form === 'custom' ? (
            <>
              <Field label={`${symbol} 数量，没有就填 0`}>
                <input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" />
              </Field>
              <Field label="calldata">
                <textarea value={data} onChange={(event) => setData(event.target.value)} />
              </Field>
            </>
          ) : null}
          {form === 'add' || form === 'replace' ? (
            <Field label={form === 'add' ? '新所有者' : '新地址'}>
              <input value={text2} onChange={(event) => setText2(event.target.value)} />
            </Field>
          ) : null}
          {form === 'remove' || form === 'replace' ? (
            <Field label="现有所有者">
              <select value={text} onChange={(event) => setText(event.target.value)}>
                <option value="">选择</option>
                {(detail?.owners ?? []).map((owner) => <option key={owner} value={owner}>{owner}</option>)}
              </select>
            </Field>
          ) : null}
          {form === 'required' ? (
            <Field label="新的确认数">
              <input type="number" value={amount} onChange={(event) => setAmount(event.target.value)} />
            </Field>
          ) : null}
          {form === 'abi' ? (
            <Field label="ABI JSON">
              <textarea value={data} onChange={(event) => setData(event.target.value)} />
            </Field>
          ) : null}
          {form === 'remove' && text ? (
            <Note>移除后确认数将变为 {requiredAfterRemove(detail?.owners.length ?? 0, required)}。</Note>
          ) : null}
          <button type="button" className="primary" onClick={() => void submitForm()}>继续</button>
          {form === 'custom' ? <button type="button" onClick={() => open('abi')}>为地址保存 ABI</button> : null}
        </Drawer>
      ) : null}
      {draft ? (
        <SignDrawer
          draft={draft}
          label={draft.title}
          onClose={() => setDraft(null)}
          onDone={(textDone) => {
            setDraft(null)
            setMessage(textDone)
            void load()
          }}
        />
      ) : null}
    </section>
  )

  async function submitForm() {
    const blocked = form === 'deposit' || form === 'add-token' || form === 'abi' ? null : requireState()
    if (blocked) {
      setError(blocked)
      return
    }
    if (form === 'deposit') {
      const value = parseAmount(amount, chain.nativeCurrency.decimals)
      if (typeof value === 'string') return setError(value)
      setDraft(depositDraft(wallet!, value, symbol))
      setForm(null)
      return
    }
    if (form === 'withdraw') {
      const value = parseAmount(amount, chain.nativeCurrency.decimals)
      if (typeof value === 'string') return setError(value)
      return fail(nativeSubmit({ wallet: wallet!, to: text, amount: value, symbol, required, maxWithdraw, pending }))
    }
    if (form === 'token') {
      const token = parseAddress(text2)
      const known = tokens.find((item) => item.address === token)
      if (!token || !known) return setError('请先添加这枚代币，并填写收款地址')
      const value = parseAmount(amount, known.decimals)
      if (typeof value === 'string') return setError(value)
      return fail(tokenSubmit({
        wallet: wallet!, token, symbol: known.symbol, decimals: known.decimals, to: text, amount: value, required, maxWithdraw, pending,
      }))
    }
    if (form === 'custom') {
      const value = parseAmount(amount || '0', chain.nativeCurrency.decimals)
      if (typeof value === 'string') return setError(value)
      const target = parseAddress(text)
      const extra = target ? abiFor(chain.id, target) : undefined
      const summary = isHex(data.trim()) ? describeCalldata(data.trim() as `0x${string}`, extra ? [extra] : []) : '自定义调用'
      return fail(customSubmit({ wallet: wallet!, to: text, amount: value, data, symbol, required, maxWithdraw, pending, summary }))
    }
    if (form === 'add') {
      const owner = parseAddress(text2)
      if (!owner) return setError('新所有者地址无效')
      if (detail?.owners.some((item) => item === owner)) return setError('已经是所有者')
      return fail(adminSubmit({
        wallet: wallet!, functionName: 'addOwner', args: [owner], title: '添加所有者', action: '添加所有者',
        required, maxWithdraw, pending, rows: [{ label: '新所有者', value: owner }],
      }))
    }
    if (form === 'remove') {
      const owner = parseAddress(text)
      if (!owner) return setError('请选择所有者')
      if (!canRemoveOwner(detail?.owners.length ?? 0)) return setError('至少保留一名所有者')
      const next = requiredAfterRemove(detail?.owners.length ?? 0, required)
      return fail(adminSubmit({
        wallet: wallet!, functionName: 'removeOwner', args: [owner], title: '移除所有者',
        action: next === required ? '移除所有者' : `移除所有者，确认数将降为 ${next}`,
        required, maxWithdraw, pending, rows: [{ label: '所有者', value: owner }],
      }))
    }
    if (form === 'replace') {
      const owner = parseAddress(text)
      const next = parseAddress(text2)
      if (!owner || !next) return setError('地址无效')
      if (detail?.owners.some((item) => item === next)) return setError('新地址已经是所有者')
      return fail(adminSubmit({
        wallet: wallet!, functionName: 'replaceOwner', args: [owner, next], title: '替换所有者', action: '替换所有者',
        required, maxWithdraw, pending, rows: [{ label: '原所有者', value: owner }, { label: '新所有者', value: next }],
      }))
    }
    if (form === 'required') {
      const next = Number(amount)
      if (!Number.isInteger(next) || next < 1 || next > (detail?.owners.length ?? 0)) return setError('确认数超出范围')
      return fail(adminSubmit({
        wallet: wallet!, functionName: 'changeRequirement', args: [BigInt(next)], title: '修改确认数', action: `确认数改为 ${next}`,
        required, maxWithdraw, pending, rows: [{ label: '确认数', value: String(next) }],
      }))
    }
    if (form === 'limit') {
      const value = parseAmount(amount || '0', chain.nativeCurrency.decimals)
      if (typeof value === 'string') return setError(value)
      return fail(adminSubmit({
        wallet: wallet!, functionName: 'changeDailyLimit', args: [value], title: '修改每日限额', action: '修改每日限额',
        required, maxWithdraw, pending, rows: [{ label: '新限额', value: `${formatAmount(value)} ${symbol}` }],
      }))
    }
    if (form === 'add-token') {
      const token = parseAddress(text)
      if (!token) return setError('代币地址无效')
      try {
        const meta = await readTokenMeta(client, token)
        upsertToken({ chainId: chain.id, wallet: wallet!, address: token, ...meta })
        await watchToken(token, meta.symbol, meta.decimals)
        setForm(null)
        setMessage(`已添加 ${meta.symbol}`)
        void load()
      } catch (err) {
        setError(explainError(err))
      }
      return
    }
    if (form === 'abi') {
      const target = parseAddress(text)
      if (!target) return setError('地址无效')
      try {
        const abi = JSON.parse(data)
        if (!Array.isArray(abi)) throw new Error('ABI 需要是 JSON 数组')
        upsertAbi({ chainId: chain.id, address: target, name: '自定义', abi })
        setForm(null)
        setMessage('已保存 ABI')
      } catch (err) {
        setError(explainError(err))
      }
    }
  }
}
