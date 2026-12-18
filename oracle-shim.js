/*
 * Oracle-compatibility layer for the browser (SQLite) edition of the SQL Workshop.
 * Works in the browser (window.OracleShim) and in Node (module.exports) so the same code is tested.
 *
 *  - translate(sql): rewrites the Oracle-only syntax participants are taught
 *      DATE 'YYYY-MM-DD', SYSDATE, UTL_MATCH.*, STDDEV [OVER], FROM dual, FETCH FIRST n ROWS ONLY, MINUS
 *  - register(db):   adds the Oracle functions SQLite lacks
 *      MONTHS_BETWEEN, ADD_MONTHS, LAST_DAY, TRUNC (number or date), NVL, CEIL, FLOOR, SQRT, MOD,
 *      TO_CHAR / TO_DATE (common formats), JARO_WINKLER_SIMILARITY, EDIT_DISTANCE_SIMILARITY
 *
 * Dates are stored as day ordinals (0001-01-01 = 1), so `date1 - date2` is a number of days, as in Oracle.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.OracleShim = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var EPOCH = 719163;                 // ordinal of 1970-01-01
  var AS_OF = '2026-12-31';           // the dataset's "today" - SYSDATE maps here so results are reproducible

  function toOrd(y, m, d) { return Math.round(Date.UTC(y, m - 1, d) / 86400000) + EPOCH; }
  function isoToOrd(s) { var p = s.split('-'); return toOrd(+p[0], +p[1], +p[2]); }
  function ordToDate(n) { return new Date((Math.round(n) - EPOCH) * 86400000); }   // UTC date
  function ordToIso(n) { return ordToDate(n).toISOString().slice(0, 10); }
  function parts(n) { var d = ordToDate(n); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; }
  function daysIn(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }

  // ---------------------------------------------------------------- functions
  function monthsBetween(a, b) {
    if (a == null || b == null) return null;
    var A = parts(a), B = parts(b);
    var m = (A.y - B.y) * 12 + A.m - B.m;
    var eomA = A.d === daysIn(A.y, A.m), eomB = B.d === daysIn(B.y, B.m);
    if (A.d === B.d || (eomA && eomB)) return m;
    return m + (A.d - B.d) / 31;
  }
  function addMonths(n, k) {
    if (n == null || k == null) return null;
    var p = parts(n), eom = p.d === daysIn(p.y, p.m);
    var t = p.y * 12 + (p.m - 1) + Math.trunc(k), y = Math.floor(t / 12), m = (t % 12 + 12) % 12 + 1;
    var last = daysIn(y, m);
    return toOrd(y, m, eom ? last : Math.min(p.d, last));
  }
  function lastDay(n) { if (n == null) return null; var p = parts(n); return toOrd(p.y, p.m, daysIn(p.y, p.m)); }
  function trunc(x, fmt) {
    if (x == null) return null;
    if (fmt == null) return Math.trunc(x);
    var f = String(fmt).toUpperCase(), p = parts(x);
    if (f === 'MM' || f === 'MON' || f === 'MONTH') return toOrd(p.y, p.m, 1);
    if (f === 'YYYY' || f === 'YEAR' || f === 'Y') return toOrd(p.y, 1, 1);
    if (f === 'Q') return toOrd(p.y, Math.floor((p.m - 1) / 3) * 3 + 1, 1);
    return Math.trunc(x);          // 'DD' etc: ordinals have no time part
  }
  var MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  function pad(n, w) { n = String(n); while (n.length < w) n = '0' + n; return n; }
  function toChar(x, fmt) {
    if (x == null) return null;
    if (fmt == null) return String(x);
    var p = parts(x);
    return String(fmt).replace(/YYYY|MON|MM|DD|YY/gi, function (t) {
      switch (t.toUpperCase()) {
        case 'YYYY': return pad(p.y, 4);
        case 'YY': return pad(p.y % 100, 2);
        case 'MM': return pad(p.m, 2);
        case 'MON': return MON[p.m - 1];
        case 'DD': return pad(p.d, 2);
      }
    });
  }
  function toDate(s) {
    if (s == null) return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s));
    if (!m) throw new Error('TO_DATE: use the format YYYY-MM-DD in this browser edition');
    return toOrd(+m[1], +m[2], +m[3]);
  }
  function jaroWinkler(s1, s2) {
    if (s1 == null || s2 == null) return null;
    s1 = String(s1); s2 = String(s2);
    if (s1 === s2) return 100;
    var l1 = s1.length, l2 = s2.length;
    if (!l1 || !l2) return 0;
    var rng = Math.max(Math.floor(Math.max(l1, l2) / 2) - 1, 0), m1 = [], m2 = [], i, j, matches = 0;
    for (i = 0; i < l1; i++) m1[i] = false;
    for (j = 0; j < l2; j++) m2[j] = false;
    for (i = 0; i < l1; i++) {
      for (j = Math.max(0, i - rng); j < Math.min(l2, i + rng + 1); j++) {
        if (!m2[j] && s1[i] === s2[j]) { m1[i] = m2[j] = true; matches++; break; }
      }
    }
    if (!matches) return 0;
    var t = 0, k = 0;
    for (i = 0; i < l1; i++) {
      if (m1[i]) { while (!m2[k]) k++; if (s1[i] !== s2[k]) t++; k++; }
    }
    var jar = (matches / l1 + matches / l2 + (matches - t / 2) / matches) / 3;
    var p = 0;
    while (p < Math.min(4, l1, l2) && s1[p] === s2[p]) p++;
    return Math.round((jar + p * 0.1 * (1 - jar)) * 100);
  }
  function editSimilarity(a, b) {
    if (a == null || b == null) return null;
    a = String(a); b = String(b);
    var n = Math.max(a.length, b.length);
    if (!n) return 100;
    var prev = [], cur, i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur = [i];
      for (j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return Math.round((1 - prev[b.length] / n) * 100);
  }

  function variadic(fn) { Object.defineProperty(fn, 'length', { value: -1 }); return fn; }

  function register(db) {
    db.create_function('MONTHS_BETWEEN', function (a, b) { return monthsBetween(a, b); });
    db.create_function('ADD_MONTHS', function (a, b) { return addMonths(a, b); });
    db.create_function('LAST_DAY', function (a) { return lastDay(a); });
    db.create_function('TRUNC', variadic(function (a, b) { return trunc(a, b); }));
    db.create_function('TO_CHAR', variadic(function (a, b) { return toChar(a, b); }));
    db.create_function('TO_DATE', variadic(function (a) { return toDate(a); }));
    db.create_function('NVL', function (a, b) { return a == null ? b : a; });
    db.create_function('CEIL', function (a) { return a == null ? null : Math.ceil(a); });
    db.create_function('FLOOR', function (a) { return a == null ? null : Math.floor(a); });
    db.create_function('SQRT', function (a) { return a == null ? null : Math.sqrt(Math.max(0, a)); });
    db.create_function('MOD', function (a, b) { return a == null || b == null || b === 0 ? (b === 0 ? a : null) : a % b; });
    db.create_function('JARO_WINKLER_SIMILARITY', function (a, b) { return jaroWinkler(a, b); });
    db.create_function('EDIT_DISTANCE_SIMILARITY', function (a, b) { return editSimilarity(a, b); });
  }

  // ---------------------------------------------------------------- translate
  function matchParen(s, open) {                     // index of the ')' matching s[open] === '('
    var depth = 0, q = null;
    for (var i = open; i < s.length; i++) {
      var c = s[i];
      if (q) { if (c === q) q = null; continue; }
      if (c === "'") { q = c; continue; }
      if (c === '(') depth++;
      else if (c === ')') { depth--; if (depth === 0) return i; }
    }
    return -1;
  }

  function rewriteStddev(sql) {
    var re = /\bSTDDEV(?:_SAMP)?\s*\(/ig, m, out = '', last = 0;
    while ((m = re.exec(sql))) {
      var open = m.index + m[0].length - 1, close = matchParen(sql, open);
      if (close < 0) break;
      var a = sql.slice(open + 1, close).trim(), end = close + 1, over = '';
      var om = /^\s*OVER\s*\(/i.exec(sql.slice(end));
      if (om) {
        var oOpen = end + om[0].length - 1, oClose = matchParen(sql, oOpen);
        over = ' ' + sql.slice(end, oClose + 1).trim();
        end = oClose + 1;
      }
      var S = function (e) { return 'SUM(' + e + ')' + over; };
      var C = 'COUNT(' + a + ')' + over;
      out += sql.slice(last, m.index) +
        'SQRT((' + S('1.0*(' + a + ')*(' + a + ')') + ' - ' + S('1.0*(' + a + ')') + '*' + S('1.0*(' + a + ')') + '/' + C + ')/(' + C + ' - 1))';
      last = end;
      re.lastIndex = end;
    }
    return out + sql.slice(last);
  }

  function translate(sql) {
    var s = sql;
    s = s.replace(/\bDATE\s+'(\d{4})-(\d{2})-(\d{2})'/gi, function (_, y, m, d) { return String(toOrd(+y, +m, +d)); });
    s = s.replace(/\bSYSDATE\b/gi, String(isoToOrd(AS_OF)));
    s = s.replace(/\bUTL_MATCH\./gi, '');
    s = s.replace(/\bFROM\s+dual\b/gi, '');
    s = s.replace(/\bFETCH\s+(?:FIRST|NEXT)\s+(\d+)\s+ROWS?\s+ONLY\b/gi, 'LIMIT $1');
    s = s.replace(/\bMINUS\b/gi, 'EXCEPT');
    s = rewriteStddev(s);
    return s;
  }

  // ---------------------------------------------------------------- display helper
  var DATE_COL = /(date|dob|doj|month|approved|credit|first_|last_|registration|death)/i;
  function looksLikeDate(col, v) {
    return typeof v === 'number' && Number.isInteger(v) && v >= 693596 && v <= 767000 && DATE_COL.test(col);
  }

  return {
    AS_OF: AS_OF, translate: translate, register: register, looksLikeDate: looksLikeDate,
    ordToIso: ordToIso, isoToOrd: isoToOrd,
    _fn: { monthsBetween: monthsBetween, addMonths: addMonths, jaroWinkler: jaroWinkler, trunc: trunc, toChar: toChar }
  };
});
