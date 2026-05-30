import blessed from "blessed";
import chalk from "chalk";
import figlet from "figlet";
import { ethers } from "ethers";
import fs from "fs";
import axios from "axios";
import { HttpsProxyAgent } from "https-proxy-agent";
import { SocksProxyAgent } from "socks-proxy-agent";

const RPC_URL = "https://testnet.dplabs-internal.com";
const PHRS_ADDRESS = "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE";
const WPHRS_ADDRESS = "0x3019b247381c850ab53dc0ee53bce7a07ea9155f";
const USDT_ADDRESS = "0xd4071393f8716661958f766df660033b3d35fd29";
const USDC_ADDRESS = "0x72df0bcd7276f2dFbAc900D1CE63c272C4BCcCED";
const R2USDC_ADDRESS = "0x8bebfcbe5468f146533c182df3dfbf5ff9be00e2";
const R2USD_ADDRESS = "0x4f5b54d4af2568cefafa73bb062e5d734b55aa05";
const POOL_ROUTER_ADDRESS = "0x11d1ca4012d94846962bca2FBD58e5A27ddcBfC5";
const ROUTER_ADDRESS = "0x4f5b54d4AF2568cefafA73bB062e5d734b55AA05";
const STAKING_CONTRACT = "0xF8694d25947A0097CB2cea2Fc07b071Bdf72e1f8";
const BROKEX_USDT_ADDRESS = "0x78ac5e2d8a78a8b8e6d10c7b7274b03c10c91cef";
const BROKEX_TRADE_ROUTER_ADDRESS = "0x34f89ca5a1c6dc4eb67dfe0af5b621185df32854";
const BROKEX_POOL_ROUTER_ADDRESS = "0x9A88d07850723267DB386C681646217Af7e220d7";
const BROKEX_PROOF_API = "https://proof.brokex.trade/proof?pairs=";
const COMMIT_ADDRESS = "0x51bE1EF20a1fD5179419738FC71D95A8b6f8A175";
const REGISTER_ADDRESS = "0x9a43dcA1C3BB268546b98eb2AB1401bFc5b58505";
const CONFIG_FILE = "config.json";
const isDebug = false;

let walletInfo = {
  address: "N/A",
  balancePHRS: "0.00",
  balanceWPHRS: "0.00",
  balanceUSDT: "0.00",
  balanceUSDC: "0.00",
  activeAccount: "N/A",
  cycleCount: 0,
  nextCycle: "N/A"
};
let transactionLogs = [];
let activityRunning = false;
let isCycleRunning = false;
let shouldStop = false;
let dailyActivityInterval = null;
let privateKeys = [];
let proxies = [];
let selectedWalletIndex = 0;
let loadingSpinner = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
const borderBlinkColors = ["cyan", "blue", "magenta", "red", "yellow", "green"];
let borderBlinkIndex = 0;
let blinkCounter = 0;
let spinnerIndex = 0;
let nonceTracker = {};
let hasLoggedSleepInterrupt = false;
let isHeaderRendered = false;
let activeProcesses = 0;
let swapDirection = true;

let dailyActivityConfig = {
  brokexRepetitions: 1,
  supplyRepetitions: 1,
  borrowRepetitions: 1,
  swapRepetitions: 1,
  stakingRepetitions: 1,
  createDomainRepetitions: 1
};

const ERC20_ABI = [
  "function balanceOf(address owner) view returns (uint256)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function decimals() view returns (uint8)"
];

const OPENFI_ABI = [
  {
    "type": "function",
    "name": "supply",
    "stateMutability": "nonpayable",
    "inputs": [
      { "internalType": "address", "name": "asset", "type": "address" },
      { "internalType": "uint256", "name": "amount", "type": "uint256" },
      { "internalType": "address", "name": "onBehalfOf", "type": "address" },
      { "internalType": "uint16", "name": "referralCode", "type": "uint16" }
    ],
    "outputs": []
  },
  {
    "type": "function",
    "name": "borrow",
    "stateMutability": "nonpayable",
    "inputs": [
      { "internalType": "address", "name": "asset", "type": "address" },
      { "internalType": "uint256", "name": "amount", "type": "uint256" },
      { "internalType": "uint256", "name": "interestRateMode", "type": "uint256" },
      { "internalType": "uint16", "name": "referralCode", "type": "uint16" },
      { "internalType": "address", "name": "onBehalfOf", "type": "address" }
    ],
    "outputs": []
  }
];

const BROKEX_ABI = [
  {
    "name": "openPosition",
    "type": "function",
    "stateMutability": "nonpayable",
    "inputs": [
      { "internalType": "uint256", "name": "idx", "type": "uint256" },
      { "internalType": "bytes",   "name": "proof", "type": "bytes" },
      { "internalType": "bool",    "name": "isLong", "type": "bool" },
      { "internalType": "uint256", "name": "lev", "type": "uint256" },
      { "internalType": "uint256", "name": "size", "type": "uint256" },
      { "internalType": "uint256", "name": "sl", "type": "uint256" },
      { "internalType": "uint256", "name": "tp", "type": "uint256" }
    ],
    "outputs": [
      { "internalType": "uint256", "name": "", "type": "uint256" }
    ]
  }
];

const ENS_ABI = [
  {
    "type": "function",
    "name": "makeCommitment", 
    "stateMutability": "pure", 
    "inputs": [
      { "name": "name", "type": "string" }, 
      { "name": "owner", "type": "address" }, 
      { "name": "duration", "type": "uint256" }, 
      { "name": "secret", "type": "bytes32" }, 
      { "name": "resolver", "type": "address" }, 
      { "name": "data", "type": "bytes[]" }, 
      { "name": "reverseRecord", "type": "bool" }, 
      { "name": "ownerControlledFuses", "type": "uint16" }
    ],
    "outputs": [
      { "name": "", "type": "bytes32" }
    ]
  },
  {
    "type": "function",
    "name": "commit", 
    "stateMutability": "nonpayable", 
    "inputs": [
      { "name": "commitment", "type": "bytes32" }
    ], 
    "outputs": []
  },
  {
    "type": "function",
    "name": "rentPrice", 
    "stateMutability": "view", 
    "inputs": [
      { "name": "name", "type": "string" }, 
      { "name": "duration", "type": "uint256" }
    ],
    "outputs": [
      {
        "components": [
          { "name": "base", "type": "uint256" }, 
          { "name": "premium", "type": "uint256" }
        ], 
        "name": "price", 
        "type": "tuple"
      }
    ]
  },
  {
    "type": "function",
    "name": "register", 
    "stateMutability": "payable", 
    "inputs": [
      { "name": "name", "type": "string" }, 
      { "name": "owner", "type": "address" }, 
      { "name": "duration", "type": "uint256" }, 
      { "name": "secret", "type": "bytes32" }, 
      { "name": "resolver", "type": "address" }, 
      { "name": "data", "type": "bytes[]" }, 
      { "name": "reverseRecord", "type": "bool" }, 
      { "name": "ownerControlledFuses", "type": "uint16" }
    ],
    "outputs": []
  }
];

const BROKEX_PAIRS = [
  { name: "BTC_USDT", idx: 0 },
  { name: "ETH_USDT", idx: 1 },
  { name: "SOL_USDT", idx: 10 },
  { name: "LINK_USDT", idx: 2 }
];

function getTokenName(tokenAddress) {
  if (tokenAddress === PHRS_ADDRESS) return "PHRS";
  if (tokenAddress === WPHRS_ADDRESS) return "WPHRS";
  if (tokenAddress === USDT_ADDRESS) return "USDT";
  if (tokenAddress === USDC_ADDRESS) return "USDC";
  return "Unknown";
}

function loadConfig() {
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const data = fs.readFileSync(CONFIG_FILE, "utf8");
      const config = JSON.parse(data);
      dailyActivityConfig.brokexRepetitions = Number(config.brokexRepetitions) || 1;
      dailyActivityConfig.supplyRepetitions = Number(config.supplyRepetitions) || 1;
      dailyActivityConfig.borrowRepetitions = Number(config.borrowRepetitions) || 1;
      dailyActivityConfig.swapRepetitions = Number(config.swapRepetitions) || 1;
      dailyActivityConfig.stakingRepetitions = Number(config.stakingRepetitions) || 1;
      dailyActivityConfig.createDomainRepetitions = Number(config.createDomainRepetitions) || 1;
      addLog(`Loaded config: Auto Brokex = ${dailyActivityConfig.brokexRepetitions}, Auto Supply = ${dailyActivityConfig.supplyRepetitions}, Auto Borrow = ${dailyActivityConfig.borrowRepetitions}, Auto Swap = ${dailyActivityConfig.swapRepetitions}, Auto Staking = ${dailyActivityConfig.stakingRepetitions}, Auto Create Domain = ${dailyActivityConfig.createDomainRepetitions}`, "success");
    } else {
      addLog("No config file found, using default settings.", "info");
    }
  } catch (error) {
    addLog(`Failed to load config: ${error.message}, using default settings.`, "error");
  }
}

function saveConfig() {
  try {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(dailyActivityConfig, null, 2));
    addLog("Configuration saved successfully.", "success");
  } catch (error) {
    addLog(`Failed to save config: ${error.message}`, "error");
  }
}

process.on("unhandledRejection", (reason, promise) => {
  addLog(`Unhandled Rejection at: ${promise}, reason: ${reason}`, "error");
});

process.on("uncaughtException", (error) => {
  addLog(`Uncaught Exception: ${error.message}\n${error.stack}`, "error");
  process.exit(1);
});

function getShortAddress(address) {
  return address ? address.slice(0, 6) + "..." + address.slice(-4) : "N/A";
}

function addLog(message, type = "info") {
  if (type === "debug" && !isDebug) return;
  const timestamp = new Date().toLocaleTimeString("id-ID", { timeZone: "Asia/Jakarta" });
  let coloredMessage;
  switch (type) {
    case "error":
      coloredMessage = chalk.red(message);
      break;
    case "success":
      coloredMessage = chalk.green(message);
      break;
    case "wait":
      coloredMessage = chalk.yellow(message);
      break;
    case "debug":
      coloredMessage = chalk.blue(message);
      break;
    default:
      coloredMessage = chalk.white(message);
  }
  transactionLogs.push(`{bright-cyan-fg}[{/bright-cyan-fg} {bold}{grey-fg}${timestamp}{/grey-fg}{/bold} {bright-cyan-fg}]{/bright-cyan-fg} {bold}${coloredMessage}{/bold}`);
  updateLogs();
}

