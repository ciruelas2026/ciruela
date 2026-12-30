'use strict';
const $ = (id) => document.getElementById(id), sub = crypto.subtle, te = new TextEncoder();
const b64 = (b) => { let s = ''; for (const x of new Uint8Array(b)) s += String.fromCharCode(x); return btoa(s); };
const de64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
const EC = {name: 'ECDH', namedCurve: 'P-256'}, VUELTAS = 1000000;
const aviso = (t) => { $('aviso').textContent = t; };
const muestra = (id) => { $('puerta').hidden = false; for (const x of ['crear', 'codigo', 'entrar']) $(x).hidden = x !== id; };

// llave recordada en este equipo: se guarda como no exportable
const caja = (modo, f) => new Promise((ok, mal) => { const r = indexedDB.open('ciruela', 1); r.onupgradeneeded = () => r.result.createObjectStore('k'); r.onerror = () => mal(r.error);
  r.onsuccess = () => { const db = r.result, t = db.transaction('k', modo), q = f(t.objectStore('k')); t.oncomplete = () => { db.close(); ok(q.result); }; t.onerror = () => { db.close(); mal(t.error); }; }; });
const recuerda = (v) => caja('readwrite', (s) => s.put(v, 'llave')).catch(() => {});
const olvida = () => caja('readwrite', (s) => s.delete('llave')).catch(() => {});
const recordada = () => caja('readonly', (s) => s.get('llave')).catch(() => null);

