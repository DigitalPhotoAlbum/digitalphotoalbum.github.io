/* The master key. Only a scrambled form is stored, never the PIN or the recovery code themselves. */
window.TalkLock = (() => {
  const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  const rnd = n => crypto.getRandomValues(new Uint8Array(n));
  const clean = s => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const scramble = async (secret, salt) => {
    const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), 'PBKDF2', false, ['deriveBits']);
    return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 200000 }, k, 256));
  };
  const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const make = async pin => {
    const salt = hex(rnd(16)), code = Array.from(rnd(12), b => LETTERS[b % LETTERS.length]).join('');
    return { code: code.match(/.{4}/g).join('-'), lock: { salt, pin: await scramble(pin, 'p' + salt), rec: await scramble(code, 'r' + salt), mod: Date.now() } };
  };
  const isPin = async (lock, pin) => await scramble(String(pin).trim(), 'p' + lock.salt) === lock.pin;
  const isCode = async (lock, code) => await scramble(clean(code), 'r' + lock.salt) === lock.rec;
  /* After 5 wrong tries: wait 1 minute, then 2, 4 ... up to an hour. */
  const KEY = 'talk-tries';
  const tries = () => { try { return JSON.parse(localStorage.getItem(KEY)) || { n: 0, until: 0 }; } catch { return { n: 0, until: 0 }; } };
  const waitMin = () => Math.max(0, Math.ceil((tries().until - Date.now()) / 60000));
  const wrong = () => { const t = tries(); t.n++; if (t.n >= 5) t.until = Date.now() + Math.min(60, 2 ** (t.n - 5)) * 60000; try { localStorage.setItem(KEY, JSON.stringify(t)); } catch {} };
  const right = () => { try { localStorage.removeItem(KEY); } catch {} };
  return { make, isPin, isCode, waitMin, wrong, right };
})();
