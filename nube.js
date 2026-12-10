(function () {
  'use strict';
  var CFG = {
    apiKey: 'AIzaSyA1wUmbALsESmXalsLAYlpAbbroVaKu5aw',
    authDomain: 'mi-contador-personal-8fde2.firebaseapp.com',
    projectId: 'mi-contador-personal-8fde2',
    storageBucket: 'mi-contador-personal-8fde2.firebasestorage.app',
    messagingSenderId: '60182254291',
    appId: '1:60182254291:web:81d068490ba75f4853ba26'
  };
  var BASE = 'https://www.gstatic.com/firebasejs/13.4.0/';
  var META = 'mi_contador_nube_v1';
  var DEV = (function () { var k = 'mi_contador_dev'; var v = localStorage.getItem(k); if (!v) { v = Math.random().toString(36).slice(2, 8) + Date.now().toString(36); localStorage.setItem(k, v); } return v; })();
  var A = null, F = null, auth = null, db = null, user = null, unsub = null, timer = null, lastSeen = null, status = 'off', sdkError = false, rawSave = null, origRender = null, gateMode = 'in', uploading = false, again = false;

  var IC = {
    'wallet': '<path d="M20 7H5a2 2 0 0 1 0-4h13v4"/><path d="M3 5v14a2 2 0 0 0 2 2h15V7"/><path d="M16 14h2"/>',
    'layout-dashboard': '<rect x="3" y="3" width="7" height="9"/><rect x="14" y="3" width="7" height="5"/><rect x="14" y="12" width="7" height="9"/><rect x="3" y="16" width="7" height="5"/>',
    'receipt': '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1z"/><path d="M8 8h8M8 12h8"/>',
    'repeat': '<path d="m17 2 4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="m7 22-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
    'landmark': '<path d="M3 22h18"/><path d="M6 18v-7M10 18v-7M14 18v-7M18 18v-7"/><path d="M12 2 3 7v2h18V7z"/>',
    'stethoscope': '<path d="M5 3v6a4 4 0 0 0 8 0V3"/><path d="M9 13v2a5 5 0 0 0 10 0v-2"/><circle cx="19" cy="11" r="2"/>',
    'settings': '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
    'plus': '<path d="M12 5v14M5 12h14"/>',
    'sun': '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    'moon': '<path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z"/>',
    'bell-ring': '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
    'triangle-alert': '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
    'info': '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    'pencil': '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/>',
    'trash-2': '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><path d="M10 11v6"/><path d="M14 11v6"/>',
    'hand-coins': '<circle cx="9" cy="9" r="6"/><path d="M15 9a6 6 0 1 1-3 11"/>',
    'refresh-cw': '<path d="M21 12a9 9 0 0 0-15-6.7L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 15 6.7L21 16"/><path d="M16 16h5v5"/>',
    'download': '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
    'upload': '<path d="M12 15V3"/><path d="m7 8 5-5 5 5"/><path d="M5 21h14"/>',
    'file-spreadsheet': '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h8"/>',
    'circle-check': '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
    'octagon-x': '<path d="M7.9 2h8.2L22 7.9v8.2L16.1 22H7.9L2 16.1V7.9z"/><path d="m15 9-6 6M9 9l6 6"/>',
    'user': '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>'
  };
  function inlineIcons() {
    var els = document.querySelectorAll('i[data-lucide]');
    for (var i = 0; i < els.length; i++) { var n = els[i].getAttribute('data-lucide'); els[i].outerHTML = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + (IC[n] || IC.info) + '</svg>'; }
  }

  function meta() { try { return JSON.parse(localStorage.getItem(META)) || {}; } catch (e) { return {}; } }
  function setMeta(m) { localStorage.setItem(META, JSON.stringify(Object.assign(meta(), m))); }
  function hasData(s) { return !!(s.incomes.length || s.expenses.length || s.subs.length || s.debts.length || s.payments.length || s.settings.allowance > 0 || s.settings.initialBalance > 0); }
  function payload() { var c = JSON.parse(JSON.stringify(state)); delete c.settings.fx; delete c.settings.theme; delete c.settings.inputCurrency; return JSON.stringify(c); }
  function dedupe(s) { var seen = {}; s.expenses = s.expenses.filter(function (e) { if (!e.auto || !e.subId) return true; var k = e.subId + '|' + e.date; if (seen[k]) return false; seen[k] = 1; return true; }); }
  function withTimeout(p, ms) { return new Promise(function (res, rej) { var t = setTimeout(function () { var e = new Error('timeout'); e.code = 'timeout'; rej(e); }, ms); p.then(function (v) { clearTimeout(t); res(v); }, function (e) { clearTimeout(t); rej(e); }); }); }
  function backup() { try { localStorage.setItem('mcp_prebackup', JSON.stringify({ at: Date.now(), data: state })); } catch (e) { } }
  function remoteHasData(json) { try { return hasData(migrate(JSON.parse(json))); } catch (e) { return false; } }
  function applyRemote(json) {
    backup();
    var keep = { fx: state.settings.fx, theme: state.settings.theme, inputCurrency: state.settings.inputCurrency };
    var ns = migrate(JSON.parse(json)); Object.assign(ns.settings, keep); dedupe(ns);
    state = ns; lastSeen = payload(); rawSave(); render();
  }
  function errMsg(e) {
    var c = (e && e.code) || '';
    var m = {
      'auth/invalid-credential': 'Correo o contraseña incorrectos.', 'auth/wrong-password': 'La contraseña actual es incorrecta.', 'auth/user-not-found': 'No existe una cuenta con ese correo.',
      'auth/email-already-in-use': 'Ya existe una cuenta con ese correo. Usa "Iniciar sesión".', 'auth/weak-password': 'La contraseña debe tener al menos 6 caracteres.',
      'auth/invalid-email': 'El correo no es válido.', 'auth/network-request-failed': 'Sin conexión a internet. Inténtalo de nuevo.', 'auth/too-many-requests': 'Demasiados intentos. Espera unos minutos.',
      'auth/operation-not-allowed': 'El acceso por correo y contraseña no está activado en Firebase.', 'auth/unauthorized-domain': 'Este dominio no está autorizado en Firebase (Authentication > Settings > Authorized domains).',
      'auth/user-disabled': 'Esta cuenta está deshabilitada.', 'auth/requires-recent-login': 'Por seguridad, cierra sesión, vuelve a entrar e inténtalo otra vez.', 'auth/missing-password': 'Escribe tu contraseña.',
      'permission-denied': 'Firebase rechazó el acceso: revisa que las reglas de Firestore estén publicadas.', 'unavailable': 'Sin conexión con la nube. Se sincronizará al volver internet.',
      'failed-precondition': 'La base de datos Firestore aún no está creada en Firebase.',
      'timeout': 'No se pudo conectar con la base de datos en la nube. Verifica en Firebase que Firestore Database esté creada y que las reglas estén publicadas. Tus datos siguen guardados en este dispositivo.',
      'not-found': 'No existe la base de datos Firestore en tu proyecto de Firebase. Créala en Build > Firestore Database.'
    };
    return m[c] || ('No se pudo completar la operación (' + (c || (e && e.message) || 'error') + ').');
  }
  function ref() { return F.doc(db, 'users', user.uid); }
  function paint() {
    var b = document.getElementById('acctBtn'); if (!b) return;
    b.className = 'ab acct ' + (user ? (status === 'err' ? 'warn' : 'on') : '');
    b.querySelector('span').textContent = user ? (status === 'sync' ? 'Sincronizando…' : status === 'err' ? 'Error' : 'Cuenta') : 'Entrar';
  }
  async function upload() {
    if (!user || !db) return;
    if (uploading) { again = true; return; }
    uploading = true; var p = payload(); var ts = Date.now(); status = 'sync'; paint();
    try {
      await withTimeout(F.setDoc(ref(), { data: p, updatedAt: ts, device: DEV, v: 1 }), 15000);
      lastSeen = p; setMeta({ uid: user.uid, synced: ts, localEdit: 0 }); status = 'ok';
    } catch (e) { status = 'err'; toast(errMsg(e), 'bad'); }
    uploading = false; paint();
    if (again) { again = false; if (status === 'ok') schedule(); }
  }
  function schedule() { clearTimeout(timer); timer = setTimeout(upload, 1500); }
  function onLocalSave() {
    if (!user) return; var p = payload(); if (p === lastSeen) return;
    setMeta({ uid: user.uid, localEdit: Date.now() }); schedule();
  }
  function listen() {
    if (unsub) unsub();
    unsub = F.onSnapshot(ref(), function (snap) {
      if (!snap.exists() || snap.metadata.hasPendingWrites || snap.metadata.fromCache) return;
      var d = snap.data(), m = meta();
      if (d.updatedAt <= (m.synced || 0)) return;
      if ((m.localEdit || 0) > d.updatedAt) { upload(); return; }
      if (hasData(state) && !remoteHasData(d.data)) { upload(); return; }
      applyRemote(d.data); setMeta({ uid: user.uid, synced: d.updatedAt, localEdit: 0 }); status = 'ok'; paint();
      toast('Datos actualizados desde tu cuenta.', 'ok');
    }, function (e) { status = 'err'; paint(); toast(errMsg(e), 'bad'); });
  }
  function choose(d) {
    modal('<h3 class="h3">¿Qué datos usar?</h3><p>Tu cuenta ya tiene datos y este dispositivo también. Elige cuáles conservar. La otra opción se reemplaza.</p><div class="grid gap mt"><button type="button" class="btn primary" id="nCloud">Usar los datos de mi cuenta</button><button type="button" class="btn" id="nLocal">Usar los datos de este dispositivo</button></div><p class="muted mt">Si dudas, cierra esta ventana, exporta un respaldo en Ajustes y vuelve a iniciar sesión.</p>', function () {
      document.getElementById('nCloud').onclick = function () { closeModal(); applyRemote(d.data); setMeta({ uid: user.uid, synced: d.updatedAt, localEdit: 0 }); status = 'ok'; paint(); listen(); toast('Se cargaron los datos de tu cuenta.', 'ok'); };
      document.getElementById('nLocal').onclick = async function () { closeModal(); await upload(); listen(); toast('Se subieron los datos de este dispositivo.', 'ok'); };
    });
  }
  async function firstSync() {
    status = 'sync'; paint();
    try {
      var snap = await withTimeout(F.getDocFromServer(ref()), 15000), m = meta(), same = m.uid === user.uid;
      if (!snap.exists()) { await upload(); if (status === 'ok') { listen(); if (hasData(state)) toast('Tus datos se subieron a tu cuenta.', 'ok'); } return; }
      var d = snap.data(), rHas = remoteHasData(d.data);
      if (hasData(state) && !rHas) { await upload(); if (status === 'ok') listen(); return; }
      if (same) {
        if ((m.localEdit || 0) > d.updatedAt) await upload(); else if (d.updatedAt > (m.synced || 0)) { applyRemote(d.data); setMeta({ synced: d.updatedAt, localEdit: 0 }); } else lastSeen = payload();
        status = 'ok'; paint(); listen(); return;
      }
      if (!hasData(state)) { applyRemote(d.data); setMeta({ uid: user.uid, synced: d.updatedAt, localEdit: 0 }); status = 'ok'; paint(); listen(); toast('Se cargaron los datos de tu cuenta.', 'ok'); return; }
      status = 'ok'; paint(); choose(d);
    } catch (e) { status = 'err'; paint(); toast(errMsg(e), 'bad'); }
  }

  /* ---------- Pantalla de entrada ---------- */
  function hideGate() { window.__gateReady = 1; document.body.classList.remove('gated'); }
  function showGate(mode, note) {
    window.__gateReady = 1; gateMode = mode || 'in'; document.body.classList.add('gated');
    var up = gateMode === 'up', keep = localStorage.getItem('mcp_keep') !== '0';
    var g = document.getElementById('gate');
    g.innerHTML = '<div class="gcard"><div class="gbrand"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + IC.wallet + '</svg><b>Mi Contador Personal</b></div>' +
      '<p class="muted">Inicia sesión o crea tu cuenta para ver tus finanzas en todos tus dispositivos.</p>' +
      '<div class="tabs"><button type="button" class="tab ' + (up ? '' : 'on') + '" id="gTin">Iniciar sesión</button><button type="button" class="tab ' + (up ? 'on' : '') + '" id="gTup">Crear cuenta</button></div>' +
      (note ? '<div class="banner warn"><div>' + esc(note) + '</div></div>' : '') +
      '<form id="gForm" class="grid gap" novalidate><label class="fld"><span>Correo electrónico</span><input type="email" name="email" autocomplete="email" required></label>' +
      '<label class="fld"><span>Contraseña' + (up ? ' (mínimo 6 caracteres)' : '') + '</span><input type="password" name="pass" autocomplete="' + (up ? 'new-password' : 'current-password') + '" required></label>' +
      (up ? '<label class="fld"><span>Repite la contraseña</span><input type="password" name="pass2" autocomplete="new-password" required></label>' : '') +
      '<label class="chk"><input type="checkbox" name="keep" ' + (keep ? 'checked' : '') + '> <span>Mantener sesión iniciada</span></label>' +
      '<p class="err hidden" id="gErr"></p><button type="submit" class="btn primary" id="gGo">' + (up ? 'Crear cuenta' : 'Iniciar sesión') + '</button>' +
      (up ? '' : '<button type="button" class="btn" id="gRes">Olvidé mi contraseña</button>') + '</form>' +
      '<button type="button" class="glink" id="gSkip">Continuar sin cuenta (los datos quedan solo en este dispositivo)</button></div>';
    var f = document.getElementById('gForm'), er = document.getElementById('gErr');
    function fail(m) { er.textContent = m; er.classList.remove('hidden'); }
    function busy(on) { ['gGo', 'gRes'].forEach(function (id) { var b = document.getElementById(id); if (b) b.disabled = on; }); }
    document.getElementById('gTin').onclick = function () { showGate('in'); };
    document.getElementById('gTup').onclick = function () { showGate('up'); };
    document.getElementById('gSkip').onclick = function () { sessionStorage.setItem('mcp_skip', '1'); hideGate(); paint(); };
    f.onsubmit = async function (ev) {
      ev.preventDefault();
      if (!auth) return fail('El servicio de cuentas no está disponible ahora (¿sin conexión?). Puedes continuar sin cuenta.');
      var email = f.elements.email.value.trim(), pass = f.elements.pass.value, kp = f.elements.keep.checked;
      if (!email || !pass) return fail('Escribe tu correo y tu contraseña.');
      if (up) { if (pass.length < 6) return fail('La contraseña debe tener al menos 6 caracteres.'); if (pass !== f.elements.pass2.value) return fail('Las contraseñas no coinciden.'); }
      busy(true);
      try {
        await A.setPersistence(auth, kp ? A.browserLocalPersistence : A.browserSessionPersistence);
        localStorage.setItem('mcp_keep', kp ? '1' : '0'); sessionStorage.removeItem('mcp_skip');
        if (up) { await A.createUserWithEmailAndPassword(auth, email, pass); toast('Cuenta creada.', 'ok'); } else await A.signInWithEmailAndPassword(auth, email, pass);
      } catch (e) { fail(errMsg(e)); busy(false); }
    };
    var rs = document.getElementById('gRes');
    if (rs) rs.onclick = async function () {
      var email = f.elements.email.value.trim(); if (!email) return fail('Escribe tu correo arriba y pulsa de nuevo.');
      if (!auth) return fail('El servicio de cuentas no está disponible ahora.');
      busy(true); try { await A.sendPasswordResetEmail(auth, email); er.classList.add('hidden'); toast('Te enviamos un correo para restablecer tu contraseña. Revisa también spam.', 'ok'); } catch (e) { fail(errMsg(e)); } busy(false);
    };
  }

  /* ---------- Pantalla Mi cuenta ---------- */
  function kv(a, b) { return '<div class="kv"><span>' + a + '</span><span>' + b + '</span></div>'; }
  function accountHTML() {
    var m = meta(), md = user.metadata || {};
    var when = function (v) { return v ? esc(new Date(v).toLocaleString('es-BO')) : '—'; };
    var st = status === 'ok' ? 'Sincronizado' : status === 'sync' ? 'Sincronizando…' : status === 'err' ? 'Error al sincronizar' : 'Pendiente';
    var keep = localStorage.getItem('mcp_keep') !== '0', bk = null;
    try { bk = JSON.parse(localStorage.getItem('mcp_prebackup')); } catch (e) { bk = null; }
    return '<div class="head"><h1 class="h1">Mi cuenta</h1></div>' +
      '<div class="card"><h3 class="h3">Información de la cuenta</h3>' + kv('Correo', esc(user.email)) +
      kv('Correo verificado', user.emailVerified ? 'Sí' : 'No <button type="button" class="btn" id="cVer">Enviar verificación</button>') +
      kv('Cuenta creada', md.creationTime ? esc(new Date(md.creationTime).toLocaleString('es-BO')) : '—') + kv('Último acceso', md.lastSignInTime ? esc(new Date(md.lastSignInTime).toLocaleString('es-BO')) : '—') + '</div>' +
      '<div class="card"><h3 class="h3">Sincronización</h3>' + kv('Estado', st + (navigator.onLine ? '' : ' (sin conexión)')) + kv('Última sincronización', when(m.synced)) +
      '<div class="row mt"><button type="button" class="btn primary" id="cSync">Sincronizar ahora</button></div></div>' +
      '<div class="card"><h3 class="h3">Opciones de la cuenta</h3><label class="chk"><input type="checkbox" id="cKeep" ' + (keep ? 'checked' : '') + '> <span>Mantener sesión iniciada en este dispositivo</span></label><p class="muted">Si la desactivas, tendrás que iniciar sesión cada vez que cierres el navegador o la app.</p>' +
      '<div class="row wrap mt"><button type="button" class="btn" id="cExp">Descargar mis datos (.json)</button></div></div>' +
      '<div class="card"><h3 class="h3">Copia automática de seguridad</h3><p class="muted">Antes de reemplazar tus datos con los de la nube, la app guarda una copia en este dispositivo.</p>' + kv('Última copia', bk ? esc(new Date(bk.at).toLocaleString('es-BO')) : 'Aún no hay copia') + '<div class="row mt"><button type="button" class="btn" id="cRest"' + (bk ? '' : ' disabled') + '>Restaurar esa copia</button></div></div>' +
      '<div class="card"><h3 class="h3">Cambiar contraseña</h3><form id="cPw" class="grid gap" novalidate><label class="fld"><span>Contraseña actual</span><input type="password" name="cur" autocomplete="current-password" required></label><label class="fld"><span>Nueva contraseña (mínimo 6)</span><input type="password" name="n1" autocomplete="new-password" required></label><label class="fld"><span>Repite la nueva contraseña</span><input type="password" name="n2" autocomplete="new-password" required></label><p class="err hidden" id="cPwE"></p><div class="row end"><button type="submit" class="btn primary">Cambiar contraseña</button></div></form></div>' +
      '<div class="card"><h3 class="h3">Sesión</h3><div class="grid gap"><button type="button" class="btn" id="cOut">Cerrar sesión</button><button type="button" class="btn danger" id="cWipe">Cerrar sesión y borrar datos de este dispositivo</button><button type="button" class="btn danger" id="cDel">Eliminar mi cuenta y mis datos de la nube</button></div><p class="muted mt">Cerrar sesión deja una copia de tus datos en este dispositivo. Tus datos en la nube no se borran, salvo que elimines la cuenta.</p></div>';
  }
  function bindAccount() {
    var $i = function (id) { return document.getElementById(id); };
    $i('cSync').onclick = async function () { await upload(); if (status === 'ok') toast('Sincronizado.', 'ok'); if (view === 'cuenta') render(); };
    var cv = $i('cVer'); if (cv) cv.onclick = async function () { try { await A.sendEmailVerification(user); toast('Te enviamos un correo de verificación.', 'ok'); } catch (e) { toast(errMsg(e), 'bad'); } };
    $i('cKeep').onchange = async function (ev) {
      var on = ev.target.checked;
      try { await A.setPersistence(auth, on ? A.browserLocalPersistence : A.browserSessionPersistence); localStorage.setItem('mcp_keep', on ? '1' : '0'); toast(on ? 'La sesión se mantendrá iniciada.' : 'Se pedirá iniciar sesión al cerrar el navegador.', 'ok'); }
      catch (e) { ev.target.checked = !on; toast(errMsg(e), 'bad'); }
    };
    $i('cExp').onclick = function () { download('mi-contador-respaldo-' + todayStr() + '.json', JSON.stringify({ app: 'mi-contador-personal', version: VERSION, exportedAt: new Date().toISOString(), data: state }, null, 2), 'application/json'); };
    var rs = $i('cRest'); if (rs) rs.onclick = function () { confirmBox('Se reemplazarán los datos actuales de este dispositivo por la copia guardada antes de la última sincronización. ¿Continuar?', function () { try { var bk = JSON.parse(localStorage.getItem('mcp_prebackup')); var fx = state.settings.fx, th = state.settings.theme, ic = state.settings.inputCurrency; var ns = migrate(bk.data); Object.assign(ns.settings, { fx: fx, theme: th, inputCurrency: ic }); state = ns; save(); render(); toast('Copia restaurada.', 'ok'); } catch (e) { toast('No se pudo restaurar la copia.', 'bad'); } }, 'Restaurar'); };
    $i('cOut').onclick = function () { logout(false); };
    $i('cWipe').onclick = function () { confirmBox('Se borrarán los datos de este dispositivo y se cerrará la sesión. Tus datos en la nube se conservan. ¿Continuar?', function () { logout(true); }, 'Cerrar y borrar'); };
    $i('cDel').onclick = deleteAccountDialog;
    var f = $i('cPw'), er = $i('cPwE');
    f.onsubmit = async function (ev) {
      ev.preventDefault(); var cur = f.elements.cur.value, n1 = f.elements.n1.value, n2 = f.elements.n2.value;
      function fail(m) { er.textContent = m; er.classList.remove('hidden'); }
      if (!cur || !n1) return fail('Completa todos los campos.'); if (n1.length < 6) return fail('La nueva contraseña debe tener al menos 6 caracteres.');
      if (n1 !== n2) return fail('Las contraseñas nuevas no coinciden.'); if (n1 === cur) return fail('La nueva contraseña debe ser distinta de la actual.');
      try { await A.reauthenticateWithCredential(user, A.EmailAuthProvider.credential(user.email, cur)); await A.updatePassword(user, n1); f.reset(); er.classList.add('hidden'); toast('Contraseña cambiada.', 'ok'); }
      catch (e) { fail(errMsg(e)); }
    };
  }
  function deleteAccountDialog() {
    modal('<h3 class="h3">Eliminar mi cuenta</h3><p>Se borrarán tu cuenta y tus datos guardados en la nube. Los datos de este dispositivo se conservan. No se puede deshacer.</p><form id="dForm" class="grid gap" novalidate><label class="fld"><span>Escribe tu contraseña para confirmar</span><input type="password" name="pw" autocomplete="current-password" required></label><p class="err hidden" id="dErr"></p><div class="row end"><button type="button" class="btn" data-close>Cancelar</button><button type="submit" class="btn danger">Eliminar cuenta</button></div></form>', function () {
      var f = document.getElementById('dForm'), er = document.getElementById('dErr');
      f.onsubmit = async function (ev) {
        ev.preventDefault(); var pw = f.elements.pw.value; if (!pw) { er.textContent = 'Escribe tu contraseña.'; er.classList.remove('hidden'); return; }
        try {
          await A.reauthenticateWithCredential(user, A.EmailAuthProvider.credential(user.email, pw));
          if (unsub) { unsub(); unsub = null; } clearTimeout(timer);
          await F.deleteDoc(ref()); await A.deleteUser(user);
          localStorage.removeItem(META); closeModal(); toast('Cuenta eliminada.', 'ok');
        } catch (e) { er.textContent = errMsg(e); er.classList.remove('hidden'); }
      };
    });
  }
  async function logout(wipe) {
    try {
      if (unsub) { unsub(); unsub = null; } clearTimeout(timer);
      if (wipe) { var fx = state.settings.fx, th = state.settings.theme, ic = state.settings.inputCurrency; state = defaultState(); Object.assign(state.settings, { fx: fx, theme: th, inputCurrency: ic }); rawSave(); localStorage.removeItem(META); }
      sessionStorage.removeItem('mcp_skip'); await A.signOut(auth); toast('Sesión cerrada.', 'ok');
    } catch (e) { toast(errMsg(e), 'bad'); }
  }
  async function start() {
    var btn = document.createElement('button'); btn.type = 'button'; btn.id = 'acctBtn'; btn.className = 'ab acct';
    btn.innerHTML = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + IC.user + '</svg><span>Entrar</span>';
    btn.onclick = function () { if (user) { view = 'cuenta'; render(); } else showGate('in'); };
    var tools = document.querySelector('.tools'); tools.insertBefore(btn, tools.firstChild);
    window.icons = inlineIcons; inlineIcons();
    rawSave = window.save; window.save = function () { var ok = rawSave(); onLocalSave(); return ok; };
    origRender = window.render;
    window.render = function () {
      if (view === 'cuenta' && user) { applyTheme(); destroyCharts(); renderChrome(); document.getElementById('view').innerHTML = accountHTML(); bindAccount(); inlineIcons(); window.scrollTo(0, 0); }
      else { if (view === 'cuenta') view = 'panel'; origRender(); }
    };
    try {
      var mods = await Promise.all([import(BASE + 'firebase-app.js'), import(BASE + 'firebase-auth.js'), import(BASE + 'firebase-firestore.js')]);
      var app = mods[0].initializeApp(CFG); A = mods[1]; F = mods[2]; auth = A.getAuth(app);
      db = F.getFirestore(app);
      A.onAuthStateChanged(auth, function (u) {
        user = u;
        if (u) { hideGate(); paint(); firstSync(); }
        else {
          status = 'off'; paint(); if (unsub) { unsub(); unsub = null; }
          if (view === 'cuenta') { view = 'panel'; render(); }
          if (sessionStorage.getItem('mcp_skip')) hideGate(); else showGate(gateMode);
        }
      });
      var retry = function () { if (user && status !== 'sync') { var m = meta(); if ((m.localEdit || 0) > (m.synced || 0)) upload(); } };
      window.addEventListener('online', retry);
      document.addEventListener('visibilitychange', function () { if (!document.hidden) retry(); });
    } catch (e) {
      sdkError = true; paint();
      if (meta().uid || sessionStorage.getItem('mcp_skip')) { hideGate(); toast('Sin conexión con el servicio de cuentas. Trabajas con los datos de este dispositivo.', 'bad'); }
      else showGate('in', 'No se pudo conectar con el servicio de cuentas (¿sin internet?). Puedes continuar sin cuenta y entrar después.');
    }
  }
  if (window.MCP_TEST) window.MCP_NUBE = { hasData: hasData, dedupe: dedupe, errMsg: errMsg, IC: IC };
  window.addEventListener('DOMContentLoaded', function () { (function wait(n) { if ((typeof state !== 'undefined' && state && document.getElementById('view') && document.getElementById('view').innerHTML) || n > 80) start(); else setTimeout(function () { wait(n + 1); }, 100); })(0); });
})();
