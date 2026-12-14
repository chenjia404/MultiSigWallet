import type { Address, Hex, PublicClient } from 'viem'
import { explainError, isRevert } from './errors'
import { gasLimitFor, type GasKind } from './gas'

export type Draft = {
  title: string
  kind: GasKind
  willExecute: boolean
  to: Address
  data: Hex
  value: bigint
  inner: { from: Address; to: Address; data: Hex; value: bigint } | null
  rows: { label: string; value: string }[]
  notice?: string
}

export type Quote = {
  gasPrice: bigint
  gasLimit: bigint
  balance: bigint
  reserve: bigint
  preflight: 'ok' | 'revert' | 'unavailable' | 'skipped'
  preflightMessage: string
}

export async function quoteWrite(
  client: PublicClient,
  chainId: number,
  account: Address,
  draft: Draft,
): Promise<Quote> {
  const onchain = await client.getChainId()
  if (onchain !== chainId) throw new Error(`节点返回的链是 ${onchain}，与当前选择的 ${chainId} 不一致`)
  const gasPrice = await client.getGasPrice()
  const balance = await client.getBalance({ address: account })
  let innerGas: bigint | null = null
  let outerEstimate: bigint | null = null
  let preflight: Quote['preflight'] = 'skipped'
  let preflightMessage = ''
  if (draft.inner) {
    try {
      await client.call({
        account: draft.inner.from,
        to: draft.inner.to,
        data: draft.inner.data,
        value: draft.inner.value,
      })
      preflight = 'ok'
      preflightMessage = '预检通过'
    } catch (error) {
      if (isRevert(error)) {
        preflight = 'revert'
        preflightMessage = explainError(error)
      } else {
        preflight = 'unavailable'
        preflightMessage = '预检未完成'
      }
    }
    if (draft.willExecute && draft.kind !== 'native') {
      try {
        innerGas = await client.estimateGas({
          account: draft.inner.from,
          to: draft.inner.to,
          data: draft.inner.data,
          value: draft.inner.value,
        })
      } catch {
        innerGas = null
      }
    }
  }
  if (!draft.willExecute) {
    try {
      outerEstimate = await client.estimateGas({
        account,
        to: draft.to,
        data: draft.data,
        value: draft.value,
      })
    } catch {
      outerEstimate = null
    }
  }
  const gasLimit = gasLimitFor({
    willExecute: draft.willExecute,
    kind: draft.kind,
    innerGas,
    outerEstimate,
  })
  return { gasPrice, gasLimit, balance, reserve: gasLimit * gasPrice, preflight, preflightMessage }
}
