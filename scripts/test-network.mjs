import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BrowserProvider, Contract } from 'ethers';
import ganache from 'ganache';
import solc from 'solc';
const tokenAddress = '0x456569838f1d43009A91ebA4263147Afd7233483';
const mock = `pragma solidity 0.8.30;
contract MockToken {
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;
    function mint(address to, uint256 amount) external { balanceOf[to] += amount; }
    function approve(address spender, uint256 amount) external returns (bool) {
        allowance[msg.sender][spender] = amount;
        return true;
    }
    function transferFrom(address from, address to, uint256 amount) external returns (bool) {
        allowance[from][msg.sender] -= amount;
        balanceOf[from] -= amount;
        balanceOf[to] += amount;
        return true;
    }
}`;
export async function testNetwork() {
  const dbPath = await mkdtemp(join(tmpdir(), 'folio-test-'));
  const local = ganache.provider({database: {dbPath}, chain: {chainId: 44005}, logging: {quiet: true}});
  const provider = new BrowserProvider(local);
  provider.pollingInterval = 30;
  const [merchant, buyer] = await Promise.all([provider.getSigner(0), provider.getSigner(1)]);
  const result = JSON.parse(solc.compile(JSON.stringify({
    language: 'Solidity', sources: {'Mock.sol': {content: mock}},
    settings: {evmVersion: 'paris', outputSelection: {'*': {'*': ['abi', 'evm.deployedBytecode.object']}}}
  }))).contracts['Mock.sol'].MockToken;
  await local.request({method:'evm_setAccountCode', params:[tokenAddress, '0x' + result.evm.deployedBytecode.object]});
  const token = new Contract(tokenAddress, result.abi, buyer);
  await (await token.mint(buyer.address, 100000000n)).wait();
  async function close() {
    provider.destroy();
    await local.disconnect();
    await rm(dbPath, {recursive: true, force: true, maxRetries: 6, retryDelay: 150});
  }
  return {local, provider, merchant, buyer, token, close};
}

