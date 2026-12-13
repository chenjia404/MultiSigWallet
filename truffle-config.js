module.exports = {
  compilers: {
    solc: {
      version: require.resolve("solc/soljson.js"),
      settings: {
        optimizer: { enabled: true, runs: 200 },
        evmVersion: "istanbul"
      }
    }
  },
  networks: {
    development: {
      host: "localhost",
      port: 8545,
      network_id: "*", // Match any network id
      gas: 4000000,
      gasPrice: 10000000000, // 10 gwei
    }
  }
};
