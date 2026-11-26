/* =========================================================
   DocuOne メインスクリプト
   入力フォームの内容を読み取り、右側の書類プレビューに反映します。

   処理の流れ：
     1. 入力が変わる
     2. render() が呼ばれる
     3. 金額を計算（calcTotals）して、プレビューを書き換える
   ========================================================= */

'use strict';

/* ---------------------------------------------------------
   1. 書類の種類ごとの設定
   書類によって変わる文言をここにまとめています。
   新しい書類（例：領収書）を増やすときは、ここに追加します。
   --------------------------------------------------------- */
const DOC_TYPES = {
  estimate: {
    title: '御見積書',
    numberLabel: '見積番号',
    dateLabel: '見積日',
    extraLabel: '有効期限', // 見積書だけの追加の日付
    lead: '下記の通りお見積り申し上げます。',
    totalLabel: '御見積金額',
    showBank: false,
  },
  delivery: {
    title: '納品書',
    numberLabel: '納品書番号',
    dateLabel: '納品日',
    extraLabel: null, // 納品書には追加の日付なし
    lead: '下記の通り納品いたしました。',
    totalLabel: '合計金額',
    showBank: false,
  },
  invoice: {
    title: '請求書',
    numberLabel: '請求書番号',
    dateLabel: '請求日',
    extraLabel: 'お支払期限',
    lead: '下記の通りご請求申し上げます。',
    totalLabel: 'ご請求金額',
    showBank: true, // 請求書だけ振込先を表示
  },
};

/* 選べる税率（%） */
const TAX_RATES = [10, 8];

/* ---------------------------------------------------------
   2. アプリの状態（明細の一覧）
   画面の明細行は、この配列の内容から作り直します。
   --------------------------------------------------------- */
let items = [
  createEmptyItem(),
];

function createEmptyItem() {
  return { name: '', qty: 1, unit: '式', price: 0, rate: 10 };
}

/* ---------------------------------------------------------
   3. 便利な関数
   --------------------------------------------------------- */

/** id を指定して要素を取得する（document.getElementById の短縮形） */
function $(id) {
  return document.getElementById(id);
}

/** 入力欄の値を取り出す（前後の空白は取り除く） */
function getValue(id) {
  return $(id).value.trim();
}

/** 数値を「¥1,234」の形にする */
function formatYen(value) {
  return '¥' + value.toLocaleString('ja-JP');
}

/** 「2026-11-26」を「2026年11月26日」の形にする */
function formatDate(isoDate) {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  return `${y}年${m}月${d}日`;
}

/** 今日の日付を「2026-11-26」の形で返す（日付入力欄の初期値用） */
function todayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** 文字列を数値に変換する。数値にできないときは 0 にする */
function toNumber(text) {
  const n = Number(text);
  return Number.isFinite(n) ? n : 0;
}

/* ---------------------------------------------------------
   4. 金額の計算
   インボイス制度のルールに合わせて、
   消費税は「税率ごとに合計してから1回だけ端数処理（切り捨て）」します。
   （明細1行ごとに消費税を計算して足し合わせる方法は使いません）
   --------------------------------------------------------- */

/** 明細1行の金額（税抜） = 数量 × 単価（1円未満は切り捨て） */
function calcLineAmount(item) {
  // 小数の計算誤差（例：0.29 × 100 = 28.999…）を防ぐため、
  // いったん小数第3位で丸めてから切り捨てる
  const raw = Math.round(item.qty * item.price * 1000) / 1000;
  return Math.floor(raw);
}

/** 書類全体の小計・税率ごとの消費税・合計を計算する */
function calcTotals(itemList) {
  // 税率ごとの対象金額（税抜）を集計する
  const baseByRate = {};
  TAX_RATES.forEach((rate) => { baseByRate[rate] = 0; });

  itemList.forEach((item) => {
    baseByRate[item.rate] += calcLineAmount(item);
  });

  // 税率ごとに消費税を計算する（1円未満切り捨て）
  const taxes = TAX_RATES
    .filter((rate) => baseByRate[rate] > 0)
    .map((rate) => ({
      rate,
      base: baseByRate[rate],
      tax: Math.floor((baseByRate[rate] * rate) / 100),
    }));

  const subtotal = taxes.reduce((sum, t) => sum + t.base, 0);
  const taxTotal = taxes.reduce((sum, t) => sum + t.tax, 0);

  return { subtotal, taxes, taxTotal, total: subtotal + taxTotal };
}

/* ---------------------------------------------------------
   5. 明細の入力行を作る（左側のフォーム）
   --------------------------------------------------------- */
