// chrome.* の模擬実装（開発専用）。画面を Chrome の外で確認するために、serve.py が HTML へ差し込む。
// データはブラウザの localStorage に保存する。URL に ?reset を付けると初期データへ戻る。
// 他のクエリ: ?host=error（ホスト未接続の表示）、?empty（データなし）、?page=<URL>（開いているページを変える）
(() => {
  const params = new URLSearchParams(location.search);
  const KEY = 'dev-mock-storage';
  const now = Date.now();

  const SAMPLE = {
    settings: { suggestEnabled: true, aliasEnabled: false },
    rules: [
      { id: 'r1', scope: 'domain', host: 'example.com', pathPrefix: '', destDir: 'C:\\Users\\demo\\Documents\\Example', unzip: false },
      { id: 'r2', scope: 'path', host: 'example.com', pathPrefix: '/docs/', destDir: 'C:\\Users\\demo\\Documents\\Docs', unzip: true },
    ],
    favorites: [
      { id: 'f1', name: '資料', path: 'C:\\Users\\demo\\Documents\\資料' },
      { id: 'f2', name: '写真', path: 'C:\\Users\\demo\\Pictures' },
    ],
    moves: [
      move('m1', 'report.pdf', '営業報告.pdf', 'rule', 'C:\\Users\\demo\\Documents\\Docs', now - 3600e3 * 5, false),
      move('m2', 'photo.png', '', 'favorite', 'C:\\Users\\demo\\Pictures', now - 3600e3 * 2, false),
      move('m3', 'old.zip', '', 'suggest', 'C:\\Users\\demo\\Documents\\Example', now - 3600e3, true),
      move('m4', 'guide.pdf', 'ガイド.pdf', 'rule', 'C:\\Users\\demo\\Documents\\Docs', now - 10e3, false),
    ],
    learned: {},
    aliases: {},
  };

  function move(id, name, displayName, via, destDir, ts, undone) {
    return {
      moveId: id, dest: `${destDir}\\${name}`, destDir, originalName: name, finalName: name, displayName, via, undone, ts,
      pageUrl: 'https://example.com/docs/guide/', pageTitle: 'ガイド | Example', fileUrl: name === 'guide.pdf' ? `https://cdn.example.com/files/download?token=abcdef0123456789abcdef0123456789&expires=1893456000&signature=0123456789abcdef0123456789abcdef0123456789abcdef&name=${name}` : `https://cdn.example.com/files/${name}`,
    };
  }

  let state;
  try {
    if (params.has('reset')) localStorage.removeItem(KEY);
    state = JSON.parse(localStorage.getItem(KEY)) || null;
  } catch { state = null; }
  if (!state) state = params.has('empty') ? { settings: {}, rules: [], favorites: [], moves: [] } : structuredClone(SAMPLE);

  const listeners = [];
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} };
  const pick = (keys) => {
    const names = keys == null ? Object.keys(state) : typeof keys === 'string' ? [keys] : Array.isArray(keys) ? keys : Object.keys(keys);
    return Object.fromEntries(names.filter((k) => k in state).map((k) => [k, structuredClone(state[k])]));
  };
  const setState = (items) => {
    const changes = {};
    for (const [k, v] of Object.entries(items)) {
      changes[k] = { oldValue: state[k], newValue: v };
      state[k] = structuredClone(v);
    }
    save();
    setTimeout(() => listeners.forEach((fn) => fn(changes, 'local')), 0);
  };

  const manifest = (() => {
    try {
      const x = new XMLHttpRequest();
      x.open('GET', '/manifest.json', false);
      x.send();
      return JSON.parse(x.responseText);
    } catch { return { name: 'FileNest' }; }
  })();

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const log = (...a) => console.info('[mock chrome]', ...a);

  async function onMessage(msg) {
    switch (msg.type) {
      case 'checkHost':
        return params.get('host') === 'error'
          ? { ok: false, error: { message: 'ホスト（Python）が未登録です。', hint: '「py -3 install.py 拡張機能ID」を実行してください。' } }
          : { ok: true, version: '0.2.0', python: '3.12.0' };
      case 'addRuleWithPicker': {
        await wait(800); // フォルダ選択ダイアログの待ち時間を模擬
        const rule = { id: 'r' + Date.now(), scope: msg.scope, host: msg.host, pathPrefix: msg.pathPrefix, destDir: msg.destDir || 'C:\\Users\\demo\\Selected', unzip: false };
        setState({ rules: [...state.rules, rule] });
        return { ok: true, rule };
      }
      case 'addFavorite':
        await wait(800);
        setState({ favorites: [...state.favorites, { id: 'f' + Date.now(), name: 'Selected', path: 'C:\\Users\\demo\\Selected' }] });
        return { ok: true };
      case 'renameAlias':
        log('renameAlias', msg.dest, msg.displayName);
        return { ok: true };
      case 'openFolder':
        log('openFolder', msg.dest);
        return { ok: true };
      case 'findMissing':
        // ?gone を付けると、最新の移動が「削除済み」になる
        return { ok: true, missing: params.has('gone') && state.moves.length ? [state.moves[state.moves.length - 1].dest] : [] };
      case 'removeHistory':
      case 'deleteFile':
        setState({ moves: state.moves.filter((m) => m.moveId !== msg.moveId) });
        return { ok: true };
      default:
        return { ok: false, error: { message: `模擬未対応: ${msg.type}` } };
    }
  }

  window.chrome = {
    storage: {
      local: { get: async (keys) => pick(keys), set: async (items) => setState(items) },
      onChanged: { addListener: (fn) => listeners.push(fn) },
    },
    runtime: {
      id: 'dev-preview-extension-id',
      getManifest: () => manifest,
      getURL: (p) => '/' + p,
      openOptionsPage: () => { location.href = '/ui/options/options.html'; },
      sendMessage: onMessage,
    },
    tabs: {
      query: async () => [{ url: params.get('page') || 'https://example.com/docs/guide/index.html', title: 'ガイド | Example' }],
      create: async ({ url }) => { window.open(url, '_blank'); },
    },
  };
})();
