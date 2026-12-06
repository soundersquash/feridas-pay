import './style.css';
import {
  AbiCoder, BrowserProvider, Contract, ContractFactory, JsonRpcProvider, ZeroAddress,
  decodeBytes32String, encodeBytes32String, formatUnits, getAddress, hexlify,
  isAddress, keccak256, parseUnits, randomBytes
} from 'ethers';
import artifact from './book.json';

const rpc = 'https://rpc-test.qday.info';
const explorer = 'https://explorer-test.qday.info';
const tokenAddress = '0x456569838f1d43009A91ebA4263147Afd7233483';
const tokenAbi = ['function balanceOf(address) view returns (uint256)',
  'function allowance(address,address) view returns (uint256)', 'function approve(address,uint256) returns (bool)'];
const reader = new JsonRpcProvider(rpc, 44005);
const $ = id => document.getElementById(id);
const desk = $('desk');
const statusRegion = () => $('paymentStatus') || $('status');
const status = message => { statusRegion().textContent = message; };
const stored = key => { try { return localStorage.getItem('folio.' + key); } catch { return null; } };
const save = (key, value) => { try { localStorage.setItem('folio.' + key, value); } catch { /* The invoice URL also works without storage. */ } };
const addressRoute = /^#invoice\/(0x[\da-f]{40})\/(0x[\da-f]{64})$/i;