function getShortHash(hash) {
  return hash.slice(0, 6) + "..." + hash.slice(-4);
}

function clearTransactionLogs() {
  transactionLogs = [];
  addLog("Transaction logs cleared.", "success");
  updateLogs();
}

function getApiHeaders(customHeaders = {}) {
  return {
    "Accept": "*/*",
    "Accept-Encoding": "gzip, deflate, br",
    "Connection": "keep-alive",
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36",
    "Origin": "https://testnet.pharosnetwork.xyz",
    "Referer": "https://testnet.pharosnetwork.xyz/",
    ...customHeaders
  };
}

async function sleep(ms) {
  if (shouldStop) {
    if (!hasLoggedSleepInterrupt) {
      addLog("Process stopped successfully.", "info");
      hasLoggedSleepInterrupt = true;
    }
    return;
  }
  activeProcesses++;
  try {
    await new Promise((resolve) => {
      const timeout = setTimeout(() => {
        resolve();
      }, ms);
      const checkStop = setInterval(() => {
        if (shouldStop) {
          clearTimeout(timeout);
          clearInterval(checkStop);
          if (!hasLoggedSleepInterrupt) {
            addLog("Process stopped successfully.", "info");
            hasLoggedSleepInterrupt = true;
          }
          resolve();
        }
      }, 100);
    });
  } finally {
    activeProcesses = Math.max(0, activeProcesses - 1);
  }
}

function loadPrivateKeys() {
  try {
    const data = fs.readFileSync("pk.txt", "utf8");
    privateKeys = data.split("\n").map(key => key.trim()).filter(key => key.match(/^(0x)?[0-9a-fA-F]{64}$/));
    if (privateKeys.length === 0) throw new Error("No valid private keys in pk.txt");
    addLog(`Loaded ${privateKeys.length} private keys from pk.txt`, "success");
  } catch (error) {
    addLog(`Failed to load private keys: ${error.message}`, "error");
    privateKeys = [];
  }
}

function loadProxies() {
  try {
    const data = fs.readFileSync("proxy.txt", "utf8");
    proxies = data.split("\n").map(proxy => proxy.trim()).filter(proxy => proxy);
    if (proxies.length === 0) throw new Error("No proxies found in proxy.txt");
    addLog(`Loaded ${proxies.length} proxies from proxy.txt`, "success");
  } catch (error) {
    addLog(`No proxy.txt found or failed to load, running without proxies: ${error.message}`, "warn");
    proxies = [];
  }
}

function createAgent(proxyUrl) {
  if (!proxyUrl) return null;
  if (proxyUrl.startsWith("socks")) {
    return new SocksProxyAgent(proxyUrl);
  } else {
    return new HttpsProxyAgent(proxyUrl);
  }
}

function getProviderWithProxy(proxyUrl, maxRetries = 3) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const agent = createAgent(proxyUrl);
      const fetchOptions = agent ? { agent } : {};
      const provider = new ethers.JsonRpcProvider(RPC_URL, { chainId: 688688, name: "Pharos Testnet" }, { fetchOptions });
      return provider;
    } catch (error) {
      addLog(`Attempt ${attempt}/${maxRetries} failed to initialize provider: ${error.message}`, "error");
      if (attempt < maxRetries) sleep(2000);
    }
  }
  try {
    addLog(`Proxy failed, falling back to direct connection`, "warn");
    const provider = new ethers.JsonRpcProvider(RPC_URL, { chainId: 688688, name: "Pharos Testnet" });
    return provider;
  } catch (error) {
    addLog(`Fallback failed: ${error.message}`, "error");
    throw new Error("Failed to initialize provider after retries");
  }
}

async function makeApiRequest(method, url, data, proxyUrl, customHeaders = {}, maxRetries = 5, retryDelay = 5000, useProxy = true) {
  activeProcesses++;
  let lastError = null;
  try {
    for (let attempt = 1; attempt <= maxRetries && !shouldStop; attempt++) {
      try {
        const agent = useProxy && proxyUrl ? createAgent(proxyUrl) : null;
        const headers = getApiHeaders(customHeaders);
        const config = {
          method,
          url,
          data,
          headers,
          ...(agent ? { httpsAgent: agent, httpAgent: agent } : {}),
          timeout: 10000
        };
        const response = await axios(config);
        return response.data;
      } catch (error) {
        lastError = error;
        let errorMessage = `Attempt ${attempt}/${maxRetries} failed for API request to ${url}`;
        if (error.response) errorMessage += `: HTTP ${error.response.status} - ${JSON.stringify(error.response.data || error.response.statusText)}`;
        else if (error.request) errorMessage += `: No response received`;
        else errorMessage += `: ${error.message}`;
        addLog(errorMessage, "error");
        if (attempt < maxRetries) {
          addLog(`Retrying API request in ${retryDelay/1000} seconds...`, "wait");
          await sleep(retryDelay);
        }
      }
    }
    throw new Error(`Failed to make API request to ${url} after ${maxRetries} attempts: ${lastError.message}`);
  } finally {
    activeProcesses = Math.max(0, activeProcesses - 1);
  }
}

async function updateWalletData() {
  const walletDataPromises = privateKeys.map(async (privateKey, i) => {
    try {
      const proxyUrl = proxies[i % proxies.length] || null;
      const provider = getProviderWithProxy(proxyUrl);
      const wallet = new ethers.Wallet(privateKey, provider);
      const [phrsBalance, balanceWPHRS, balanceUSDT, balanceUSDC] = await Promise.all([
        provider.getBalance(wallet.address).catch(() => 0),
        new ethers.Contract(WPHRS_ADDRESS, ERC20_ABI, provider).balanceOf(wallet.address).catch(() => 0),
        new ethers.Contract(USDT_ADDRESS, ERC20_ABI, provider).balanceOf(wallet.address).catch(() => 0),
        new ethers.Contract(USDC_ADDRESS, ERC20_ABI, provider).balanceOf(wallet.address).catch(() => 0)
      ]);
      const formattedPHRS = Number(ethers.formatEther(phrsBalance)).toFixed(4);
      const formattedWPHRS = Number(ethers.formatEther(balanceWPHRS)).toFixed(2);
      const formattedUSDT = Number(ethers.formatUnits(balanceUSDT, 6)).toFixed(2);
      const formattedUSDC = Number(ethers.formatUnits(balanceUSDC, 6)).toFixed(2);
      const formattedEntry = `${i === selectedWalletIndex ? "→ " : "  "}${getShortAddress(wallet.address)}   ${formattedPHRS.padEnd(8)} ${formattedWPHRS.padEnd(8)}${formattedUSDT.padEnd(8)}${formattedUSDC.padEnd(8)}`;
      if (i === selectedWalletIndex) {
        walletInfo.address = wallet.address;
        walletInfo.activeAccount = `Account ${i + 1}`;
        walletInfo.balancePHRS = formattedPHRS;
        walletInfo.balanceWPHRS = formattedWPHRS;
        walletInfo.balanceUSDT = formattedUSDT;
        walletInfo.balanceUSDC = formattedUSDC;
      }
      return formattedEntry;
    } catch (error) {
      addLog(`Failed to fetch wallet data for account #${i + 1}: ${error.message}`, "error");
      return `${i === selectedWalletIndex ? "→ " : "  "}N/A 0.00       0.00     0.00 0.00`;
    }
  });
  const walletData = await Promise.all(walletDataPromises);
  addLog("Wallet data updated.", "info");
  return walletData;
}

async function getNextNonce(provider, walletAddress) {
  if (shouldStop) {
    addLog("Nonce fetch stopped due to stop request.", "info");
    throw new Error("Process stopped");
  }
  try {
    const pendingNonce = await provider.getTransactionCount(walletAddress, "pending");
    const lastUsedNonce = nonceTracker[walletAddress] || pendingNonce - 1;
    const nextNonce = Math.max(pendingNonce, lastUsedNonce + 1);
    nonceTracker[walletAddress] = nextNonce;
    return nextNonce;
  } catch (error) {
    addLog(`Error fetching nonce for ${getShortAddress(walletAddress)}: ${error.message}`, "error");
    throw error;
  }
}

async function checkAndApproveToken(wallet, provider, tokenAddress, amount, tokenName, accountIndex, count, type = "supply") {
  if (shouldStop) {
    addLog(`${type} approval stopped due to stop request.`, "info");
    return false;
  }
  try {
    const signer = new ethers.Wallet(wallet.privateKey, provider);
    const token = new ethers.Contract(tokenAddress, ERC20_ABI, signer);
    const balance = await token.balanceOf(signer.address);
    if (balance < amount) {
      addLog(`Account ${accountIndex + 1} - ${type} ${count}: Insufficient ${tokenName} balance (${ethers.formatUnits(balance, 6)})`, "error");
      return false;
    }
    const targetAddress = type === "supply" || type === "borrow" ? POOL_ROUTER_ADDRESS : type === "swap" ? ROUTER_ADDRESS : type === "brokex" ? BROKEX_POOL_ROUTER_ADDRESS : STAKING_CONTRACT;
    const allowance = await token.allowance(signer.address, targetAddress);
    if (allowance < amount) {
      addLog(`Account ${accountIndex + 1} - ${type} ${count}: Approving ${tokenName}...`, "info");
      const nonce = await getNextNonce(provider, signer.address);
      const feeData = await provider.getFeeData();
      const tx = await token.approve(targetAddress, ethers.MaxUint256, {
        gasLimit: 300000,
        maxFeePerGas: feeData.maxFeePerGas || ethers.parseUnits("1", "gwei"),
        maxPriorityFeePerGas: feeData.maxPriorityFeePerGas || ethers.parseUnits("0.5", "gwei"),
        nonce
      });
      addLog(`Account ${accountIndex + 1} - ${type} ${count}: Approval sent. Hash: ${getShortHash(tx.hash)}`, "success");
      await tx.wait();
    }
    if (type === "brokex") {
      const tradeAllowance = await token.allowance(signer.address, BROKEX_TRADE_ROUTER_ADDRESS);
      if (tradeAllowance < amount) {
        addLog(`Account ${accountIndex + 1} - ${type} ${count}: Approving ${tokenName} for trade router...`, "info");
        const nonce = await getNextNonce(provider, signer.address);
        const feeData = await provider.getFeeData();
        const tx = await token.approve(BROKEX_TRADE_ROUTER_ADDRESS, ethers.MaxUint256, {
          gasLimit: 300000,
          maxFeePerGas: feeData.maxFeePerGas || ethers.parseUnits("1", "gwei"),
          maxPriorityFeePerGas: feeData.maxPriorityFeePerGas || ethers.parseUnits("0.5", "gwei"),
          nonce
        });
        addLog(`Account ${accountIndex + 1} - ${type} ${count}: Trade approval sent. Hash: ${getShortHash(tx.hash)}`, "success");
        await tx.wait();
      }
    }
    return true;
  } catch (error) {
    addLog(`Account ${accountIndex + 1} - ${type} ${count}: Error approving ${tokenName}: ${error.message}`, "error");
    return false;
  }
}