function renderItemEditor() {
  const list = $('item-list');
  list.replaceChildren(); // いったん空にしてから作り直す

  items.forEach((item, index) => {
    const row = document.createElement('div');
    row.className = 'item-row';

    row.append(
      createInput('text', item.name, '品名', (v) => { item.name = v; }),
      createInput('number', item.qty, '数量', (v) => { item.qty = toNumber(v); }, { min: 0, step: 'any' }),
      createInput('text', item.unit, '単位', (v) => { item.unit = v; }),
      createInput('number', item.price, '単価', (v) => { item.price = toNumber(v); }, { min: 0, step: 1 }),
      createRateSelect(item),
      createDeleteButton(index),
    );

    list.append(row);
  });
}

/** 入力欄を1つ作る。入力されるたびに onChange を呼び、プレビューを更新する */
function createInput(type, value, label, onChange, attrs = {}) {
  const input = document.createElement('input');
  input.type = type;
  input.value = value;
  input.setAttribute('aria-label', label);
  Object.entries(attrs).forEach(([key, val]) => input.setAttribute(key, val));

  input.addEventListener('input', () => {
    onChange(input.value);
    renderPreview();
  });
  return input;
}

/** 税率の選択欄を作る */
function createRateSelect(item) {
  const select = document.createElement('select');
  select.setAttribute('aria-label', '税率');

  TAX_RATES.forEach((rate) => {
    const option = document.createElement('option');
    option.value = rate;
    option.textContent = `${rate}%`;
    option.selected = item.rate === rate;
    select.append(option);
  });

  select.addEventListener('change', () => {
    item.rate = Number(select.value);
    renderPreview();
  });
  return select;
}

/** 明細を削除するボタンを作る（最後の1行は消せないようにする） */
function createDeleteButton(index) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn btn-delete';
  button.textContent = '✕';
  button.setAttribute('aria-label', `${index + 1}行目を削除`);
  button.disabled = items.length === 1;

  button.addEventListener('click', () => {
    items.splice(index, 1);
    renderItemEditor();
    renderPreview();
  });
  return button;
}

/* ---------------------------------------------------------
   6. 書類プレビューを書き換える（右側）
   ※ 入力された文字は textContent で表示しています。
     innerHTML を使わないことで、入力にHTMLタグが含まれていても
     そのまま文字として表示され、意図しない動作を防げます。
   --------------------------------------------------------- */
function renderPreview() {
  const type = document.querySelector('input[name="docType"]:checked').value;
  const config = DOC_TYPES[type];

  // --- 書類の種類によって変わる部分 ---
  $('pv-title').textContent = config.title;
  $('pv-number-label').textContent = config.numberLabel;
  $('pv-date-label').textContent = config.dateLabel;
  $('pv-lead').textContent = config.lead;
  $('pv-total-label').textContent = config.totalLabel;

  // フォーム側のラベルも書類に合わせて変える
  $('label-issue-date').textContent = config.dateLabel;
  $('label-doc-number').textContent = config.numberLabel;

  // 追加の日付（有効期限・お支払期限）
  const hasExtra = config.extraLabel !== null;
  $('field-extra-date').hidden = !hasExtra;
  $('pv-extra-row').hidden = !hasExtra || !getValue('extraDate');
  if (hasExtra) {
    $('label-extra-date').textContent = config.extraLabel;
    $('pv-extra-label').textContent = config.extraLabel;
    $('pv-extra').textContent = formatDate(getValue('extraDate'));
  }

  // --- 基本情報 ---
  $('pv-number').textContent = getValue('docNumber');
  $('pv-date').textContent = formatDate(getValue('issueDate'));
  $('pv-subject').textContent = getValue('subject');

  // --- 宛先 ---
  const clientName = getValue('clientName');
  const clientPerson = getValue('clientPerson');
  // 担当者名があれば会社名は「御中」をつけず、担当者に「様」をつける
  $('pv-client-name').textContent = clientName
    ? clientName + (clientPerson ? '' : ' 御中')
    : '（宛先未入力）';
  $('pv-client-person').textContent = clientPerson ? `${clientPerson} 様` : '';

  // --- 自社情報 ---
  $('pv-my-company').textContent = getValue('myCompany');
  $('pv-my-address').textContent = getValue('myAddress');
  $('pv-my-tel').textContent = getValue('myTel') ? `TEL：${getValue('myTel')}` : '';
  const regNumber = getValue('regNumber');
  $('pv-reg-number').textContent = regNumber ? `登録番号：${regNumber}` : '';
  // 登録番号の形式チェック（T＋13桁の数字）
  $('regNumber-hint').hidden = regNumber === '' || /^T\d{13}$/.test(regNumber);

  // --- 明細と金額 ---
  renderItemRows();
  const totals = calcTotals(items);
  $('pv-total-top').textContent = formatYen(totals.total);
  renderSummary(totals);

  // 8%の明細があるときだけ「※は軽減税率対象」の注記を出す
  $('pv-reduced-note').hidden = !items.some((item) => item.rate === 8);

  // --- 振込先（請求書のみ）と備考 ---
  $('field-bank').hidden = !config.showBank;
  $('pv-bank').textContent = getValue('bankInfo');
  $('pv-bank-box').hidden = !config.showBank || !getValue('bankInfo');

  $('pv-notes').textContent = getValue('notes');
  $('pv-notes-box').hidden = !getValue('notes');
}

