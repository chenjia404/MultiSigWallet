import { useEffect, useState } from 'react'
import { isHex, type Hex } from 'viem'
import { insecureRpc } from '../config/chains'
import { explainError } from '../lib/errors'
import { exportCurrent, factoryFor, importLegacy, removeCustomChain, setFactory, setRpcUrls, useDb, addCustomChain, qkiRpcUrls } from '../storage/db'
import { parseAddress } from '../lib/validate'
import { useAppContext } from '../wallet/provider'
import { Field, Note } from '../components/ui'

export function SettingsPage() {
  const db = useDb()
  const { chain, client } = useAppContext()
  const [rpc, setRpc] = useState((chain.id === db.activeChainId ? chain.rpcUrls.default.http : qkiRpcUrls()).join('\n'))
  const [factory, setFactoryText] = useState(factoryFor(chain.id) ?? '')
  const [legacy, setLegacy] = useState('')
  const [raw, setRaw] = useState('')
  const [chainName, setChainName] = useState('')
  const [chainId, setChainId] = useState('')
  const [symbol, setSymbol] = useState('')
  const [decimals, setDecimals] = useState('18')
  const [customRpc, setCustomRpc] = useState('')
  const [explorer, setExplorer] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    setRpc(chain.rpcUrls.default.http.join('\n'))
    setFactoryText(factoryFor(chain.id) ?? '')
  }, [chain])

  function saveRpc() {
    const urls = rpc.split(/[\n,]/).map((item) => item.trim()).filter(Boolean)
    if (!urls.length) {
      setError('至少填写一个 RPC')
      return
    }
    setRpcUrls(chain.id, urls)
    setMessage(insecureRpc(urls) ? '已保存。其中有不是 https 的地址。' : '已保存 RPC')
    setError('')
  }

  function saveFactory() {
    const parsed = parseAddress(factory)
    if (!parsed) {
      setError('工厂地址无效')
      return
    }
    setFactory(chain.id, parsed)
    setMessage('已保存工厂地址')
    setError('')
  }

  function importJson() {
    try {
      const parsed = importLegacy(legacy, chain.id)
      setMessage(`已导入 ${parsed.wallets.length} 个钱包`)
      setError('')
    } catch (err) {
      setError(explainError(err))
    }
  }

  function download() {
    const blob = new Blob([exportCurrent(chain.id)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `multisig-${chain.id}.json`
    link.click()
    URL.revokeObjectURL(url)
  }

  async function broadcast() {
    const value = raw.trim()
    if (!isHex(value) || value === '0x') {
      setError('请粘贴已签名的 raw transaction')
      return
    }
    try {
      const hash = await client.sendRawTransaction({ serializedTransaction: value as Hex })
      setMessage(`已广播 ${hash}`)
      setError('')
    } catch (err) {
      setError(explainError(err))
    }
  }

  function saveChain() {
    const id = Number(chainId)
    const places = Number(decimals)
    const urls = customRpc.split(/[\n,]/).map((item) => item.trim()).filter(Boolean)
    if (!chainName.trim() || !Number.isInteger(id) || id <= 0) {
      setError('请填写网络名称和链 ID')
      return
    }
    if (!symbol.trim() || !Number.isInteger(places) || places < 0) {
      setError('请填写符号和精度')
      return
    }
    if (!urls.length) {
      setError('请填写 RPC')
      return
    }
    addCustomChain({
      id,
      name: chainName.trim(),
      symbol: symbol.trim(),
      decimals: places,
      rpcUrls: urls,
      explorer: explorer.trim(),
    })
    setMessage(insecureRpc(urls) ? '已添加网络。RPC 不是 https。' : '已添加网络')
    setError('')
  }

  return (
    <section>
      <h1>设置</h1>
      <h2>{chain.name} RPC</h2>
      <Field label="每行一个地址">
        <textarea value={rpc} onChange={(event) => setRpc(event.target.value)} />
      </Field>
      {insecureRpc(rpc.split(/[\n,]/)) ? <Note>不是 https 的 RPC 可能被窃听。</Note> : null}
      <button type="button" onClick={saveRpc}>保存 RPC</button>
      <h2>工厂地址</h2>
      <Field label="当前网络的工厂">
        <input value={factory} onChange={(event) => setFactoryText(event.target.value)} placeholder="0x" />
      </Field>
      <button type="button" onClick={saveFactory}>保存工厂</button>
      <h2>添加网络</h2>
      <Field label="名称"><input value={chainName} onChange={(event) => setChainName(event.target.value)} /></Field>
      <Field label="链 ID"><input value={chainId} onChange={(event) => setChainId(event.target.value)} inputMode="numeric" /></Field>
      <Field label="符号"><input value={symbol} onChange={(event) => setSymbol(event.target.value)} /></Field>
      <Field label="精度"><input value={decimals} onChange={(event) => setDecimals(event.target.value)} inputMode="numeric" /></Field>
      <Field label="RPC"><textarea value={customRpc} onChange={(event) => setCustomRpc(event.target.value)} /></Field>
      <Field label="浏览器"><input value={explorer} onChange={(event) => setExplorer(event.target.value)} placeholder="https://" /></Field>
      <button type="button" onClick={saveChain}>添加</button>
      {db.customChains.map((item) => (
        <article key={item.id} className="card">
          <strong>{item.name}</strong>
          <p>{item.id}</p>
          <button type="button" onClick={() => removeCustomChain(item.id)}>删除</button>
        </article>
      ))}
      <h2>配置</h2>
      <Field label="导入旧版或本应用导出的 JSON">
        <textarea value={legacy} onChange={(event) => setLegacy(event.target.value)} />
      </Field>
      <div className="row-actions">
        <button type="button" onClick={importJson}>导入到当前网络</button>
        <button type="button" onClick={download}>导出</button>
      </div>
      <h2>高级</h2>
      <Field label="已签名 raw transaction">
        <textarea value={raw} onChange={(event) => setRaw(event.target.value)} />
      </Field>
      <button type="button" onClick={() => void broadcast()}>广播</button>
      {message ? <p className="ok">{message}</p> : null}
      {error ? <p className="warn">{error}</p> : null}
    </section>
  )
}
