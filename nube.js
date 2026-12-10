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
  var DEV = (function () { var k = 'mi_contador_dev'; var v = localStorage.getItem(k); if (!v) { v = Math.random().toString(36).slice(2, 10); localStorage.setItem(k, v); } return v; })();
  var A = null, F = null, auth = null, db = null, user = null, unsub = null, timer = null, lastSeen = null, status = 'off', sdkError = false, rawSave = null;

  function meta() { try { return JSON.parse(localStorage.getItem(META)) || {}; } catch (e) { return {}; } }
  function setMeta(m) { localStorage.setItem(META, JSON.stringify(Object.assign(meta(), m))); }
  function hasData(s) { return !!(s.incomes.length || s.expenses.length || s.subs.length || s.debts.length || s.payments.length || s.settings.allowance > 0 || s.settings.initialBalance > 0); }
  function payload() { var c = JSON.parse(JSON.stringify(state)); delete c.settings.fx; delete c.settings.theme; delete c.settings.inputCurrency; return JSON.stringify(c); }
  function dedupe(s) { var seen = {}; s.expenses = s.expenses.filter(function (e) { if (!e.auto || !e.subId) return true; var k = e.subId + '|' + e.date; if (seen[k]) return false; seen[k] = 1; return true; }); }
  function applyRemote(json) {
    var keep = { fx: state.settings.fx, theme: state.settings.theme, inputCurrency: state.settings.inputCurrency };
    var ns = migrate(JSON.parse(json)); Object.assign(ns.settings, keep); dedupe(ns);
    state = ns; lastSeen = payload(); rawSave(); render();
  }
  function errMsg(e) {
    var c = (e && e.code) || '';
    var m = {
      'auth/invalid-credential': 'Correo o contraseña incorrectos.', 'auth/wrong-password': 'Correo o contraseña incorrectos.', 'auth/user-not-found': 'No existe una cuenta con ese correo.',
      'auth/email-already-in-use': 'Ya existe una cuenta con ese correo. Usa "Iniciar sesión".', 'auth/weak-password': 'La contraseña debe tener al menos 6 caracteres.',
      'auth/invalid-email': 'El correo no es válido.', 'auth/network-request-failed': 'Sin conexión a internet. Inténtalo de nuevo.', 'auth/too-many-requests': 'Demasiados intentos. Espera unos minutos.',
      'auth/operation-not-allowed': 'El acceso por correo y contraseña no está activado en Firebase.', 'auth/unauthorized-domain': 'Este dominio no está autorizado en Firebase (Authentication > Settings > Authorized domains).',
      'permission-denied': 'Firebase rechazó el acceso: revisa que las reglas de Firestore estén publicadas.', 'unavailable': 'Sin conexión con la nube. Se sincronizará al volver internet.',
      'failed-precondition': 'La base de datos Firestore aún no está creada en Firebase.'
    };
    return m[c] || m[c.replace('auth/', '')] || ('No se pudo completar la operación (' + (c || (e && e.message) || 'error') + ').');
  }
  function ref() { return F.doc(db, 'users', user.uid); }
  function paint() {
    var b = document.getElementById('acctBtn'); if (!b) return;
    b.className = 'ab acct ' + (user ? (status === 'err' ? 'warn' : 'on') : '');
    b.querySelector('span').textContent = user ? (status === 'sync' ? 'Sincronizando…' : status === 'err' ? 'Error' : 'Cuenta') : 'Entrar';
  }
  async function upload() {
    if (!user || !db) return; var p = payload(); var ts = Date.now(); status = 'sync'; paint();
    try {
      await F.setDoc(ref(), { data: p, updatedAt: ts, device: DEV, v: 1 });
      lastSeen = p; setMeta({ uid: user.uid, synced: ts, localEdit: 0 }); status = 'ok';
    } catch (e) { status = 'err'; if (window.toast) toast(errMsg(e), 'bad'); }
    paint();
  }
  function schedule() { clearTimeout(timer); timer = setTimeout(upload, 1500); }
  function onLocalSave() {
    if (!user) return; var p = payload(); if (p === lastSeen) return;
    setMeta({ uid: user.uid, localEdit: Date.now() }); schedule();
  }
  function listen() {
    if (unsub) unsub();
    unsub = F.onSnapshot(ref(), function (snap) {
      if (!snap.exists() || snap.metadata.hasPendingWrites) return;
      var d = snap.data(), m = meta();
      if (d.updatedAt <= (m.synced || 0)) return;
      if ((m.localEdit || 0) > d.updatedAt) { upload(); return; }
      applyRemote(d.data); setMeta({ uid: user.uid, synced: d.updatedAt, localEdit: 0 }); status = 'ok'; paint();
      if (window.toast) toast('Datos actualizados desde tu cuenta.', 'ok');
    }, function (e) { status = 'err'; paint(); if (window.toast) toast(errMsg(e), 'bad'); });
  }
  function choose(d) {
    modal('<h3 class="h3">¿Qué datos usar?</h3><p>Tu cuenta ya tiene datos y este dispositivo también. Elige cuáles conservar. La otra opción se reemplaza.</p><div class="grid gap mt"><button type="button" class="btn primary" id="nCloud">Usar los datos de mi cuenta</button><button type="button" class="btn" id="nLocal">Usar los datos de este dispositivo</button></div><p class="muted mt">Si dudas, cierra esta ventana, exporta un respaldo en Ajustes y vuelve a iniciar sesión.</p>', function (r) {
      document.getElementById('nCloud').onclick = function () { closeModal(); applyRemote(d.data); setMeta({ uid: user.uid, synced: d.updatedAt, localEdit: 0 }); status = 'ok'; paint(); listen(); toast('Se cargaron los datos de tu cuenta.', 'ok'); };
      document.getElementById('nLocal').onclick = async function () { closeModal(); await upload(); listen(); toast('Se subieron los datos de este dispositivo.', 'ok'); };
    });
  }
  async function firstSync() {
    status = 'sync'; paint();
    try {
      var snap = await F.getDoc(ref()), m = meta(), same = m.uid === user.uid;
      if (!snap.exists()) { await upload(); if (status === 'ok') { listen(); if (hasData(state)) toast('Tus datos se subieron a tu cuenta.', 'ok'); } return; }
      var d = snap.data();
      if (same) {
        if ((m.localEdit || 0) > d.updatedAt) await upload(); else if (d.updatedAt > (m.synced || 0)) { applyRemote(d.data); setMeta({ synced: d.updatedAt, localEdit: 0 }); } else lastSeen = payload();
        status = 'ok'; paint(); listen(); return;
      }
      if (!hasData(state)) { applyRemote(d.data); setMeta({ uid: user.uid, synced: d.updatedAt, localEdit: 0 }); status = 'ok'; paint(); listen(); toast('Se cargaron los datos de tu cuenta.', 'ok'); return; }
      status = 'ok'; paint(); choose(d);
    } catch (e) { status = 'err'; paint(); toast(errMsg(e), 'bad'); }
  }
  function openAccount() {
    if (sdkError || !auth) { toast('El servicio de cuentas no está disponible (¿sin conexión?). La app sigue funcionando en este dispositivo.', 'bad'); return; }
    if (user) {
      modal('<h3 class="h3">Mi cuenta</h3><p><b>' + esc(user.email) + '</b></p><p class="muted">' + (status === 'ok' ? 'Sincronizado.' : status === 'sync' ? 'Sincronizando…' : status === 'err' ? 'Hubo un error al sincronizar.' : '') + (navigator.onLine ? '' : ' Sin conexión: los cambios se enviarán al volver internet.') + '</p><div class="grid gap mt"><button type="button" class="btn primary" id="nSync">Sincronizar ahora</button><button type="button" class="btn" id="nOut">Cerrar sesión</button><button type="button" class="btn danger" id="nWipe">Cerrar sesión y borrar datos de este dispositivo</button></div><p class="muted mt">"Cerrar sesión" deja una copia de tus datos en este dispositivo. Tus datos en la nube no se borran.</p>', function () {
        document.getElementById('nSync').onclick = async function () { closeModal(); await upload(); if (status === 'ok') toast('Sincronizado.', 'ok'); };
        document.getElementById('nOut').onclick = function () { closeModal(); logout(false); };
        document.getElementById('nWipe').onclick = function () { closeModal(); confirmBox('Se borrarán los datos de este dispositivo y se cerrará la sesión. Tus datos en la nube se conservan. ¿Continuar?', function () { logout(true); }, 'Cerrar y borrar'); };
      });
      return;
    }
    modal('<h3 class="h3">Entrar o crear cuenta</h3><p class="muted">Con una cuenta tus datos se guardan en la nube (Google Firebase) y los ves en todos tus dispositivos. Sin cuenta, todo sigue guardándose solo en este dispositivo.</p><form id="nForm" class="grid gap mt" novalidate><label class="fld"><span>Correo electrónico</span><input type="email" name="email" autocomplete="email" required></label><label class="fld"><span>Contraseña (mínimo 6 caracteres)</span><input type="password" name="pass" autocomplete="current-password" required></label><p class="err hidden" id="nErr"></p><div class="row wrap"><button type="submit" class="btn primary" id="nIn">Iniciar sesión</button><button type="button" class="btn" id="nNew">Crear cuenta</button></div><button type="button" class="btn" id="nRes">Olvidé mi contraseña</button></form>', function (r) {
      var f = document.getElementById('nForm'), er = document.getElementById('nErr');
      function fail(m) { er.textContent = m; er.classList.remove('hidden'); }
      function vals() { var e = f.elements.email.value.trim(), p = f.elements.pass.value; return { e: e, p: p }; }
      function busy(on) { ['nIn', 'nNew', 'nRes'].forEach(function (id) { document.getElementById(id).disabled = on; }); }
      f.onsubmit = async function (ev) { ev.preventDefault(); var v = vals(); if (!v.e || !v.p) return fail('Escribe tu correo y contraseña.'); busy(true); try { await A.signInWithEmailAndPassword(auth, v.e, v.p); closeModal(); } catch (e) { fail(errMsg(e)); busy(false); } };
      document.getElementById('nNew').onclick = async function () { var v = vals(); if (!v.e || v.p.length < 6) return fail('Escribe un correo válido y una contraseña de al menos 6 caracteres.'); busy(true); try { await A.createUserWithEmailAndPassword(auth, v.e, v.p); closeModal(); toast('Cuenta creada.', 'ok'); } catch (e) { fail(errMsg(e)); busy(false); } };
      document.getElementById('nRes').onclick = async function () { var v = vals(); if (!v.e) return fail('Escribe tu correo arriba y pulsa de nuevo.'); busy(true); try { await A.sendPasswordResetEmail(auth, v.e); er.classList.add('hidden'); toast('Te enviamos un correo para restablecer tu contraseña. Revisa también spam.', 'ok'); } catch (e) { fail(errMsg(e)); } busy(false); };
    });
  }
  async function logout(wipe) {
    try {
      if (unsub) { unsub(); unsub = null; } clearTimeout(timer);
      if (wipe) { var fx = state.settings.fx, th = state.settings.theme, ic = state.settings.inputCurrency; state = defaultState(); Object.assign(state.settings, { fx: fx, theme: th, inputCurrency: ic }); rawSave(); localStorage.removeItem(META); }
      await A.signOut(auth); user = null; status = 'off'; lastSeen = null; paint(); render(); toast('Sesión cerrada.', 'ok');
    } catch (e) { toast(errMsg(e), 'bad'); }
  }
  async function start() {
    var btn = document.createElement('button'); btn.type = 'button'; btn.id = 'acctBtn'; btn.className = 'ab acct';
    btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/></svg><span>Entrar</span>';
    btn.onclick = openAccount; var tools = document.querySelector('.tools'); tools.insertBefore(btn, tools.firstChild);
    rawSave = window.save; window.save = function () { var ok = rawSave(); onLocalSave(); return ok; };
    try {
      var mods = await Promise.all([import(BASE + 'firebase-app.js'), import(BASE + 'firebase-auth.js'), import(BASE + 'firebase-firestore.js')]);
      var app = mods[0].initializeApp(CFG); A = mods[1]; F = mods[2]; auth = A.getAuth(app);
      try { db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) }); } catch (e) { db = F.getFirestore(app); }
      A.onAuthStateChanged(auth, function (u) { user = u; if (u) firstSync(); else { status = 'off'; paint(); } });
      window.addEventListener('online', function () { if (user) { var m = meta(); if ((m.localEdit || 0) > (m.synced || 0)) upload(); } });
    } catch (e) { sdkError = true; paint(); }
  }
  if (window.MCP_TEST) window.MCP_NUBE = { hasData: hasData, dedupe: dedupe, errMsg: errMsg };
  window.addEventListener('DOMContentLoaded', function () { (function wait(n) { if ((typeof state !== 'undefined' && state && document.getElementById('view') && document.getElementById('view').innerHTML) || n > 80) start(); else setTimeout(function () { wait(n + 1); }, 100); })(0); });
})();
