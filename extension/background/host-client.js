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
      'ホスト（Python）が登録されていません。',
      'コマンドプロンプトで native-host フォルダへ移動し、「py -3 install.py 拡張機能ID」を実行してください。'
    );
  }
  if (m.includes('forbidden')) {
    return new HostError(
      'HOST_FORBIDDEN',
      'このホストは別の拡張機能ID用に登録されています。',
      'chrome://extensions で今の拡張機能IDを確認し、「py -3 install.py 拡張機能ID」をもう一度実行してください。'
    );
  }
  if (m.includes('exited') || m.includes('error when communicating')) {
    return new HostError(
      'HOST_EXITED',
      'ホストが起動直後に終了しました。',
      'Python が入っているか確認し、native-host フォルダの host.log を見てください。'
    );
  }
  return new HostError('HOST_UNKNOWN', `ホストと通信できません（${rawMessage || '原因不明'}）。`, 'native-host フォルダの host.log を確認してください。');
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

// フォルダ選択ダイアログのように時間がかかる要求用。
// ポートでつなぐと、待っている間 Service Worker が停止されない。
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
    throw new HostError('HOST_UNKNOWN', 'ホストから応答がありませんでした。', 'native-host フォルダの host.log を確認してください。');
  }
  if (!response.ok) {
    const e = response.error || {};
    throw new HostError(e.code || 'HOST_UNKNOWN', e.message || 'ホストでエラーが起きました。');
  }
  return response.data;
}
