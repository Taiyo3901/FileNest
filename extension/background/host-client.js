// Python ホスト（Native Messaging）との通信と、つながらないときの原因診断。

// 製品名とは切り離した識別名。native-host/install.py の HOST_NAME と一致させる
export const HOST_NAME = 'com.dlrouter.host';

export class HostError extends Error {
  constructor(code, message, hint = '') {
    super(message);
    this.code = code;
    this.hint = hint;
  }
}

/** chrome.runtime.lastError の文言から原因と対処を決める。 */
export function diagnose(rawMessage) {
  const m = String(rawMessage || '').toLowerCase();
  if (m.includes('not found')) {
    return new HostError(
      'HOST_NOT_FOUND',
      'ホスト（Python）が未登録です。',
      'コマンドプロンプトで native-host フォルダへ移動後、「py -3 install.py 拡張機能ID」を実行してください。'
    );
  }
  if (m.includes('forbidden')) {
    return new HostError(
      'HOST_FORBIDDEN',
      'ホストは別の拡張機能ID向けに登録されています。',
      'chrome://extensions で現在の拡張機能IDを確認し、「py -3 install.py 拡張機能ID」を再実行してください。'
    );
  }
  if (m.includes('exited') || m.includes('error when communicating')) {
    return new HostError(
      'HOST_EXITED',
      'ホストが起動直後に終了しました。',
      'Python のインストールを確認し、native-host フォルダの host.log を参照してください。'
    );
  }
  return new HostError('HOST_UNKNOWN', `ホストと通信できません（${rawMessage || '原因不明'}）。`, 'native-host フォルダの host.log を参照してください。');
}

function sendOnce(message) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendNativeMessage(HOST_NAME, message, (response) => {
      const err = chrome.runtime.lastError;
      if (err) reject(diagnose(err.message));
      else resolve(response);
    });
  });
}

// フォルダ選択ダイアログなど、処理が長い要求用。
// ポート接続なら、待機中に Service Worker が停止しない。
function sendLong(message) {
  return new Promise((resolve, reject) => {
    let port;
    try {
      port = chrome.runtime.connectNative(HOST_NAME);
    } catch (e) {
      reject(diagnose(e.message));
      return;
    }
    let answered = false;
    port.onMessage.addListener((response) => {
      answered = true;
      resolve(response);
      port.disconnect();
    });
    port.onDisconnect.addListener(() => {
      if (!answered) reject(diagnose(chrome.runtime.lastError?.message));
    });
    port.postMessage(message);
  });
}

/**
 * ホストへ要求を送り、成功なら data を返す。失敗なら HostError を投げる。
 * 通常はホストを1回ずつ起動する（sendNativeMessage）。
 */
export async function callHost(type, payload = {}, { long = false } = {}) {
  const message = { id: crypto.randomUUID(), type, payload };
  const response = await (long ? sendLong(message) : sendOnce(message));
  if (!response || typeof response !== 'object') {
    throw new HostError('HOST_UNKNOWN', 'ホストから応答がありません。', 'native-host フォルダの host.log を参照してください。');
  }
  if (!response.ok) {
    const e = response.error || {};
    throw new HostError(e.code || 'HOST_UNKNOWN', e.message || 'ホストでエラーが発生しました。');
  }
  return response.data;
}
