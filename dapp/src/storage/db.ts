import { useSyncExternalStore } from 'react'
import { getAddress, isAddress, type Abi, type Address } from 'viem'
import { DEFAULT_QKI_RPCS, QKI_ID } from '../config/chains'
import { parseLegacyConfig } from '../lib/legacy'

const KEY = 'qki-multisig:v1'

export type WalletRecord = { chainId: number; address: Address; name: string }
export type TokenRecord = {
  chainId: number
  wallet: Address
  address: Address
  name: string
  symbol: string
  decimals: number
}
export type BookRecord = { chainId: number; address: Address; name: string }
export type AbiRecord = { chainId: number; address: Address; name: string; abi: Abi }
export type Snapshot = {
  chainId: number
  address: Address
  balance: string
  required: string
  maxWithdraw: string
  at: number
}
export type CustomChain = {
  id: number
  name: string
  symbol: string
  decimals: number
  rpcUrls: string[]
  explorer: string
}

type Db = {
  wallets: WalletRecord[]
  tokens: TokenRecord[]
  book: BookRecord[]
  abis: AbiRecord[]
  snapshots: Snapshot[]
  factories: { chainId: number; address: Address }[]
  rpcOverrides: { chainId: number; urls: string[] }[]
  customChains: CustomChain[]
  activeChainId: number
}

const empty = (): Db => ({
  wallets: [],
  tokens: [],
  book: [],
  abis: [],
  snapshots: [],
  factories: [],
  rpcOverrides: [],
  customChains: [],
  activeChainId: QKI_ID,
})

function keepAddress(value: unknown): Address | null {
  return typeof value === 'string' && isAddress(value) ? getAddress(value) : null
}

function load(): Db {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return empty()
    const data = JSON.parse(raw) as Partial<Db>
    const base = empty()
    return {
      ...base,
      ...data,
      wallets: (data.wallets ?? []).flatMap((item) => {
        const address = keepAddress(item.address)
        return address ? [{ ...item, address }] : []
      }),
      tokens: (data.tokens ?? []).flatMap((item) => {
        const wallet = keepAddress(item.wallet)
        const address = keepAddress(item.address)
        return wallet && address ? [{ ...item, wallet, address }] : []
      }),
      book: (data.book ?? []).flatMap((item) => {
        const address = keepAddress(item.address)
        return address ? [{ ...item, address }] : []
      }),
      abis: data.abis ?? [],
      snapshots: (data.snapshots ?? []).flatMap((item) => {
        const address = keepAddress(item.address)
        return address ? [{ ...item, address }] : []
      }),
      factories: (data.factories ?? []).flatMap((item) => {
        const address = keepAddress(item.address)
        return address ? [{ ...item, address }] : []
      }),
      rpcOverrides: data.rpcOverrides ?? [],
      customChains: data.customChains ?? [],
      activeChainId: data.activeChainId || QKI_ID,
    }
  } catch {
    return empty()
  }
}

let state: Db = typeof localStorage === 'undefined' ? empty() : load()
const listeners = new Set<() => void>()

function emit() {
  localStorage.setItem(KEY, JSON.stringify(state))
  listeners.forEach((listener) => listener())
}

function update(patch: (db: Db) => Db) {
  state = patch(state)
  emit()
}

export function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getState() {
  return state
}

export function useDb() {
  return useSyncExternalStore(subscribe, getState, getState)
}

export function setActiveChain(chainId: number) {
  update((db) => ({ ...db, activeChainId: chainId }))
}

export function rpcUrlsFor(chainId: number, fallback: string[]): string[] {
  return state.rpcOverrides.find((item) => item.chainId === chainId)?.urls ?? fallback
}

export function setRpcUrls(chainId: number, urls: string[]) {
  const clean = urls.map((url) => url.trim()).filter(Boolean)
  update((db) => ({
    ...db,
    rpcOverrides: [...db.rpcOverrides.filter((item) => item.chainId !== chainId), { chainId, urls: clean }],
  }))
}

export function factoryFor(chainId: number): Address | null {
  return state.factories.find((item) => item.chainId === chainId)?.address ?? null
}

export function setFactory(chainId: number, address: Address) {
  update((db) => ({
    ...db,
    factories: [...db.factories.filter((item) => item.chainId !== chainId), { chainId, address }],
  }))
}

export function upsertWallet(record: WalletRecord) {
  update((db) => {
    const rest = db.wallets.filter((item) => !(item.chainId === record.chainId && item.address === record.address))
    return { ...db, wallets: [...rest, record] }
  })
}

export function removeWallet(chainId: number, address: Address) {
  update((db) => ({
    ...db,
    wallets: db.wallets.filter((item) => !(item.chainId === chainId && item.address === address)),
    tokens: db.tokens.filter((item) => !(item.chainId === chainId && item.wallet === address)),
    snapshots: db.snapshots.filter((item) => !(item.chainId === chainId && item.address === address)),
  }))
}

