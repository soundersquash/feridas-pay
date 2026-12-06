import fs from 'node:fs/promises';
import solc from 'solc';

const source = await fs.readFile(new URL('../contracts/InvoiceBook.sol', import.meta.url), 'utf8');
const input = {
  language: 'Solidity',
  sources: { 'InvoiceBook.sol': { content: source } },
  settings: {
    optimizer: { enabled: true, runs: 200 },
    evmVersion: 'paris',
    outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object', 'evm.deployedBytecode.object'] } }
  }
};
const result = JSON.parse(solc.compile(JSON.stringify(input)));
for (const issue of result.errors ?? []) {
  if (issue.severity === 'error') throw Error(issue.formattedMessage);
}
const { abi, evm } = result.contracts['InvoiceBook.sol'].InvoiceBook;
await fs.writeFile(new URL('../src/book.json', import.meta.url), JSON.stringify({
  abi, bytecode: '0x' + evm.bytecode.object, runtime: '0x' + evm.deployedBytecode.object
}));