const deClave = async (clave, sal, n) => sub.deriveKey({name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: n}, await sub.importKey('raw', te.encode(clave.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']), {name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt']);

const creaClave = async (clave) => {
  const par = await sub.generateKey(EC, true, ['deriveBits']), sal = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const priv = await sub.encrypt({name: 'AES-GCM', iv}, await deClave(clave, sal, VUELTAS), await sub.exportKey('pkcs8', par.privateKey));
  return {v: 1, n: VUELTAS, pub: b64(await sub.exportKey('raw', par.publicKey)), sal: b64(sal), iv: b64(iv), priv: b64(priv)};
};
const abreClave = async (clave, k) => sub.importKey('pkcs8', await sub.decrypt({name: 'AES-GCM', iv: de64(k.iv)}, await deClave(clave, de64(k.sal), k.n), de64(k.priv)), EC, false, ['deriveBits']);

// archivo: CIR1 | llave efímera (65) | iv (12) | texto cifrado (gzip de JSON)
const descifra = async (buf, llave) => {
  const a = new Uint8Array(buf); if (new TextDecoder().decode(a.slice(0, 4)) !== 'CIR1') throw new Error('formato');
  const ef = a.slice(4, 69), iv = a.slice(69, 81), bits = await sub.deriveBits({name: 'ECDH', public: await sub.importKey('raw', ef, EC, false, [])}, llave, 256);
  const k = await sub.deriveKey({name: 'HKDF', hash: 'SHA-256', salt: ef, info: te.encode('ciruela-v1')}, await sub.importKey('raw', bits, 'HKDF', false, ['deriveKey']), {name: 'AES-GCM', length: 256}, false, ['decrypt']);
  const z = await sub.decrypt({name: 'AES-GCM', iv}, k, a.slice(81));
  return JSON.parse(await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
};

const csv = (t) => { const out = []; let f = [], c = '', q = false; for (let i = 0; i < t.length; i++) { const x = t[i]; if (q) { if (x === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += x; } else if (x === '"') q = true; else if (x === ',') { f.push(c); c = ''; } else if (x === '\n') { f.push(c); out.push(f); f = []; c = ''; } else if (x !== '\r') c += x; }
  if (c || f.length) { f.push(c); out.push(f); } const h = out.shift(); return out.map((r) => { const o = {}; h.forEach((k, i) => { o[k] = r[i] === '' ? null : r[i]; }); return o; }); };

// lo que la página usa para leer datos, filtrar y dibujar
const motor = (raiz, fuentes, defecto) => {
  const C = {}, D = {}, on = []; let P = {...defecto}, memo = {}, prog = false; const hechos = new WeakMap(), ancho = new WeakMap();
  const data = (id) => fuentes[id] ? {status: 'ok', data: fuentes[id]} : memo[id] || (memo[id] = C[id] ? {status: 'ok', data: C[id].fn(...C[id].inputs.map((i) => data(i).data))} : {status: 'missing', data: []});
  const pinta = (n, el) => { const f = D[n]; if (!f || el.closest('[hidden]')) return; ancho.set(el, el.clientWidth);
    try { if (typeof f === 'function') f(el); else { if (!hechos.has(el)) { el.replaceChildren(); hechos.set(el, f.mount(el)); } f.update(el, hechos.get(el)); } } catch (e) { console.error(n, e); } };
  const todos = (caja) => caja.querySelectorAll('[data-draw]').forEach((el) => pinta(el.dataset.draw, el));
  const corre = () => { prog = false; memo = {}; on.forEach((f) => { try { f(); } catch (e) { console.error(e); } }); todos(raiz); };
  const pide = () => { if (!prog) { prog = true; requestAnimationFrame(corre); } };
  new MutationObserver((r) => r.forEach((x) => { if (!x.target.hidden && x.target.classList.contains('cx-vista')) todos(x.target); })).observe(raiz, {subtree: true, attributes: true, attributeFilter: ['hidden']});
  let w0 = 0; new ResizeObserver(() => { if (raiz.clientWidth !== w0) { w0 = raiz.clientWidth; pide(); } }).observe(raiz);
  return {colors: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => `var(--c${i})`), data, params: () => P, setParams: (p) => { P = {...P, ...p}; pide(); }, resetParams: () => { P = {...defecto}; pide(); },
    calc: (id, c) => { C[id] = c; }, onData: (f) => { on.push(f); }, setLink: () => {}, corre,
    draw: (n, f) => { if (f === undefined) raiz.querySelectorAll(`[data-draw="${CSS.escape(n)}"]`).forEach((el) => pinta(n, el)); else D[n] = f; }};
};
const guion = (texto) => new Promise((ok, mal) => { const u = URL.createObjectURL(new Blob([texto], {type: 'text/javascript'})), s = document.createElement('script'); s.onload = () => { URL.revokeObjectURL(u); ok(); }; s.onerror = mal; s.src = u; document.body.append(s); });

const abreApp = async (p) => {
  const raiz = $('dash-root'); $('puerta').hidden = true; raiz.hidden = false; $('pie').hidden = false; raiz.innerHTML = p.html;
  window.dash = motor(raiz, {base: csv(p.base), mundo: csv(p.mundo), mensual: csv(p.mensual)}, p.params);
  await guion('(()=>{' + p.calcs + '\n})()'); await guion('(()=>{' + p.guion + '\n})()'); window.dash.corre();
  $('fecha').textContent = 'Actualizada el ' + new Date(p.fecha).toLocaleDateString('es-CL', {day: 'numeric', month: 'long', year: 'numeric'}); document.documentElement.dataset.lista = '1';
};

let version = null;
const lee = async (u) => { const r = await fetch(u, {cache: 'no-store'}); if (r.status === 404) return null; if (!r.ok) throw new Error('red'); return r; };
const datos = async (llave) => descifra(await (await lee('datos.bin?v=' + encodeURIComponent(version.v))).arrayBuffer(), llave);
const inicia = async () => {
  if (!sub || !('DecompressionStream' in window)) { muestra(''); return aviso('Este equipo necesita una versión más nueva de iOS o del navegador.'); }
  let k;
  try { const r = await lee('version.json'); version = r ? await r.json() : null; const q = await lee('clave.json'); k = q ? await q.json() : null; } catch (e) { muestra(''); return aviso('No hay conexión. Conéctate y vuelve a abrir la app.'); }
  if (!k || !version) return muestra('crear');
  const g = await recordada();
  if (g && g.pub === k.pub) { try { return await abreApp(await datos(g.llave)); } catch (e) { console.error(e); if (e.name !== 'OperationError') { muestra(''); return aviso('No se pudieron leer los datos. Cierra y vuelve a abrir la app.'); } await olvida(); } }
  muestra('entrar');
  $('entrar').onsubmit = async (ev) => { ev.preventDefault(); const b = ev.target.querySelector('button'); b.disabled = true; aviso('Abriendo…'); let llave;
    try { llave = await abreClave($('c1').value, k); } catch (e) { b.disabled = false; return aviso('Esa no es la clave.'); }
    try { const p = await datos(llave); if ($('rec').checked) await recuerda({pub: k.pub, llave}); $('c1').value = ''; aviso(''); await abreApp(p); } catch (e) { console.error(e); b.disabled = false; aviso('La clave es correcta, pero no se pudieron leer los datos. Intenta de nuevo.'); } };
};
$('crear').onsubmit = async (ev) => { ev.preventDefault(); const a = $('n1').value, b = ev.target.querySelector('button'); if (a.length < 12) return aviso('Usa 12 caracteres o más.'); if (a !== $('n2').value) return aviso('Las dos claves no son iguales.');
  b.disabled = true; aviso('Creando…'); try { $('cod').value = 'CIRUELA1.' + b64(te.encode(JSON.stringify(await creaClave(a)))); $('n1').value = $('n2').value = ''; aviso(''); muestra('codigo'); } catch (e) { b.disabled = false; aviso('No se pudo crear la clave. Intenta de nuevo.'); } };
$('copiar').onclick = async () => { const t = $('cod'); try { await navigator.clipboard.writeText(t.value); } catch (e) { t.select(); document.execCommand('copy'); } $('copiar').textContent = 'Copiado'; };
$('bloquear').onclick = async () => { await olvida(); location.reload(); };
// al volver a la app, revisa si el agente publicó datos nuevos
let ult = Date.now();
document.addEventListener('visibilitychange', async () => { if (document.hidden || !version || Date.now() - ult < 6e5) return; ult = Date.now(); try { const n = await (await lee('version.json')).json(); if (n.v !== version.v) location.reload(); } catch (e) { /* sin conexión: sigue con lo guardado */ } });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
inicia();