function historyList() {
  try {
    return JSON.parse(stored('history') || '[]').filter(item => typeof item.ref === 'string' && addressRoute.test(item.hash)).slice(0, 30);
  } catch { return []; }
}
function remember(hash, ref, amount, deadline) {
  const entry = { hash, ref, amount: formatUnits(amount, 6), due: Number(deadline) * 1000 };
  save('history', JSON.stringify([entry, ...historyList().filter(i => i.hash !== hash)].slice(0, 30)));
}
function drawHistory() {
  const section = $('recent');
  const items = historyList();
  section.replaceChildren();
  const note = document.createElement('p');
  note.textContent = items.length ? 'Viewed on this device' : 'Invoices you create or open on this device will appear here.';
  section.append(note);
  for (const item of items) {
    const link = document.createElement('a');
    link.href = item.hash;
    const description = document.createElement('span');
    description.textContent = item.ref;
    if (Number.isFinite(item.due)) {
      const due = document.createElement('small');
      due.textContent = 'Due ' + new Date(item.due).toLocaleDateString(undefined, {month:'short', day:'numeric', year:'numeric'});
      description.append(due);
    }
    link.append(description);
    if (typeof item.amount === 'string') {
      const amount = document.createElement('span');
      amount.className = 'history-amount';
      amount.textContent = item.amount + ' tUSD8';
      link.append(amount);
    }
    section.append(link);
  }
}
function action(label, run, form = false) {
  const btn = document.createElement('button');
  btn.type = form ? 'submit' : 'button';
  btn.textContent = label;
  const container = form ? $('form') : desk;
  container.append(btn);
  const handle = async event => {
    event.preventDefault();
    if (btn.matches(':disabled')) return;
    const paymentControls = btn.closest('#paymentControls');
    if (paymentControls) paymentControls.disabled = true;
    btn.disabled = true;
    if (form) btn.setAttribute('aria-busy', 'true');
    try { await run(); }
    catch (error) {
      status(error.code === 4001 || error.code === 'ACTION_REJECTED' ? 'Wallet request declined.' :
        error.reason || error.shortMessage || error.message || 'Request failed. Please retry.');
    } finally {
      btn.disabled = false;
      if (paymentControls) paymentControls.disabled = false;
      btn.removeAttribute('aria-busy');
    }
  };
  (form ? container : btn).addEventListener(form ? 'submit' : 'click', handle);
  return btn;
}
async function wallet() {
  if (!window.ethereum) throw Error('Open this app in a browser with an EVM wallet.');
  status('Choose your account in the wallet to continue.');
  await ethereum.request({ method: 'eth_requestAccounts' });
  if (Number(await ethereum.request({ method: 'eth_chainId' })) !== 44005) {
    try { await ethereum.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0xabe5' }] }); }
    catch (e) {
      if (e.code !== 4902) throw e;
      await ethereum.request({ method: 'wallet_addEthereumChain', params: [{
        chainId: '0xabe5', chainName: 'QDay Aevum', rpcUrls: [rpc], blockExplorerUrls: [explorer],
        nativeCurrency: { name: 'Test QDAY', symbol: 'tQDAY', decimals: 18 }
      }] });
    }
  }
  if (Number(await ethereum.request({ method: 'eth_chainId' })) !== 44005) throw Error('Switch your wallet to Aevum testnet.');
  return new BrowserProvider(ethereum, 44005).getSigner();
}
async function bookAt(address, provider) {
  const chain = provider.provider || provider;
  if (await chain.getCode(address) !== artifact.runtime) throw Error('This address does not contain the expected Feridas Pay invoice contract.');
  return new Contract(address, artifact.abi, provider);
}
function showTx(hash) {
  status('Transaction sent. Waiting for confirmation. ');
  const a = document.createElement('a');
  a.href = explorer + '/tx/' + hash; a.target = '_blank'; a.rel = 'noreferrer'; a.textContent = 'View transaction ↗';
  statusRegion().append(a);
}
function shareOptions(url, ref, amount, paid = false) {
  const section = $('shareTemplate').content.firstElementChild.cloneNode(true);
  section.classList.toggle('touch-sharing', navigator.maxTouchPoints > 0);
  const title = paid ? 'Feridas Pay receipt' : 'Feridas Pay invoice';
  const text = title + ' · ' + ref.replace(/[\u0000-\u001f\u007f]+/g, ' ') + ' · ' + formatUnits(amount, 6) + ' tUSD8 (Aevum testnet)';
  const message = text + '\n' + url;
  section.querySelector('legend').textContent = paid ? 'Share receipt' : 'Share invoice';
  section.querySelector('[data-target="whatsapp"]').href = 'https://wa.me/?text=' + encodeURIComponent(message);
  section.querySelector('[data-target="telegram"]').href = 'https://t.me/share/url?url=' + encodeURIComponent(url) + '&text=' + encodeURIComponent(text);
  section.querySelector('[data-target="email"]').href = 'mailto:?subject=' + encodeURIComponent(title) + '&body=' + encodeURIComponent(message);
  const note = section.querySelector('.share-note');
  if (['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
    note.textContent = 'Local preview links open on this device only.';
  }
  const data = {title, text, url};
  if (navigator.share && (!navigator.canShare || navigator.canShare(data))) {
    const more = section.querySelector('[data-target="more"]');
    more.hidden = false;
    more.addEventListener('click', async () => {
      try { await navigator.share(data); }
      catch (error) {
        if (error.name !== 'AbortError') note.textContent = 'Choose a sharing option above or copy the link.';
      }
    });
  }
  return section;
}
function issuePage() {
  const book = stored('book');
  document.body.classList.add('composing');
  $('switchView').addEventListener('click', () => {
    const viewing = document.body.classList.toggle('viewing-proof');
    $('switchView').setAttribute('aria-expanded', String(viewing));
    $('switchView').textContent = viewing ? 'Edit invoice' : 'Preview';
  });
  $('newLink').setAttribute('aria-current', 'page');
  desk.innerHTML = `
    <form id="form">
      <div class="field">
        <label for="amount">Amount</label>
        <div class="amountfield">
          <input id="amount" required inputmode="numeric" pattern="[0-9]*" aria-describedby="currency" placeholder="0">
          <span class="decimal-point" aria-hidden="true">.</span>
          <input id="fraction" inputmode="numeric" pattern="[0-9]{0,6}" maxlength="6" aria-label="Fractional amount" aria-describedby="currency" placeholder="00">
          <span id="currency">tUSD8</span>
        </div>
      </div>
      <div class="field">
        <div class="labelrow"><label for="memo">Reference</label><span class="fieldmeta" id="memoSize"></span></div>
        <input id="memo" required maxlength="31" aria-describedby="memoSize" placeholder="e.g. December studio retainer">
      </div>
      <div class="field">
        <div class="labelrow"><label for="date">Due by</label><span class="fieldmeta" id="zone"></span></div>
        <input id="date" type="datetime-local" aria-describedby="zone" required>
        <div class="terms" role="group" aria-label="Payment terms">
          <button type="button" data-days="7">7 days</button>
          <button type="button" data-days="14">14 days</button>
          <button type="button" data-days="30">30 days</button>
        </div>
      </div>
    </form>
    <p id="setup"></p>`;
  $('zone').textContent = Intl.DateTimeFormat().resolvedOptions().timeZone.replaceAll('_', ' ');
  for (const field of [$('amount'), $('fraction')]) {
    let previous = '';
    function rejectInvalid(event, text) {
      if (text && /\D/.test(text)) event.preventDefault();
    }
    field.addEventListener('beforeinput', event => rejectInvalid(event, event.data));
    field.addEventListener('paste', event => rejectInvalid(event, event.clipboardData?.getData('text')));
    field.addEventListener('drop', event => rejectInvalid(event, event.dataTransfer?.getData('text')));
    field.addEventListener('input', () => {
      if (/\D/.test(field.value)) field.value = previous;
      else previous = field.value;
    });
  }
  $('amount').addEventListener('keydown', event => {
    if (event.key === '.' || event.key === ',') {
      event.preventDefault();
      $('fraction').focus();
      $('fraction').select();
    }
  });
  document.querySelector('.amountfield').addEventListener('click', event => {
    if (event.target.matches('.amountfield, #currency')) $('amount').focus();
    if (event.target.matches('.decimal-point')) $('fraction').focus();
  });
  function amountText() {
    const whole = $('amount').value || '0';
    const fraction = $('fraction').value;
    return fraction ? whole + '.' + fraction : whole;
  }
  const presets = [...document.querySelectorAll('.terms button')];
  function chooseTerm(selected) {
    const due = new Date();
    due.setDate(due.getDate() + Number(selected.dataset.days));
    $('date').value = new Date(due.getTime() - due.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    for (const button of presets) button.setAttribute('aria-pressed', String(button === selected));
    preview();
  }
  for (const button of presets) button.addEventListener('click', () => chooseTerm(button));
  $('date').addEventListener('input', () => {
    for (const button of presets) button.setAttribute('aria-pressed', 'false');
  });
  function preview() {
    $('ref').textContent = $('memo').value.trim() || 'Untitled invoice';
    $('amount').required = !$('fraction').value;
    $('total').textContent = $('amount').value || $('fraction').value ? amountText() : '0.00';
    $('memoSize').textContent = new TextEncoder().encode($('memo').value.trim()).length + ' / 31 bytes';
    $('due').textContent = $('date').value ? formatDate(new Date($('date').value)) : '—';
  }
  $('form').addEventListener('input', preview);
  chooseTerm(presets[0]);
  $('setup').textContent = book ? 'Your issuing wallet receives each payment directly.' :
    'First invoice? Your wallet will ask you to open the invoice book, then sign the invoice.';
  action('Send invoice', async () => {
    const ref = $('memo').value.trim();
    if (!ref || new TextEncoder().encode(ref).length > 31 || ref.includes('\0')) throw Error('Use a reference of 1–31 UTF-8 bytes.');
    if (/\D/.test($('amount').value) || !/^\d{0,6}$/.test($('fraction').value)) throw Error('Enter digits only, with up to six fractional digits.');
    const amount = parseUnits(amountText(), 6);
    const deadline = Math.floor(new Date($('date').value).getTime() / 1000);
    if (!amount || amount >= 2n ** 96n || !Number.isFinite(deadline) || deadline <= Date.now() / 1000) throw Error('Check the amount and choose a future deadline.');
    const signer = await wallet();
    let address = stored('book');
    if (!address) {
      status('Confirm deployment of your invoice book.');
      const deployment = await new ContractFactory(artifact.abi, artifact.bytecode, signer).deploy();
      showTx(deployment.deploymentTransaction().hash);
      await deployment.waitForDeployment();
      address = await deployment.getAddress(); save('book', address);
    }
    const contract = await bookAt(address, signer);
    const salt = hexlify(randomBytes(32));
    const id = keccak256(AbiCoder.defaultAbiCoder().encode(['address', 'bytes32'], [await signer.getAddress(), salt]));
    status('Confirm invoice issuance in your wallet.');
    const tx = await contract.issue(salt, amount, deadline, encodeBytes32String(ref));
    const hash = '#invoice/' + address + '/' + id;
    showTx(tx.hash); remember(hash, ref, amount, deadline); drawHistory();
    await tx.wait();
    status('Invoice confirmed. Your link is ready to send.');
    const invoiceUrl = location.origin + location.pathname + hash;
    $('dispatchSummary').textContent = ref + ' · ' + formatUnits(amount, 6) + ' tUSD8';
    $('invoiceLink').value = invoiceUrl;
    $('openInvoice').href = invoiceUrl;
    $('dispatchShare').replaceChildren(shareOptions(invoiceUrl, ref, amount));
    $('dispatch').showModal();
  }, true);
  drawHistory();
}
async function checkout(address, id) {
  document.body.classList.add('checkout');
  $('heading').textContent = 'Review invoice';
  $('intro').textContent = 'Looking up the invoice on Aevum.';
  $('previewLabel').textContent = 'Invoice record';
  $('stamp').textContent = 'LOADING';
  desk.innerHTML = '<h2>Loading invoice…</h2>';
  const contract = await bookAt(address, reader);
  const invoice = await contract.invoices(id);
  if (invoice.merchant === ZeroAddress) throw Error('Invoice not found in this book.');
  let ref;
  try { ref = decodeBytes32String(invoice.memo); } catch { ref = invoice.memo; }
  const paid = invoice.payer !== ZeroAddress;
  const expired = Number(invoice.deadline) * 1000 <= Date.now();
  $('stamp').textContent = paid ? 'PAID' : expired ? 'EXPIRED' : 'OPEN';
  $('heading').textContent = paid ? 'Payment receipt' : 'Review invoice';
  $('intro').textContent = paid ? 'The payment is recorded on Aevum.' : expired ? 'The payment window has closed.' : 'Check the payee and amount before paying.';
  $('doctype').textContent = paid ? 'Receipt' : 'Invoice';
  $('previewLabel').textContent = paid ? 'Settlement record' : 'Invoice record';
  document.querySelector('.paper small').textContent = paid ? 'AMOUNT PAID' : 'AMOUNT DUE';
  $('total').textContent = formatUnits(invoice.amount, 6);
  $('ref').textContent = ref;
  $('due').textContent = formatDate(new Date(Number(invoice.deadline) * 1000));
  desk.innerHTML = '<h2 id="paneltitle"></h2><p>Receiving wallet</p><code class="address" id="merchant"></code>';
  $('paneltitle').textContent = paid ? 'Payment confirmed' : 'Payment details';
  $('merchant').textContent = invoice.merchant;
  status('');
  if (paid) {
    desk.insertAdjacentHTML('beforeend', '<p>Paid by</p><code class="address" id="buyer"></code><p id="paidAt"></p>');
    $('buyer').textContent = invoice.payer;
    $('paidAt').textContent = 'Confirmed ' + new Date(Number(invoice.paidAt) * 1000).toLocaleString();
  } else if (expired) {
    status('This invoice has expired. Ask the merchant for a new one.');
  } else {
    desk.insertAdjacentHTML('beforeend', `<form id="form">
      <label for="expected">Confirm merchant wallet</label>
      <p>Enter the address you received from the merchant through a separate trusted channel.</p>
      <input id="expected" required autocomplete="off" spellcheck="false" placeholder="0x…">
      <fieldset id="paymentControls" aria-label="Invoice payment"><div class="payment-actions"></div>
        <p id="paymentStatus" role="status"></p>
      </fieldset>
    </form>`);
    const connect = action('Connect wallet', async () => {
      const signer = await wallet();
      const account = await signer.getAddress();
      connect.textContent = account.slice(0, 6) + '…' + account.slice(-4);
      connect.title = 'Connected wallet ' + account;
      status(account === invoice.merchant ? 'This is the receiving wallet. Choose a buyer account in your wallet to pay.' : 'Wallet connected on Aevum.');
    });
    connect.id = 'connectPayer';
    const pay = action('Pay ' + formatUnits(invoice.amount, 6) + ' tUSD8', async () => {
      const expected = $('expected').value.trim();
      if (!isAddress(expected) || getAddress(expected) !== invoice.merchant) {
        throw Error('Merchant address mismatch. Check with the merchant.');
      }
      const signer = await wallet();
      const payer = await signer.getAddress();
      if (payer === invoice.merchant) throw Error('Use a different wallet to pay this invoice.');
      const book = await bookAt(address, signer);
      const current = await book.invoices(id);
      if (current.payer !== ZeroAddress) return checkout(address, id);
      if (Number(current.deadline) <= Date.now() / 1000) throw Error('Invoice expired.');
      const token = new Contract(tokenAddress, tokenAbi, signer);
      if (await token.balanceOf(payer) < invoice.amount) throw Error('Insufficient test tUSD8. Use the test token faucet.');
      if (await token.allowance(payer, address) < invoice.amount) {
        status('Approve the invoice amount in your wallet.');
        const approval = await token.approve(address, invoice.amount);
        showTx(approval.hash); await approval.wait();
      }
      status('Confirm payment to the merchant in your wallet.');
      const tx = await book.pay(id);
      showTx(tx.hash); await tx.wait();
      await checkout(address, id);
    }, true);
    $('paymentControls').querySelector('.payment-actions').append(connect, pay);
  }
  action(paid ? 'Copy receipt link' : 'Copy invoice link', async () => {
    await navigator.clipboard.writeText(location.href); status('Link copied.');
  });
  const a = document.createElement('a');
  a.href = explorer + '/address/' + address; a.target = '_blank'; a.rel = 'noreferrer'; a.textContent = 'View contract ↗';
  desk.append(a);
  desk.append(shareOptions(location.origin + location.pathname + location.hash, ref, invoice.amount, paid));
  remember(location.hash, ref, invoice.amount, invoice.deadline); drawHistory();
}
function formatDate(date) {
  return date.toLocaleString(undefined, {month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short'});
}
$('historyLink').addEventListener('click', () => {
  drawHistory();
  $('historyDialog').showModal();
});
$('closeHistory').addEventListener('click', () => $('historyDialog').close());
$('copyDispatch').addEventListener('click', async () => {
  const field = $('invoiceLink');
  try {
    await navigator.clipboard.writeText(field.value);
    $('copyFeedback').textContent = 'Link copied.';
  } catch {
    field.focus();
    field.select();
    $('copyFeedback').textContent = 'Link selected. Use your device’s Copy command.';
  }
});
$('invoiceLink').addEventListener('click', event => event.currentTarget.select());
$('dispatch').addEventListener('close', () => location.assign($('openInvoice').href));
window.addEventListener('hashchange', () => location.reload());
function resetPayer() {
  const button = $('connectPayer');
  if (!button) return;
  button.textContent = 'Connect wallet';
  button.removeAttribute('title');
}
window.ethereum?.on?.('accountsChanged', resetPayer);
window.ethereum?.on?.('chainChanged', resetPayer);
function showSealedLetter(hash) {
  const letter = $('letter');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const key = 'folio.opened.' + hash.toLowerCase();
  try { if (sessionStorage.getItem(key)) return; } catch { /* Storage is optional. */ }
  letter.showModal();
  $('skipLetter').onclick = () => letter.close();
  letter.addEventListener('close', () => {
    try { sessionStorage.setItem(key, '1'); } catch { /* The invoice remains accessible. */ }
  }, {once:true});
}

function revealLetter() {
  const letter = $('letter');
  if (!letter.open) return;
  const close = () => { if (letter.open) letter.close(); };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return close();
  const paper = $('invoicePreview').querySelector('.paper');
  const envelope = letter.querySelector('.letter-envelope');
  const target = paper.getBoundingClientRect();
  const start = envelope.getBoundingClientRect();
  const sheet = paper.cloneNode(true);
  for (const element of sheet.querySelectorAll('[id]')) element.removeAttribute('id');
  sheet.classList.add('unfolding-sheet');
  sheet.style.width = getComputedStyle(paper).width;
  sheet.style.setProperty('--folded', Math.min(start.width * .9 / paper.offsetWidth, start.height * .92 / paper.offsetHeight));
  sheet.style.setProperty('--travel-x', (target.left + target.width / 2 - start.left - start.width / 2) + 'px');
  sheet.style.setProperty('--travel-y', (target.top + target.height / 2 - start.top - start.height / 2) + 'px');
  envelope.append(sheet);
  window.addEventListener('resize', close);
  letter.addEventListener('close', () => {
    window.removeEventListener('resize', close);
    sheet.remove();
  }, {once:true});
  letter.classList.add('revealing');
  const reveal = sheet.getAnimations().find(animation => animation.animationName === 'unfold-to-invoice');
  if (reveal) reveal.finished.then(close, close);
  else close();
}
if (!location.hash) issuePage();
else {
  const match = location.hash.match(addressRoute);
  try {
    if (!match) throw Error('Invalid invoice link.');
    showSealedLetter(location.hash);
    await checkout(getAddress(match[1]), match[2]);
    revealLetter();
  } catch (error) {
    if ($('letter').open) $('letter').close();
    $('heading').textContent = 'Invoice unavailable';
    $('intro').textContent = 'Check the link and try again.';
    $('stamp').textContent = 'UNAVAILABLE'; desk.innerHTML = '<h2>Unable to load invoice</h2>';
    status(error.shortMessage || error.message); action('Retry', () => location.reload());
  }
}

