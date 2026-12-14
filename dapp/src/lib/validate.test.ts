import { describe, expect, it } from 'vitest'
import { canRemoveOwner, requiredAfterRemove, validateOwners } from './validate'

const owner = '0x0000000000000000000000000000000000000001'

describe('所有者校验', () => {
  it('拦截最后一名所有者', () => {
    expect(canRemoveOwner(1)).toBe(false)
    expect(canRemoveOwner(2)).toBe(true)
  })

  it('移除后确认数高于剩余人数时降到剩余人数', () => {
    expect(requiredAfterRemove(2, 2)).toBe(1)
    expect(requiredAfterRemove(3, 2)).toBe(2)
  })

  it('拒绝零地址、重复地址和越界确认数', () => {
    expect(validateOwners(['0x0000000000000000000000000000000000000000'], 1)).toMatch(/零地址/)
    expect(validateOwners([owner, owner], 1)).toMatch(/重复/)
    expect(validateOwners([owner], 2)).toMatch(/确认数/)
    expect(validateOwners([owner], 1)).toBeNull()
  })
})