async function fetchBrokexProof(pairIdx, proxyUrl) {
  try {
    const url = `${BROKEX_PROOF_API}${pairIdx}`;
    const response = await makeApiRequest("get", url, null, proxyUrl, {}, 5, 5000);
    return response.proof;
  } catch (error) {
    addLog(`Failed to fetch Brokex proof: ${error.message}`, "error");
    return null;
  }
}

async function performBrokex(wallet, provider, bCount, accountIndex, proxyUrl) {
  if (shouldStop) {
    addLog("Brokex stopped due to stop request.", "info");
    return false;
  }
  let success = false;
  try {
    const signer = new ethers.Wallet(wallet.privateKey, provider);
    const brokexContract = new ethers.Contract(BROKEX_TRADE_ROUTER_ADDRESS, BROKEX_ABI, signer);

    const amount = (Math.random() * (20 - 15) + 15).toFixed(6);
    const amountWei = ethers.parseUnits(amount, 6);

    const isApproved = await checkAndApproveToken(wallet, provider, BROKEX_USDT_ADDRESS, amountWei, "USDT", accountIndex, bCount, "brokex");
    if (!isApproved) return false;

    const pair = BROKEX_PAIRS[Math.floor(Math.random() * BROKEX_PAIRS.length)];
    const isLong = Math.random() < 0.5;
    const proof = await fetchBrokexProof(pair.idx, proxyUrl);
    if (!proof) return false;

    addLog(`Account ${accountIndex + 1} - Brokex ${bCount}: Opening position ${amount} USDT on ${pair.name} (${isLong ? "Long" : "Short"})...`, "info");
    const nonce = await getNextNonce(provider, signer.address);
    const feeData = await provider.getFeeData();
    const tx = await brokexContract.openPosition(pair.idx,proof,isLong,1,amountWei,0,0,
      {
        gasLimit: 2000000,
        maxFeePerGas: feeData.maxFeePerGas || ethers.parseUnits("5", "gwei"),
        maxPriorityFeePerGas: feeData.maxPriorityFeePerGas || ethers.parseUnits("1", "gwei"),
        nonce
      }
    );
    addLog(`Account ${accountIndex + 1} - Brokex ${bCount}: Position opened. Hash: ${getShortHash(tx.hash)}`, "success");
    await tx.wait();
    addLog(`Account ${accountIndex + 1} - Brokex ${bCount}: Brokex trade completed`, "success");
    success = true;
  } catch (error) {
    addLog(`Account ${accountIndex + 1} - Brokex ${bCount}: Failed: ${error.message}`, "error");
    success = false;
  } finally {
    await updateWalletData();
    return success;
  }
}

async function performSupply(wallet, provider, sCount, accountIndex, proxyUrl) {
  if (shouldStop) {
    addLog("Supply stopped due to stop request.", "info");
    return false;
  }
  let success = false;
  try {
    const signer = new ethers.Wallet(wallet.privateKey, provider);
    const openFiContract = new ethers.Contract(POOL_ROUTER_ADDRESS, OPENFI_ABI, signer);

    const amount = (Math.random() * (10 - 5) + 5).toFixed(6);
    const amountWei = ethers.parseUnits(amount, 6);

    const isApproved = await checkAndApproveToken(wallet, provider, USDC_ADDRESS, amountWei, "USDC", accountIndex, sCount, "supply");
    if (!isApproved) return false;

    addLog(`Account ${accountIndex + 1} - Supply ${sCount}: Supplying ${amount} USDC...`, "info");
    const nonce = await getNextNonce(provider, signer.address);
    const feeData = await provider.getFeeData();
    const tx = await openFiContract.supply(USDC_ADDRESS,amountWei,signer.address,0,
      {
        gasLimit: 1000000,
        maxFeePerGas: feeData.maxFeePerGas || ethers.parseUnits("5", "gwei"),
        maxPriorityFeePerGas: feeData.maxPriorityFeePerGas || ethers.parseUnits("1", "gwei"),
        nonce
      }
    );
    addLog(`Account ${accountIndex + 1} - Supply ${sCount}: Supply sent. Hash: ${getShortHash(tx.hash)}`, "success");
    await tx.wait();
    addLog(`Account ${accountIndex + 1} - Supply ${sCount}: Supply completed`, "success");
    success = true;
  } catch (error) {
    addLog(`Account ${accountIndex + 1} - Supply ${sCount}: Failed: ${error.message}`, "error");
    success = false;
  } finally {
    await updateWalletData();
    return success;
  }
}

async function performBorrow(wallet, provider, bCount, accountIndex, proxyUrl) {
  if (shouldStop) {
    addLog("Borrow stopped due to stop request.", "info");
    return false;
  }
  let success = false;
  try {
    const signer = new ethers.Wallet(wallet.privateKey, provider);
    const openFiContract = new ethers.Contract(POOL_ROUTER_ADDRESS, OPENFI_ABI, signer);

    const amount = (Math.random() * (10 - 5) + 5).toFixed(6);
    const amountWei = ethers.parseUnits(amount, 6);

    addLog(`Account ${accountIndex + 1} - Borrow ${bCount}: Borrowing ${amount} USDC...`, "info");
    const nonce = await getNextNonce(provider, signer.address);
    const feeData = await provider.getFeeData();
    const tx = await openFiContract.borrow(USDC_ADDRESS,amountWei,2,0,signer.address,
      {
        gasLimit: 1000000,
        maxFeePerGas: feeData.maxFeePerGas || ethers.parseUnits("5", "gwei"),
        maxPriorityFeePerGas: feeData.maxPriorityFeePerGas || ethers.parseUnits("1", "gwei"),
        nonce
      }
    );
    addLog(`Account ${accountIndex + 1} - Borrow ${bCount}: Borrow sent. Hash: ${getShortHash(tx.hash)}`, "success");
    await tx.wait();
    addLog(`Account ${accountIndex + 1} - Borrow ${bCount}: Borrow completed`, "success");
    success = true;
  } catch (error) {
    addLog(`Account ${accountIndex + 1} - Borrow ${bCount}: Failed: ${error.message}`, "error");
    success = false;
  } finally {
    await updateWalletData();
    return success;
  }
}

async function ensureApproval(tokenAddress, spender, amount, wallet, provider) {
  const tokenContract = new ethers.Contract(tokenAddress, ERC20_ABI, wallet);
  let allowance = await tokenContract.allowance(wallet.address, spender);
  allowance = BigInt(allowance.toString());
  const amountBigInt = BigInt(amount.toString());

  if (allowance < amountBigInt) {
    const approveAmount = ethers.MaxUint256;
    const nonce = await getNextNonce(provider, wallet.address);
    const feeData = await provider.getFeeData();
    const tx = await tokenContract.approve(spender, approveAmount, {
      gasLimit: 300000,
      maxFeePerGas: feeData.maxFeePerGas || ethers.parseUnits("1", "gwei"),
      maxPriorityFeePerGas: feeData.maxPriorityFeePerGas || ethers.parseUnits("0.5", "gwei"),
      nonce
    });
    await tx.wait();
  }
}

async function performSwapUsdcToR2usd(wallet, provider, amount, sCount, accountIndex) {
  let success = false;
  try {
    const signer = new ethers.Wallet(wallet.privateKey, provider);
    const amountWei = ethers.parseUnits(amount.toString(), 6);
    const usdcContract = new ethers.Contract(R2USDC_ADDRESS, ERC20_ABI, provider);
    const balance = await usdcContract.balanceOf(signer.address);
    if (BigInt(balance.toString()) < BigInt(amountWei.toString())) {
      addLog(`Account ${accountIndex + 1} - Swap ${sCount}: Saldo USDC tidak cukup: ${ethers.formatUnits(balance, 6)} USDC`, "error");
      return false;
    }

    await ensureApproval(R2USDC_ADDRESS, ROUTER_ADDRESS, amountWei, signer, provider);

    const methodId = "0x095e7a95";
    const data = ethers.concat([
      methodId,
      ethers.AbiCoder.defaultAbiCoder().encode(
        ["address", "uint256", "uint256", "uint256", "uint256", "uint256", "uint256"],
        [signer.address, amountWei, 0, 0, 0, 0, 0]
      ),
    ]);

    const nonce = await getNextNonce(provider, signer.address);
    const feeData = await provider.getFeeData();
    const tx = await signer.sendTransaction({
      to: ROUTER_ADDRESS,
      data: data,
      gasLimit: 500000,
      maxFeePerGas: feeData.maxFeePerGas || ethers.parseUnits("5", "gwei"),
      maxPriorityFeePerGas: feeData.maxPriorityFeePerGas || ethers.parseUnits("1", "gwei"),
      nonce
    });
    addLog(`Account ${accountIndex + 1} - Swap ${sCount}: Swap USDC to R2USD sent. Hash: ${getShortHash(tx.hash)}`, "success");
    await tx.wait();
    addLog(`Account ${accountIndex + 1} - Swap ${sCount}: Swap USDC to R2USD completed`, "success");
    success = true;
  } catch (error) {
    addLog(`Account ${accountIndex + 1} - Swap ${sCount}: Failed: ${error.message}`, "error");
    success = false;
  } finally {
    await updateWalletData();
    return success;
  }
}

