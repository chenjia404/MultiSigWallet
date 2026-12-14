import { encodeEventTopics, toFunctionSelector, type Hex } from 'viem'
import { describe, expect, it } from 'vitest'
import { walletAbi } from '../contracts/abi'
import {
  describeCalldata,
  encodeErc20Transfer,
  encodeSubmit,
  encodeWalletCall,
  executionOutcome,
  willExecuteNow,
} from './multisig'

describe('编码与收据', () => {
  it('把添加所有者编码进 submitTransaction', () => {
    const inner = encodeWalletCall('addOwner', ['0x0000000000000000000000000000000000000002'])
    const outer = encodeSubmit('0x0000000000000000000000000000000000000003', 0n, inner)
    expect(outer.startsWith(toFunctionSelector('submitTransaction(address,uint256,bytes)'))).toBe(true)
    expect(describeCalldata(inner)).toContain('添加所有者')
    expect(describeCalldata(encodeErc20Transfer('0x0000000000000000000000000000000000000004', 1n))).toContain('转账代币')
  })

  it('限额内的空数据转账会立刻执行，超额且未满签则只记一票', () => {
    expect(willExecuteNow({
      data: '0x',
      value: 5n,
      maxWithdraw: 10n,
      required: 2,
      confirmationCount: 0,
      alreadyConfirmed: false,
    })).toBe(true)
    expect(willExecuteNow({
      data: '0x1234',
      value: 0n,
      maxWithdraw: 10n,
      required: 2,
      confirmationCount: 0,
      alreadyConfirmed: false,
    })).toBe(false)
  })

  it('ExecutionFailure 优先于外层成功', () => {
    const failed = encodeEventTopics({
      abi: walletAbi,
      eventName: 'ExecutionFailure',
      args: { transactionId: 1n },
    })
    const executed = encodeEventTopics({
      abi: walletAbi,
      eventName: 'Execution',
      args: { transactionId: 1n },
    })
    const log = (topics: readonly (Hex | Hex[] | null)[]) => ({
      data: '0x' as const,
      topics: topics.filter((topic): topic is Hex => typeof topic === 'string'),
    })
    expect(executionOutcome([log(failed)])).toBe('failed')
    expect(executionOutcome([log(executed)])).toBe('executed')
    expect(executionOutcome([])).toBe('recorded')
  })
})
