// 测试只使用 Truffle 内置的临时网络，避免连接本地开发节点。
const { compilers } = require('./truffle-config')
module.exports = {
  compilers,
  networks: {
    test: { hardfork: compilers.solc.settings.evmVersion }
  }
}