async function performSwapR2usdToUsdc(wallet, provider, amount, sCount, accountIndex) {
  let success = false;
  try {
    const signer = new ethers.Wallet(wallet.privateKey, provider);
    const amountWei = ethers.parseUnits(amount.toString(), 6);
    const r2usdContract = new ethers.Contract(R2USD_ADDRESS, ERC20_ABI, provider);
    const balance = await r2usdContract.balanceOf(signer.address);
    if (BigInt(balance.toString()) < BigInt(amountWei.toString())) {
      addLog(`Account ${accountIndex + 1} - Swap ${sCount}: Saldo R2USD tidak cukup: ${ethers.formatUnits(balance, 6)} R2USD`, "error");
      return false;
    }

    await ensureApproval(R2USD_ADDRESS, ROUTER_ADDRESS, amountWei, signer, provider);

    const methodId = "0x9dc29fac";
    const data = ethers.concat([
      methodId,
      ethers.AbiCoder.defaultAbiCoder().encode(
        ["address", "uint256"],
        [signer.address, amountWei]
      ),
    ]);

    const nonce = await getNextNonce(provider, signer.address);
    const feeData = await provider.getFeeData();
    const tx = await signer.sendTransaction({
      to: ROUTER_ADDRESS,
      data: data,
      gasLimit: 500000,
      maxFeePerGas: feeData.maxFeePerGas || ethers.parseUnits("5", "gwei"),
      maxPriorityFeePerGas: feeData.maxPriorityFeePerGas || ethers.parseUnits("1", "gwei"),
      nonce
    });
    addLog(`Account ${accountIndex + 1} - Swap ${sCount}: Swap R2USD to USDC sent. Hash: ${getShortHash(tx.hash)}`, "success");
    await tx.wait();
    addLog(`Account ${accountIndex + 1} - Swap ${sCount}: Swap R2USD to USDC completed`, "success");
    success = true;
  } catch (error) {
    addLog(`Account ${accountIndex + 1} - Swap ${sCount}: Failed: ${error.message}`, "error");
    success = false;
  } finally {
    await updateWalletData();
    return success;
  }
}

async function performStaking(wallet, provider, amount, stCount, accountIndex) {
  if (shouldStop) {
    addLog("Staking stopped due to stop request.", "info");
    return false;
  }
  let success = false;
  try {
    const signer = new ethers.Wallet(wallet.privateKey, provider);
    const amountWei = ethers.parseUnits(amount.toString(), 6);
    const r2usdContract = new ethers.Contract(R2USD_ADDRESS, ERC20_ABI, provider);
    const balance = await r2usdContract.balanceOf(signer.address);
    if (BigInt(balance.toString()) < BigInt(amountWei.toString())) {
      addLog(`Account ${accountIndex + 1} - Staking ${stCount}: Saldo R2USD tidak cukup: ${ethers.formatUnits(balance, 6)} R2USD`, "error");
      return false;
    }

    await ensureApproval(R2USD_ADDRESS, STAKING_CONTRACT, amountWei, signer, provider);

    const methodId = "0x1a5f0f00";
    const data = ethers.concat([
      methodId,
      ethers.AbiCoder.defaultAbiCoder().encode(
        ["uint256", "uint256", "uint256", "uint8", "uint256", "uint256"],
        [amountWei, 0, 0, 0, 0, 0]
      ),
    ]);

    const nonce = await getNextNonce(provider, signer.address);
    const feeData = await provider.getFeeData();
    const tx = await signer.sendTransaction({
      to: STAKING_CONTRACT,
      data: data,
      gasLimit: 500000,
      maxFeePerGas: feeData.maxFeePerGas || ethers.parseUnits("5", "gwei"),
      maxPriorityFeePerGas: feeData.maxPriorityFeePerGas || ethers.parseUnits("1", "gwei"),
      nonce
    });
    addLog(`Account ${accountIndex + 1} - Staking ${stCount}: Staking sent. Hash: ${getShortHash(tx.hash)}`, "success");
    await tx.wait();
    addLog(`Account ${accountIndex + 1} - Staking ${stCount}: Staking completed`, "success");
    success = true;
  } catch (error) {
    addLog(`Account ${accountIndex + 1} - Staking ${stCount}: Failed: ${error.message}`, "error");
    success = false;
  } finally {
    await updateWalletData();
    return success;
  }
}

function generateDomain() {
  const vowels = "aeiou";
  const consonants = "bcdfghjklmnpqrstvwxyz";
  const length = Math.floor(Math.random() * (12 - 8 + 1)) + 8;
  let word = "";
  let isVowel = Math.random() < 0.5;
  for (let i = 0; i < length; i++) {
    if (isVowel) {
      word += vowels[Math.floor(Math.random() * vowels.length)];
    } else {
      word += consonants[Math.floor(Math.random() * consonants.length)];
    }
    isVowel = !isVowel;
    if (Math.random() < 0.2) isVowel = !isVowel;
  }
  if (Math.random() < 0.3) {
    word += Math.floor(Math.random() * 10);
  }
  return word.toLowerCase();
}

async function makeCommitment(signer, domain) {
  const ensContract = new ethers.Contract(COMMIT_ADDRESS, ENS_ABI, signer);
  const secret = ethers.randomBytes(32);
  const commitment = await ensContract.makeCommitment(
    domain,
    signer.address,
    31536000,
    ethers.keccak256(secret),
    REGISTER_ADDRESS,
    [],
    true,
    0
  );
  return { commitment, secret };
}

async function getRentPrice(provider, domain) {
  const ensContract = new ethers.Contract(COMMIT_ADDRESS, ENS_ABI, provider);
  const price = await ensContract.rentPrice(domain, 31536000);
  return price.base + price.premium;
}

async function performCommit(signer, commitment, cdCount, accountIndex) {
  const ensContract = new ethers.Contract(COMMIT_ADDRESS, ENS_ABI, signer);
  const nonce = await getNextNonce(signer.provider, signer.address);
  const feeData = await signer.provider.getFeeData();
  const tx = await ensContract.commit(commitment, {
    gasLimit: 200000,
    maxFeePerGas: feeData.maxFeePerGas || ethers.parseUnits("5", "gwei"),
    maxPriorityFeePerGas: feeData.maxPriorityFeePerGas || ethers.parseUnits("1", "gwei"),
    nonce
  });
  addLog(`Account ${accountIndex + 1} - Create Domain ${cdCount}: Commit sent. Hash: ${getShortHash(tx.hash)}`, "success");
  await tx.wait();
  addLog(`Account ${accountIndex + 1} - Create Domain ${cdCount}: Commit completed`, "success");
}

async function performRegister(signer, domain, secret, rentPrice, cdCount, accountIndex) {
  const ensContract = new ethers.Contract(COMMIT_ADDRESS, ENS_ABI, signer);
  const nonce = await getNextNonce(signer.provider, signer.address);
  const feeData = await signer.provider.getFeeData();
  const tx = await ensContract.register(
    domain,
    signer.address,
    31536000,
    ethers.keccak256(secret),
    REGISTER_ADDRESS,
    [],
    true,
    0,
    {
      value: rentPrice,
      gasLimit: 500000,
      maxFeePerGas: feeData.maxFeePerGas || ethers.parseUnits("5", "gwei"),
      maxPriorityFeePerGas: feeData.maxPriorityFeePerGas || ethers.parseUnits("1", "gwei"),
      nonce
    }
  );
  addLog(`Account ${accountIndex + 1} - Create Domain ${cdCount}: Register sent. Hash: ${getShortHash(tx.hash)}`, "success");
  await tx.wait();
  addLog(`Account ${accountIndex + 1} - Create Domain ${cdCount}: Register completed`, "success");
}

async function performCreateDomain(wallet, provider, cdCount, accountIndex, proxyUrl) {
  if (shouldStop) {
    addLog("Create Domain stopped due to stop request.", "info");
    return false;
  }
  let success = false;
  try {
    const signer = new ethers.Wallet(wallet.privateKey, provider);
    const domain = generateDomain();
    addLog(`Account ${accountIndex + 1} - Create Domain ${cdCount}: Generating domain: ${domain}.phrs`, "info");

    const rentPrice = await getRentPrice(provider, domain);
    const formattedPrice = Number(ethers.formatEther(rentPrice)).toFixed(4);
    addLog(`Account ${accountIndex + 1} - Create Domain ${cdCount}: Rent price: ${formattedPrice} PHRS`, "info");

    const balance = await provider.getBalance(signer.address);
    if (balance < rentPrice) {
      addLog(`Account ${accountIndex + 1} - Create Domain ${cdCount}: Insufficient PHRS balance (${ethers.formatEther(balance)})`, "error");
      return false;
    }

    const { commitment, secret } = await makeCommitment(signer, domain);

    await performCommit(signer, commitment, cdCount, accountIndex);
    const waitTime = Math.floor(Math.random() * (10 - 5 + 1)) + 5;
    addLog(`Account ${accountIndex + 1} - Create Domain ${cdCount}: Waiting ${waitTime} seconds before register...`, "wait");
    await sleep(waitTime * 1000);

    await performRegister(signer, domain, secret, rentPrice, cdCount, accountIndex);

    success = true;
  } catch (error) {
    addLog(`Account ${accountIndex + 1} - Create Domain ${cdCount}: Failed: ${error.message}`, "error");
    success = false;
  } finally {
    await updateWalletData();
    return success;
  }
}

async function runAutoBrokex(wallet, provider, accountIndex, proxyUrl) {
  const brokexRepetitions = dailyActivityConfig.brokexRepetitions || 1;
  let successfulBrokex = 0;
  for (let i = 1; i <= brokexRepetitions && !shouldStop; i++) {
    const success = await performBrokex(wallet, provider, i, accountIndex, proxyUrl);
    if (success) {
      successfulBrokex++;
      if (i < brokexRepetitions && !shouldStop) {
        const randomDelay = Math.floor(Math.random() * (30000 - 15000 + 1)) + 15000;
        addLog(`Account ${accountIndex + 1}: Waiting ${Math.floor(randomDelay / 1000)} seconds before next Brokex...`, "wait");
        await sleep(randomDelay);
      }
    } else {
      addLog(`Account ${accountIndex + 1} - Brokex attempt ${i}: Failed, skipping to next`, "error");
    }
  }
  if (successfulBrokex >= brokexRepetitions) {
    addLog(`Account ${accountIndex + 1}: Completed ${successfulBrokex} successful Brokex trades.`, "success");
  }
}

async function runAutoSupply(wallet, provider, accountIndex, proxyUrl) {
  const supplyRepetitions = dailyActivityConfig.supplyRepetitions || 1;
  let successfulSupplies = 0;
  for (let i = 1; i <= supplyRepetitions && !shouldStop; i++) {
    const success = await performSupply(wallet, provider, i, accountIndex, proxyUrl);
    if (success) {
      successfulSupplies++;
      if (i < supplyRepetitions && !shouldStop) {
        const randomDelay = Math.floor(Math.random() * (30000 - 15000 + 1)) + 15000;
        addLog(`Account ${accountIndex + 1}: Waiting ${Math.floor(randomDelay / 1000)} seconds before next Supply...`, "wait");
        await sleep(randomDelay);
      }
    } else {
      addLog(`Account ${accountIndex + 1} - Supply attempt ${i}: Failed, skipping to next`, "error");
    }
  }
  if (successfulSupplies >= supplyRepetitions) {
    addLog(`Account ${accountIndex + 1}: Completed ${successfulSupplies} successful Supplies.`, "success");
  }
}

