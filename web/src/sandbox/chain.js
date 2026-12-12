/**
 * In-browser test blockchain for the public demo.
 *
 * Runs the real compiled contracts in an EVM inside the visitor's browser
 * (EthereumJS), behind a minimal EIP-1193 provider that ethers can use like
 * MetaMask or a Hardhat node. Nothing leaves the page and nothing costs money;
 * reloading the page starts a fresh chain.
 *
 * Supports what the web app and ethers need: balances, nonces, calls, gas
 * estimates (with revert data, so custom errors decode), raw transactions,
 * receipts with logs, blocks and log queries.
 */
import { createCustomCommon, Mainnet, Hardfork } from "@ethereumjs/common";
import { createVM, runTx } from "@ethereumjs/vm";
import { createTxFromRLP } from "@ethereumjs/tx";
import { createBlock } from "@ethereumjs/block";
import {
  createAccount,
  createAddressFromString,
  bytesToHex,
  hexToBytes,
  bigIntToHex,
} from "@ethereumjs/util";

export const SANDBOX_CHAIN_ID = 31337;
const GAS_PRICE = 1_000_000_000n; // 1 gwei
const BLOCK_GAS_LIMIT = 30_000_000n;
const ZERO_HASH = "0x" + "00".repeat(32);
const ZERO_BLOOM = "0x" + "00".repeat(256);

const toQty = (n) => bigIntToHex(BigInt(n));
const strip0x = (h) => (h.startsWith("0x") ? h.slice(2) : h);
const hexOrEmpty = (h) => (h && h !== "0x" ? hexToBytes(h) : new Uint8Array());

class RpcError extends Error {
  constructor(code, message, data) {
    super(message);
    this.code = code;
    if (data !== undefined) this.data = data;
  }
}

