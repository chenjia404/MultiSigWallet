import { parseUnits, type Address, type Hex } from 'viem'
import type { Draft } from './quote'
import { sameInner, type TxRecord } from './reads'
import { encodeErc20Transfer, encodeSubmit, encodeWalletCall, willExecuteNow } from './multisig'
import { destinationError, parseAddress } from './validate'

export function parseAmount(raw: string, decimals: number): bigint | string {
  const text = raw.trim()
  if (!text) return '请填写数量'
  try {
    return parseUnits(text, decimals)
  } catch {
    return '数量格式不正确'
  }
}

function duplicate(pending: TxRecord[], inner: { destination: Address; value: bigint; data: Hex }) {
  return pending.some((tx) => sameInner(tx, inner)) ? '待确认列表里已有一笔相同的目标、金额和数据。' : undefined
}

export function depositDraft(wallet: Address, amount: bigint, symbol: string): Draft {
  return {
    title: `存入 ${symbol}`,
    kind: 'native',
    willExecute: false,
    to: wallet,
    data: '0x',
    value: amount,
    inner: null,
    rows: [
      { label: '动作', value: `向多签转入 ${symbol}` },
      { label: '多签地址', value: wallet },
    ],
    notice: '这是普通转账，不需要其他所有者确认。',
  }
}

export function submitDraft(input: {
  wallet: Address
  destination: Address
  value: bigint
  data: Hex
  kind: Draft['kind']
  title: string
  action: string
  required: number
  maxWithdraw: bigint
  pending: TxRecord[]
  rows: { label: string; value: string }[]
}): Draft {
  const willExecute = willExecuteNow({
    data: input.data,
    value: input.value,
    maxWithdraw: input.maxWithdraw,
    required: input.required,
    confirmationCount: 0,
    alreadyConfirmed: false,
  })
  return {
    title: input.title,
    kind: input.kind,
    willExecute,
    to: input.wallet,
    data: encodeSubmit(input.destination, input.value, input.data),
    value: 0n,
    inner: { from: input.wallet, to: input.destination, data: input.data, value: input.value },
    rows: [
      { label: '动作', value: input.action },
      { label: '执行方式', value: willExecute ? '这笔提交会立即执行' : '提交后记你的一票，凑满确认数再执行' },
      ...input.rows,
    ],
    notice: duplicate(input.pending, { destination: input.destination, value: input.value, data: input.data }),
  }
}

export function nativeSubmit(input: {
  wallet: Address
  to: string
  amount: bigint
  symbol: string
  required: number
  maxWithdraw: bigint
  pending: TxRecord[]
}): Draft | string {
  const error = destinationError(input.to)
  if (error) return error
  const destination = parseAddress(input.to)!
  const underLimit = input.amount > 0n && input.amount <= input.maxWithdraw
  return submitDraft({
    wallet: input.wallet,
    destination,
    value: input.amount,
    data: '0x',
    kind: 'native',
    title: `转出 ${input.symbol}`,
    action: underLimit ? `限额内转出 ${input.symbol}，提交者一人即可执行` : `多签转出 ${input.symbol}`,
    required: input.required,
    maxWithdraw: input.maxWithdraw,
    pending: input.pending,
    rows: [
      { label: '收款地址', value: destination },
    ],
  })
}

export function tokenSubmit(input: {
  wallet: Address
  token: Address
  symbol: string
  decimals: number
  to: string
  amount: bigint
  required: number
  maxWithdraw: bigint
  pending: TxRecord[]
}): Draft | string {
  const error = destinationError(input.to)
  if (error) return error
  const destination = parseAddress(input.to)!
  const data = encodeErc20Transfer(destination, input.amount)
  return submitDraft({
    wallet: input.wallet,
    destination: input.token,
    value: 0n,
    data,
    kind: 'token',
    title: `转出 ${input.symbol}`,
    action: `多签转出 ${input.symbol}`,
    required: input.required,
    maxWithdraw: input.maxWithdraw,
    pending: input.pending,
    rows: [
      { label: '代币', value: `${input.symbol} · ${input.token}` },
      { label: '收款地址', value: destination },
    ],
  })
}

export function customSubmit(input: {
  wallet: Address
  to: string
  amount: bigint
  data: string
  symbol: string
  required: number
  maxWithdraw: bigint
  pending: TxRecord[]
  summary: string
}): Draft | string {
  const error = destinationError(input.to)
  if (error) return error
  const data = input.data.trim()
  if (!/^0x[0-9a-fA-F]*$/.test(data)) return 'calldata 需要是 0x 开头的十六进制'
  const destination = parseAddress(input.to)!
  return submitDraft({
    wallet: input.wallet,
    destination,
    value: input.amount,
    data: data as Hex,
    kind: input.amount > 0n && data === '0x' ? 'native' : 'custom',
    title: '自定义调用',
    action: input.summary,
    required: input.required,
    maxWithdraw: input.maxWithdraw,
    pending: input.pending,
    rows: [
      { label: '目标', value: destination },
      { label: input.symbol, value: input.amount.toString() },
    ],
  })
}

export function adminSubmit(input: {
  wallet: Address
  functionName: 'addOwner' | 'removeOwner' | 'replaceOwner' | 'changeRequirement' | 'changeDailyLimit'
  args: readonly unknown[]
  title: string
  action: string
  required: number
  maxWithdraw: bigint
  pending: TxRecord[]
  rows: { label: string; value: string }[]
}): Draft {
  const data = encodeWalletCall(input.functionName as 'addOwner', input.args as never)
  return submitDraft({
    wallet: input.wallet,
    destination: input.wallet,
    value: 0n,
    data,
    kind: 'admin',
    title: input.title,
    action: input.action,
    required: input.required,
    maxWithdraw: input.maxWithdraw,
    pending: input.pending,
    rows: input.rows,
  })
}
