import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { encodeDeployData, type Address, type Hex } from 'viem'
import { useAccount, useConfig } from 'wagmi'
import { getWalletClient, sendTransaction } from 'wagmi/actions'
import { factoryAbi, walletAbi } from '../contracts/abi'
import { explainError } from '../lib/errors'
import { deployGasLimit } from '../lib/gas'
import { instantiationFromLogs } from '../lib/multisig'
import { assertMultisig } from '../lib/reads'
import { parseAmount } from '../lib/drafts'
import { validateOwners } from '../lib/validate'
import { factoryFor, setFactory, upsertWallet } from '../storage/db'
import { useAppContext } from '../wallet/provider'
import { Field, Note } from '../components/ui'

export function CreatePage() {
  const { chain, client } = useAppContext()
  const { address } = useAccount()
  const config = useConfig()
  const navigate = useNavigate()
  const [name, setName] = useState('多签')
  const [owners, setOwners] = useState<string[]>([''])
  const [required, setRequired] = useState(1)
  const [limit, setLimit] = useState('0')
  const [importAddress, setImportAddress] = useState('')
  const [factoryCode, setFactoryCode] = useState<boolean | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const factory = factoryFor(chain.id)
  const symbol = chain.nativeCurrency.symbol

  useEffect(() => {
    if (address) setOwners((current) => current[0] ? current : [address])
  }, [address])

  useEffect(() => {
    if (!factory) {
      setFactoryCode(false)
      return
    }
    void client.getBytecode({ address: factory }).then((code) => {
      setFactoryCode(Boolean(code && code !== '0x'))
    }).catch(() => setFactoryCode(false))
  }, [client, factory])

  function ownerError() {
    return validateOwners(owners.map((item) => item.trim()).filter(Boolean), required)
  }

  async function importWallet() {
    setError('')
    try {
      const { parseAddress } = await import('../lib/validate')
      const parsed = parseAddress(importAddress)
      if (!parsed) throw new Error('地址无效')
      await assertMultisig(client, parsed)
      upsertWallet({ chainId: chain.id, address: parsed, name: name.trim() || '多签' })
      navigate(`/wallet/${parsed}`)
    } catch (err) {
      setError(explainError(err))
    }
  }

  async function broadcast(data: Hex, to?: Address) {
    if (!address) throw new Error('请先连接钱包')
    const wallet = await getWalletClient(config)
    if (!wallet) throw new Error('没有可用的钱包')
    if (await wallet.getChainId() !== chain.id) throw new Error('请先把钱包切换到当前网络')
    const onchain = await client.getChainId()
    if (onchain !== chain.id) throw new Error(`节点返回的链是 ${onchain}`)
    const gasPrice = await client.getGasPrice()
    const estimate = await client.estimateGas({ account: address, to, data })
    const hash = await sendTransaction(config, {
      account: address,
      to,
      data,
      gas: deployGasLimit(estimate),
      gasPrice,
      type: 'legacy',
      chainId: chain.id,
    })
    return client.waitForTransactionReceipt({ hash })
  }

  async function deployFactory() {
    setBusy(true)
    setError('')
    try {
      const { factoryBytecode } = await import('../contracts/factoryBytecode')
      const data = encodeDeployData({ abi: factoryAbi, bytecode: factoryBytecode })
      const receipt = await broadcast(data)
      if (!receipt.contractAddress) throw new Error('没有拿到工厂地址')
      setFactory(chain.id, receipt.contractAddress)
      setFactoryCode(true)
    } catch (err) {
      setError(explainError(err))
    } finally {
      setBusy(false)
    }
  }

  async function createWallet(mode: 'factory' | 'direct') {
    const message = ownerError()
    if (message) {
      setError(message)
      return
    }
    const daily = parseAmount(limit || '0', chain.nativeCurrency.decimals)
    if (typeof daily === 'string') {
      setError(daily)
      return
    }
    const parsedOwners = owners.map((item) => item.trim()).filter(Boolean) as Address[]
    setBusy(true)
    setError('')
    try {
      const { getAddress } = await import('viem')
      const checksummed = parsedOwners.map((item) => getAddress(item))
      let deployed: Address
      if (mode === 'factory') {
        if (!factory || !factoryCode) throw new Error('工厂还不可用')
        const { encodeFactoryCreate } = await import('../lib/multisig')
        const data = encodeFactoryCreate(checksummed, BigInt(required), daily)
        const receipt = await broadcast(data, factory)
        const created = instantiationFromLogs(receipt.logs)
        if (!created) throw new Error('工厂日志里没有新钱包地址')
        deployed = created
      } else {
        const { walletBytecode } = await import('../contracts/walletBytecode')
        const data = encodeDeployData({
          abi: walletAbi,
          bytecode: walletBytecode,
          args: [checksummed, BigInt(required), daily],
        })
        const receipt = await broadcast(data)
        if (!receipt.contractAddress) throw new Error('没有拿到钱包地址')
        deployed = receipt.contractAddress
      }
      upsertWallet({ chainId: chain.id, address: deployed, name: name.trim() || '多签' })
      navigate(`/wallet/${deployed}`)
    } catch (err) {
      setError(explainError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section>
      <h1>添加多签</h1>
      <Field label="名称">
        <input value={name} onChange={(event) => setName(event.target.value)} />
      </Field>
      <h2>导入已有</h2>
      <Field label="合约地址">
        <input value={importAddress} onChange={(event) => setImportAddress(event.target.value)} placeholder="0x" />
      </Field>
      <button type="button" className="primary" onClick={() => void importWallet()}>导入</button>
      <h2>创建新的</h2>
      <Note>所有者 1 到 50 个，不能重复，也不能是零地址。确认数在 1 和人数之间。</Note>
      {owners.map((owner, index) => (
        <Field key={index} label={`所有者 ${index + 1}`}>
          <input value={owner} onChange={(event) => setOwners(owners.map((item, itemIndex) => itemIndex === index ? event.target.value : item))} />
        </Field>
      ))}
      <button type="button" onClick={() => setOwners([...owners, ''])}>增加所有者</button>
      <Field label="确认数">
        <input type="number" min={1} value={required} onChange={(event) => setRequired(Number(event.target.value))} />
      </Field>
      <Field label={`每日限额（${symbol}）`}>
        <input value={limit} onChange={(event) => setLimit(event.target.value)} inputMode="decimal" />
      </Field>
      <p>工厂 {factory ? `${factory.slice(0, 8)}… ${factoryCode ? '链上已有代码' : '链上没有代码'}` : '尚未配置'}</p>
      {ownerError() ? <p className="warn">{ownerError()}</p> : null}
      {error ? <p className="warn">{error}</p> : null}
      <div className="stack">
        <button type="button" disabled={busy || !factoryCode} onClick={() => void createWallet('factory')}>通过工厂创建</button>
        <button type="button" disabled={busy} onClick={() => void deployFactory()}>部署工厂</button>
        <button type="button" disabled={busy} onClick={() => void createWallet('direct')}>直接部署钱包</button>
      </div>
    </section>
  )
}
