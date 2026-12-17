/**
 * 文件：js/zhang_common.js
 * 功能：公共工具、登录鉴权、侧边栏渲染、弹窗与轻提示
 * 作者：张景皓
 * 学号：24001010227
 * 时间：2026-03-12
 */
(function (global) {
  'use strict';

  var zhang_HISTORY_KEY = 'zhang_search_history';

  /* ---------------- 选择器与基础工具 ---------------- */
  function zhang_qs(sel, root) {
    return (root || document).querySelector(sel);
  }

  function zhang_qsa(sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  }

  function zhang_escape(str) {
    return String(str === undefined || str === null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function zhang_query(name) {
    return new URLSearchParams(location.search).get(name) || '';
  }

  function zhang_debounce(fn, wait) {
    var timer = null;
    return function () {
      var args = arguments;
      var self = this;
      clearTimeout(timer);
      timer = setTimeout(function () {
        fn.apply(self, args);
      }, wait || 260);
    };
  }

  function zhang_pad(n) {
    return n < 10 ? '0' + n : '' + n;
  }

  /** 列表中的时间显示：今天显示时:分，今年显示月日，否则显示完整日期 */
  function zhang_formatDate(str) {
    if (!str) return '';
    var parts = str.split(' ');
    var d = parts[0].split('-');
    var now = new Date();
    if (d[0] == now.getFullYear() && d[1] == zhang_pad(now.getMonth() + 1) && d[2] == zhang_pad(now.getDate())) {
      return parts[1] || '';
    }
    if (d[0] == now.getFullYear()) {
      return parseInt(d[1], 10) + '月' + parseInt(d[2], 10) + '日';
    }
    return d[0] + '年' + parseInt(d[1], 10) + '月' + parseInt(d[2], 10) + '日';
  }

  function zhang_formatFullDate(str) {
    if (!str) return '';
    var p = str.split(' ');
    var d = p[0].split('-');
    return d[0] + '年' + parseInt(d[1], 10) + '月' + parseInt(d[2], 10) + '日 ' + (p[1] || '');
  }

  function zhang_initial(name) {
    var n = (name || '?').trim();
    if (!n) return '?';
    return n.slice(0, 1).toUpperCase();
  }

  function zhang_avatar(name, avatar, cls) {
    var klass = 'zhang-avatar ' + (cls || '');
    if (avatar) {
      return '<span class="' + klass + '"><img src="' + zhang_escape(avatar) + '" alt="头像"></span>';
    }
    return '<span class="' + klass + '">' + zhang_escape(zhang_initial(name)) + '</span>';
  }

  function zhang_icon(name, cls) {
    return '<svg class="zhang-icon ' + (cls || '') + '" aria-hidden="true"><use href="images/zhang_icons.svg#i-' + name + '"></use></svg>';
  }

  /* ---------------- 登录鉴权 ---------------- */
  function zhang_guard() {
    if (!global.ZHANG_API) return;
    if (!ZHANG_API.checkAuth()) {
      var file = location.pathname.split('/').pop() || 'mail.html';
      var target = file + location.search;
      location.replace('index.html?redirect=' + encodeURIComponent(target));
    }
  }

  function zhang_getUserSafe() {
    return (global.ZHANG_API && ZHANG_API.getUser()) || { nickname: '子衿', account: '2157132028@qq.com', qq: '2157132028', signature: '' };
  }

  /* ---------------- 轻提示 ---------------- */
  function zhang_toast(message, type) {
    var wrap = zhang_qs('.zhang-toast-wrap');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.className = 'zhang-toast-wrap';
      document.body.appendChild(wrap);
    }
    var el = document.createElement('div');
    el.className = 'zhang-toast zhang-toast--' + (type || 'info');
    el.innerHTML = zhang_icon(type === 'error' ? 'info' : 'check-circle') + '<span>' + zhang_escape(message) + '</span>';
    wrap.appendChild(el);
    setTimeout(function () {
      el.classList.add('is-leaving');
      setTimeout(function () {
        el.remove();
      }, 260);
    }, 2400);
  }

  /* ---------------- 确认弹窗 ---------------- */
  function zhang_confirm(options) {
    var opts = Object.assign({ title: '提示', text: '', okText: '确定', cancelText: '取消', danger: false }, options || {});
    return new Promise(function (resolve) {
      var mask = document.createElement('div');
      mask.className = 'zhang-mask';
      mask.innerHTML =
        '<div class="zhang-dialog" role="dialog" aria-modal="true">' +
        '  <h3 class="zhang-dialog__title">' + zhang_escape(opts.title) + '</h3>' +
        '  <p class="zhang-dialog__text">' + zhang_escape(opts.text) + '</p>' +
        '  <div class="zhang-dialog__footer">' +
        '    <button type="button" class="zhang-btn" data-act="cancel">' + zhang_escape(opts.cancelText) + '</button>' +
        '    <button type="button" class="zhang-btn ' + (opts.danger ? 'zhang-btn--danger' : 'zhang-btn--primary') + '" data-act="ok">' + zhang_escape(opts.okText) + '</button>' +
        '  </div>' +
        '</div>';
      document.body.appendChild(mask);
      requestAnimationFrame(function () {
        mask.classList.add('is-show');
      });

      function close(result) {
        mask.classList.remove('is-show');
        setTimeout(function () {
          mask.remove();
        }, 200);
        document.removeEventListener('keydown', onKey);
        resolve(result);
      }

      function onKey(e) {
        if (e.key === 'Escape') close(false);
      }

      mask.addEventListener('click', function (e) {
        var act = e.target.getAttribute('data-act');
        if (act === 'ok') close(true);
        if (act === 'cancel' || e.target === mask) close(false);
      });
      document.addEventListener('keydown', onKey);
    });
  }

  /* ---------------- 图形验证码（Canvas） ---------------- */
  function zhang_createCaptcha(canvas) {
    if (!canvas) return null;
    var ctx = canvas.getContext('2d');
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXY3456789';
    var code = '';

    function random(min, max) {
      return Math.floor(Math.random() * (max - min) + min);
    }

    function draw() {
      code = '';
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      var grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
      grad.addColorStop(0, '#eef4ff');
      grad.addColorStop(1, '#f7fbff');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      for (var i = 0; i < 4; i++) {
        var ch = chars[random(0, chars.length)];
        code += ch;
        ctx.save();
        ctx.translate(16 + i * 25, 29);
        ctx.rotate((random(-18, 18) * Math.PI) / 180);
        ctx.font = 'bold ' + random(22, 27) + 'px "Segoe UI", Arial';
        ctx.fillStyle = ['#2a6fd6', '#1f8a70', '#c05621', '#6b46c1'][random(0, 4)];
        ctx.fillText(ch, 0, 0);
        ctx.restore();
      }

      for (var j = 0; j < 5; j++) {
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(120,150,200,' + (0.25 + Math.random() * 0.3) + ')';
        ctx.lineWidth = 1;
        ctx.moveTo(random(0, canvas.width), random(0, canvas.height));
        ctx.lineTo(random(0, canvas.width), random(0, canvas.height));
        ctx.stroke();
      }
    }

    draw();
    canvas.title = '点击刷新验证码';
    canvas.addEventListener('click', draw);

    return {
      refresh: draw,
      verify: function (input) {
        return String(input || '').trim().toUpperCase() === code;
      }
    };
  }

  /* ---------------- 侧边栏 ---------------- */
  function zhang_sidebarItem(opts) {
    var active = opts.active ? ' is-active' : '';
    var badge = opts.badge ? '<span class="zhang-nav__badge">' + opts.badge + '</span>' : '';
    return '<a class="zhang-nav__item' + active + '" href="' + opts.href + '"' + (opts.action ? ' data-action="' + opts.action + '"' : '') + '>' +
      zhang_icon(opts.icon) + '<span class="zhang-nav__text">' + opts.text + '</span>' + badge + '</a>';
  }

  function zhang_renderSidebar() {
    var host = zhang_qs('#zhangSidebar');
    if (!host) return;
    var folder = zhang_query('folder') || 'inbox';
    var page = document.body.getAttribute('data-page') || '';
    var activeContacts = page === 'contacts';

    host.innerHTML =
      '<div class="zhang-sidebar__top">' +
      '  <a class="zhang-logo zhang-logo--sm" href="mail.html">' +
      '    <span class="zhang-logo__mark">' + zhang_logoMark() + '</span>' +
      '    <span class="zhang-logo__text">QQ邮箱<em>mail.qq.com</em></span>' +
      '  </a>' +
      '  <a class="zhang-write" href="compose.html">' + zhang_icon('pen') + '写信<span class="zhang-write__spark">✦</span></a>' +
      '</div>' +
      '<nav class="zhang-nav" aria-label="邮箱导航">' +
      zhang_sidebarItem({ href: 'mail.html?folder=inbox', icon: 'inbox', text: '收件箱', active: folder === 'inbox' && page !== 'contacts', badge: '<span data-count="inbox">0</span>' }) +
      zhang_sidebarItem({ href: 'contacts.html', icon: 'book', text: '重要联系人', active: activeContacts }) +
      zhang_sidebarItem({ href: 'mail.html?folder=star', icon: 'star', text: '星标邮件', active: folder === 'star' && page !== 'contacts' }) +
      zhang_sidebarItem({ href: 'mail.html?folder=sent', icon: 'send', text: '已发送', active: folder === 'sent' && page !== 'contacts' }) +
      zhang_sidebarItem({ href: 'mail.html?folder=draft', icon: 'draft', text: '草稿箱', active: folder === 'draft' && page !== 'contacts' }) +
      zhang_sidebarItem({ href: 'mail.html?folder=deleted', icon: 'trash', text: '已删除', active: folder === 'deleted' && page !== 'contacts' }) +
      zhang_sidebarItem({ href: 'mail.html?folder=spam', icon: 'spam', text: '垃圾箱', active: folder === 'spam' && page !== 'contacts', badge: '<span data-count="spam">0</span>' }) +
      '</nav>' +
      '<div class="zhang-sidebar__section">' +
      '  <p class="zhang-sidebar__title">应用</p>' +
      '  <div class="zhang-apps">' +
      '    <button type="button" class="zhang-apps__head" aria-expanded="true">' + zhang_icon('cloud') + '文件云盘' + zhang_icon('chevron-down', 'zhang-apps__arrow') + '</button>' +
      '    <div class="zhang-apps__body">' +
      '      <button type="button" class="zhang-apps__item" data-demo="文件云盘">' + zhang_icon('file') + '文件<span class="zhang-dot"></span></button>' +
      '      <button type="button" class="zhang-apps__item" data-demo="中转站">' + zhang_icon('transfer') + '中转站</button>' +
      '      <button type="button" class="zhang-apps__item" data-demo="发票助手">' + zhang_icon('invoice') + '发票<span class="zhang-apps__tag">发票助手已升级</span><span class="zhang-dot"></span></button>' +
      '      <button type="button" class="zhang-apps__item" data-demo="附件管理">' + zhang_icon('paperclip') + '附件管理</button>' +
      '      <button type="button" class="zhang-apps__item" data-demo="团队协作">' + zhang_icon('team', 'zhang-icon--fill') + '团队协作</button>' +
      '      <button type="button" class="zhang-apps__item" data-demo="邮件标签">' + zhang_icon('tag', 'zhang-icon--fill') + '邮件标签</button>' +
      '    </div>' +
      '    <a class="zhang-apps__link" href="contacts.html">' + zhang_icon('contacts') + '通讯录</a>' +
      '    <button type="button" class="zhang-apps__link" data-demo="日历">' + zhang_icon('calendar') + '日历</button>' +
      '    <button type="button" class="zhang-apps__link" data-demo="记事本">' + zhang_icon('note') + '记事本</button>' +
      '    <button type="button" class="zhang-apps__link" data-demo="每日悦读">' + zhang_icon('mail-open') + '每日悦读<span class="zhang-dot"></span></button>' +
      '    <button type="button" class="zhang-apps__link" data-demo="翻译">' + zhang_icon('translate', 'zhang-icon--fill') + '翻译</button>' +
      '    <button type="button" class="zhang-apps__link" data-demo="帮助中心">' + zhang_icon('support', 'zhang-icon--fill') + '帮助中心</button>' +
      '    <a class="zhang-apps__link' + (page === 'admin' ? ' is-active' : '') + '" href="admin.html">' + zhang_icon('settings') + '后台管理</a>' +
      '  </div>' +
      '</div>';

    var head = zhang_qs('.zhang-apps__head', host);
    if (head) {
      head.addEventListener('click', function () {
        var body = zhang_qs('.zhang-apps__body', host);
        var open = body.classList.toggle('is-collapsed');
        head.setAttribute('aria-expanded', String(!open));
        head.classList.toggle('is-collapsed', open);
      });
    }

    zhang_qsa('[data-demo]', host).forEach(function (btn) {
      btn.addEventListener('click', function () {
        zhang_toast('「' + btn.getAttribute('data-demo') + '」为演示入口，邮箱核心功能已完整实现');
      });
    });

    ZHANG_API.listMails({ folder: folder, size: 1 }).then(function (res) {
      if (res.code !== 0) return;
      var counts = res.data.counts;
      zhang_qsa('[data-count]', host).forEach(function (el) {
        var key = el.getAttribute('data-count');
        var val = counts[key] || 0;
        el.textContent = val > 99 ? '99+' : val;
        if (!val) el.classList.add('is-empty');
      });
    });
  }

  function zhang_logoMark() {
    return '<svg viewBox="0 0 40 40" width="40" height="40" aria-hidden="true">' +
      '<defs><linearGradient id="zhangLogoGrad" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="#59a4ff"/><stop offset="1" stop-color="#1c62e8"/></linearGradient></defs>' +
      '<rect x="1" y="1" width="38" height="38" rx="11" fill="url(#zhangLogoGrad)"/>' +
      '<path d="M10 27V15.5l10 7.6 10-7.6V27" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<circle cx="30.5" cy="11" r="3.4" fill="#ffb02e"/>' +
      '</svg>';
  }

  /* ---------------- 顶部用户区 ---------------- */
  function zhang_renderTopUser() {
    var user = zhang_getUserSafe();
    zhang_qsa('[data-user-name]').forEach(function (el) {
      el.textContent = user.nickname + ' · ' + user.account;
    });
    zhang_qsa('[data-user-avatar]').forEach(function (el) {
      if (user.avatar) {
        el.innerHTML = '<img src="' + zhang_escape(user.avatar) + '" alt="头像">';
      } else {
        el.textContent = zhang_initial(user.nickname);
      }
    });
  }

  function zhang_bindUserMenu() {
    var chip = zhang_qs('.zhang-user');
    if (!chip) return;
    var menu = document.createElement('div');
    menu.className = 'zhang-dropdown zhang-dropdown--user';
    menu.innerHTML =
      '<a href="profile.html">' + zhang_icon('user') + '个人中心</a>' +
      '<a href="contacts.html">' + zhang_icon('contacts') + '通讯录</a>' +
      '<a href="profile.html?tab=security">' + zhang_icon('lock') + '账号安全</a>' +
      '<button type="button" data-logout>' + zhang_icon('close') + '退出登录</button>';
    chip.appendChild(menu);

    chip.addEventListener('click', function (e) {
      if (e.target.closest('[data-logout]')) return;
      if (e.target.closest('.zhang-dropdown')) return;
      menu.classList.toggle('is-open');
      e.stopPropagation();
    });
    document.addEventListener('click', function () {
      menu.classList.remove('is-open');
    });
    var logoutBtn = zhang_qs('[data-logout]', menu);
    logoutBtn.addEventListener('click', function () {
      ZHANG_API.clearSession();
      location.replace('index.html');
    });
  }

  function zhang_bindBackTop() {
    var btn = zhang_qs('#zhangBackTop');
    if (!btn) return;
    var scroller = zhang_qs('[data-scroll-root]') || global;
    scroller.addEventListener('scroll', function () {
      var top = scroller === global ? global.scrollY : scroller.scrollTop;
      btn.classList.toggle('is-show', top > 240);
    });
    btn.addEventListener('click', function () {
      if (scroller === global) {
        global.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        scroller.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  }

  /* ---------------- 搜索历史（localStorage） ---------------- */
  function zhang_getHistory() {
    try {
      return JSON.parse(localStorage.getItem(zhang_HISTORY_KEY) || '[]');
    } catch (e) {
      return [];
    }
  }

  function zhang_addHistory(kw) {
    kw = (kw || '').trim();
    if (!kw) return;
    var list = zhang_getHistory().filter(function (item) {
      return item !== kw;
    });
    list.unshift(kw);
    localStorage.setItem(zhang_HISTORY_KEY, JSON.stringify(list.slice(0, 8)));
  }

  function zhang_clearHistory() {
    localStorage.removeItem(zhang_HISTORY_KEY);
  }

  function zhang_escKeyClose(fn) {
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') fn();
    });
  }

  /* ---------------- 初始化 ---------------- */
  document.addEventListener('DOMContentLoaded', function () {
    if (zhang_qs('#zhangSidebar')) {
      zhang_renderSidebar();
      zhang_renderTopUser();
    }
    zhang_bindUserMenu();
    zhang_bindBackTop();
  });

  global.ZHANG_UI = {
    qs: zhang_qs,
    qsa: zhang_qsa,
    escape: zhang_escape,
    query: zhang_query,
    debounce: zhang_debounce,
    formatDate: zhang_formatDate,
    formatFullDate: zhang_formatFullDate,
    initial: zhang_initial,
    avatar: zhang_avatar,
    icon: zhang_icon,
    toast: zhang_toast,
    confirm: zhang_confirm,
    captcha: zhang_createCaptcha,
    guard: zhang_guard,
    logoMark: zhang_logoMark,
    history: { get: zhang_getHistory, add: zhang_addHistory, clear: zhang_clearHistory },
    scrollTop: function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };
  global.zhang_guard = zhang_guard;
})(window);
