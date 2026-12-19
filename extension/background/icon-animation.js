// ツールバーのアイコンのアニメーション。アイコンの周りに円形のリングを描く。
//  - ダウンロード中: リングが時計回りに伸びて進捗を示す（総量が不明なら、リングの一部が回り続ける）
//  - 移動の完了: ファイルが巣へ落ち、リングが1周する
// OffscreenCanvas で1コマずつ描き、chrome.action.setIcon で差し替える（終わったら元のアイコンへ戻す）。

const SIZES = [16, 32]; // 32 は高解像度の画面用
const DEFAULT_ICON = { 16: 'icons/toolbar16.png', 32: 'icons/toolbar32.png', 48: 'icons/toolbar48.png' };
const GLYPH_SCALE = 0.72; // リングの内側に収めるための、アイコンの縮小率
const TWO_PI = Math.PI * 2;
const START = -Math.PI / 2; // 12 時の位置

const RING_TRACK = 'rgba(128, 138, 160, 0.4)';
const RING_FILL = '#2fbf71';

let playing = false;
let basePromise = null;

function loadBase() {
  basePromise ??= fetch(chrome.runtime.getURL('icons/toolbar128.png'))
    .then((r) => r.blob())
    .then((b) => createImageBitmap(b));
  return basePromise;
}

const easeOut = (t) => 1 - (1 - t) ** 3;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function newCanvas(size) {
  const canvas = new OffscreenCanvas(size, size);
  return [canvas.getContext('2d'), size];
}

/** リング。from から to（どちらも 0〜1 の周回の割合、12 時が 0）の弧を描く。track が真なら、全周の溝も描く。 */
function drawRing(ctx, size, from, to, { track = false } = {}) {
  const lw = Math.max(2, size * 0.13);
  const r = size / 2 - lw / 2;
  ctx.lineWidth = lw;
  ctx.lineCap = 'butt';
  if (track) {
    ctx.strokeStyle = RING_TRACK;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, r, 0, TWO_PI);
    ctx.stroke();
  }
  if (to - from > 0.001) {
    ctx.strokeStyle = RING_FILL;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, r, START + from * TWO_PI, START + to * TWO_PI);
    ctx.stroke();
  }
}

/** リングの内側にアイコンを描く。scale は GLYPH_SCALE に対する倍率。 */
function drawGlyph(ctx, base, size, scale = 1) {
  const s = size * GLYPH_SCALE * scale;
  ctx.drawImage(base, (size - s) / 2, (size - s) / 2 + size * 0.01, s, s);
}

// ---------- 移動の完了 ----------

const FRAMES = 16;
const FRAME_MS = 65;

/** t（0〜1）の時点の1コマ。 */
function drawMoveFrame(base, size, t) {
  const [ctx] = newCanvas(size);
  drawRing(ctx, size, 0, easeOut(Math.min(1, t / 0.85)), { track: true });

  // 巣は、ファイルが着くあたり（t=0.55）で一度沈んでから戻る
  const bounce = t < 0.55 ? 0 : Math.sin(((t - 0.55) / 0.45) * Math.PI) * 0.1;
  drawGlyph(ctx, base, size, 1 - bounce);

  // ファイルは、上から落ちて、巣に入ると消える
  if (t < 0.6) {
    const w = size * 0.2;
    const h = size * 0.26;
    const fy = size * 0.08 + (size * 0.34 - size * 0.08) * easeOut(t / 0.6);
    ctx.globalAlpha = t < 0.5 ? 1 : 1 - (t - 0.5) / 0.1;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#2556d9';
    ctx.lineWidth = Math.max(1, size / 16);
    ctx.beginPath();
    ctx.roundRect(size / 2 - w / 2, fy, w, h, size * 0.03);
    ctx.fill();
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  return ctx.getImageData(0, 0, size, size);
}

/** 移動完了のアニメーションを再生する。再生中に呼ばれた場合は、何もしない。 */
export async function playMoveAnimation() {
  if (playing) return;
  playing = true;
  try {
    const base = await loadBase();
    for (let i = 0; i < FRAMES; i++) {
      const imageData = Object.fromEntries(SIZES.map((size) => [size, drawMoveFrame(base, size, i / (FRAMES - 1))]));
      await chrome.action.setIcon({ imageData });
      await sleep(FRAME_MS);
    }
  } catch (e) {
    console.warn('アイコンのアニメーションを再生できません', e);
  } finally {
    await chrome.action.setIcon({ path: DEFAULT_ICON }).catch(() => {});
    playing = false;
  }
}

// ---------- ダウンロードの進捗 ----------

const TICK_MS = 120; // 回転の描き替え間隔
const POLL_EVERY = 3; // 進捗の取得は、何コマに1回か
let watching = false;

/** 進捗リングつきの1コマ。fraction が null なら、総量が不明なので、リングの一部を回す。 */
export function drawProgressFrame(base, size, fraction, tick) {
  const [ctx] = newCanvas(size);
  if (fraction === null) {
    const head = (tick * 0.08) % 1;
    drawRing(ctx, size, 0, 0, { track: true });
    // 周回をまたぐ弧は、2つに分けて描く
    const tail = head + 0.3;
    drawRing(ctx, size, head, Math.min(1, tail));
    if (tail > 1) drawRing(ctx, size, 0, tail - 1);
  } else {
    drawRing(ctx, size, 0, fraction, { track: true });
  }
  drawGlyph(ctx, base, size);
  return ctx.getImageData(0, 0, size, size);
}

/** 進行中のダウンロード全体の進捗（0〜1）。総量が分からないものしか無ければ null。 */
function overallFraction(items) {
  let received = 0;
  let total = 0;
  for (const item of items) {
    if (item.totalBytes > 0) {
      received += item.bytesReceived;
      total += item.totalBytes;
    }
  }
  return total > 0 ? Math.min(1, received / total) : null;
}

/** ダウンロード中のあいだ、アイコンに進捗を表示する。すでに監視中なら何もしない。 */
export async function watchDownloadProgress() {
  if (watching) return;
  watching = true;
  let drawn = false;
  let lastKey = '';
  let items = [];
  try {
    for (let tick = 0; ; tick++) {
      // 進捗の取得（API の呼び出しは Service Worker の停止も防ぐ）
      if (tick % POLL_EVERY === 0) {
        items = await chrome.downloads.search({ state: 'in_progress' });
        if (!items.length) break;
      }
      if (!playing) {
        const fraction = overallFraction(items);
        const key = fraction === null ? `i${tick}` : String(Math.round(fraction * 48)); // 見た目が変わるときだけ描く
        if (key !== lastKey) {
          lastKey = key;
          const base = await loadBase();
          const imageData = Object.fromEntries(SIZES.map((size) => [size, drawProgressFrame(base, size, fraction, tick)]));
          await chrome.action.setIcon({ imageData });
          drawn = true;
        }
      }
      await sleep(TICK_MS);
    }
  } catch (e) {
    console.warn('ダウンロードの進捗を表示できません', e);
  } finally {
    if (drawn && !playing) await chrome.action.setIcon({ path: DEFAULT_ICON }).catch(() => {});
    watching = false;
  }
}
