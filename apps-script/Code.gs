// Skipping Legends: profile sync and online matches.
// Runs in your own Google account. It keeps game saves and match scores in this script's own storage.
// A save can only be read with its sync code, which the game shows on your devices.

var CHUNK = 8500;

function doGet(e) { return handle((e && e.parameter) || {}); }
function doPost(e) {
  var p = {};
  try { p = JSON.parse(e.postData.contents); } catch (err) {}
  return handle(p);
}

function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function okCode(c) { return typeof c === 'string' && /^[A-Z0-9]{4,12}$/.test(c); }

function handle(p) {
  var sp = PropertiesService.getScriptProperties(), lock = LockService.getScriptLock();
  if (!lock.tryLock(8000)) return out({ ok: false, err: 'busy' });
  try {
    if (p.a === 'ping') return out({ ok: true });

    if (p.a === 'sget') {
      if (!okCode(p.c)) return out({ ok: false, err: 'code' });
      return out({ ok: true, save: readBig(sp, 's_' + p.c) });
    }

    if (p.a === 'sput') {
      if (!okCode(p.c) || typeof p.save !== 'string' || p.save.length > 400000) return out({ ok: false, err: 'bad' });
      var inc;
      try { inc = JSON.parse(p.save); } catch (err) { return out({ ok: false, err: 'json' }); }
      var curS = readBig(sp, 's_' + p.c), cur = null;
      if (curS) { try { cur = JSON.parse(curS); } catch (err) {} }
      var merged = merge(cur, inc), s = JSON.stringify(merged);
      if (s.length > 400000) return out({ ok: false, err: 'big' });
      writeBig(sp, 's_' + p.c, s);
      return out({ ok: true, save: s });
    }

    if (p.a === 'mnew') {
      clean(sp);
      var c;
      do { c = code(5); } while (sp.getProperty('m_' + c));
      var m = { c: c, lake: String(p.lake || 'willow').slice(0, 20), R: (+p.R === 5 ? 5 : 3), seed: Math.floor(Math.random() * 1e9), t: Date.now(), p: [] };
      var tok = addP(m, p);
      sp.setProperty('m_' + c, JSON.stringify(m));
      return out({ ok: true, m: pub(m), tok: tok, me: m.p.length - 1 });
    }

    if (p.a === 'mjoin') {
      var mj = getM(sp, p.c);
      if (!mj) return out({ ok: false, err: 'nomatch' });
      if (mj.p.length >= 4) return out({ ok: false, err: 'full' });
      var tj = addP(mj, p);
      sp.setProperty('m_' + mj.c, JSON.stringify(mj));
      return out({ ok: true, m: pub(mj), tok: tj, me: mj.p.length - 1 });
    }

    if (p.a === 'mget') {
      var mg = getM(sp, p.c);
      return mg ? out({ ok: true, m: pub(mg) }) : out({ ok: false, err: 'nomatch' });
    }

    if (p.a === 'mthrow') {
      var mt = getM(sp, p.c);
      if (!mt) return out({ ok: false, err: 'nomatch' });
      var pl = null;
      for (var i = 0; i < mt.p.length; i++) if (mt.p[i].tok === p.tok) pl = mt.p[i];
      if (!pl) return out({ ok: false, err: 'tok' });
      var d = Math.max(0, Math.min(2000, +p.d || 0));
      if (pl.ds.length < mt.R && +p.r === pl.ds.length) pl.ds.push(Math.round(d * 100) / 100);
      sp.setProperty('m_' + mt.c, JSON.stringify(mt));
      return out({ ok: true, m: pub(mt) });
    }

    return out({ ok: false, err: 'action' });
  } finally {
    lock.releaseLock();
  }
}

// Keeps every player's newest progress when two devices save at once.
function merge(a, b) {
  if (!a || !a.list) return b;
  if (!b || !b.list) return a;
  var del = {}, k;
  for (k in (a.del || {})) del[k] = a.del[k];
  for (k in (b.del || {})) del[k] = b.del[k];
  var top = (+b.updated || 0) >= (+a.updated || 0) ? b : a, other = top === a ? b : a;
  var byId = {}, order = [];
  top.list.concat(other.list).forEach(function (x) {
    if (!x || !x.id || del[x.id]) return;
    var c = byId[x.id];
    if (!c) { byId[x.id] = x; order.push(x.id); }
    else if ((+x.updated || 0) > (+c.updated || 0)) byId[x.id] = x;
  });
  var r = {};
  for (k in top) r[k] = top[k];
  r.list = order.map(function (id) { return byId[id]; });
  if (!r.list.length) r.list = top.list;
  r.del = del;
  r.updated = Math.max(+a.updated || 0, +b.updated || 0);
  return r;
}

function addP(m, p) {
  var tok = code(12);
  m.p.push({ tok: tok, n: String(p.n || 'Player').slice(0, 14), hs: Math.max(0, Math.min(3, Math.floor(+p.hs || 0))), ds: [] });
  return tok;
}
function pub(m) {
  return { c: m.c, lake: m.lake, R: m.R, seed: m.seed, t: m.t, p: m.p.map(function (x) { return { n: x.n, hs: x.hs, ds: x.ds }; }) };
}
function getM(sp, c) {
  if (!okCode(c)) return null;
  var s = sp.getProperty('m_' + String(c));
  return s ? JSON.parse(s) : null;
}
function code(n) {
  var a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', s = '';
  for (var i = 0; i < n; i++) s += a.charAt(Math.floor(Math.random() * a.length));
  return s;
}
function readBig(sp, key) {
  var n = +sp.getProperty(key + '#n') || 0;
  if (!n) return null;
  var s = '';
  for (var i = 0; i < n; i++) s += sp.getProperty(key + '#' + i) || '';
  return s;
}
function writeBig(sp, key, s) {
  var old = +sp.getProperty(key + '#n') || 0, n = Math.ceil(s.length / CHUNK), o = {};
  for (var i = 0; i < n; i++) o[key + '#' + i] = s.slice(i * CHUNK, (i + 1) * CHUNK);
  o[key + '#n'] = String(n);
  sp.setProperties(o);
  for (var j = n; j < old; j++) sp.deleteProperty(key + '#' + j);
}
function clean(sp) {
  var all = sp.getProperties(), now = Date.now();
  Object.keys(all).forEach(function (k) {
    if (k.indexOf('m_') !== 0) return;
    try { if (now - JSON.parse(all[k]).t > 2 * 864e5) sp.deleteProperty(k); } catch (err) { sp.deleteProperty(k); }
  });
}