async function runAutoBorrow(wallet, provider, accountIndex, proxyUrl) {
  const borrowRepetitions = dailyActivityConfig.borrowRepetitions || 1;
  let successfulBorrows = 0;
  for (let i = 1; i <= borrowRepetitions && !shouldStop; i++) {
    const success = await performBorrow(wallet, provider, i, accountIndex, proxyUrl);
    if (success) {
      successfulBorrows++;
      if (i < borrowRepetitions && !shouldStop) {
        const randomDelay = Math.floor(Math.random() * (30000 - 15000 + 1)) + 15000;
        addLog(`Account ${accountIndex + 1}: Waiting ${Math.floor(randomDelay / 1000)} seconds before next Borrow...`, "wait");
        await sleep(randomDelay);
      }
    } else {
      addLog(`Account ${accountIndex + 1} - Borrow attempt ${i}: Failed, skipping to next`, "error");
    }
  }
  if (successfulBorrows >= borrowRepetitions) {
    addLog(`Account ${accountIndex + 1}: Completed ${successfulBorrows} successful Borrows.`, "success");
  }
}

async function runAutoSwap(wallet, provider, accountIndex, proxyUrl) {
  const swapRepetitions = dailyActivityConfig.swapRepetitions || 1;
  let successfulSwaps = 0;
  for (let i = 1; i <= swapRepetitions && !shouldStop; i++) {
    const amount = (Math.random() * (50 - 10) + 10).toFixed(6);
    let success;
    if (swapDirection) {
      success = await performSwapUsdcToR2usd(wallet, provider, amount, i, accountIndex);
      if (success) swapDirection = false;
    } else {
      success = await performSwapR2usdToUsdc(wallet, provider, amount, i, accountIndex);
      if (success) swapDirection = true;
    }
    if (success) {
      successfulSwaps++;
      if (i < swapRepetitions && !shouldStop) {
        const randomDelay = Math.floor(Math.random() * (30000 - 15000 + 1)) + 15000;
        addLog(`Account ${accountIndex + 1}: Waiting ${Math.floor(randomDelay / 1000)} seconds before next Swap...`, "wait");
        await sleep(randomDelay);
      }
    } else {
      addLog(`Account ${accountIndex + 1} - Swap attempt ${i}: Failed, skipping to next`, "error");
    }
  }
  if (successfulSwaps >= swapRepetitions) {
    addLog(`Account ${accountIndex + 1}: Completed ${successfulSwaps} successful Swaps.`, "success");
  }
}

async function runAutoStaking(wallet, provider, accountIndex, proxyUrl) {
  const stakingRepetitions = dailyActivityConfig.stakingRepetitions || 1;
  let successfulStakings = 0;
  for (let i = 1; i <= stakingRepetitions && !shouldStop; i++) {
    const amount = (Math.random() * (5 - 1) + 1).toFixed(6);
    const success = await performStaking(wallet, provider, amount, i, accountIndex);
    if (success) {
      successfulStakings++;
      if (i < stakingRepetitions && !shouldStop) {
        const randomDelay = Math.floor(Math.random() * (30000 - 15000 + 1)) + 15000;
        addLog(`Account ${accountIndex + 1}: Waiting ${Math.floor(randomDelay / 1000)} seconds before next Staking...`, "wait");
        await sleep(randomDelay);
      }
    } else {
      addLog(`Account ${accountIndex + 1} - Staking attempt ${i}: Failed, skipping to next`, "error");
    }
  }
  if (successfulStakings >= stakingRepetitions) {
    addLog(`Account ${accountIndex + 1}: Completed ${successfulStakings} successful Stakings.`, "success");
  }
}

async function runAutoCreateDomain(wallet, provider, accountIndex, proxyUrl) {
  const createDomainRepetitions = dailyActivityConfig.createDomainRepetitions || 1;
  let successfulCreates = 0;
  for (let i = 1; i <= createDomainRepetitions && !shouldStop; i++) {
    const success = await performCreateDomain(wallet, provider, i, accountIndex, proxyUrl);
    if (success) {
      successfulCreates++;
      if (i < createDomainRepetitions && !shouldStop) {
        const randomDelay = Math.floor(Math.random() * (30000 - 15000 + 1)) + 15000;
        addLog(`Account ${accountIndex + 1}: Waiting ${Math.floor(randomDelay / 1000)} seconds before next Create Domain...`, "wait");
        await sleep(randomDelay);
      }
    } else {
      addLog(`Account ${accountIndex + 1} - Create Domain attempt ${i}: Failed, skipping to next`, "error");
    }
  }
  if (successfulCreates >= createDomainRepetitions) {
    addLog(`Account ${accountIndex + 1}: Completed ${successfulCreates} successful Domain Creations.`, "success");
  }
}

async function runDailyActivity() {
  if (privateKeys.length === 0) {
    addLog("No valid private keys found.", "error");
    return;
  }
  addLog(`Starting daily activity for all accounts. Auto Brokex: ${dailyActivityConfig.brokexRepetitions}, Auto Supply: ${dailyActivityConfig.supplyRepetitions}, Auto Borrow: ${dailyActivityConfig.borrowRepetitions}, Auto Swap: ${dailyActivityConfig.swapRepetitions}, Auto Staking: ${dailyActivityConfig.stakingRepetitions}, Auto Create Domain: ${dailyActivityConfig.createDomainRepetitions}`, "info");
  activityRunning = true;
  isCycleRunning = true;
  shouldStop = false;
  hasLoggedSleepInterrupt = false;
  activeProcesses = Math.max(0, activeProcesses);
  updateMenu();
  try {
    for (let accountIndex = 0; accountIndex < privateKeys.length && !shouldStop; accountIndex++) {
      addLog(`Starting processing for account ${accountIndex + 1}`, "info");
      selectedWalletIndex = accountIndex;
      const proxyUrl = proxies[accountIndex % proxies.length] || null;
      let provider;
      addLog(`Account ${accountIndex + 1}: Using Proxy ${proxyUrl || "none"}...`, "info");
      try {
        provider = getProviderWithProxy(proxyUrl);
        await provider.getNetwork();
        addLog(`Provider connection verified for account ${accountIndex + 1}`, "info");
      } catch (error) {
        addLog(`Failed to connect to provider for account ${accountIndex + 1}: ${error.message}`, "error");
        continue;
      }
      const wallet = new ethers.Wallet(privateKeys[accountIndex], provider);
      addLog(`Processing account ${accountIndex + 1}: ${getShortAddress(wallet.address)}`, "info");

      if (!shouldStop) {
        try {
          await runAutoBrokex(wallet, provider, accountIndex, proxyUrl);
        } catch (error) {
          addLog(`Account ${accountIndex + 1}: Brokex process failed: ${error.message}`, "error");
        }
        if (!shouldStop) {
          addLog(`Account ${accountIndex + 1}: Waiting 10 seconds before next process...`, "wait");
          await sleep(10000);
        }
      }

      if (!shouldStop) {
        try {
          await runAutoSupply(wallet, provider, accountIndex, proxyUrl);
        } catch (error) {
          addLog(`Account ${accountIndex + 1}: Supply process failed: ${error.message}`, "error");
        }
        if (!shouldStop) {
          addLog(`Account ${accountIndex + 1}: Waiting 10 seconds before next process...`, "wait");
          await sleep(10000);
        }
      }

      if (!shouldStop) {
        try {
          await runAutoBorrow(wallet, provider, accountIndex, proxyUrl);
        } catch (error) {
          addLog(`Account ${accountIndex + 1}: Borrow process failed: ${error.message}`, "error");
        }
        if (!shouldStop) {
          addLog(`Account ${accountIndex + 1}: Waiting 10 seconds before next process...`, "wait");
          await sleep(10000);
        }
      }

      if (!shouldStop) {
        try {
          await runAutoSwap(wallet, provider, accountIndex, proxyUrl);
        } catch (error) {
          addLog(`Account ${accountIndex + 1}: Swap process failed: ${error.message}`, "error");
        }
        if (!shouldStop) {
          addLog(`Account ${accountIndex + 1}: Waiting 10 seconds before next process...`, "wait");
          await sleep(10000);
        }
      }

      if (!shouldStop) {
        try {
          await runAutoStaking(wallet, provider, accountIndex, proxyUrl);
        } catch (error) {
          addLog(`Account ${accountIndex + 1}: Staking process failed: ${error.message}`, "error");
        }
        if (!shouldStop) {
          addLog(`Account ${accountIndex + 1}: Waiting 10 seconds before next process...`, "wait");
          await sleep(10000);
        }
      }

      if (!shouldStop) {
        try {
          await runAutoCreateDomain(wallet, provider, accountIndex, proxyUrl);
        } catch (error) {
          addLog(`Account ${accountIndex + 1}: Create Domain process failed: ${error.message}`, "error");
        }
      }

      if (accountIndex < privateKeys.length - 1 && !shouldStop) {
        addLog(`Waiting 60 seconds before next account...`, "wait");
        await sleep(60000);
      }
    }
    if (!shouldStop && activeProcesses <= 0) {
      addLog("All accounts processed. Waiting 24 hours for next cycle.", "success");
      dailyActivityInterval = setTimeout(runDailyActivity, 24 * 60 * 60 * 1000);
    }
  } catch (error) {
    addLog(`Daily activity failed: ${error.message}`, "error");
  } finally {
    if (shouldStop) {
      const stopCheckInterval = setInterval(() => {
        if (activeProcesses <= 0) {
          clearInterval(stopCheckInterval);
          activityRunning = false;
          isCycleRunning = false;
          shouldStop = false;
          hasLoggedSleepInterrupt = false;
          activeProcesses = 0;
          addLog(`Daily activity stopped successfully.`, "success");
          updateMenu();
          updateStatus();
          safeRender();
        } else {
          addLog(`Waiting for ${activeProcesses} process(es) to complete...`, "info");
        }
      }, 1000);
    } else {
      activityRunning = false;
      isCycleRunning = activeProcesses > 0 || dailyActivityInterval !== null;
      updateMenu();
      updateStatus();
      safeRender();
    }
    nonceTracker = {};
  }
}

const screen = blessed.screen({
  smartCSR: true,
  title: "PHAROS TESTNET AUTO BOT V2",
  autoPadding: true,
  fullUnicode: true,
  mouse: true,
  ignoreLocked: ["C-c", "q", "escape"]
});

