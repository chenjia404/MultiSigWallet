import { useState } from 'react'
import { removeBook, upsertBook, useDb } from '../storage/db'
import { parseAddress } from '../lib/validate'
import { useAppContext } from '../wallet/provider'
import { Field, FullAddress } from '../components/ui'

export function AddressBookPage() {
  const db = useDb()
  const { chain } = useAppContext()
  const entries = db.book.filter((item) => item.chainId === chain.id)
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [error, setError] = useState('')

  function save() {
    const parsed = parseAddress(address)
    if (!parsed) {
      setError('地址无效')
      return
    }
    if (!name.trim()) {
      setError('请填写名称')
      return
    }
    upsertBook({ chainId: chain.id, address: parsed, name: name.trim() })
    setName('')
    setAddress('')
    setError('')
  }

  return (
    <section>
      <h1>地址</h1>
      <Field label="名称"><input value={name} onChange={(event) => setName(event.target.value)} /></Field>
      <Field label="地址"><input value={address} onChange={(event) => setAddress(event.target.value)} placeholder="0x" /></Field>
      {error ? <p className="warn">{error}</p> : null}
      <button type="button" className="primary" onClick={save}>保存</button>
      {entries.map((entry) => (
        <article key={entry.address} className="card">
          <FullAddress chainId={chain.id} address={entry.address} />
          <button type="button" onClick={() => removeBook(chain.id, entry.address)}>删除</button>
        </article>
      ))}
    </section>
  )
}
