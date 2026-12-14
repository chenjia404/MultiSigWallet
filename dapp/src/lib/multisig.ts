import {
  decodeEventLog,
  decodeFunctionData,
  encodeFunctionData,
  type Abi,
  type Address,
  type Hex,
} from 'viem'

type TopicLog = { data: Hex; topics: readonly Hex[] }
import { erc20Abi, factoryAbi, walletAbi } from '../contracts/abi'

const ACTION_LABEL: Record<string, string> = {
  addOwner: '添加所有者',
  removeOwner: '移除所有者',
  replaceOwner: '替换所有者',
  changeRequirement: '修改确认数',
  changeDailyLimit: '修改每日限额',
  transfer: '转账代币',
  submitTransaction: '提交多签交易',
  confirmTransaction: '确认交易',
  revokeConfirmation: '撤销确认',
  executeTransaction: '执行交易',
}

export function encodeWalletCall(functionName: 'addOwner', args: readonly [Address]): Hex
export function encodeWalletCall(functionName: 'removeOwner', args: readonly [Address]): Hex
export function encodeWalletCall(functionName: 'replaceOwner', args: readonly [Address, Address]): Hex
export function encodeWalletCall(functionName: 'changeRequirement', args: readonly [bigint]): Hex
export function encodeWalletCall(functionName: 'changeDailyLimit', args: readonly [bigint]): Hex
export function encodeWalletCall(functionName: 'confirmTransaction' | 'revokeConfirmation' | 'executeTransaction', args: readonly [bigint]): Hex
export function encodeWalletCall(functionName: string, args: readonly unknown[]): Hex {
  return encodeFunctionData({
    abi: walletAbi,
    functionName: functionName as 'addOwner',
    args: args as never,
  })
}

export function encodeSubmit(to: Address, value: bigint, data: Hex): Hex {
  return encodeFunctionData({
    abi: walletAbi,
    functionName: 'submitTransaction',
    args: [to, value, data],
  })
}

export function encodeErc20Transfer(to: Address, amount: bigint): Hex {
  return encodeFunctionData({
    abi: erc20Abi,
    functionName: 'transfer',
    args: [to, amount],
  })
}

export function encodeFactoryCreate(owners: Address[], required: bigint, dailyLimit: bigint): Hex {
  return encodeFunctionData({
    abi: factoryAbi,
    functionName: 'create',
    args: [owners, required, dailyLimit],
  })
}

/** 空 calldata 的正金额转账，且不超过今日剩余额度时，提交者一人即可执行。 */
export function willExecuteNow(input: {
  data: Hex
  value: bigint
  maxWithdraw: bigint
  required: number
  confirmationCount: number
  alreadyConfirmed: boolean
}): boolean {
  const empty = input.data === '0x'
  if (empty && input.value > 0n && input.value <= input.maxWithdraw) return true
  const next = input.confirmationCount + (input.alreadyConfirmed ? 0 : 1)
  return next >= input.required
}

export function describeCalldata(data: Hex, extra: Abi[] = []): string {
  if (!data || data === '0x') return '转账 QKI'
  for (const abi of [walletAbi, erc20Abi, ...extra]) {
    try {
      const decoded = decodeFunctionData({ abi, data })
      const label = ACTION_LABEL[decoded.functionName] ?? decoded.functionName
      const args = (decoded.args ?? []).map((arg) => String(arg)).join(', ')
      return args ? `${label}(${args})` : label
    } catch {
      // 换下一份 ABI
    }
  }
  return data.length > 18 ? `${data.slice(0, 18)}…` : data
}

export type ExecutionOutcome = 'executed' | 'failed' | 'recorded'

/** 外层收据成功时，仍要以 Execution / ExecutionFailure 判断内部调用。 */
export function executionOutcome(logs: readonly TopicLog[]): ExecutionOutcome {
  let executed = false
  let failed = false
  for (const log of logs) {
    if (!log.topics.length) continue
    try {
      const decoded = decodeEventLog({
        abi: walletAbi,
        data: log.data,
        topics: [...log.topics] as [Hex, ...Hex[]],
      })
      if (decoded.eventName === 'Execution') executed = true
      if (decoded.eventName === 'ExecutionFailure') failed = true
    } catch {
      // 其他合约的日志
    }
  }
  if (failed) return 'failed'
  if (executed) return 'executed'
  return 'recorded'
}

export function outcomeText(outcome: ExecutionOutcome): string {
  if (outcome === 'executed') return '已执行'
  if (outcome === 'failed') return '链上交易成功，但内部调用失败，交易仍可再次执行'
  return '已记录确认，尚未执行'
}

export function instantiationFromLogs(logs: readonly TopicLog[]): Address | null {
  for (const log of logs) {
    if (!log.topics.length) continue
    try {
      const decoded = decodeEventLog({
        abi: factoryAbi,
        data: log.data,
        topics: [...log.topics] as [Hex, ...Hex[]],
      })
      if (decoded.eventName === 'ContractInstantiation') return decoded.args.instantiation
    } catch {
      // 继续找
    }
  }
  return null
}
