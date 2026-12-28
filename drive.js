/* Talks to the family's own Google Drive. Nothing passes through a server of ours. */
window.makeDrive = cfg => {
  const API = 'https://www.googleapis.com/drive/v3/files', UP = 'https://www.googleapis.com/upload/drive/v3/files';
  const FIELDS = 'id,name,mimeType,size,appProperties';
  const err = (code, m) => Object.assign(new Error(m || code), { code });
  let token = null, exp = 0, folder = null;
  try { const s = JSON.parse(sessionStorage.getItem('talk-token') || 'null'); if (s && s.exp > Date.now()) ({ token, exp } = s); } catch {}
  const has = () => !!token && Date.now() < exp;
  const drop = () => { token = null; folder = null; try { sessionStorage.removeItem('talk-token'); } catch {} };
  /* Must be called straight from a tap, or the browser blocks Google's window. */
  const signIn = (hint, choose) => new Promise((ok, no) => {
    if (!window.google?.accounts?.oauth2) return no(err('offline'));
    google.accounts.oauth2.initTokenClient({
      client_id: cfg.CLIENT_ID, scope: 'https://www.googleapis.com/auth/drive.file', login_hint: hint || undefined, prompt: choose ? 'select_account' : '',
      callback: r => {
        if (r.error || !r.access_token) return no(err('declined'));
        if (!google.accounts.oauth2.hasGrantedAllScopes(r, 'https://www.googleapis.com/auth/drive.file')) return no(err('scope'));
        token = r.access_token; exp = Date.now() + (r.expires_in - 60) * 1000; folder = null;
        try { sessionStorage.setItem('talk-token', JSON.stringify({ token, exp })); } catch {}
        ok();
      },
      error_callback: () => no(err('declined'))
    }).requestAccessToken();
  });
  const call = async (url, o = {}, tries = 0) => {
    if (!has()) throw err('signin');
    let r;
    try { r = await fetch(url, { ...o, headers: { Authorization: 'Bearer ' + token, ...o.headers } }); } catch { throw err('offline'); }
    if (r.ok || r.status === 308) return r;
    if (r.status === 401) { drop(); throw err('signin'); }
    const body = await r.text();
    if (/storageQuota|quotaExceeded/.test(body)) throw err('full');
    if ((r.status === 429 || r.status >= 500 || /rateLimit/i.test(body)) && tries < 4) { await new Promise(x => setTimeout(x, 700 * 2 ** tries)); return call(url, o, tries + 1); }
    throw err(r.status === 404 ? 'missing' : 'google', r.status + ' ' + body.slice(0, 200));
  };
  const email = async () => (await (await call('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)')).json()).user.emailAddress;
  const list = async q => {
    const out = []; let page = '';
    do {
      const u = new URLSearchParams({ q: q + ' and trashed=false', fields: `nextPageToken,files(${FIELDS})`, pageSize: '1000', spaces: 'drive' });
      if (page) u.set('pageToken', page);
      const j = await (await call(API + '?' + u)).json(); out.push(...j.files); page = j.nextPageToken;
    } while (page);
    return out;
  };
  const prop = (k, v) => `appProperties has { key='${k}' and value='${v}' }`;
  const home = async () => {
    if (folder) return folder;
    const f = await list(prop('talk', 'folder'));
    if (f.length) return folder = f.sort((a, b) => a.id < b.id ? -1 : 1)[0].id;
    const r = await call(API + '?fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Digital Photo Album', mimeType: 'application/vnd.google-apps.folder', appProperties: { talk: 'folder' } }) });
    return folder = (await r.json()).id;
  };
  const all = () => list(prop('talk', '1'));
  const phones = async () => (await list(prop('k', 'phone'))).map(f => ({ file: f.id, id: f.appProperties.id, name: f.appProperties.name, added: +f.appProperties.added, seen: +f.appProperties.seen })).sort((a, b) => a.added - b.added || (a.id < b.id ? -1 : 1));
  /* Creates a file, or replaces the content of an existing one. */
  const save = async ({ file, name, props, blob }) => {
    const metaData = { name, appProperties: { talk: '1', ...props }, ...(file ? {} : { parents: [await home()] }) };
    const base = UP + (file ? '/' + file : ''), method = file ? 'PATCH' : 'POST', type = blob.type || 'application/octet-stream';
    if (blob.size < 4e6) {
      const b = 'talk' + Math.random().toString(36).slice(2);
      const body = new Blob([`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metaData)}\r\n--${b}\r\nContent-Type: ${type}\r\n\r\n`, blob, `\r\n--${b}--`]);
      return (await call(`${base}?uploadType=multipart&fields=${FIELDS}`, { method, headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body })).json();
    }
    const s = await call(`${base}?uploadType=resumable&fields=${FIELDS}`, { method, headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': type }, body: JSON.stringify(metaData) });
    const to = s.headers.get('Location'), step = 8 * 1024 * 1024; let r;
    for (let o = 0; o < blob.size; o += step) { const e = Math.min(blob.size, o + step); r = await call(to, { method: 'PUT', headers: { 'Content-Range': `bytes ${o}-${e - 1}/${blob.size}` }, body: blob.slice(o, e) }); }
    return r.json();
  };
  const patch = (file, body) => call(`${API}/${file}?fields=${FIELDS}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json());
  const load = async (file, type) => { const b = await (await call(`${API}/${file}?alt=media`)).blob(); return type === undefined ? b : b.slice(0, b.size, type); };
  const trash = file => patch(file, { trashed: true }).catch(e => { if (e.code !== 'missing') throw e; });
  const erase = file => call(`${API}/${file}`, { method: 'DELETE' }).catch(e => { if (e.code !== 'missing') throw e; });
  const exists = file => call(`${API}/${file}?fields=id,trashed`).then(r => r.json()).then(f => !f.trashed).catch(e => { if (e.code === 'missing') return false; throw e; });
  return { exists, has, drop, signIn, email, all, phones, save, patch, load, trash, erase };
};
