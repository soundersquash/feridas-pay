import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { ContractFactory, encodeBytes32String, id, ZeroAddress } from 'ethers';
import { testNetwork } from '../scripts/test-network.mjs';


const artifact = JSON.parse(await readFile(new URL('../src/book.json', import.meta.url)));
test('buyer pays the issuing wallet once, with exact tUSD8 allowance and a persistent receipt', async t => {
  const {local, provider, merchant, buyer, token, close} = await testNetwork();
  t.after(close);
  const book = await new ContractFactory(artifact.abi, artifact.bytecode, merchant).deploy();
  await book.waitForDeployment();
  assert.equal(await provider.getCode(book.target), artifact.runtime);
  const amount = 12500001n;
  const deadline = (await provider.getBlock('latest')).timestamp + 600;
  const memo = encodeBytes32String('Studio retainer');
  const salt = id('first');
  const invoiceId = await book.issue.staticCall(salt, amount, deadline, memo);
  await (await book.issue(salt, amount, deadline, memo)).wait();
  await assert.rejects(book.issue.staticCall(salt, amount, deadline, memo), /Already issued/);
  const checkout = book.connect(buyer);
  await assert.rejects(book.pay.staticCall(invoiceId), /Use a buyer wallet/);
  await assert.rejects(checkout.pay.staticCall(invoiceId));
  assert.equal((await book.invoices(invoiceId)).payer, ZeroAddress);
  await (await token.approve(book.target, amount)).wait();
  const result = await (await checkout.pay(invoiceId)).wait();
  assert.equal(book.interface.parseLog(result.logs.at(-1)).name, 'Paid');
  assert.equal(await token.balanceOf(merchant.address), amount);
  assert.equal(await token.allowance(buyer.address, book.target), 0n);
  assert.equal((await book.invoices(invoiceId)).payer, buyer.address);
  await assert.rejects(checkout.pay.staticCall(invoiceId), /Already paid/);
  const nextId = await book.issue.staticCall(id('next'), amount, deadline, memo);
  await (await book.issue(id('next'), amount, deadline, memo)).wait();
  await local.request({method: 'evm_increaseTime', params:[601]});
  await local.request({method: 'evm_mine', params:[]});
  await assert.rejects(checkout.pay.staticCall(nextId), /Expired/);
  await assert.rejects(checkout.pay.staticCall(id('unknown')), /Unknown invoice/);
});

