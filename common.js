/* static preview: fall back to frozen /snapshots when /api or /rpc are not live */
(function () {
  const PREVIEW_ERR = { ok: false, error: "This is a static preview of the QuantumVault website. The live chain is not running on this URL, so wallet, faucet, launch and trade actions are disabled here." };
  const BASE = document.querySelector('base') ? new URL(document.querySelector('base').href).pathname.replace(/\/$/, '') : (location.pathname.startsWith('/quantumvault-site') ? '/quantumvault-site' : '');
  const snapUrl = (p) => (BASE || '') + p;
  const origFetch = window.fetch.bind(window);
  let INDEX = null;
  const indexP = origFetch(snapUrl('/snapshots/index.json')).then((r) => r.ok ? r.json() : {}).then((j) => { INDEX = j || {}; return INDEX; }).catch(() => (INDEX = {}));
  function apiPath(input) {
    const raw = typeof input === 'string' ? input : (input && input.url) || '';
    try {
      const u = new URL(raw, location.origin);
      return { path: u.pathname, search: u.search, href: u.href, isApi: u.pathname.startsWith('/api') || u.pathname === '/rpc' || u.pathname.endsWith('/rpc') };
    } catch {
      return { path: raw, search: '', href: raw, isApi: /\/api\/|\/rpc(?:$|\?)/.test(raw) };
    }
  }
  function lookup(path) {
    if (!INDEX) return null;
    if (INDEX[path]) return INDEX[path];
    // strip site base if a full pathname accidentally includes it
    const stripped = path.replace(/^\/quantumvault-site/, '');
    if (INDEX[stripped]) return INDEX[stripped];
    return null;
  }
  function defaultSnap(path) {
    if (/^\/api\/account\//.test(path) || /\/api\/(launchpad|dex)\/account\//.test(path) || /^\/api\/points\//.test(path))
      return '/snapshots/defaults/account.json';
    if (/^\/api\/(block|tx|vault|settlement\/batch|launchpad\/token)\//.test(path))
      return '/snapshots/defaults/notfound.json';
    if (path === '/rpc' || path.endsWith('/rpc')) return '/snapshots/defaults/rpc.json';
    if (path.startsWith('/api/')) return '/snapshots/defaults/preview.json';
    return null;
  }
  window.fetch = async function (input, init) {
    const method = ((init && init.method) || (typeof input !== 'string' && input && input.method) || 'GET').toUpperCase();
    const info = apiPath(input);
    const tryLive = async () => origFetch(input, init);
    if (!info.isApi) return tryLive();
    try {
      const r = await tryLive();
      if (r.ok) return r;
    } catch (_) {}
    await indexP;
    if (method !== 'GET') {
      if (info.path === '/rpc' || info.path.endsWith('/rpc')) {
        return origFetch(snapUrl('/snapshots/defaults/rpc.json'));
      }
      return new Response(JSON.stringify(PREVIEW_ERR), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    const hit = lookup(info.path) || defaultSnap(info.path);
    if (hit) {
      const r = await origFetch(snapUrl(hit));
      if (r.ok) return r;
    }
    return new Response(JSON.stringify(PREVIEW_ERR), { status: 200, headers: { 'content-type': 'application/json' } });
  };
})();
// shared pill nav, footer, post-quantum status bar and helpers for every QuantumVault page
const abs = (u) => (u && !u.startsWith('http://') && !u.startsWith('https://') ? 'https://' + u : u);
// the mark: a turquoise hexagon, a bold Q, and a padlock tail
const LOGO = '<svg viewBox="0 0 64 64" aria-hidden="true"><polygon fill="none" stroke="#00E5D4" stroke-width="3.6" stroke-linejoin="miter" stroke-miterlimit="4" points="32,5.5 54.95,18.75 54.95,45.25 32,58.5 9.05,45.25 9.05,18.75"/><circle cx="32" cy="31" r="14.15" fill="none" stroke="#00E5D4" stroke-width="6.3"/><rect x="37.75" y="38.1" width="11.1" height="11.1" fill="#001a18"/><rect x="37.4" y="37.55" width="11.1" height="11.1" fill="#00E5D4"/><path fill="#008A83" d="M37.4 37.55h3.25L37.4 48.65z"/><circle cx="42.95" cy="42.05" r="2.15" fill="#000"/><path fill="#000" d="M41.15 42.7h3.6l-.85 3.55h-1.9z"/></svg>';
const NAV = [['/dex', 'DEX'], ['/launchpad', 'Launchpad'], ['/wallet', 'Wallet'], ['/explorer', 'Explorer'], ['/settlement', 'Settlement'], ['/vault', 'Safes'], ['/node', 'Run a node']];
const MORE = [['/rpc', 'Build'], ['/scan', 'Scanner'], ['/forge', 'Crack it'], ['/validators', 'Validators'], ['/points', 'Points'], ['/docs', 'Docs']];
function chrome(active, links) {
  const h = document.createElement('header'); h.className = 'nav';
  h.innerHTML = `<a class="logo" href="/">${LOGO}<span>QUANTUMVAULT</span><small>QVLT</small></a><nav>${(links || NAV).map(([u, l]) => `<a href="${u}" class="${active === u ? 'on' : ''}">${l}</a>`).join('')}</nav>
    <a class="pill" href="/settlement" title="Chain height and anchoring status"><span class="dot"></span><span id="navh">qvault-1</span></a>
    <a class="pbtn ow" href="/wallet">Open wallet ↗</a><button class="pbtn burger" aria-label="menu">menu</button>`;
  document.body.prepend(h); h.querySelector('.burger').onclick = () => h.classList.toggle('open'); h.querySelectorAll('nav a').forEach((a) => a.addEventListener('click', () => h.classList.remove('open')));
  const f = document.createElement('footer'); f.className = 'foot';
  f.innerHTML = `<div class="wrap"><a class="logo" href="/">${LOGO}<span>QUANTUMVAULT</span><small>QVLT</small></a><div class="fl">${[...NAV, ...MORE].map(([u, l]) => `<a href="${u}">${l}</a>`).join('')}</div><p>QuantumVault is an experimental post-quantum testnet. Every block, validator vote, swap, token launch and transfer is signed with ML-DSA (NIST FIPS 204), and every block is sealed again with SLH-DSA (NIST FIPS 205). Everything is hashed with SHA3-256. No elliptic-curve signature is accepted anywhere on the chain. Testnet tokens have no value.</p></div>`;
  document.body.append(f);
  // the post-quantum status bar: what signs this chain, and a live count of signatures the node has verified
  const b = document.createElement('div'); b.className = 'pqbar';
  b.innerHTML = `<span class="tag"><i></i>post-quantum</span><span>lattice <b>ML-DSA · FIPS 204</b></span><span class="x1">hash-based <b>SLH-DSA · FIPS 205</b></span><span class="x2">hash <b>SHA3-256</b></span><span class="x1">elliptic curves <b class="on">0</b></span><span class="r">signatures verified <b id="pqsig">…</b></span>`;
  document.body.append(b);
  setInterval(tickH, 4000); tickH(); return h;
}
async function tickH() { try { const s = await (await fetch('/api/stats')).json(); const e = document.getElementById('navh'); if (e) e.textContent = 'block #' + s.height.toLocaleString() + (s.settlement && s.settlement.posted ? ' · settled #' + s.settlement.settledHeight.toLocaleString() : ''); const q = document.getElementById('pqsig'); if (q) q.textContent = s.sigsVerified.toLocaleString(); } catch {} }
const short = (h, a = 8, b = 6) => h ? h.slice(0, a) + '…' + h.slice(-b) : '';
const ago = (t) => { const s = Math.max(0, Math.round((Date.now() - t) / 1000)); return s < 60 ? s + 's ago' : s < 3600 ? Math.round(s / 60) + 'm ago' : Math.round(s / 3600) + 'h ago'; };
function toast(m) { let t = document.querySelector('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.append(t); } t.textContent = m; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 2600); }
function copy(v) { navigator.clipboard.writeText(v).then(() => toast('Copied')); }
// the post-quantum path of one action, shown on the DEX and the launchpad: what signs it at each step
function pqPath(id, what) { const e = document.getElementById(id); if (!e) return;
  e.className = 'pqpath frame'; e.innerHTML = [['01 · your browser', 'ML-DSA-44', `signs the ${what} · 2,420 bytes`], ['02 · the node', 'FIPS 204 verify', 'before anything executes'], ['03 · the block', 'ML-DSA-65 + SLH-DSA', 'two post-quantum families'], ['04 · the batch', 'Merkle roots', 'optional Elysium anchor']].map(([k, b, p]) => `<div><span class="cap">${k}</span><b>${b}</b><small>${p}</small></div>`).join('') + '<div class="z"><strong>0</strong><span class="cap">elliptic curves</span></div>'; }
