/**
 * 文件：js/zhang_mail.js
 * 功能：收件箱列表页交互（数据渲染、搜索、筛选、分页、多选、批量操作、星标、本地存储）
 * 作者：张景皓
 * 学号：24001010227
 * 时间：2026-03-12
 */
(function () {
  'use strict';

  var ui = window.ZHANG_UI;
  var api = window.ZHANG_API;
  var qs = ui.qs;
  var qsa = ui.qsa;

  var FOLDER_TITLE = {
    inbox: '收件箱',
    star: '星标邮件',
    sent: '已发送',
    draft: '草稿箱',
    deleted: '已删除',
    spam: '垃圾箱'
  };

  var FOLDER_EMPTY = {
    inbox: '收件箱很干净，暂时没有新邮件',
    star: '还没有星标邮件，点击邮件右侧的星标即可收藏',
    sent: '还没有发送过邮件，去写一封吧',
    draft: '草稿箱是空的',
    deleted: '已删除中没有邮件',
    spam: '垃圾箱是空的'
  };

  var state = {
    folder: 'inbox',
    kw: '',
    month: '',
    monthLabel: '全部时间',
    page: 1,
    size: 12,
    total: 0,
    pages: 1,
    list: [],
    selected: {}
  };

  var prefs = {};

  /* ---------- 偏好（本地存储） ---------- */
  function loadPrefs() {
    try {
      prefs = JSON.parse(localStorage.getItem('zhang_mail_prefs') || '{}');
    } catch (e) {
      prefs = {};
    }
    state.size = prefs.size || 12;
    if (prefs.compact) {
      qs('#zhangMailList').classList.add('is-compact');
    }
  }

  function savePrefs() {
    prefs.size = state.size;
    prefs.compact = qs('#zhangMailList').classList.contains('is-compact');
    localStorage.setItem('zhang_mail_prefs', JSON.stringify(prefs));
  }

  /* ---------- 列表渲染 ---------- */
  function skeleton() {
    var html = '';
    for (var i = 0; i < 8; i++) {
      html += '<div class="zhang-skeleton-row">' +
        '<span class="zhang-skeleton-bar" style="width:16px;height:16px;border-radius:4px"></span>' +
        '<span class="zhang-skeleton-bar" style="width:' + (60 + (i % 3) * 12) + '%"></span>' +
        '<span class="zhang-skeleton-bar"></span>' +
        '<span class="zhang-skeleton-bar" style="width:56px;justify-self:end"></span>' +
        '<span></span>' +
        '</div>';
    }
    qs('#zhangMailList').innerHTML = html;
    qs('#zhangMailFooter').innerHTML = '';
  }

  function renderList() {
    var host = qs('#zhangMailList');
    if (!state.list.length) {
      var msg = state.kw ? '没有找到与“' + ui.escape(state.kw) + '”相关的邮件' : (FOLDER_EMPTY[state.folder] || '暂无邮件');
      host.innerHTML = '<div class="zhang-empty">' +
        '<svg class="zhang-icon"><use href="images/zhang_icons.svg#i-inbox"></use></svg>' +
        '<span>' + msg + '</span>' +
        (state.kw ? '<button type="button" class="zhang-btn" id="zhangClearSearch">清除搜索条件</button>' : '') +
        '</div>';
      var clearBtn = qs('#zhangClearSearch');
      if (clearBtn) {
        clearBtn.addEventListener('click', function () {
          qs('#zhangSearchInput').value = '';
          state.kw = '';
          state.page = 1;
          load();
        });
      }
      renderFooter();
      return;
    }

    host.innerHTML = state.list.map(function (m) {
      var isSent = m.folder === 'sent' || m.folder === 'draft';
      var fromText = isSent ? '发给：' + (m.toName || m.toEmail) : m.fromName;
      var checked = state.selected[m.id] ? ' checked' : '';
      var selectedCls = state.selected[m.id] ? ' is-selected' : '';
      var unreadCls = m.read === false ? ' is-unread' : '';
      return '<div class="zhang-mail-row' + unreadCls + selectedCls + '" data-id="' + m.id + '" role="listitem">' +
        '<span class="zhang-mail-row__check"><input type="checkbox" class="zhang-check" data-check="' + m.id + '"' + checked + ' aria-label="选择邮件"></span>' +
        '<span class="zhang-mail-row__from"><i class="zhang-mail-row__dot"></i>' + ui.escape(fromText) + '</span>' +
        '<span class="zhang-mail-row__content">' +
        '  <span class="zhang-mail-row__subject">' + ui.escape(m.subject) + '</span>' +
        '  <span class="zhang-mail-row__preview">— ' + ui.escape(m.preview) + '</span>' +
        (m.attachments && m.attachments.length ? '<span class="zhang-mail-row__flag" title="含附件"><svg class="zhang-icon"><use href="images/zhang_icons.svg#i-paperclip"></use></svg></span>' : '') +
        (m.important ? '<span class="zhang-mail-row__flag" title="重要邮件"><svg class="zhang-icon"><use href="images/zhang_icons.svg#i-info"></use></svg></span>' : '') +
        '</span>' +
        '<span class="zhang-mail-row__date">' + ui.escape(ui.formatDate(m.date)) + '</span>' +
        '<button type="button" class="zhang-star' + (m.starred ? ' is-starred' : '') + '" data-star="' + m.id + '" title="' + (m.starred ? '取消星标' : '添加星标') + '">' +
        '<svg class="zhang-icon"><use href="images/zhang_icons.svg#i-star"></use></svg></button>' +
        '</div>';
    }).join('');

    renderFooter();
  }

  function renderFooter() {
    var footer = qs('#zhangMailFooter');
    if (!state.total) {
      footer.innerHTML = '<span>无更多邮件</span>';
      return;
    }
    if (state.pages <= 1) {
      footer.innerHTML = '<span>共 ' + state.total + ' 封邮件 · 无更多邮件</span>';
      return;
    }
    footer.innerHTML =
      '<span>共 ' + state.total + ' 封邮件</span>' +
      '<span class="zhang-pager">' +
      '<button type="button" data-page="prev" ' + (state.page <= 1 ? 'disabled' : '') + ' aria-label="上一页"><svg class="zhang-icon"><use href="images/zhang_icons.svg#i-chevron-left"></use></svg></button>' +
      '<span>第 ' + state.page + ' / ' + state.pages + ' 页</span>' +
      '<button type="button" data-page="next" ' + (state.page >= state.pages ? 'disabled' : '') + ' aria-label="下一页"><svg class="zhang-icon"><use href="images/zhang_icons.svg#i-chevron-right"></use></svg></button>' +
      '</span>';

    qsa('[data-page]', footer).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var act = btn.getAttribute('data-page');
        if (act === 'prev' && state.page > 1) state.page--;
        if (act === 'next' && state.page < state.pages) state.page++;
        load();
      });
    });
  }

  /* ---------- 加载数据 ---------- */
  function load(withSkeleton) {
    if (withSkeleton) skeleton();
    api.listMails({
      folder: state.folder,
      kw: state.kw,
      month: state.month,
      page: state.page,
      size: state.size
    }).then(function (res) {
      if (res.code === 401) {
        location.replace('index.html?redirect=' + encodeURIComponent('mail.html' + location.search));
        return;
      }
      if (res.code !== 0) {
        ui.toast(res.message || '加载失败', 'error');
        return;
      }
      state.list = res.data.list;
      state.total = res.data.total;
      state.pages = res.data.pages;
      state.page = res.data.page;
      state.selected = {};
      qs('#zhangSelectAll').checked = false;
      renderList();
      applyCounts(res.data.counts);
      updateUrl();
    });
  }

  function applyCounts(counts) {
    qsa('[data-count]').forEach(function (el) {
      var val = counts[el.getAttribute('data-count')] || 0;
      el.textContent = val > 99 ? '99+' : val;
    });
  }

  function refreshCounts() {
    api.listMails({ folder: state.folder, size: 1 }).then(function (res) {
      if (res.code === 0) applyCounts(res.data.counts);
    });
  }

  function updateUrl() {
    var params = new URLSearchParams();
    params.set('folder', state.folder);
    if (state.kw) params.set('kw', state.kw);
    if (state.month) params.set('month', state.month);
    history.replaceState(null, '', 'mail.html?' + params.toString());
  }

  /* ---------- 页面标题 ---------- */
  function updateTitle() {
    var name = FOLDER_TITLE[state.folder] || '邮件';
    qs('#zhangFolderTitle').textContent = name;
    document.title = name + ' - QQ邮箱';
  }

  /* ---------- 批量操作 ---------- */
  function selectedIds() {
    return Object.keys(state.selected).filter(function (id) {
      return state.selected[id];
    });
  }

  function afterBulk(message, isError) {
    ui.toast(message, isError ? 'error' : 'info');
    state.selected = {};
    qs('#zhangSelectAll').checked = false;
    load();
    refreshCounts();
  }

  function handleDelete() {
    var ids = selectedIds();
    if (!ids.length) {
      ui.toast('请先勾选需要删除的邮件', 'error');
      return;
    }
    var inDeleted = state.folder === 'deleted';
    ui.confirm({
      title: inDeleted ? '彻底删除邮件' : '删除邮件',
      text: inDeleted ? '选中的 ' + ids.length + ' 封邮件将被彻底删除，且无法恢复。' : '选中的 ' + ids.length + ' 封邮件将被移到「已删除」。',
      okText: '删除',
      danger: true
    }).then(function (ok) {
      if (!ok) return;
      api.deleteMails(ids).then(function (res) {
        if (res.code !== 0) {
          ui.toast(res.message, 'error');
          return;
        }
        afterBulk(inDeleted ? '已彻底删除 ' + ids.length + ' 封邮件' : '已删除 ' + ids.length + ' 封邮件');
      });
    });
  }

  function handleForward() {
    var ids = selectedIds();
    if (ids.length !== 1) {
      ui.toast('请选择一封邮件进行转发', 'error');
      return;
    }
    location.href = 'compose.html?forward=' + encodeURIComponent(ids[0]);
  }

  function handleReport() {
    var ids = selectedIds();
    if (!ids.length) {
      ui.toast('请先勾选需要举报的邮件', 'error');
      return;
    }
    ui.confirm({
      title: '举报垃圾邮件',
      text: '选中的 ' + ids.length + ' 封邮件将被移入垃圾箱，并标记为垃圾邮件。',
      okText: '举报'
    }).then(function (ok) {
      if (!ok) return;
      api.moveMails(ids, 'spam').then(function () {
        afterBulk('已举报并移入垃圾箱');
      });
    });
  }

  function handleReadAll() {
    api.markAllRead(state.folder).then(function (res) {
      if (res.code !== 0) return;
      ui.toast('已将当前列表全部标记为已读');
      load();
      refreshCounts();
    });
  }

  /* ---------- 列表事件 ---------- */
  function bindListEvents() {
    var host = qs('#zhangMailList');

    host.addEventListener('click', function (e) {
      var starBtn = e.target.closest('[data-star]');
      if (starBtn) {
        e.stopPropagation();
        var id = starBtn.getAttribute('data-star');
        api.toggleStar(id).then(function (res) {
          if (res.code !== 0) return;
          starBtn.classList.toggle('is-starred', res.data.starred);
          starBtn.classList.add('is-pop');
          setTimeout(function () {
            starBtn.classList.remove('is-pop');
          }, 380);
          applyCounts(res.data.counts);
        });
        return;
      }

      if (e.target.closest('input[type="checkbox"]')) return;

      var row = e.target.closest('.zhang-mail-row');
      if (!row) return;
      location.href = 'detail.html?id=' + encodeURIComponent(row.getAttribute('data-id')) + '&folder=' + state.folder;
    });

    host.addEventListener('change', function (e) {
      var check = e.target.closest('[data-check]');
      if (!check) return;
      var id = check.getAttribute('data-check');
      state.selected[id] = check.checked;
      var row = check.closest('.zhang-mail-row');
      if (row) row.classList.toggle('is-selected', check.checked);
      syncSelectAll();
    });
  }

  function syncSelectAll() {
    var boxes = qsa('#zhangMailList [data-check]');
    var checked = boxes.filter(function (b) {
      return b.checked;
    });
    var all = qs('#zhangSelectAll');
    all.checked = boxes.length > 0 && checked.length === boxes.length;
    all.indeterminate = checked.length > 0 && checked.length < boxes.length;
  }

  /* ---------- 工具栏 ---------- */
  function bindToolbar() {
    qs('#zhangSelectAll').addEventListener('change', function (e) {
      var checked = e.target.checked;
      qsa('#zhangMailList [data-check]').forEach(function (box) {
        box.checked = checked;
        state.selected[box.getAttribute('data-check')] = checked;
        var row = box.closest('.zhang-mail-row');
        if (row) row.classList.toggle('is-selected', checked);
      });
    });

    qsa('[data-act]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var act = btn.getAttribute('data-act');
        if (act === 'delete') handleDelete();
        if (act === 'forward') handleForward();
        if (act === 'report') handleReport();
        if (act === 'readall') handleReadAll();
      });
    });

    qs('#zhangVipBtn').addEventListener('click', function () {
      ui.toast('演示站点：VIP 会员权益仅作界面展示');
    });
    qs('#zhangSettingsBtn').addEventListener('click', function () {
      location.href = 'profile.html?tab=security';
    });
  }

  /* ---------- 更多菜单 ---------- */
  function bindMoreMenu() {
    var btn = qs('#zhangMoreBtn');
    var menu = qs('#zhangMoreMenu');
    menu.innerHTML =
      '<button type="button" data-more="read">' + ui.icon('mail-open') + '标记为已读</button>' +
      '<button type="button" data-more="unread">' + ui.icon('info') + '标记为未读</button>' +
      '<button type="button" data-more="spam">' + ui.icon('spam') + '移入垃圾箱</button>' +
      '<button type="button" data-more="draft">' + ui.icon('draft') + '移入草稿箱</button>';

    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      menu.classList.toggle('is-open');
      qs('#zhangMonthMenu').classList.remove('is-open');
      qs('#zhangListMenu').classList.remove('is-open');
    });

    qsa('[data-more]', menu).forEach(function (item) {
      item.addEventListener('click', function () {
        var act = item.getAttribute('data-more');
        var ids = selectedIds();
        menu.classList.remove('is-open');
        if (!ids.length) {
          ui.toast('请先勾选邮件', 'error');
          return;
        }
        if (act === 'read') {
          api.markRead(ids).then(function () {
            afterBulk('已标记为已读');
          });
        } else if (act === 'unread') {
          api.markUnread(ids).then(function () {
            afterBulk('已标记为未读');
          });
        } else if (act === 'spam') {
          api.moveMails(ids, 'spam').then(function () {
            afterBulk('已移入垃圾箱');
          });
        } else if (act === 'draft') {
          api.moveMails(ids, 'draft').then(function () {
            afterBulk('已移入草稿箱');
          });
        }
      });
    });

    document.addEventListener('click', function () {
      menu.classList.remove('is-open');
    });
  }

  /* ---------- 月份筛选 ---------- */
  function bindMonth() {
    var btn = qs('#zhangMonthBtn');
    var menu = qs('#zhangMonthMenu');
    var options = [
      { label: '全部时间', value: '' },
      { label: '2026年3月', value: '2026-03' },
      { label: '2026年2月', value: '2026-02' }
    ];

    menu.innerHTML = options.map(function (opt) {
      return '<button type="button" data-month="' + opt.value + '">' + opt.label + '</button>';
    }).join('');

    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      menu.classList.toggle('is-open');
      qs('#zhangMoreMenu').classList.remove('is-open');
      qs('#zhangListMenu').classList.remove('is-open');
    });

    qsa('[data-month]', menu).forEach(function (item) {
      item.addEventListener('click', function () {
        state.month = item.getAttribute('data-month');
        state.monthLabel = item.textContent;
        state.page = 1;
        qs('#zhangMonthLabel').textContent = state.monthLabel;
        menu.classList.remove('is-open');
        qsa('[data-month]', menu).forEach(function (i) {
          i.classList.toggle('is-active', i === item);
        });
        load(true);
      });
    });

    document.addEventListener('click', function () {
      menu.classList.remove('is-open');
    });
  }

  /* ---------- 列表显示设置 ---------- */
  function bindListSetting() {
    var btn = qs('#zhangListSetting');
    var menu = qs('#zhangListMenu');

    function render() {
      var compact = qs('#zhangMailList').classList.contains('is-compact');
      menu.innerHTML =
        '<button type="button" data-size="12" class="' + (state.size === 12 ? 'is-active' : '') + '">每页 12 条</button>' +
        '<button type="button" data-size="20" class="' + (state.size === 20 ? 'is-active' : '') + '">每页 20 条</button>' +
        '<button type="button" data-compact>紧凑模式：' + (compact ? '已开启' : '已关闭') + '</button>';
      bindItems();
    }

    function bindItems() {
      qsa('[data-size]', menu).forEach(function (item) {
        item.addEventListener('click', function () {
          state.size = parseInt(item.getAttribute('data-size'), 10);
          state.page = 1;
          savePrefs();
          render();
          menu.classList.remove('is-open');
          load(true);
        });
      });
      var compactBtn = qs('[data-compact]', menu);
      compactBtn.addEventListener('click', function () {
        qs('#zhangMailList').classList.toggle('is-compact');
        savePrefs();
        render();
      });
    }

    render();
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      menu.classList.toggle('is-open');
      qs('#zhangMoreMenu').classList.remove('is-open');
      qs('#zhangMonthMenu').classList.remove('is-open');
    });
    document.addEventListener('click', function () {
      menu.classList.remove('is-open');
    });
  }

  /* ---------- 搜索 ---------- */
  function renderHistory() {
    var box = qs('#zhangSearchHistory');
    var list = ui.history.get();
    if (!list.length) {
      box.innerHTML = '<div class="zhang-search__history-head">暂无搜索历史</div>';
      return;
    }
    box.innerHTML = '<div class="zhang-search__history-head"><span>搜索历史</span><button type="button" class="zhang-link" id="zhangClearHistory">清空</button></div>' +
      list.map(function (kw) {
        return '<button type="button" class="zhang-history-item" data-history="' + ui.escape(kw) + '">' +
          ui.icon('search') + ui.escape(kw) + '</button>';
      }).join('');

    qsa('[data-history]', box).forEach(function (item) {
      item.addEventListener('mousedown', function (e) {
        e.preventDefault();
        var kw = item.getAttribute('data-history');
        qs('#zhangSearchInput').value = kw;
        state.kw = kw;
        state.page = 1;
        box.classList.remove('is-open');
        load(true);
      });
    });
    var clear = qs('#zhangClearHistory');
    clear.addEventListener('mousedown', function (e) {
      e.preventDefault();
      ui.history.clear();
      renderHistory();
    });
  }

  function bindSearch() {
    var input = qs('#zhangSearchInput');
    var box = qs('#zhangSearchHistory');

    var doSearch = ui.debounce(function () {
      var kw = input.value.trim();
      state.kw = kw;
      state.page = 1;
      load(true);
      if (kw.length >= 2) {
        ui.history.add(kw);
      }
    }, 340);

    input.addEventListener('input', doSearch);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        state.kw = input.value.trim();
        state.page = 1;
        if (state.kw.length >= 2) ui.history.add(state.kw);
        box.classList.remove('is-open');
        load(true);
      }
    });
    input.addEventListener('focus', function () {
      renderHistory();
      box.classList.add('is-open');
    });
    input.addEventListener('blur', function () {
      setTimeout(function () {
        box.classList.remove('is-open');
      }, 140);
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === '/' && document.activeElement !== input) {
        e.preventDefault();
        input.focus();
      }
    });
  }

  /* ---------- 密度切换 ---------- */
  function bindDensity() {
    qs('#zhangDensityBtn').addEventListener('click', function () {
      var list = qs('#zhangMailList');
      list.classList.toggle('is-compact');
      savePrefs();
      ui.toast(list.classList.contains('is-compact') ? '已切换为紧凑模式' : '已切换为舒适模式');
    });
  }

  /* ---------- 初始化 ---------- */
  function init() {
    var params = new URLSearchParams(location.search);
    var folder = params.get('folder') || 'inbox';
    state.folder = FOLDER_TITLE[folder] ? folder : 'inbox';
    state.kw = params.get('kw') || '';
    state.month = params.get('month') || '';
    if (state.month === '2026-03') state.monthLabel = '2026年3月';
    if (state.month === '2026-02') state.monthLabel = '2026年2月';
    qs('#zhangMonthLabel').textContent = state.monthLabel;
    if (state.kw) qs('#zhangSearchInput').value = state.kw;

    loadPrefs();
    updateTitle();
    bindSearch();
    bindToolbar();
    bindMoreMenu();
    bindMonth();
    bindListSetting();
    bindDensity();
    bindListEvents();
    load(true);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
