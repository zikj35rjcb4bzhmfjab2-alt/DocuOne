/* =========================================================
   DocuOne 登録データ（品目・取引先）の保存と登録画面
   - 登録データはブラウザの localStorage に保存します
   - 保存データがなければ master-data.js の初期サンプルを使います
   - 登録画面では「下書き」を編集し、「保存」を押したときだけ反映します
   ========================================================= */

'use strict';

/* 保存に使う名前（キー）。データの形を変えるときは v2 などに変える */
const MASTER_STORAGE_KEY = 'docuone.master.v1';

/* ---------------------------------------------------------
   1. 読み込みと保存
   --------------------------------------------------------- */

/** 初期サンプルのコピーを作る（元のデータを書き換えないため） */
function copyDefaultMaster() {
  return JSON.parse(JSON.stringify(DEFAULT_MASTER));
}

/** 保存されている登録データを読み込む。なければ初期サンプルを返す */
function loadMaster() {
  try {
    const saved = localStorage.getItem(MASTER_STORAGE_KEY);
    if (saved) {
      const data = JSON.parse(saved);
      if (Array.isArray(data.products) && Array.isArray(data.clients)) {
        return data;
      }
    }
  } catch (error) {
    // 保存データが壊れている・ブラウザの設定で保存できない場合は初期サンプルを使う
    console.warn('登録データを読み込めませんでした', error);
  }
  return copyDefaultMaster();
}

/** 登録データを保存する。成功したら true を返す */
function saveMaster(data) {
  try {
    localStorage.setItem(MASTER_STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch (error) {
    console.warn('登録データを保存できませんでした', error);
    return false;
  }
}

/* アプリ全体で使う登録データ */
let master = loadMaster();

/* ---------------------------------------------------------
   2. 登録画面（ダイアログ）
   --------------------------------------------------------- */

/* 登録画面で編集中のデータ（保存するまで master には反映しない） */
let masterDraft = null;

/** 数値に変換する。数値にできないときは 0 にする */
function masterToNumber(text) {
  const n = Number(text);
  return Number.isFinite(n) ? n : 0;
}

/** 登録画面の入力欄を1つ作る */
function createMasterInput(type, value, label, onChange, attrs = {}) {
  const input = document.createElement('input');
  input.type = type;
  input.value = value;
  input.setAttribute('aria-label', label);
  Object.entries(attrs).forEach(([key, val]) => input.setAttribute(key, val));
  input.addEventListener('input', () => onChange(input.value));
  return input;
}

/** 表のセルに要素を入れて返す */
function wrapCell(element) {
  const td = document.createElement('td');
  td.append(element);
  return td;
}

/** 行を削除するボタンを作る */
function createMasterDeleteButton(list, index, rerender) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn btn-delete';
  button.textContent = '✕';
  button.setAttribute('aria-label', `${index + 1}行目を削除`);
  button.addEventListener('click', () => {
    list.splice(index, 1);
    rerender();
  });
  return button;
}

/** 品目の一覧を表示する */
function renderProductRows() {
  const tbody = document.getElementById('product-rows');
  tbody.replaceChildren();

  masterDraft.products.forEach((product, index) => {
    const tr = document.createElement('tr');

    const rateSelect = document.createElement('select');
    rateSelect.setAttribute('aria-label', '税率');
    [10, 8].forEach((rate) => {
      const option = document.createElement('option');
      option.value = rate;
      option.textContent = `${rate}%`;
      option.selected = product.rate === rate;
      rateSelect.append(option);
    });
    rateSelect.addEventListener('change', () => { product.rate = Number(rateSelect.value); });

    tr.append(
      wrapCell(createMasterInput('text', product.name, '品名', (v) => { product.name = v; })),
      wrapCell(createMasterInput('text', product.unit, '単位', (v) => { product.unit = v; })),
      wrapCell(createMasterInput('number', product.price, '単価', (v) => { product.price = masterToNumber(v); }, { min: 0, step: 1 })),
      wrapCell(rateSelect),
      wrapCell(createMasterDeleteButton(masterDraft.products, index, renderProductRows)),
    );
    tbody.append(tr);
  });
}

/** 取引先の一覧を表示する */
function renderClientRows() {
  const tbody = document.getElementById('client-rows');
  tbody.replaceChildren();

  masterDraft.clients.forEach((client, index) => {
    const tr = document.createElement('tr');
    tr.append(
      wrapCell(createMasterInput('text', client.name, '会社名', (v) => { client.name = v; })),
      wrapCell(createMasterInput('text', client.person, '担当者名', (v) => { client.person = v; })),
      wrapCell(createMasterDeleteButton(masterDraft.clients, index, renderClientRows)),
    );
    tbody.append(tr);
  });
}

/** タブ（品目 / 取引先）を切り替える */
function switchMasterTab(tabName) {
  document.querySelectorAll('.tab').forEach((tab) => {
    const isActive = tab.dataset.tab === tabName;
    tab.classList.toggle('is-active', isActive);
    tab.setAttribute('aria-selected', String(isActive));
  });
  document.getElementById('tab-products').hidden = tabName !== 'products';
  document.getElementById('tab-clients').hidden = tabName !== 'clients';
}

/** 登録画面に表示するメッセージ */
function showMasterMessage(text) {
  document.getElementById('master-message').textContent = text;
}

/** 登録画面を開く */
function openMasterDialog() {
  // 今のデータをコピーして下書きにする
  masterDraft = JSON.parse(JSON.stringify(master));
  renderProductRows();
  renderClientRows();
  switchMasterTab('products');
  showMasterMessage('');
  document.getElementById('master-dialog').showModal();
}

/**
 * 登録画面のボタンなどを設定する
 * @param {Function} onSaved 保存したあとに呼ぶ処理（入力画面の選択肢を更新するため）
 */
function initMasterDialog(onSaved) {
  const dialog = document.getElementById('master-dialog');

  document.getElementById('master-button').addEventListener('click', openMasterDialog);

  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => switchMasterTab(tab.dataset.tab));
  });

  document.getElementById('add-product-button').addEventListener('click', () => {
    masterDraft.products.push({ name: '', unit: '式', price: 0, rate: 10 });
    renderProductRows();
  });

  document.getElementById('add-client-button').addEventListener('click', () => {
    masterDraft.clients.push({ name: '', person: '' });
    renderClientRows();
  });

  // 「初期データに戻す」は下書きだけを戻す（保存を押すまで確定しない）
  document.getElementById('reset-master-button').addEventListener('click', () => {
    masterDraft = copyDefaultMaster();
    renderProductRows();
    renderClientRows();
    showMasterMessage('初期データに戻しました。「保存」を押すと確定します。');
  });

  document.getElementById('cancel-master-button').addEventListener('click', () => {
    dialog.close();
  });

  document.getElementById('save-master-button').addEventListener('click', () => {
    // 名前が空の行は保存しない
    const cleaned = {
      products: masterDraft.products
        .map((p) => ({ ...p, name: p.name.trim(), unit: p.unit.trim() }))
        .filter((p) => p.name !== ''),
      clients: masterDraft.clients
        .map((c) => ({ name: c.name.trim(), person: c.person.trim() }))
        .filter((c) => c.name !== ''),
    };

    if (!saveMaster(cleaned)) {
      showMasterMessage('保存できませんでした。ブラウザの設定をご確認ください。');
      return;
    }
    master = cleaned;
    dialog.close();
    onSaved();
  });
}
