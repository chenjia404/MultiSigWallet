const Wallet = artifacts.require('MultiSigWallet')
const Factory = artifacts.require('MultiSigWalletFactory')
const LimitedWallet = artifacts.require('MultiSigWalletWithDailyLimit')

contract('Solidity 0.8 兼容性', ([first, second, recipient]) => {
    it('编译产物和测试链均使用 Istanbul 规则', async () => {
        for (const artifact of [Wallet, Factory, LimitedWallet, artifacts.require('MultiSigWalletWithDailyLimitFactory')]) {
            assert.equal(JSON.parse(artifact.metadata).settings.evmVersion, 'istanbul')
        }

        // 仅模拟创建调用，测量 GAS 两次读数之差。Istanbul 下首次 SLOAD 消耗 800，
        // PUSH1、POP 和第二次 GAS 共消耗 7，可识别误用 Berlin 及后续分叉的情况。
        const cost = await web3.eth.call({data: '0x5a600054505a900360005260206000f3'})
        assert.equal(web3.utils.hexToNumber(cost), 807)
    })

    it('普通工厂创建的钱包可通过两个入口收款并记录事件', async () => {
        const factory = await Factory.new()
        await factory.create([first, second], 2, {from: first})
        const wallet = await Wallet.at(await factory.instantiations(first, 0))
        assert.deepEqual(await wallet.getOwners(), [first, second])
        for (const data of ['0x', '0x12345678']) {
            const tx = await wallet.sendTransaction({from: recipient, value: 7, data, gas: 100000})
            assert.equal(tx.logs[0].event, 'Deposit')
            assert.equal(tx.logs[0].args.sender, recipient)
            assert.equal(tx.logs[0].args.value.toString(), '7')
        }
        assert.equal(await web3.eth.getBalance(wallet.address), '14')
    })

    it('撤销确认后须重新确认，移除签名人时同步降低门槛', async () => {
        const wallet = await Wallet.new([first, second], 2)
        const data = wallet.contract.methods.removeOwner(first).encodeABI()
        await wallet.submitTransaction(wallet.address, 0, data, {from: first})
        await wallet.revokeConfirmation(0, {from: first})
        await wallet.confirmTransaction(0, {from: second})
        assert.deepEqual(await wallet.getConfirmations(0), [second])
        await wallet.confirmTransaction(0, {from: first})
        assert.deepEqual(await wallet.getOwners(), [second])
        assert.equal((await wallet.required()).toNumber(), 1)
    })

    it('限额内转账失败时退回额度，充值后可重试', async () => {
        const wallet = await LimitedWallet.new([first, second], 2, 10)
        const tx = await wallet.submitTransaction(recipient, 8, '0x', {from: first})
        assert.include(tx.logs.map(log => log.event), 'ExecutionFailure')
        assert.isFalse((await wallet.transactions(0)).executed)
        assert.equal((await wallet.spentToday()).toNumber(), 0)
        await wallet.send(8, {from: first})
        await wallet.executeTransaction(0, {from: first})
        assert.isTrue((await wallet.transactions(0)).executed)
        assert.equal((await wallet.calcMaxWithdraw()).toNumber(), 2)
    })

    it('极大金额和下调限额后的超额交易仍能进入多签流程', async () => {
        const wallet = await LimitedWallet.new([first, second], 2, 10)
        await wallet.send(10, {from: first})
        await wallet.submitTransaction(recipient, 5, '0x', {from: first})
        await wallet.submitTransaction(recipient, (2n ** 256n - 1n).toString(), '0x', {from: first})
        assert.isFalse((await wallet.transactions(1)).executed)
        assert.equal((await wallet.getConfirmationCount(1)).toNumber(), 1)
        const data = wallet.contract.methods.changeDailyLimit(2).encodeABI()
        await wallet.submitTransaction(wallet.address, 0, data, {from: first})
        await wallet.confirmTransaction(2, {from: second})
        assert.equal((await wallet.calcMaxWithdraw()).toNumber(), 0)
        await wallet.submitTransaction(recipient, 1, '0x', {from: first})
        assert.isFalse((await wallet.transactions(3)).executed)
        await wallet.confirmTransaction(3, {from: second})
        assert.isTrue((await wallet.transactions(3)).executed)
        assert.equal((await wallet.spentToday()).toNumber(), 5)
    })
})
