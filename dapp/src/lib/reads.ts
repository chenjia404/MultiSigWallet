import type { Abi, Address, PublicClient } from 'viem'
import { MULTICALL3, erc20Abi, multicall3Abi, walletAbi } from '../contracts/abi'
import { collectPending } from './pending'

type Client = Pick<PublicClient, 'multicall' | 'readContract' | 'getBalance' | 'getBytecode'>

type ContractCall = {
  address: Address
  abi: Abi
  functionName: string
  args?: readonly unknown[]
}

export type CardRead = {
  address: Address
  balance: bigint | null
  required: number | null
  maxWithdraw: bigint | null
}

export type TxRecord = {
  id: bigint
  destination: Address
  value: bigint
  data: `0x${string}`
  executed: boolean
  confirmationCount?: number
  mine?: boolean
}

async function batched(client: Client, contracts: ContractCall[]) {
  try {
    return await client.multicall({ allowFailure: true, contracts: contracts as never })
  } catch {
    return Promise.all(contracts.map(async (contract) => {
      try {
        const result = await client.readContract(contract as never)
        return { status: 'success' as const, result }
      } catch (error) {
        return { status: 'failure' as const, error }
      }
    }))
  }
}

export async function readWalletCards(client: Client, addresses: Address[]): Promise<CardRead[]> {
  if (!addresses.length) return []
  const contracts = addresses.flatMap((address) => [
    { address: MULTICALL3, abi: multicall3Abi, functionName: 'getEthBalance' as const, args: [address] as const },
    { address, abi: walletAbi, functionName: 'required' as const },
    { address, abi: walletAbi, functionName: 'calcMaxWithdraw' as const },
  ])
  let rows: CardRead[]
  try {
    const results = await client.multicall({ allowFailure: true, contracts })
    rows = addresses.map((address, index) => {
      const balance = results[index * 3]
      const required = results[index * 3 + 1]
      const maxWithdraw = results[index * 3 + 2]
      return {
        address,
        balance: balance.status === 'success' ? (balance.result as bigint) : null,
        required: required.status === 'success' ? Number(required.result) : null,
        maxWithdraw: maxWithdraw.status === 'success' ? (maxWithdraw.result as bigint) : null,
      }
    })
  } catch {
    rows = await Promise.all(addresses.map(async (address) => {
      const [balance, required, maxWithdraw] = await Promise.all([
        client.getBalance({ address }).catch(() => null),
        client.readContract({ address, abi: walletAbi, functionName: 'required' }).catch(() => null),
        client.readContract({ address, abi: walletAbi, functionName: 'calcMaxWithdraw' }).catch(() => null),
      ])
      return {
        address,
        balance,
        required: required === null ? null : Number(required),
        maxWithdraw,
      }
    }))
  }
  return rows
}

export type WalletDetail = {
  balance: bigint | null
  required: number | null
  dailyLimit: bigint | null
  lastDay: bigint | null
  spentToday: bigint | null
  maxWithdraw: bigint | null
  owners: Address[]
  transactionCount: bigint
  isOwner: boolean | null
  tokens: { address: Address; balance: bigint | null }[]
}

export async function readWalletDetail(
  client: Client,
  wallet: Address,
  account: Address | undefined,
  tokens: Address[],
): Promise<WalletDetail> {
  const calls: ContractCall[] = [
    { address: MULTICALL3, abi: multicall3Abi, functionName: 'getEthBalance', args: [wallet] },
    { address: wallet, abi: walletAbi, functionName: 'required' },
    { address: wallet, abi: walletAbi, functionName: 'dailyLimit' },
    { address: wallet, abi: walletAbi, functionName: 'lastDay' },
    { address: wallet, abi: walletAbi, functionName: 'spentToday' },
    { address: wallet, abi: walletAbi, functionName: 'calcMaxWithdraw' },
    { address: wallet, abi: walletAbi, functionName: 'getOwners' },
    { address: wallet, abi: walletAbi, functionName: 'transactionCount' },
  ]
  if (account) calls.push({ address: wallet, abi: walletAbi, functionName: 'isOwner', args: [account] })
  for (const token of tokens) {
    calls.push({ address: token, abi: erc20Abi, functionName: 'balanceOf', args: [wallet] })
  }
  const results = await batched(client, calls)
  const value = <T,>(index: number): T | null => (results[index]?.status === 'success' ? (results[index].result as T) : null)
  const ownerStart = account ? 9 : 8
  return {
    balance: value<bigint>(0),
    required: value<bigint>(1) === null ? null : Number(value<bigint>(1)),
    dailyLimit: value<bigint>(2),
    lastDay: value<bigint>(3),
    spentToday: value<bigint>(4),
    maxWithdraw: value<bigint>(5),
    owners: value<Address[]>(6) ?? [],
    transactionCount: value<bigint>(7) ?? 0n,
    isOwner: account ? value<boolean>(8) : null,
    tokens: tokens.map((address, index) => ({
      address,
      balance: value<bigint>(ownerStart + index),
    })),
  }
}

const PAGE = 20
const PENDING_PAGE = 10
const MAX_SCAN = 100

async function readTransactionBatch(client: Client, wallet: Address, ids: bigint[]): Promise<TxRecord[]> {
  const contracts = ids.map((id) => ({
    address: wallet,
    abi: walletAbi,
    functionName: 'transactions' as const,
    args: [id] as const,
  }))
  const results = await batched(client, contracts)
  return ids.map((id, index) => {
    const row = results[index]
    if (row?.status !== 'success') {
      return { id, destination: '0x0000000000000000000000000000000000000000', value: 0n, data: '0x', executed: true }
    }
    const [destination, value, data, executed] = row.result as readonly [Address, bigint, `0x${string}`, boolean]
    return { id, destination, value, data, executed }
  })
}

