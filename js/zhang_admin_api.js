/**
 * 文件：js/zhang_admin_api.js
 * 功能：后台管理真实接口适配层（对接 server.py 的 Python + SQLite 接口）
 * 作者：张景皓
 * 学号：24001010227
 * 时间：2026-12-15
 *
 * 说明：前台仍使用 zhang_api.js 的路径 C（localStorage），本文件只把后台管理用到的
 *       9 个接口替换成真实 HTTP 请求，token 存在 localStorage 的 zhang_admin_token。
 */
(function () {
  'use strict';

  var API_BASE = '/api/admin';
  var TOKEN_KEY = 'zhang_admin_token';
  var ADMIN_KEY = 'zhang_admin_profile';

  var mock = window.ZHANG_API || {};

  function zhang_token() {
    return localStorage.getItem(TOKEN_KEY) || '';
  }

  function zhang_admin() {
    try {
      return JSON.parse(localStorage.getItem(ADMIN_KEY) || 'null');
    } catch (e) {
      return null;
    }
  }

  async function zhang_request(path, options) {
    options = options || {};
    var headers = { 'Content-Type': 'application/json' };
    var token = zhang_token();
    if (token) headers['X-Admin-Token'] = token;

    var res;
    try {
      res = await fetch(API_BASE + path, {
        method: options.method || 'GET',
        headers: headers,
        body: options.body ? JSON.stringify(options.body) : undefined
      });
    } catch (err) {
      return { code: -1, message: '后端服务未启动，请先运行 start.bat', data: null };
    }

    var payload = null;
    try {
      payload = await res.json();
    } catch (err) {
      return { code: -1, message: '接口返回异常（HTTP ' + res.status + '）', data: null };
    }

    if (payload.code === 401) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(ADMIN_KEY);
      if (window.zhang_admin_show_login) window.zhang_admin_show_login(true);
    }
    return payload;
  }

  function zhang_qs(params) {
    var parts = [];
    Object.keys(params || {}).forEach(function (k) {
      if (params[k] !== undefined && params[k] !== null && params[k] !== '') {
        parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(params[k]));
      }
    });
    return parts.length ? '?' + parts.join('&') : '';
  }

  /* ---------------- 登录 / 退出 ---------------- */
  async function zhang_admin_login(account, password) {
    var res = await zhang_request('/login', { method: 'POST', body: { account: account, password: password } });
    if (res.code === 0) {
      localStorage.setItem(TOKEN_KEY, res.data.token);
      localStorage.setItem(ADMIN_KEY, JSON.stringify(res.data.admin));
    }
    return res;
  }

  async function zhang_admin_logout() {
    await zhang_request('/logout', { method: 'POST', body: {} });
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(ADMIN_KEY);
  }

  async function zhang_admin_me() {
    if (!zhang_token()) return { code: 401, message: '未登录', data: null };
    return zhang_request('/me');
  }

  /* ---------------- 登录遮罩 ---------------- */
  window.zhang_admin_show_login = function (withTip) {
    if (document.getElementById('zhangAdminLogin')) {
      if (withTip) document.getElementById('zhangAdminLoginTip').textContent = '登录已过期，请重新登录管理员账号';
      return;
    }
    var box = document.createElement('div');
    box.id = 'zhangAdminLogin';
    box.className = 'zhang-admin-login';
    box.innerHTML = '' +
      '<form class="zhang-admin-login__card" id="zhangAdminLoginForm">' +
      '  <div class="zhang-admin-login__logo">' +
      '    <svg class="zhang-icon"><use href="images/zhang_icons.svg#i-lock"></use></svg>' +
      '  </div>' +
      '  <h2>后台管理登录</h2>' +
      '  <p class="zhang-admin-login__sub">数据来自 Python + SQLite 真实后端，需管理员账号验证</p>' +
      '  <label class="zhang-admin-login__field"><span>管理员账号</span>' +
      '    <input name="account" value="admin" autocomplete="username" required></label>' +
      '  <label class="zhang-admin-login__field"><span>密码</span>' +
      '    <input name="password" type="password" placeholder="请输入管理员密码" autocomplete="current-password" required></label>' +
      '  <p class="zhang-admin-login__tip" id="zhangAdminLoginTip">演示账号 admin，密码 admin123</p>' +
      '  <button type="submit" class="zhang-btn">登 录</button>' +
      '  <a class="zhang-admin-login__back" href="mail.html">返回邮箱</a>' +
      '</form>';
    document.body.appendChild(box);
    document.body.classList.add('is-admin-locked');

    document.getElementById('zhangAdminLoginForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      var form = e.target;
      var account = form.account.value.trim();
      var password = form.password.value;
      var tip = document.getElementById('zhangAdminLoginTip');
      var btn = form.querySelector('button[type="submit"]');
      if (!account || !password) {
        tip.textContent = '请输入账号和密码';
        return;
      }
      btn.disabled = true;
      btn.textContent = '登录中…';
      var res = await zhang_admin_login(account, password);
      btn.disabled = false;
      btn.textContent = '登 录';
      if (res.code !== 0) {
        tip.textContent = res.message || '登录失败';
        return;
      }
      window.location.reload();
    });
    var first = document.getElementById('zhangAdminLoginForm').querySelector('input[name="password"]');
    if (first) first.focus();
  };

  window.zhang_admin_gate = async function () {
    if (!zhang_token()) {
      window.zhang_admin_show_login(false);
      return false;
    }
    var res = await zhang_admin_me();
    if (res.code !== 0) {
      window.zhang_admin_show_login(true);
      return false;
    }
    localStorage.setItem(ADMIN_KEY, JSON.stringify(res.data));
    return true;
  };

  /* ---------------- 覆盖后台用到的接口 ---------------- */
  window.ZHANG_API = Object.assign({}, mock, {
    adminLogin: zhang_admin_login,
    adminLogout: zhang_admin_logout,
    adminMe: zhang_admin_me,

    adminStats: function () {
      return zhang_request('/stats');
    },

    // 数据表浏览（只读）：表清单 + 单表分页数据，供 db.html 使用
    adminTables: function () {
      return zhang_request('/tables');
    },

    adminTable: function (options) {
      options = options || {};
      return zhang_request('/table' + zhang_qs({ name: options.name, kw: options.kw, page: options.page, size: options.size }));
    },

    adminListMails: function (options) {
      options = options || {};
      return zhang_request('/mails' + zhang_qs({ kw: options.kw, page: options.page, size: options.size, folder: options.folder }));
    },

    adminListUsers: function () {
      return zhang_request('/users');
    },

    adminSaveMail: function (data) {
      var id = data && data.id;
      if (id) return zhang_request('/mails/' + encodeURIComponent(id), { method: 'PUT', body: data });
      return zhang_request('/mails', { method: 'POST', body: data });
    },

    adminSaveContact: function (data) {
      var id = data && data.id;
      if (id) return zhang_request('/contacts/' + encodeURIComponent(id), { method: 'PUT', body: data });
      return zhang_request('/contacts', { method: 'POST', body: data });
    },

    adminUpdateUser: function (id, data) {
      return zhang_request('/users/' + encodeURIComponent(id), { method: 'PUT', body: data });
    },

    adminDeleteUser: function (id) {
      return zhang_request('/users/' + encodeURIComponent(id), { method: 'DELETE' });
    },

    listContacts: function (kw, group) {
      return zhang_request('/contacts' + zhang_qs({ kw: kw, group: group }));
    },

    deleteContact: function (id) {
      return zhang_request('/contacts/' + encodeURIComponent(id), { method: 'DELETE' });
    },

    deleteMails: function (ids) {
      var list = Array.isArray(ids) ? ids : [ids];
      var last = { code: 0, message: '已删除' };
      return list.reduce(function (chain, id) {
        return chain.then(function () {
          return zhang_request('/mails/' + encodeURIComponent(id), { method: 'DELETE' }).then(function (res) {
            last = res;
            return res;
          });
        });
      }, Promise.resolve()).then(function () {
        return last;
      });
    }
  });
})();