const headerBox = blessed.box({
  top: 0,
  left: "center",
  width: "100%",
  height: 6,
  tags: true,
  style: { fg: "yellow", bg: "default" }
});

const statusBox = blessed.box({
  left: 0,
  top: 6,
  width: "100%",
  height: 3,
  tags: true,
  border: { type: "line", fg: "cyan" },
  style: { fg: "white", bg: "default", border: { fg: "cyan" } },
  content: "Status: Initializing...",
  padding: { left: 1, right: 1, top: 0, bottom: 0 },
  label: chalk.cyan(" Status "),
  wrap: true
});

const walletBox = blessed.list({
  label: " Wallet Information",
  top: 9,
  left: 0,
  width: "40%",
  height: "35%",
  border: { type: "line", fg: "cyan" },
  style: { border: { fg: "cyan" }, fg: "white", bg: "default", item: { fg: "white" } },
  scrollable: true,
  scrollbar: { bg: "cyan", fg: "black" },
  padding: { left: 1, right: 1, top: 0, bottom: 0 },
  tags: true,
  keys: true,
  vi: true,
  mouse: true,
  content: "Loading wallet data..."
});

const logBox = blessed.log({
  label: " Transaction Logs",
  top: 9,
  left: "41%",
  width: "60%",
  height: "100%-9",
  border: { type: "line" },
  scrollable: true,
  alwaysScroll: true,
  mouse: true,
  tags: true,
  scrollbar: { ch: "│", style: { bg: "cyan", fg: "white" }, track: { bg: "gray" } },
  scrollback: 100,
  smoothScroll: true,
  style: { border: { fg: "magenta" }, bg: "default", fg: "white" },
  padding: { left: 1, right: 1, top: 0, bottom: 0 },
  wrap: true,
  focusable: true,
  keys: true
});

const menuBox = blessed.list({
  label: " Menu ",
  top: "44%",
  left: 0,
  width: "40%",
  height: "56%",
  keys: true,
  vi: true,
  mouse: true,
  border: { type: "line" },
  style: { fg: "white", bg: "default", border: { fg: "red" }, selected: { bg: "magenta", fg: "black" }, item: { fg: "white" } },
  items: isCycleRunning
    ? ["Stop Activity", "Set Manual Config", "Clear Logs", "Refresh", "Exit"]
    : ["Start Auto Daily Activity", "Set Manual Config", "Clear Logs", "Refresh", "Exit"],
  padding: { left: 1, top: 1 }
});

const dailyActivitySubMenu = blessed.list({
  label: " Manual Config Options ",
  top: "44%",
  left: 0,
  width: "40%",
  height: "56%",
  keys: true,
  vi: true,
  mouse: true,
  border: { type: "line" },
  style: {
    fg: "white",
    bg: "default",
    border: { fg: "blue" },
    selected: { bg: "blue", fg: "black" },
    item: { fg: "white" }
  },
  items: ["Set Brokex Config", "Set Supply Config", "Set Borrow Config", "Set Swap Config", "Set Staking Config", "Set Create Domain Config", "Back to Main Menu"],
  padding: { left: 1, top: 1 },
  hidden: true
});

const brokexConfigForm = blessed.form({
  label: " Set Brokex Config ",
  top: "center",
  left: "center",
  width: "30%",
  height: "25%",
  keys: true,
  mouse: true,
  border: { type: "line" },
  style: {
    fg: "white",
    bg: "default",
    border: { fg: "blue" }
  },
  padding: { left: 1, top: 1 },
  hidden: true
});

const brokexRepetitionsInput = blessed.textbox({
  parent: brokexConfigForm,
  name: "brokexRepetitions",
  top: 1,
  left: 1,
  width: "90%",
  height: 3,
  label: "Repetitions",
  inputOnFocus: true,
  border: { type: "line" },
  style: {
    fg: "white",
    bg: "default",
    border: { fg: "white" },
    focus: { border: { fg: "green" } }
  }
});

const brokexSubmitButton = blessed.button({
  parent: brokexConfigForm,
  top: 5,
  left: "center",
  width: 10,
  height: 3,
  content: "Submit",
  align: "center",
  border: { type: "line" },
  style: {
    fg: "white",
    bg: "blue",
    border: { fg: "white" },
    hover: { bg: "green" },
    focus: { bg: "green" }
  }
});

const supplyConfigForm = blessed.form({
  label: " Set Supply Config ",
  top: "center",
  left: "center",
  width: "30%",
  height: "25%",
  keys: true,
  mouse: true,
  border: { type: "line" },
  style: {
    fg: "white",
    bg: "default",
    border: { fg: "blue" }
  },
  padding: { left: 1, top: 1 },
  hidden: true
});

const supplyRepetitionsInput = blessed.textbox({
  parent: supplyConfigForm,
  name: "supplyRepetitions",
  top: 1,
  left: 1,
  width: "90%",
  height: 3,
  label: "Repetitions",
  inputOnFocus: true,
  border: { type: "line" },
  style: {
    fg: "white",
    bg: "default",
    border: { fg: "white" },
    focus: { border: { fg: "green" } }
  }
});

const supplySubmitButton = blessed.button({
  parent: supplyConfigForm,
  top: 5,
  left: "center",
  width: 10,
  height: 3,
  content: "Submit",
  align: "center",
  border: { type: "line" },
  style: {
    fg: "white",
    bg: "blue",
    border: { fg: "white" },
    hover: { bg: "green" },
    focus: { bg: "green" }
  }
});

const borrowConfigForm = blessed.form({
  label: " Set Borrow Config ",
  top: "center",
  left: "center",
  width: "30%",
  height: "25%",
  keys: true,
  mouse: true,
  border: { type: "line" },
  style: {
    fg: "white",
    bg: "default",
    border: { fg: "blue" }
  },
  padding: { left: 1, top: 1 },
  hidden: true
});

const borrowRepetitionsInput = blessed.textbox({
  parent: borrowConfigForm,
  name: "borrowRepetitions",
  top: 1,
  left: 1,
  width: "90%",
  height: 3,
  label: "Repetitions",
  inputOnFocus: true,
  border: { type: "line" },
  style: {
    fg: "white",
    bg: "default",
    border: { fg: "white" },
    focus: { border: { fg: "green" } }
  }
});

const borrowSubmitButton = blessed.button({
  parent: borrowConfigForm,
  top: 5,
  left: "center",
  width: 10,
  height: 3,
  content: "Submit",
  align: "center",
  border: { type: "line" },
  style: {
    fg: "white",
    bg: "blue",
    border: { fg: "white" },
    hover: { bg: "green" },
    focus: { bg: "green" }
  }
});

const swapConfigForm = blessed.form({
  label: " Set Swap Config ",
  top: "center",
  left: "center",
  width: "30%",
  height: "25%",
  keys: true,
  mouse: true,
  border: { type: "line" },
  style: {
    fg: "white",
    bg: "default",
    border: { fg: "blue" }
  },
  padding: { left: 1, top: 1 },
  hidden: true
});

const swapRepetitionsInput = blessed.textbox({
  parent: swapConfigForm,
  name: "swapRepetitions",
  top: 1,
  left: 1,
  width: "90%",
  height: 3,
  label: "Repetitions",
  inputOnFocus: true,
  border: { type: "line" },
  style: {
    fg: "white",
    bg: "default",
    border: { fg: "white" },
    focus: { border: { fg: "green" } }
  }
});

const swapSubmitButton = blessed.button({
  parent: swapConfigForm,
  top: 5,
  left: "center",
  width: 10,
  height: 3,
  content: "Submit",
  align: "center",
  border: { type: "line" },
  style: {
    fg: "white",
    bg: "blue",
    border: { fg: "white" },
    hover: { bg: "green" },
    focus: { bg: "green" }
  }
});

const stakingConfigForm = blessed.form({
  label: " Set Staking Config ",
  top: "center",
  left: "center",
  width: "30%",
  height: "25%",
  keys: true,
  mouse: true,
  border: { type: "line" },
  style: {
    fg: "white",
    bg: "default",
    border: { fg: "blue" }
  },
  padding: { left: 1, top: 1 },
  hidden: true
});

const stakingRepetitionsInput = blessed.textbox({
  parent: stakingConfigForm,
  name: "stakingRepetitions",
  top: 1,
  left: 1,
  width: "90%",
  height: 3,
  label: "Repetitions",
  inputOnFocus: true,
  border: { type: "line" },
  style: {
    fg: "white",
    bg: "default",
    border: { fg: "white" },
    focus: { border: { fg: "green" } }
  }
});

const stakingSubmitButton = blessed.button({
  parent: stakingConfigForm,
  top: 5,
  left: "center",
  width: 10,
  height: 3,
  content: "Submit",
  align: "center",
  border: { type: "line" },
  style: {
    fg: "white",
    bg: "blue",
    border: { fg: "white" },
    hover: { bg: "green" },
    focus: { bg: "green" }
  }
});

const createDomainConfigForm = blessed.form({
  label: " Set Create Domain Config ",
  top: "center",
  left: "center",
  width: "30%",
  height: "25%",
  keys: true,
  mouse: true,
  border: { type: "line" },
  style: {
    fg: "white",
    bg: "default",
    border: { fg: "blue" }
  },
  padding: { left: 1, top: 1 },
  hidden: true
});

const createDomainRepetitionsInput = blessed.textbox({
  parent: createDomainConfigForm,
  name: "createDomainRepetitions",
  top: 1,
  left: 1,
  width: "90%",
  height: 3,
  label: "Repetitions",
  inputOnFocus: true,
  border: { type: "line" },
  style: {
    fg: "white",
    bg: "default",
    border: { fg: "white" },
    focus: { border: { fg: "green" } }
  }
});

const createDomainSubmitButton = blessed.button({
  parent: createDomainConfigForm,
  top: 5,
  left: "center",
  width: 10,
  height: 3,
  content: "Submit",
  align: "center",
  border: { type: "line" },
  style: {
    fg: "white",
    bg: "blue",
    border: { fg: "white" },
    hover: { bg: "green" },
    focus: { bg: "green" }
  }
});

screen.append(headerBox);
screen.append(statusBox);
screen.append(walletBox);
screen.append(logBox);
screen.append(menuBox);
screen.append(dailyActivitySubMenu);
screen.append(brokexConfigForm);
screen.append(supplyConfigForm);
screen.append(borrowConfigForm);
screen.append(swapConfigForm);
screen.append(stakingConfigForm);
screen.append(createDomainConfigForm);