export async function readRecent(client: Client, wallet: Address, pageSize = 10): Promise<TxRecord[]> {
  const count = await client.readContract({ address: wallet, abi: walletAbi, functionName: 'transactionCount' })
  const ids: bigint[] = []
  for (let offset = 0n; offset < BigInt(pageSize) && offset < count; offset += 1n) ids.push(count - 1n - offset)
  return readTransactionBatch(client, wallet, ids)
}

/** 从最新编号往回找未执行交易，每 20 笔一次 Multicall。 */
export async function readPending(client: Client, wallet: Address, account?: Address): Promise<TxRecord[]> {
  const count = await client.readContract({ address: wallet, abi: walletAbi, functionName: 'transactionCount' })
  const scanned: TxRecord[] = []
  let cursor = count
  while (scanned.length < MAX_SCAN && cursor > 0n && collectPending(scanned).length < PENDING_PAGE) {
    const ids: bigint[] = []
    while (ids.length < PAGE && scanned.length + ids.length < MAX_SCAN && cursor > 0n) {
      cursor -= 1n
      ids.push(cursor)
    }
    if (!ids.length) break
    scanned.push(...await readTransactionBatch(client, wallet, ids))
  }
  const pending = collectPending(scanned, PENDING_PAGE, MAX_SCAN).filter((tx) => tx.destination !== '0x0000000000000000000000000000000000000000')
  if (!pending.length) return []
  const contracts = pending.flatMap((tx) => {
    const calls: ContractCall[] = [
      { address: wallet, abi: walletAbi, functionName: 'getConfirmationCount', args: [tx.id] },
    ]
    if (account) calls.push({ address: wallet, abi: walletAbi, functionName: 'confirmations', args: [tx.id, account] })
    return calls
  })
  const results = await batched(client, contracts)
  const step = account ? 2 : 1
  return pending.map((tx, index) => ({
    ...tx,
    confirmationCount: results[index * step]?.status === 'success' ? Number(results[index * step].result) : 0,
    mine: account ? results[index * step + 1]?.status === 'success' && Boolean(results[index * step + 1].result) : undefined,
  }))
}

export type TxDetail = TxRecord & {
  confirmations: Address[]
  required: number
  maxWithdraw: bigint
}

export async function readTransaction(client: Client, wallet: Address, id: bigint, account?: Address): Promise<TxDetail> {
  const contracts: ContractCall[] = [
    { address: wallet, abi: walletAbi, functionName: 'transactions', args: [id] },
    { address: wallet, abi: walletAbi, functionName: 'getConfirmationCount', args: [id] },
    { address: wallet, abi: walletAbi, functionName: 'getConfirmations', args: [id] },
    { address: wallet, abi: walletAbi, functionName: 'required' },
    { address: wallet, abi: walletAbi, functionName: 'calcMaxWithdraw' },
  ]
  if (account) contracts.push({ address: wallet, abi: walletAbi, functionName: 'confirmations', args: [id, account] })
  const results = await batched(client, contracts)
  if (results[0]?.status !== 'success') throw new Error('读不到这笔交易')
  const [destination, value, data, executed] = results[0].result as readonly [Address, bigint, `0x${string}`, boolean]
  return {
    id,
    destination,
    value,
    data,
    executed,
    confirmationCount: results[1]?.status === 'success' ? Number(results[1].result) : 0,
    confirmations: results[2]?.status === 'success' ? (results[2].result as Address[]) : [],
    mine: account ? results[5]?.status === 'success' && Boolean(results[5].result) : undefined,
    required: results[3]?.status === 'success' ? Number(results[3].result) : 0,
    maxWithdraw: results[4]?.status === 'success' ? (results[4].result as bigint) : 0n,
  }
}

export async function assertMultisig(client: Client, address: Address): Promise<void> {
  const code = await client.getBytecode({ address })
  if (!code || code === '0x') throw new Error('这个地址上没有合约')
  try {
    const max = await client.readContract({ address, abi: walletAbi, functionName: 'MAX_OWNER_COUNT' })
    if (max !== 50n) throw new Error('这不是本应用使用的多签合约')
  } catch (error) {
    if (error instanceof Error && error.message.includes('多签')) throw error
    throw new Error('这不是本应用使用的多签合约')
  }
}

export async function readTokenMeta(client: Client, token: Address): Promise<{ name: string; symbol: string; decimals: number }> {
  const results = await batched(client, [
    { address: token, abi: erc20Abi, functionName: 'name' },
    { address: token, abi: erc20Abi, functionName: 'symbol' },
    { address: token, abi: erc20Abi, functionName: 'decimals' },
  ])
  if (results.some((item) => item.status !== 'success')) throw new Error('读不到这枚代币的名称或精度')
  return {
    name: String(results[0].result),
    symbol: String(results[1].result),
    decimals: Number(results[2].result),
  }
}

export function sameInner(left: { destination: Address; value: bigint; data: `0x${string}` }, right: { destination: Address; value: bigint; data: `0x${string}` }): boolean {
  return left.destination.toLowerCase() === right.destination.toLowerCase()
    && left.value === right.value
    && left.data.toLowerCase() === right.data.toLowerCase()
}
