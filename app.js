/* SQL Workshop Portal - browser edition (SQLite/WebAssembly + Oracle compatibility layer) */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var SQL, db, dbBytes, meta = null, cm, lastResult = null, writeMode = false, answerKey = {};
  var user = localStorage.getItem('sqlws.user') || '';
  var MAX_ROWS = 1000;

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function status(msg, err) { var el = $('#status'); el.textContent = msg; el.className = 'status' + (err ? ' err' : ''); }

  // ------------------------------------------------------------ database
  function openDb(bytes) {
    if (db) db.close();
    db = new SQL.Database(bytes);
    OracleShim.register(db);
    renderTables();
  }
  async function init() {
    status('Loading database…');
    try {
      SQL = await initSqlJs({ locateFile: function (f) { return 'vendor/' + f; } });
      var res = await Promise.all([fetch('data/workshop.db'), fetch('data/schema.json')]);
      if (!res[0].ok) throw new Error('data/workshop.db not found - run generator/build_db.py');
      dbBytes = new Uint8Array(await res[0].arrayBuffer());
      meta = res[1].ok ? await res[1].json() : null;
      openDb(dbBytes);
      status('Ready. Data as at ' + OracleShim.AS_OF + '.');
    } catch (e) { status('Could not load the database: ' + e.message, true); }
  }

  // ------------------------------------------------------------ running queries
  function stripComments(s) {
    return s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' ');
  }
  function run() {
    if (!db) return;
    var sel = cm.getSelection();
    var text = (sel && sel.trim()) ? sel : cm.getValue();
    var clean = stripComments(text).trim().replace(/;\s*$/, '');
    if (!clean) return status('Type a query first.', true);
    if (/;/.test(clean.replace(/'(?:[^']|'')*'/g, ''))) return fail(text, 'Run one statement at a time. Select a single statement, or remove the extra semicolons.');
    var first = (clean.match(/^\w+/) || [''])[0].toUpperCase();
    var readOnly = first === 'SELECT' || first === 'WITH';
    if (!readOnly && !(writeMode && /^(INSERT|UPDATE|DELETE)$/.test(first)))
      return fail(text, 'This workshop is SELECT-only at the moment. Only SELECT and WITH queries are allowed.');
    var t0 = performance.now();
    try {
      var sqlText = OracleShim.translate(stripComments(text).trim().replace(/;\s*$/, ''));
      if (!readOnly) {
        db.run(sqlText);
        var n = db.getRowsModified();
        showMessage(n + ' row(s) changed (this browser tab only).');
        record(text, performance.now() - t0, n, true);
        return status(n + ' row(s) changed.');
      }
      var out = db.exec(sqlText);
      var ms = performance.now() - t0;
      var r = out[0] || { columns: [], values: [] };
      lastResult = r;
      renderGrid(r, ms);
      record(text, ms, r.values.length, true);
      $('#btn-csv').disabled = !r.columns.length;
    } catch (e) { fail(text, friendly(e.message)); }
  }
  function friendly(m) {
    var f = /no such function: (\w+)/i.exec(m);
    if (f) return 'The function ' + f[1] + ' is not available in this browser edition.\nSupported Oracle extras: MONTHS_BETWEEN, ADD_MONTHS, LAST_DAY, TRUNC, TO_CHAR, TO_DATE, NVL, STDDEV, UTL_MATCH.JARO_WINKLER_SIMILARITY, FETCH FIRST n ROWS ONLY.';
    var t = /no such table: (\w+)/i.exec(m);
    if (t) return 'Table ' + t[1].toUpperCase() + ' does not exist. See the Tables tab for the list.';
    return m;
  }
  function fail(text, msg) {
    $('#results').innerHTML = '<div class="errbox">' + esc(msg) + '</div>';
    status('Error', true); lastResult = null; $('#btn-csv').disabled = true;
    record(text, 0, 0, false, msg);
  }
  function showMessage(msg) { $('#results').innerHTML = '<p class="hint">' + esc(msg) + '</p>'; $('#btn-csv').disabled = true; lastResult = null; }

  function fmt(col, v) {
    if (v === null) return '<td class="null">NULL</td>';
    if (typeof v === 'number') {
      if (OracleShim.looksLikeDate(col, v)) return '<td>' + OracleShim.ordToIso(v) + '</td>';
      return '<td class="num">' + (Number.isInteger(v) ? v : Math.round(v * 10000) / 10000) + '</td>';
    }
    return '<td title="' + esc(v) + '">' + esc(v) + '</td>';
  }
  function renderGrid(r, ms) {
    if (!r.columns.length) return showMessage('The query returned no rows.');
    var shown = r.values.slice(0, MAX_ROWS), h = '<table class="grid"><thead><tr>';
    r.columns.forEach(function (c) { h += '<th>' + esc(c.toUpperCase()) + '</th>'; });
    h += '</tr></thead><tbody>';
    shown.forEach(function (row) {
      h += '<tr>';
      row.forEach(function (v, i) { h += fmt(r.columns[i], v); });
      h += '</tr>';
    });
    $('#results').innerHTML = h + '</tbody></table>';
    status(r.values.length + ' row(s)' + (r.values.length > MAX_ROWS ? ' (showing first ' + MAX_ROWS + ')' : '') + ' in ' + ms.toFixed(0) + ' ms');
  }
  function csv() {
    if (!lastResult) return;
    var q = function (v) { v = v === null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var lines = [lastResult.columns.map(function (c) { return q(c.toUpperCase()); }).join(',')];
    lastResult.values.forEach(function (row) {
      lines.push(row.map(function (v, i) { return q(typeof v === 'number' && OracleShim.looksLikeDate(lastResult.columns[i], v) ? OracleShim.ordToIso(v) : v); }).join(','));
    });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
    a.download = 'query_result.csv'; a.click();
  }

  // ------------------------------------------------------------ history
  function hkey() { return 'sqlws.history.' + (user || 'anonymous'); }
  function getHist() { try { return JSON.parse(localStorage.getItem(hkey()) || '[]'); } catch (e) { return []; } }
  function record(sql, ms, rows, ok, err) {
    var h = getHist();
    h.unshift({ t: new Date().toISOString(), sql: sql, ms: Math.round(ms), rows: rows, ok: ok, err: err || '' });
    try { localStorage.setItem(hkey(), JSON.stringify(h.slice(0, 100))); } catch (e) { /* storage full or disabled */ }
    renderHistory();
  }
  function renderHistory() {
    var h = getHist(), el = $('#tab-history');
    var html = '<p><button id="btn-hist-clear" class="ghost">Clear history</button></p>';
    if (!h.length) html += '<p class="hint">No queries yet.</p>';
    h.forEach(function (x, i) {
      html += '<div class="hist' + (x.ok ? '' : ' bad') + '" data-i="' + i + '"><code>' + esc(x.sql.trim()) + '</code><small>' +
        new Date(x.t).toLocaleTimeString() + ' · ' + (x.ok ? x.rows + ' rows · ' + x.ms + ' ms' : 'error') + '</small></div>';
    });
    el.innerHTML = html;
    el.querySelectorAll('.hist').forEach(function (d) { d.onclick = function () { cm.setValue(h[+d.dataset.i].sql); }; });
    var c = $('#btn-hist-clear'); if (c) c.onclick = function () { localStorage.removeItem(hkey()); renderHistory(); };
  }

  // ------------------------------------------------------------ sidebar
  function renderAssignments() {
    var el = $('#tab-assignments'), html = '<div class="note">' + window.AUDIT_NOTE + '</div><p></p>';
    window.ASSIGNMENTS.forEach(function (a) {
      html += '<details class="asg"' + (a.id === 1 ? ' open' : '') + '><summary>Assignment ' + a.id + ': ' + esc(a.title) + '</summary><div class="body">';
      html += a.concepts.map(function (c) { return '<span class="tag">' + esc(c) + '</span>'; }).join('');
      html += '<h4>Tasks</h4><ul>' + a.tasks.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>';
      html += '<details><summary>Hints</summary><ul>' + a.hints.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul></details>';
      a.starters.forEach(function (s, i) { html += '<button data-a="' + a.id + '" data-s="' + i + '">Load: ' + esc(s[0]) + '</button>'; });
      html += '</div></details>';
    });
    el.innerHTML = html;
    el.querySelectorAll('button[data-a]').forEach(function (b) {
      b.onclick = function () { cm.setValue(window.ASSIGNMENTS[+b.dataset.a - 1].starters[+b.dataset.s][1]); run(); };
    });
  }
  function renderTables() {
    var el = $('#tab-tables'), html = '', tabs = db.exec("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name");
    var names = tabs.length ? tabs[0].values.map(function (r) { return r[0]; }) : [];
    var byName = {}; if (meta) meta.tables.forEach(function (t) { byName[t.name.toLowerCase()] = t; });
    names.forEach(function (n) {
      var cols = byName[n] ? byName[n].columns : db.exec('PRAGMA table_info(' + n + ')')[0].values.map(function (r) { return { name: r[1], type: r[2], pk: !!r[5] }; });
      var count = db.exec('SELECT COUNT(*) FROM ' + n)[0].values[0][0];
      html += '<details class="tbl"><summary>' + n.toUpperCase() + '<small>' + count.toLocaleString() + ' rows</small></summary><table class="cols">';
      cols.forEach(function (c) {
        html += '<tr><td>' + (c.pk ? '<span class="pk">PK</span> ' : '') + esc(c.name.toUpperCase()) + '</td><td>' + esc(c.type || '') + '</td><td>' +
          (c.fk ? '<span class="fk">→ ' + esc(c.fk.toUpperCase()) + '</span>' : '') + '</td></tr>';
      });
      html += '</table><p style="padding:0 10px 8px"><button data-t="' + n + '">Preview 10 rows</button></p></details>';
    });
    el.innerHTML = '<p class="hint" style="padding:0 0 8px">Dates are stored as day numbers and shown as dates in the grid; <code>date - date</code> gives days, as in Oracle.</p>' + html;
    el.querySelectorAll('button[data-t]').forEach(function (b) {
      b.onclick = function () { cm.setValue('SELECT * FROM ' + b.dataset.t + '\nFETCH FIRST 10 ROWS ONLY'); run(); };
    });
  }

  // ------------------------------------------------------------ instructor tools (everything stays local)
  function parseKey(text) {
    var parts = text.split(/^-- @query:\s*(\S+)\s*$/m), out = {};
    for (var i = 1; i < parts.length; i += 2) out[parts[i]] = parts[i + 1].split(/^-- #{10,}/m)[0].trim().replace(/;\s*$/, '');
    return out;
  }
  function setupInstructor() {
    var dlg = $('#dlg-instructor');
    $('#btn-instructor').onclick = function () { dlg.showModal(); };
    $('#btn-instructor-close').onclick = function () { dlg.close(); };
    $('#file-db').onchange = async function (e) {
      var f = e.target.files[0]; if (!f) return;
      dbBytes = new Uint8Array(await f.arrayBuffer()); meta = null; openDb(dbBytes);
      status('Instructor database loaded (includes ANOMALY_LOG).');
    };
    $('#file-key').onchange = async function (e) {
      var f = e.target.files[0]; if (!f) return;
      answerKey = parseKey(await f.text());
      var sel = $('#sel-key'); sel.disabled = false;
      sel.innerHTML = Object.keys(answerKey).map(function (k) { return '<option>' + esc(k) + '</option>'; }).join('');
      $('#btn-key-insert').disabled = false;
    };
    $('#btn-key-insert').onclick = function () { cm.setValue(answerKey[$('#sel-key').value] || ''); dlg.close(); };
    $('#chk-write').onchange = function (e) {
      writeMode = e.target.checked;
      $('#mode-badge').textContent = writeMode ? 'Practice mode (INSERT/UPDATE/DELETE)' : 'SELECT-only';
      $('#mode-badge').className = 'badge' + (writeMode ? ' write' : '');
    };
  }

  // ------------------------------------------------------------ wiring
  function showTab(name) {
    document.querySelectorAll('#side-tabs button').forEach(function (b) { b.classList.toggle('active', b.dataset.tab === name); });
    document.querySelectorAll('.tabpane').forEach(function (p) { p.classList.toggle('active', p.id === 'tab-' + name); });
  }
  function start() {
    cm = CodeMirror.fromTextArea($('#editor'), {
      mode: 'text/x-plsql', lineNumbers: true, indentWithTabs: false, smartIndent: true, lineWrapping: true,
      extraKeys: { 'Ctrl-Enter': run, 'Cmd-Enter': run }
    });
    document.querySelectorAll('#side-tabs button').forEach(function (b) { b.onclick = function () { showTab(b.dataset.tab); }; });
    $('#btn-run').onclick = run;
    $('#btn-clear').onclick = function () { cm.setValue(''); cm.focus(); };
    $('#btn-csv').onclick = csv;
    $('#btn-reset').onclick = function () {
      if (!confirm('Clear your history and reload a fresh copy of the data?')) return;
      localStorage.removeItem(hkey()); if (db && dbBytes) openDb(dbBytes);
      renderHistory(); showMessage('Session reset.'); status('Session reset.');
    };
    renderAssignments(); renderHistory(); setupInstructor();
    var dlg = $('#dlg-name');
    function setUser(n) { user = n; $('#who').textContent = n ? '👤 ' + n : ''; renderHistory(); }
    if (user) setUser(user);
    else {
      dlg.showModal();
      $('#form-name').onsubmit = function () { var n = $('#inp-name').value.trim(); if (n) { localStorage.setItem('sqlws.user', n); setUser(n); } };
    }
    $('#who').onclick = function () { var n = prompt('Change name:', user); if (n && n.trim()) { localStorage.setItem('sqlws.user', n.trim()); setUser(n.trim()); } };
    init();
  }
  document.addEventListener('DOMContentLoaded', start);
})();