let renderQueue = [];
let isRendering = false;
function safeRender() {
  renderQueue.push(true);
  if (isRendering) return;
  isRendering = true;
  setTimeout(() => {
    try {
      if (!isHeaderRendered) {
        figlet.text("NT EXHAUST", { font: "ANSI Shadow" }, (err, data) => {
          if (!err) headerBox.setContent(`{center}{bold}{cyan-fg}${data}{/cyan-fg}{/bold}{/center}`);
          isHeaderRendered = true;
        });
      }
      screen.render();
    } catch (error) {
      addLog(`UI render error: ${error.message}`, "error");
    }
    renderQueue.shift();
    isRendering = false;
    if (renderQueue.length > 0) safeRender();
  }, 100);
}

function adjustLayout() {
  const screenHeight = screen.height || 24;
  const screenWidth = screen.width || 80;

  headerBox.height = Math.max(6, Math.floor(screenHeight * 0.15));
  statusBox.top = headerBox.height;
  statusBox.height = Math.max(3, Math.floor(screenHeight * 0.07));

  walletBox.top = headerBox.height + statusBox.height;
  walletBox.width = Math.floor(screenWidth * 0.4);
  walletBox.height = Math.floor(screenHeight * 0.35);

  logBox.top = headerBox.height + statusBox.height;
  logBox.left = Math.floor(screenWidth * 0.41);
  logBox.width = Math.floor(screenWidth * 0.6);
  logBox.height = screenHeight - (headerBox.height + statusBox.height);

  menuBox.top = headerBox.height + statusBox.height + walletBox.height;
  menuBox.width = Math.floor(screenWidth * 0.4);
  menuBox.height = screenHeight - (headerBox.height + statusBox.height + walletBox.height);

  if (menuBox.top != null) {
    dailyActivitySubMenu.top = menuBox.top;
    dailyActivitySubMenu.width = menuBox.width;
    dailyActivitySubMenu.height = menuBox.height;
    dailyActivitySubMenu.left = menuBox.left;
    brokexConfigForm.width = Math.floor(screenWidth * 0.3);
    brokexConfigForm.height = Math.floor(screenHeight * 0.25);
    supplyConfigForm.width = Math.floor(screenWidth * 0.3);
    supplyConfigForm.height = Math.floor(screenHeight * 0.25);
    borrowConfigForm.width = Math.floor(screenWidth * 0.3);
    borrowConfigForm.height = Math.floor(screenHeight * 0.25);
    swapConfigForm.width = Math.floor(screenWidth * 0.3);
    swapConfigForm.height = Math.floor(screenHeight * 0.25);
    stakingConfigForm.width = Math.floor(screenWidth * 0.3);
    stakingConfigForm.height = Math.floor(screenHeight * 0.25);
    createDomainConfigForm.width = Math.floor(screenWidth * 0.3);
    createDomainConfigForm.height = Math.floor(screenHeight * 0.25);
  }

  safeRender();
}

function updateStatus() {
  const isProcessing = activityRunning || isCycleRunning;
  const status = activityRunning
    ? `${loadingSpinner[spinnerIndex]} ${chalk.yellowBright("Running")}`
    : isCycleRunning
      ? `${loadingSpinner[spinnerIndex]} ${chalk.yellowBright("Waiting for next cycle")}`
      : chalk.green("Idle");
  const statusText = `Status: ${status} | Active Account: ${getShortAddress(walletInfo.address)} | Total Accounts: ${privateKeys.length} | Brokex: ${dailyActivityConfig.brokexRepetitions}x | Supply: ${dailyActivityConfig.supplyRepetitions}x | Borrow: ${dailyActivityConfig.borrowRepetitions}x | Swap: ${dailyActivityConfig.swapRepetitions}x | Staking: ${dailyActivityConfig.stakingRepetitions}x | Create Domain: ${dailyActivityConfig.createDomainRepetitions}x`;
  try {
    statusBox.setContent(statusText);
  } catch (error) {
    addLog(`Status update error: ${error.message}`, "error");
  }
  if (isProcessing) {
    if (blinkCounter % 1 === 0) {
      statusBox.style.border.fg = borderBlinkColors[borderBlinkIndex];
      borderBlinkIndex = (borderBlinkIndex + 1) % borderBlinkColors.length;
    }
    blinkCounter++;
  } else {
    statusBox.style.border.fg = "cyan";
  }
  spinnerIndex = (spinnerIndex + 1) % loadingSpinner.length;
  safeRender();
}

async function updateWallets() {
  const walletData = await updateWalletData();
  const header = `${chalk.bold.cyan("     Address".padEnd(12))}       ${chalk.bold.cyan("PHRs".padEnd(8))}${chalk.bold.cyan("wPHRs".padEnd(8))}${chalk.bold.cyan("USDT".padEnd(8))}${chalk.bold.cyan("USDC".padEnd(8))}`;
  const separator = chalk.gray("-".repeat(60));
  try {
    walletBox.setItems([header, separator, ...walletData]);
    walletBox.select(0);
  } catch (error) {
    addLog(`Wallet update error: ${error.message}`, "error");
  }
  safeRender();
}

function updateLogs() {
  try {
    logBox.setContent(transactionLogs.join("\n") || chalk.gray("Tidak ada log tersedia."));
    logBox.setScrollPerc(100);
  } catch (error) {
    addLog(`Log update error: ${error.message}`, "error");
  }
  safeRender();
}

function updateMenu() {
  try {
    menuBox.setItems(
      isCycleRunning
        ? ["Stop Activity", "Set Manual Config", "Clear Logs", "Refresh", "Exit"]
        : ["Start Auto Daily Activity", "Set Manual Config", "Clear Logs", "Refresh", "Exit"]
    );
  } catch (error) {
    addLog(`Menu update error: ${error.message}`, "error");
  }
  safeRender();
}

const statusInterval = setInterval(updateStatus, 100);

menuBox.on("select", async item => {
  const action = item.getText();
  switch (action) {
    case "Start Auto Daily Activity":
      if (isCycleRunning) {
        addLog("Cycle is still running. Stop the current cycle first.", "error");
      } else {
        await runDailyActivity();
      }
      break;
    case "Stop Activity":
      shouldStop = true;
      if (dailyActivityInterval) {
        clearTimeout(dailyActivityInterval);
        dailyActivityInterval = null;
      }
      addLog("Stopping daily activity... Please wait for ongoing processes to complete.", "info");
      const stopCheckInterval = setInterval(() => {
        if (activeProcesses <= 0) {
          clearInterval(stopCheckInterval);
          activityRunning = false;
          isCycleRunning = false;
          shouldStop = false;
          hasLoggedSleepInterrupt = false;
          activeProcesses = 0;
          addLog(`Daily activity stopped successfully.`, "success");
          updateMenu();
          updateStatus();
          safeRender();
        } else {
          addLog(`Waiting for ${activeProcesses} process to complete...`, "info");
        }
      }, 1000);
      break;
    case "Set Manual Config":
      menuBox.hide();
      dailyActivitySubMenu.show();
      setTimeout(() => {
        if (dailyActivitySubMenu.visible) {
          screen.focusPush(dailyActivitySubMenu);
          dailyActivitySubMenu.select(0);
          safeRender();
        }
      }, 100);
      break;
    case "Clear Logs":
      clearTransactionLogs();
      break;
    case "Refresh":
      await updateWallets();
      addLog("Data refreshed.", "success");
      break;
    case "Exit":
      clearInterval(statusInterval);
      process.exit(0);
  }
  if (action !== "Set Manual Config") {
    menuBox.focus();
    safeRender();
  }
});

dailyActivitySubMenu.on("select", item => {
  const action = item.getText();
  switch (action) {
    case "Set Brokex Config":
      brokexConfigForm.show();
      setTimeout(() => {
        if (brokexConfigForm.visible) {
          screen.focusPush(brokexRepetitionsInput);
          brokexRepetitionsInput.setValue(dailyActivityConfig.brokexRepetitions.toString());
          safeRender();
        }
      }, 100);
      break;
    case "Set Supply Config":
      supplyConfigForm.show();
      setTimeout(() => {
        if (supplyConfigForm.visible) {
          screen.focusPush(supplyRepetitionsInput);
          supplyRepetitionsInput.setValue(dailyActivityConfig.supplyRepetitions.toString());
          safeRender();
        }
      }, 100);
      break;
    case "Set Borrow Config":
      borrowConfigForm.show();
      setTimeout(() => {
        if (borrowConfigForm.visible) {
          screen.focusPush(borrowRepetitionsInput);
          borrowRepetitionsInput.setValue(dailyActivityConfig.borrowRepetitions.toString());
          safeRender();
        }
      }, 100);
      break;
    case "Set Swap Config":
      swapConfigForm.show();
      setTimeout(() => {
        if (swapConfigForm.visible) {
          screen.focusPush(swapRepetitionsInput);
          swapRepetitionsInput.setValue(dailyActivityConfig.swapRepetitions.toString());
          safeRender();
        }
      }, 100);
      break;
    case "Set Staking Config":
      stakingConfigForm.show();
      setTimeout(() => {
        if (stakingConfigForm.visible) {
          screen.focusPush(stakingRepetitionsInput);
          stakingRepetitionsInput.setValue(dailyActivityConfig.stakingRepetitions.toString());
          safeRender();
        }
      }, 100);
      break;
    case "Set Create Domain Config":
      createDomainConfigForm.show();
      setTimeout(() => {
        if (createDomainConfigForm.visible) {
          screen.focusPush(createDomainRepetitionsInput);
          createDomainRepetitionsInput.setValue(dailyActivityConfig.createDomainRepetitions.toString());
          safeRender();
        }
      }, 100);
      break;
    case "Back to Main Menu":
      dailyActivitySubMenu.hide();
      menuBox.show();
      setTimeout(() => {
        if (menuBox.visible) {
          screen.focusPush(menuBox);
          menuBox.select(0);
          safeRender();
        }
      }, 100);
      break;
  }
});

dailyActivitySubMenu.key(["escape"], () => {
  dailyActivitySubMenu.hide();
  menuBox.show();
  setTimeout(() => {
    if (menuBox.visible) {
      screen.focusPush(menuBox);
      menuBox.select(0);
      safeRender();
    }
  }, 100);
});

brokexRepetitionsInput.key(["enter"], () => {
  brokexConfigForm.submit();
});

brokexSubmitButton.on("press", () => {
  brokexConfigForm.submit();
});