export async function createSandboxChain({ accounts = [], balanceWei = 10_000n * 10n ** 18n } = {}) {
  const common = createCustomCommon({ chainId: SANDBOX_CHAIN_ID }, Mainnet, { hardfork: Hardfork.Cancun });
  const vm = await createVM({ common });
  for (const a of accounts) {
    await vm.stateManager.putAccount(createAddressFromString(a), createAccount({ balance: balanceWei }));
  }

  const blocks = [makeBlockRecord(0n, ZERO_HASH, [])];
  const receipts = new Map();
  const txs = new Map();
  const logs = [];

  function makeBlockRecord(number, parentHash, txHashes, gasUsed = 0n) {
    const timestamp = BigInt(Math.floor(Date.now() / 1000)) + number; // strictly increasing
    const hash = "0x" + strip0x(toQty(number)).padStart(16, "0") + "b10c".padEnd(48, "0");
    return { number, hash, parentHash, timestamp, txHashes, gasUsed };
  }

  const latest = () => blocks[blocks.length - 1];

  function vmBlock(number, timestamp) {
    return createBlock(
      { header: { number, timestamp, gasLimit: BLOCK_GAS_LIMIT, baseFeePerGas: 0n, coinbase: "0x" + "00".repeat(20) } },
      { common },
    );
  }

  // eth_call / eth_estimateGas must not change state: run inside a checkpoint and roll back.
  async function call(tx) {
    await vm.stateManager.checkpoint();
    try {
      return await callUnsafe(tx);
    } finally {
      await vm.stateManager.revert();
    }
  }

  async function callUnsafe({ from, to, data, value, gas }) {
    const head = latest();
    const res = await vm.evm.runCall({
      caller: createAddressFromString(from || "0x" + "00".repeat(20)),
      origin: createAddressFromString(from || "0x" + "00".repeat(20)),
      to: to ? createAddressFromString(to) : undefined,
      data: hexOrEmpty(data),
      value: value ? BigInt(value) : 0n,
      gasLimit: gas ? BigInt(gas) : BLOCK_GAS_LIMIT,
      gasPrice: GAS_PRICE,
      block: vmBlock(head.number + 1n, head.timestamp + 1n),
      skipBalance: true,
    });
    const r = res.execResult;
    if (r.exceptionError) {
      const data = bytesToHex(r.returnValue);
      if (r.exceptionError.error === "revert") throw new RpcError(3, "execution reverted", data);
      throw new RpcError(-32000, `execution failed: ${r.exceptionError.error}`);
    }
    return { returnValue: bytesToHex(r.returnValue), gasUsed: r.executionGasUsed };
  }

  async function sendRaw(raw) {
    const tx = createTxFromRLP(hexToBytes(raw), { common });
    const hash = bytesToHex(tx.hash());
    const from = tx.getSenderAddress().toString();
    const parent = latest();
    const number = parent.number + 1n;
    const rec = makeBlockRecord(number, parent.hash, [hash]);
    const result = await runTx(vm, {
      tx,
      block: vmBlock(number, rec.timestamp),
      skipBlockGasLimitValidation: true,
      skipHardForkValidation: true,
    });
    rec.gasUsed = result.totalGasSpent;
    blocks.push(rec);

    const txLogs = (result.receipt.logs || []).map(([address, topics, data], i) => ({
      address: bytesToHex(address),
      topics: topics.map(bytesToHex),
      data: bytesToHex(data),
      blockNumber: toQty(number),
      blockHash: rec.hash,
      transactionHash: hash,
      transactionIndex: "0x0",
      logIndex: toQty(i),
      removed: false,
    }));
    logs.push(...txLogs);
    const to = tx.to ? tx.to.toString() : null;
    const gasPrice = tx.gasPrice ?? tx.maxFeePerGas ?? GAS_PRICE;
    txs.set(hash, {
      hash,
      from,
      to,
      nonce: toQty(tx.nonce),
      gas: toQty(tx.gasLimit),
      gasPrice: toQty(gasPrice),
      value: toQty(tx.value),
      input: bytesToHex(tx.data),
      type: toQty(tx.type),
      chainId: toQty(SANDBOX_CHAIN_ID),
      blockNumber: toQty(number),
      blockHash: rec.hash,
      transactionIndex: "0x0",
      v: toQty(tx.v ?? 0n),
      r: toQty(tx.r ?? 0n),
      s: toQty(tx.s ?? 0n),
    });
    receipts.set(hash, {
      transactionHash: hash,
      transactionIndex: "0x0",
      blockHash: rec.hash,
      blockNumber: toQty(number),
      from,
      to,
      cumulativeGasUsed: toQty(result.totalGasSpent),
      gasUsed: toQty(result.totalGasSpent),
      effectiveGasPrice: toQty(gasPrice),
      contractAddress: result.createdAddress ? result.createdAddress.toString() : null,
      logs: txLogs,
      logsBloom: ZERO_BLOOM,
      status: result.execResult.exceptionError ? "0x0" : "0x1",
      type: toQty(tx.type),
    });
    return hash;
  }

  function blockJson(rec, full) {
    return {
      number: toQty(rec.number),
      hash: rec.hash,
      parentHash: rec.parentHash,
      nonce: "0x0000000000000000",
      sha3Uncles: ZERO_HASH,
      logsBloom: ZERO_BLOOM,
      transactionsRoot: ZERO_HASH,
      stateRoot: ZERO_HASH,
      receiptsRoot: ZERO_HASH,
      miner: "0x" + "00".repeat(20),
      difficulty: "0x0",
      totalDifficulty: "0x0",
      extraData: "0x",
      size: "0x0",
      gasLimit: toQty(BLOCK_GAS_LIMIT),
      gasUsed: toQty(rec.gasUsed),
      timestamp: toQty(rec.timestamp),
      transactions: full ? rec.txHashes.map((h) => txs.get(h)) : rec.txHashes,
      uncles: [],
    };
  }

  function findBlock(tag) {
    if (tag === undefined || tag === "latest" || tag === "pending" || tag === "safe" || tag === "finalized") return latest();
    if (tag === "earliest") return blocks[0];
    const n = Number(BigInt(tag));
    return blocks[n] || null;
  }

  async function account(addr) {
    return (await vm.stateManager.getAccount(createAddressFromString(addr))) || createAccount({});
  }

  const handlers = {
    eth_chainId: () => toQty(SANDBOX_CHAIN_ID),
    net_version: () => String(SANDBOX_CHAIN_ID),
    web3_clientVersion: () => "mak-sandbox/1.0 (EthereumJS in the browser)",
    eth_accounts: () => [],
    eth_requestAccounts: () => [],
    eth_blockNumber: () => toQty(latest().number),
    eth_gasPrice: () => toQty(GAS_PRICE),
    eth_maxPriorityFeePerGas: () => "0x0",
    eth_getBalance: async ([addr]) => toQty((await account(addr)).balance),
    eth_getTransactionCount: async ([addr]) => toQty((await account(addr)).nonce),
    eth_getCode: async ([addr]) => bytesToHex(await vm.stateManager.getCode(createAddressFromString(addr))),
    eth_call: async ([tx]) => (await call(tx)).returnValue,
    eth_estimateGas: async ([tx]) => {
      const { gasUsed } = await call(tx);
      const intrinsic = 21_000n + (tx.to ? 0n : 32_000n) + BigInt(strip0x(tx.data || "0x").length) * 8n;
      return toQty(((gasUsed + intrinsic) * 13n) / 10n + 10_000n);
    },
    eth_sendRawTransaction: ([raw]) => sendRaw(raw),
    eth_getTransactionReceipt: ([hash]) => receipts.get(hash) || null,
    eth_getTransactionByHash: ([hash]) => txs.get(hash) || null,
    eth_getBlockByNumber: ([tag, full]) => {
      const b = findBlock(tag);
      return b ? blockJson(b, full) : null;
    },
    eth_getBlockByHash: ([hash, full]) => {
      const b = blocks.find((x) => x.hash === hash);
      return b ? blockJson(b, full) : null;
    },
    eth_getLogs: ([filter = {}]) => {
      const from = filter.fromBlock && filter.fromBlock !== "earliest" ? findBlock(filter.fromBlock)?.number ?? 0n : 0n;
      const to = findBlock(filter.toBlock)?.number ?? latest().number;
      const addrs = filter.address ? [].concat(filter.address).map((a) => a.toLowerCase()) : null;
      return logs.filter((l) => {
        const n = BigInt(l.blockNumber);
        if (n < from || n > to) return false;
        if (addrs && !addrs.includes(l.address.toLowerCase())) return false;
        return (filter.topics || []).every((t, i) => t == null || [].concat(t).includes(l.topics[i]));
      });
    },
  };

  return {
    vm,
    async request({ method, params = [] }) {
      const h = handlers[method];
      if (!h) throw new RpcError(-32601, `Method ${method} is not supported by the in-browser demo chain`);
      return h(params);
    },
    on() {},
    removeListener() {},
  };
}
