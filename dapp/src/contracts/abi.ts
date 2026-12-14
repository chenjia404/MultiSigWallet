import { parseAbi } from 'viem'

/** 带每日限额的多签，只保留界面会调用的函数和事件。 */
export const walletAbi = parseAbi([
  'constructor(address[] _owners, uint256 _required, uint256 _dailyLimit)',
  'function MAX_OWNER_COUNT() view returns (uint256)',
  'function getOwners() view returns (address[])',
  'function isOwner(address) view returns (bool)',
  'function required() view returns (uint256)',
  'function transactionCount() view returns (uint256)',
  'function transactions(uint256) view returns (address destination, uint256 value, bytes data, bool executed)',
  'function confirmations(uint256, address) view returns (bool)',
  'function getConfirmationCount(uint256) view returns (uint256)',
  'function getConfirmations(uint256) view returns (address[])',
  'function dailyLimit() view returns (uint256)',
  'function lastDay() view returns (uint256)',
  'function spentToday() view returns (uint256)',
  'function calcMaxWithdraw() view returns (uint256)',
  'function submitTransaction(address destination, uint256 value, bytes data) returns (uint256)',
  'function confirmTransaction(uint256 transactionId)',
  'function revokeConfirmation(uint256 transactionId)',
  'function executeTransaction(uint256 transactionId)',
  'function addOwner(address owner)',
  'function removeOwner(address owner)',
  'function replaceOwner(address owner, address newOwner)',
  'function changeRequirement(uint256 _required)',
  'function changeDailyLimit(uint256 _dailyLimit)',
  'event Confirmation(address indexed sender, uint256 indexed transactionId)',
  'event Revocation(address indexed sender, uint256 indexed transactionId)',
  'event Submission(uint256 indexed transactionId)',
  'event Execution(uint256 indexed transactionId)',
  'event ExecutionFailure(uint256 indexed transactionId)',
  'event OwnerAddition(address indexed owner)',
  'event OwnerRemoval(address indexed owner)',
  'event RequirementChange(uint256 required)',
  'event DailyLimitChange(uint256 dailyLimit)',
])

export const factoryAbi = parseAbi([
  'function create(address[] _owners, uint256 _required, uint256 _dailyLimit) returns (address wallet)',
  'event ContractInstantiation(address sender, address instantiation)',
])

export const erc20Abi = parseAbi([
  'function name() view returns (string)',
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
  'function balanceOf(address) view returns (uint256)',
  'function transfer(address to, uint256 amount) returns (bool)',
])

/** 官方 Multicall3，QKI 与多数 EVM 使用同一地址。 */
export const MULTICALL3 = '0xcA11bde05977b3631167028862bE2a173976CA11' as const

export const multicall3Abi = parseAbi([
  'function getEthBalance(address) view returns (uint256)',
])