brokexConfigForm.on("submit", () => {
  const repetitionsText = brokexRepetitionsInput.getValue().trim();
  let repetitions;
  try {
    repetitions = parseInt(repetitionsText, 10);
    if (isNaN(repetitions) || repetitions < 1 || repetitions > 1000) {
      addLog("Invalid input. Please enter a number between 1 and 1000.", "error");
      brokexRepetitionsInput.setValue("");
      screen.focusPush(brokexRepetitionsInput);
      safeRender();
      return;
    }
  } catch (error) {
    addLog(`Invalid format: ${error.message}`, "error");
    brokexRepetitionsInput.setValue("");
    screen.focusPush(brokexRepetitionsInput);
    safeRender();
    return;
  }

  dailyActivityConfig.brokexRepetitions = repetitions;
  addLog(`Brokex Config set to ${repetitions} repetitions`, "success");
  saveConfig();
  updateStatus();

  brokexConfigForm.hide();
  dailyActivitySubMenu.show();
  setTimeout(() => {
    if (dailyActivitySubMenu.visible) {
      screen.focusPush(dailyActivitySubMenu);
      dailyActivitySubMenu.select(0);
      safeRender();
    }
  }, 100);
});

brokexConfigForm.key(["escape"], () => {
  brokexConfigForm.hide();
  dailyActivitySubMenu.show();
  setTimeout(() => {
    if (dailyActivitySubMenu.visible) {
      screen.focusPush(dailyActivitySubMenu);
      dailyActivitySubMenu.select(0);
      safeRender();
    }
  }, 100);
});

supplyRepetitionsInput.key(["enter"], () => {
  supplyConfigForm.submit();
});

supplySubmitButton.on("press", () => {
  supplyConfigForm.submit();
});

supplyConfigForm.on("submit", () => {
  const repetitionsText = supplyRepetitionsInput.getValue().trim();
  let repetitions;
  try {
    repetitions = parseInt(repetitionsText, 10);
    if (isNaN(repetitions) || repetitions < 1 || repetitions > 1000) {
      addLog("Invalid input. Please enter a number between 1 and 1000.", "error");
      supplyRepetitionsInput.setValue("");
      screen.focusPush(supplyRepetitionsInput);
      safeRender();
      return;
    }
  } catch (error) {
    addLog(`Invalid format: ${error.message}`, "error");
    supplyRepetitionsInput.setValue("");
    screen.focusPush(supplyRepetitionsInput);
    safeRender();
    return;
  }

  dailyActivityConfig.supplyRepetitions = repetitions;
  addLog(`Supply Config set to ${repetitions} repetitions`, "success");
  saveConfig();
  updateStatus();

  supplyConfigForm.hide();
  dailyActivitySubMenu.show();
  setTimeout(() => {
    if (dailyActivitySubMenu.visible) {
      screen.focusPush(dailyActivitySubMenu);
      dailyActivitySubMenu.select(0);
      safeRender();
    }
  }, 100);
});

supplyConfigForm.key(["escape"], () => {
  supplyConfigForm.hide();
  dailyActivitySubMenu.show();
  setTimeout(() => {
    if (dailyActivitySubMenu.visible) {
      screen.focusPush(dailyActivitySubMenu);
      dailyActivitySubMenu.select(0);
      safeRender();
    }
  }, 100);
});

borrowRepetitionsInput.key(["enter"], () => {
  borrowConfigForm.submit();
});

borrowSubmitButton.on("press", () => {
  borrowConfigForm.submit();
});

borrowConfigForm.on("submit", () => {
  const repetitionsText = borrowRepetitionsInput.getValue().trim();
  let repetitions;
  try {
    repetitions = parseInt(repetitionsText, 10);
    if (isNaN(repetitions) || repetitions < 1 || repetitions > 1000) {
      addLog("Invalid input. Please enter a number between 1 and 1000.", "error");
      borrowRepetitionsInput.setValue("");
      screen.focusPush(borrowRepetitionsInput);
      safeRender();
      return;
    }
  } catch (error) {
    addLog(`Invalid format: ${error.message}`, "error");
    borrowRepetitionsInput.setValue("");
    screen.focusPush(borrowRepetitionsInput);
    safeRender();
    return;
  }

  dailyActivityConfig.borrowRepetitions = repetitions;
  addLog(`Borrow Config set to ${repetitions} repetitions`, "success");
  saveConfig();
  updateStatus();

  borrowConfigForm.hide();
  dailyActivitySubMenu.show();
  setTimeout(() => {
    if (dailyActivitySubMenu.visible) {
      screen.focusPush(dailyActivitySubMenu);
      dailyActivitySubMenu.select(0);
      safeRender();
    }
  }, 100);
});

borrowConfigForm.key(["escape"], () => {
  borrowConfigForm.hide();
  dailyActivitySubMenu.show();
  setTimeout(() => {
    if (dailyActivitySubMenu.visible) {
      screen.focusPush(dailyActivitySubMenu);
      dailyActivitySubMenu.select(0);
      safeRender();
    }
  }, 100);
});

swapRepetitionsInput.key(["enter"], () => {
  swapConfigForm.submit();
});

swapSubmitButton.on("press", () => {
  swapConfigForm.submit();
});

swapConfigForm.on("submit", () => {
  const repetitionsText = swapRepetitionsInput.getValue().trim();
  let repetitions;
  try {
    repetitions = parseInt(repetitionsText, 10);
    if (isNaN(repetitions) || repetitions < 1 || repetitions > 1000) {
      addLog("Invalid input. Please enter a number between 1 and 1000.", "error");
      swapRepetitionsInput.setValue("");
      screen.focusPush(swapRepetitionsInput);
      safeRender();
      return;
    }
  } catch (error) {
    addLog(`Invalid format: ${error.message}`, "error");
    swapRepetitionsInput.setValue("");
    screen.focusPush(swapRepetitionsInput);
    safeRender();
    return;
  }

  dailyActivityConfig.swapRepetitions = repetitions;
  addLog(`Swap Config set to ${repetitions} repetitions`, "success");
  saveConfig();
  updateStatus();

  swapConfigForm.hide();
  dailyActivitySubMenu.show();
  setTimeout(() => {
    if (dailyActivitySubMenu.visible) {
      screen.focusPush(dailyActivitySubMenu);
      dailyActivitySubMenu.select(0);
      safeRender();
    }
  }, 100);
});

swapConfigForm.key(["escape"], () => {
  swapConfigForm.hide();
  dailyActivitySubMenu.show();
  setTimeout(() => {
    if (dailyActivitySubMenu.visible) {
      screen.focusPush(dailyActivitySubMenu);
      dailyActivitySubMenu.select(0);
      safeRender();
    }
  }, 100);
});

stakingRepetitionsInput.key(["enter"], () => {
  stakingConfigForm.submit();
});

stakingSubmitButton.on("press", () => {
  stakingConfigForm.submit();
});

stakingConfigForm.on("submit", () => {
  const repetitionsText = stakingRepetitionsInput.getValue().trim();
  let repetitions;
  try {
    repetitions = parseInt(repetitionsText, 10);
    if (isNaN(repetitions) || repetitions < 1 || repetitions > 1000) {
      addLog("Invalid input. Please enter a number between 1 and 1000.", "error");
      stakingRepetitionsInput.setValue("");
      screen.focusPush(stakingRepetitionsInput);
      safeRender();
      return;
    }
  } catch (error) {
    addLog(`Invalid format: ${error.message}`, "error");
    stakingRepetitionsInput.setValue("");
    screen.focusPush(stakingRepetitionsInput);
    safeRender();
    return;
  }

  dailyActivityConfig.stakingRepetitions = repetitions;
  addLog(`Staking Config set to ${repetitions} repetitions`, "success");
  saveConfig();
  updateStatus();

  stakingConfigForm.hide();
  dailyActivitySubMenu.show();
  setTimeout(() => {
    if (dailyActivitySubMenu.visible) {
      screen.focusPush(dailyActivitySubMenu);
      dailyActivitySubMenu.select(0);
      safeRender();
    }
  }, 100);
});

stakingConfigForm.key(["escape"], () => {
  stakingConfigForm.hide();
  dailyActivitySubMenu.show();
  setTimeout(() => {
    if (dailyActivitySubMenu.visible) {
      screen.focusPush(dailyActivitySubMenu);
      dailyActivitySubMenu.select(0);
      safeRender();
    }
  }, 100);
});

createDomainRepetitionsInput.key(["enter"], () => {
  createDomainConfigForm.submit();
});

createDomainSubmitButton.on("press", () => {
  createDomainConfigForm.submit();
});

createDomainConfigForm.on("submit", () => {
  const repetitionsText = createDomainRepetitionsInput.getValue().trim();
  let repetitions;
  try {
    repetitions = parseInt(repetitionsText, 10);
    if (isNaN(repetitions) || repetitions < 1 || repetitions > 1000) {
      addLog("Invalid input. Please enter a number between 1 and 1000.", "error");
      createDomainRepetitionsInput.setValue("");
      screen.focusPush(createDomainRepetitionsInput);
      safeRender();
      return;
    }
  } catch (error) {
    addLog(`Invalid format: ${error.message}`, "error");
    createDomainRepetitionsInput.setValue("");
    screen.focusPush(createDomainRepetitionsInput);
    safeRender();
    return;
  }

  dailyActivityConfig.createDomainRepetitions = repetitions;
  addLog(`Create Domain Config set to ${repetitions} repetitions`, "success");
  saveConfig();
  updateStatus();

  createDomainConfigForm.hide();
  dailyActivitySubMenu.show();
  setTimeout(() => {
    if (dailyActivitySubMenu.visible) {
      screen.focusPush(dailyActivitySubMenu);
      dailyActivitySubMenu.select(0);
      safeRender();
    }
  }, 100);
});

createDomainConfigForm.key(["escape"], () => {
  createDomainConfigForm.hide();
  dailyActivitySubMenu.show();
  setTimeout(() => {
    if (dailyActivitySubMenu.visible) {
      screen.focusPush(dailyActivitySubMenu);
      dailyActivitySubMenu.select(0);
      safeRender();
    }
  }, 100);
});

screen.key(["escape", "q", "C-c"], () => {
  addLog("Exiting application", "info");
  clearInterval(statusInterval);
  process.exit(0);
});

async function initialize() {
  loadConfig();
  loadPrivateKeys();
  loadProxies();
  updateStatus();
  updateWallets();
  updateLogs();
  safeRender();
  menuBox.focus();
}

setTimeout(() => {
  adjustLayout();
  screen.on("resize", adjustLayout);
}, 100);

initialize();