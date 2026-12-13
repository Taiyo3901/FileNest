// ルールの判定。ブラウザ API に依存しない純粋な関数だけを置く。
//
// ルールの形: { id, scope: 'domain' | 'path', host, pathPrefix, destDir, ... }
//  - domain: host と、そのサブドメイン全体に一致
//  - path:   host（サブドメイン含む）かつ、pathPrefix 以下のパスに一致
// 優先順位: path > domain。同じ種類なら、パスは長い方、ドメインはラベル数が多い方（より具体的な方）。

export function normalizeHost(host) {
  return String(host || '').toLowerCase().replace(/^www\./, '');
}

/** パスの接頭辞を「/docs/」の形にそろえる。 */
export function normalizePrefix(prefix) {
  let s = String(prefix || '/').trim();
  if (!s.startsWith('/')) s = '/' + s;
  if (!s.endsWith('/')) s += '/';
  return s;
}

function hostMatches(ruleHost, hostname) {
  const r = normalizeHost(ruleHost);
  const h = normalizeHost(hostname);
  return h === r || h.endsWith('.' + r);
}

function pathMatches(prefix, pathname) {
  const p = pathname.endsWith('/') ? pathname : pathname + '/';
  return p.startsWith(normalizePrefix(prefix));
}

export function parseUrl(urlString) {
  try {
    const u = new URL(urlString);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u : null;
  } catch {
    return null;
  }
}

export function ruleMatches(rule, urlString) {
  const u = parseUrl(urlString);
  if (!u) return false;
  if (!hostMatches(rule.host, u.hostname)) return false;
  if (rule.scope === 'path') return pathMatches(rule.pathPrefix, u.pathname);
  return rule.scope === 'domain';
}

/** 大きいほど具体的。配列を辞書順で比べる。 */
export function specificity(rule) {
  const labels = normalizeHost(rule.host).split('.').length;
  if (rule.scope === 'path') return [2, normalizePrefix(rule.pathPrefix).length, labels];
  return [1, 0, labels];
}

function compareSpecificity(a, b) {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}

/** 一致するルールのうち最も具体的なものを返す。無ければ null。 */
export function findRule(rules, urlString) {
  let best = null;
  for (const rule of rules || []) {
    if (!ruleMatches(rule, urlString)) continue;
    if (!best || compareSpecificity(specificity(rule), specificity(best)) > 0) best = rule;
  }
  return best;
}