/** プレビューの明細表を作る */
function renderItemRows() {
  const tbody = $('pv-item-rows');
  tbody.replaceChildren();

  items.forEach((item) => {
    const tr = document.createElement('tr');
    const mark = item.rate === 8 ? ' ※' : '';
    tr.append(
      createCell(item.name + mark),
      createCell(item.qty.toLocaleString('ja-JP'), 'num'),
      createCell(item.unit, 'center'),
      createCell(formatYen(item.price), 'num'),
      createCell(formatYen(calcLineAmount(item)), 'num'),
    );
    tbody.append(tr);
  });
}

/** 表のセルを1つ作る */
function createCell(text, className = '') {
  const td = document.createElement('td');
  td.textContent = text;
  if (className) td.className = className;
  return td;
}

/** 小計・税率ごとの消費税・合計の表を作る */
function renderSummary(totals) {
  const tbody = $('pv-summary-rows');
  tbody.replaceChildren();

  const addRow = (label, value, className = '') => {
    const tr = document.createElement('tr');
    if (className) tr.className = className;
    const th = document.createElement('th');
    th.textContent = label;
    const td = document.createElement('td');
    td.textContent = value;
    tr.append(th, td);
    tbody.append(tr);
  };

  addRow('小計（税抜）', formatYen(totals.subtotal));
  totals.taxes.forEach((t) => {
    addRow(`${t.rate}%対象`, formatYen(t.base));
    addRow(`消費税（${t.rate}%）`, formatYen(t.tax));
  });
  addRow('合計（税込）', formatYen(totals.total), 'total');
}

/* ---------------------------------------------------------
   7. 登録データ（品目・取引先）の選択欄
   登録データ本体の保存と編集画面は master.js にあります。
   --------------------------------------------------------- */

/** 選択欄の中身を作り直す（先頭の「選択してください」は残す） */
function fillSelect(select, list, toLabel) {
  const placeholder = select.options[0];
  select.replaceChildren(placeholder);
  list.forEach((entry, index) => {
    const option = document.createElement('option');
    option.value = String(index); // 登録データの何番目か
    option.textContent = toLabel(entry);
    select.append(option);
  });
  select.value = '';
}

/** 品目と取引先の選択欄を、最新の登録データで作り直す */
function renderMasterSelects() {
  fillSelect($('product-select'), master.products,
    (p) => `${p.name}（${formatYen(p.price)}／${p.unit}）`);
  fillSelect($('client-select'), master.clients,
    (c) => (c.person ? `${c.name}（${c.person} 様）` : c.name));
}

/** 明細が「まだ何も入力していない1行だけ」の状態かどうか */
function hasOnlyEmptyItem() {
  return items.length === 1 && items[0].name === '' && items[0].price === 0;
}

/** 登録済みの品目を選んだとき：その品目の行を追加する */
function onProductSelected() {
  const select = $('product-select');
  const product = master.products[Number(select.value)];
  if (!product) return;

  const newItem = { name: product.name, qty: 1, unit: product.unit, price: product.price, rate: product.rate };
  // 空の1行しかなければ、その行を置き換える（空の行が残らないように）
  if (hasOnlyEmptyItem()) {
    items = [newItem];
  } else {
    items.push(newItem);
  }

  select.value = ''; // 続けて別の品目を選べるように戻す
  renderItemEditor();
  renderPreview();
}

/** 登録済みの取引先を選んだとき：会社名と担当者名を入力する */
function onClientSelected() {
  const select = $('client-select');
  const client = master.clients[Number(select.value)];
  if (!client) return;

  $('clientName').value = client.name;
  $('clientPerson').value = client.person;
  select.value = '';
  renderPreview();
}

/* ---------------------------------------------------------
   8. 初期設定（ページを開いたときに1回だけ実行）
   --------------------------------------------------------- */
function init() {
  // 発行日の初期値は今日
  $('issueDate').value = todayIso();

  // フォームの入力欄が変わったら、プレビューを更新する
  document.querySelector('.editor').addEventListener('input', (event) => {
    // 明細の入力欄は個別に処理しているので、ここでは除外
    if (event.target.closest('#item-list')) return;
    renderPreview();
  });

  // 明細を追加
  $('add-item-button').addEventListener('click', () => {
    items.push(createEmptyItem());
    renderItemEditor();
    renderPreview();
  });

  // 印刷・PDF保存（ブラウザの印刷画面を開く）
  $('print-button').addEventListener('click', () => {
    window.print();
  });

  // 登録データの選択欄
  $('product-select').addEventListener('change', onProductSelected);
  $('client-select').addEventListener('change', onClientSelected);

  // 登録画面で保存したら、選択欄を更新する
  initMasterDialog(renderMasterSelects);

  renderMasterSelects();
  renderItemEditor();
  renderPreview();
}

init();