export function saveSnapshot(snapshot: Snapshot) {
  update((db) => ({
    ...db,
    snapshots: [
      ...db.snapshots.filter((item) => !(item.chainId === snapshot.chainId && item.address === snapshot.address)),
      snapshot,
    ],
  }))
}

export function upsertToken(record: TokenRecord) {
  update((db) => ({
    ...db,
    tokens: [
      ...db.tokens.filter((item) => !(item.chainId === record.chainId && item.wallet === record.wallet && item.address === record.address)),
      record,
    ],
  }))
}

export function removeToken(chainId: number, wallet: Address, address: Address) {
  update((db) => ({
    ...db,
    tokens: db.tokens.filter((item) => !(item.chainId === chainId && item.wallet === wallet && item.address === address)),
  }))
}

export function upsertBook(record: BookRecord) {
  update((db) => ({
    ...db,
    book: [...db.book.filter((item) => !(item.chainId === record.chainId && item.address === record.address)), record],
  }))
}

export function removeBook(chainId: number, address: Address) {
  update((db) => ({
    ...db,
    book: db.book.filter((item) => !(item.chainId === chainId && item.address === address)),
  }))
}

export function bookName(chainId: number, address: Address): string | undefined {
  return state.book.find((item) => item.chainId === chainId && item.address === address)?.name
}

export function upsertAbi(record: AbiRecord) {
  update((db) => ({
    ...db,
    abis: [...db.abis.filter((item) => !(item.chainId === record.chainId && item.address === record.address)), record],
  }))
}

export function abiFor(chainId: number, address: Address): Abi | undefined {
  return state.abis.find((item) => item.chainId === chainId && item.address === address)?.abi
}

export function addCustomChain(chain: CustomChain) {
  update((db) => ({
    ...db,
    customChains: [...db.customChains.filter((item) => item.id !== chain.id), chain],
    activeChainId: chain.id,
  }))
}

export function removeCustomChain(id: number) {
  update((db) => ({
    ...db,
    customChains: db.customChains.filter((item) => item.id !== id),
    activeChainId: db.activeChainId === id ? QKI_ID : db.activeChainId,
  }))
}

export function importLegacy(raw: string, chainId: number) {
  const parsed = parseLegacyConfig(raw)
  update((db) => {
    let next = db
    for (const wallet of parsed.wallets) {
      const rest = next.wallets.filter((item) => !(item.chainId === chainId && item.address === wallet.address))
      next = { ...next, wallets: [...rest, { chainId, address: wallet.address, name: wallet.name }] }
    }
    for (const owner of parsed.owners) {
      const rest = next.book.filter((item) => !(item.chainId === chainId && item.address === owner.address))
      next = { ...next, book: [...rest, { chainId, address: owner.address, name: owner.name }] }
    }
    for (const entry of parsed.book) {
      const rest = next.book.filter((item) => !(item.chainId === chainId && item.address === entry.address))
      next = { ...next, book: [...rest, { chainId, ...entry }] }
    }
    for (const token of parsed.tokens) {
      const rest = next.tokens.filter((item) => !(item.chainId === chainId && item.wallet === token.wallet && item.address === token.address))
      next = { ...next, tokens: [...rest, { chainId, ...token }] }
    }
    for (const abi of parsed.abis) {
      const rest = next.abis.filter((item) => !(item.chainId === chainId && item.address === abi.address))
      next = { ...next, abis: [...rest, { chainId, ...abi }] }
    }
    return next
  })
  return parsed
}

export function exportCurrent(chainId: number): string {
  const wallets: Record<string, unknown> = {}
  for (const wallet of state.wallets.filter((item) => item.chainId === chainId)) {
    const owners: Record<string, string> = {}
    for (const entry of state.book.filter((item) => item.chainId === chainId)) owners[entry.address] = entry.name
    const tokens: Record<string, unknown> = {}
    for (const token of state.tokens.filter((item) => item.chainId === chainId && item.wallet === wallet.address)) {
      tokens[token.address] = { name: token.name, symbol: token.symbol, decimals: token.decimals }
    }
    wallets[wallet.address] = { name: wallet.name, owners, tokens }
  }
  const addressBook: Record<string, string> = {}
  for (const entry of state.book.filter((item) => item.chainId === chainId)) addressBook[entry.address] = entry.name
  const abis: Record<string, { name: string; abi: Abi }> = {}
  for (const entry of state.abis.filter((item) => item.chainId === chainId)) {
    abis[entry.address] = { name: entry.name, abi: entry.abi }
  }
  return JSON.stringify({ wallets, addressBook, abis }, null, 2)
}

export function qkiRpcUrls(): string[] {
  return rpcUrlsFor(QKI_ID, DEFAULT_QKI_RPCS)
}
