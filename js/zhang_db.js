/**
 * 文件：js/zhang_db.js
 * 功能：数据表浏览页逻辑——读 /api/admin/tables 与 /api/admin/table，渲染表清单、数据网格和行详情
 * 作者：张景皓
 * 学号：24001010227
 * 时间：2026-12-17
 *
 * 说明：页面只读，不提供任何写操作；数据全部来自 server.py 的 SQLite 接口，
 *       登录态与后台管理页共用 localStorage 的 zhang_admin_token。
 */
(function () {
  'use strict';

  var API = window.ZHANG_API || {};
  var state = { name: '', page: 1, size: 20, kw: '', total: 0, pages: 1, columns: [], row: null };
  var ICONS = {
    mails: 'i-inbox',
    contacts: 'i-contacts',
    users: 'i-user',
    admin_users: 'i-lock',
    admin_tokens: 'i-check-circle',
    mail_attachments: 'i-paperclip'
  };

  var $tables = document.getElementById('zhangDbTables');
  var $meta = document.getElementById('zhangDbMeta');
  var $who = document.getElementById('zhangDbWho');
  var $name = document.getElementById('zhangDbName');
  var $desc = document.getElementById('zhangDbDesc');
  var $thead = document.getElementById('zhangDbThead');
  var $tbody = document.getElementById('zhangDbTbody');
  var $empty = document.getElementById('zhangDbEmpty');
  var $count = document.getElementById('zhangDbCount');
  var $page = document.getElementById('zhangDbPage');
  var $search = document.getElementById('zhangDbSearch');
  var $size = document.getElementById('zhangDbSize');
  var $drawer = document.getElementById('zhangDbDrawer');
  var $mask = document.getElementById('zhangDbMask');
  var $fields = document.getElementById('zhangDbFields');
  var $drawerTitle = document.getElementById('zhangDbDrawerTitle');
  var $drawerSub = document.getElementById('zhangDbDrawerSub');

  /* URL 上带 ?token= 时先记下，方便直接打开本页调试 */
  (function () {
    var token = new URLSearchParams(window.location.search).get('token');
    if (token) {
      localStorage.setItem('zhang_admin_token', token);
      window.history.replaceState({}, '', 'db.html');
    }
  })();

  function esc(text) {
    return String(text === null || text === undefined ? '' : text)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function icon(id) {
    return '<svg class="zhang-icon"><use href="images/zhang_icons.svg#' + id + '"></use></svg>';
  }

  /* ---------------- 表清单 ---------------- */
  async function loadTables() {
    var res = await API.adminTables();
    if (res.code !== 0) {
      $meta.textContent = res.message || '读取表清单失败';
      return false;
    }
    var d = res.data;
    $meta.textContent = d.db + ' · ' + d.engine + ' ' + d.sqlite + ' · ' + d.size_kb + ' KB · ' + d.tables.length + ' 张表';
    $tables.innerHTML = d.tables.map(function (t) {
      return '<button type="button" class="zhang-db__table" data-name="' + t.name + '">' +
        '<span class="zhang-db__table-name">' + icon(ICONS[t.name] || 'i-file') +
        '<em>' + esc(t.name) + '</em></span>' +
        '<span class="zhang-db__table-count">' + t.rows + '</span></button>';
    }).join('');
    Array.prototype.forEach.call($tables.querySelectorAll('.zhang-db__table'), function (btn) {
      btn.addEventListener('click', function () {
        loadTable(btn.dataset.name, 1, '');
        $search.value = '';
      });
    });
    return true;
  }

  function markActive(name) {
    Array.prototype.forEach.call($tables.querySelectorAll('.zhang-db__table'), function (btn) {
      btn.classList.toggle('is-active', btn.dataset.name === name);
    });
  }

  /* ---------------- 单表数据 ---------------- */
  async function loadTable(name, page, kw) {
    state.name = name;
    state.page = page || 1;
    state.kw = kw || '';
    markActive(name);
    var res = await API.adminTable({ name: name, page: state.page, size: state.size, kw: state.kw });
    if (res.code !== 0) {
      $tbody.innerHTML = '<tr><td colspan="9" style="padding:24px;text-align:center;color:#e5484d">' +
        esc(res.message || '读取失败') + '</td></tr>';
      return;
    }
    var d = res.data;
    state.columns = d.columns;
    state.total = d.total;
    state.pages = d.pages;
    state.page = d.page;
    state.rows = d.rows;

    $name.textContent = d.label + '（' + d.name + '）';
    $desc.textContent = d.columns.length + ' 个字段 · 共 ' + d.total + ' 行 · 只读';
    $count.textContent = '共 ' + d.total + ' 行';
    $page.textContent = '第 ' + d.page + ' / ' + d.pages + ' 页';
    $empty.hidden = d.rows.length > 0;

    $thead.innerHTML = '<tr>' + d.columns.map(function (c) {
      return '<th>' + esc(c.name) + '<small>' + esc(c.type) + (c.pk ? ' · 主键' : '') + '</small></th>';
    }).join('') + '</tr>';

    $tbody.innerHTML = d.rows.map(function (row, index) {
      return '<tr data-index="' + index + '">' + d.columns.map(function (c) {
        var v = row[c.name];
        var cls = (v === null || v === '') ? 'is-null' : (c.pk ? 'is-pk' : '');
        return '<td class="' + cls + '" title="' + esc(v) + '">' + (v === null || v === '' ? '—' : esc(v)) + '</td>';
      }).join('') + '</tr>';
    }).join('');

    Array.prototype.forEach.call($tbody.querySelectorAll('tr'), function (tr) {
      tr.addEventListener('click', function () {
        Array.prototype.forEach.call($tbody.querySelectorAll('tr'), function (o) { o.classList.remove('is-selected'); });
        tr.classList.add('is-selected');
        openDrawer(d.rows[Number(tr.dataset.index)]);
      });
    });

    document.getElementById('zhangDbPrev').disabled = d.page <= 1;
    document.getElementById('zhangDbNext').disabled = d.page >= d.pages;
  }

  /* ---------------- 行详情 ---------------- */
  function openDrawer(row) {
    if (!row) return;
    var pkCol = state.columns.filter(function (c) { return c.pk; })[0] || state.columns[0];
    $drawerTitle.textContent = state.name + ' · ' + pkCol.name + ' = ' + (row[pkCol.name] || '—');
    $drawerSub.textContent = '共 ' + state.columns.length + ' 个字段，数据读取自 SQLite';
    $fields.innerHTML = state.columns.map(function (c) {
      var v = row[c.name];
      var empty = (v === null || v === undefined || v === '');
      return '<dl class="zhang-db__field"><dt>' + esc(c.name) + ' <code>' + esc(c.type) +
        (c.pk ? ' · PK' : '') + '</code></dt><dd class="' + (empty ? 'is-empty' : '') + '">' +
        (empty ? 'NULL' : esc(v)) + '</dd></dl>';
    }).join('');
    $drawer.hidden = false;
    $mask.hidden = false;
  }

  function closeDrawer() {
    $drawer.hidden = true;
    $mask.hidden = true;
  }

  /* ---------------- 交互 ---------------- */
  document.getElementById('zhangDbDrawerClose').addEventListener('click', closeDrawer);
  $mask.addEventListener('click', closeDrawer);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeDrawer();
  });

  document.getElementById('zhangDbPrev').addEventListener('click', function () {
    if (state.page > 1) loadTable(state.name, state.page - 1, state.kw);
  });
  document.getElementById('zhangDbNext').addEventListener('click', function () {
    if (state.page < state.pages) loadTable(state.name, state.page + 1, state.kw);
  });

  $search.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') loadTable(state.name, 1, $search.value.trim());
  });

  $size.addEventListener('change', function () {
    state.size = Number($size.value) || 20;
    loadTable(state.name, 1, state.kw);
  });

  document.getElementById('zhangDbReload').addEventListener('click', async function () {
    closeDrawer();
    var ok = await loadTables();
    if (ok) loadTable(state.name || 'mails', state.page, state.kw);
  });

  /* ---------------- 启动 ---------------- */
  (async function boot() {
    var ok = await window.zhang_admin_gate();
    if (!ok) return;
    try {
      var me = JSON.parse(localStorage.getItem('zhang_admin_profile') || 'null');
      if (me) $who.textContent = me.name + ' · ' + me.account;
    } catch (e) { /* 忽略 */ }
    if (!(await loadTables())) return;
    await loadTable('mails', 1, '');
  })();
})();
