/**
 * 文件：js/zhang_api.js
 * 功能：模拟后端接口层（路径 C：本地 JSON + localStorage 持久化）
 * 说明：所有接口返回统一结构 { code, message, data }，模拟真实网络延迟，
 *      便于前端按前后端分离方式调用（fetch 风格）。
 * 作者：张景皓
 * 学号：24001010227
 * 时间：2026-03-12
 */
(function (global) {
  'use strict';

  var ZHANG_DB_KEY = 'zhang_mail_db_v1';
  var ZHANG_USERS_KEY = 'zhang_users_v1';
  var ZHANG_TOKEN_KEY = 'zhang_token';
  var ZHANG_USER_KEY = 'zhang_user';

  var zhang_db = null;
  var zhang_readyTask = null;

  /* ---------------- 基础工具 ---------------- */
  function zhang_ok(data, message) {
    return { code: 0, message: message || 'ok', data: data === undefined ? null : data };
  }

  function zhang_fail(code, message) {
    return { code: code, message: message, data: null };
  }

  function zhang_sleep(ms) {
    return new Promise(function (resolve) {
      setTimeout(resolve, ms);
    });
  }

  function zhang_pad(n) {
    return n < 10 ? '0' + n : '' + n;
  }

  function zhang_now() {
    var d = new Date();
    return d.getFullYear() + '-' + zhang_pad(d.getMonth() + 1) + '-' + zhang_pad(d.getDate()) +
      ' ' + zhang_pad(d.getHours()) + ':' + zhang_pad(d.getMinutes());
  }

  function zhang_uid(prefix) {
    return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  /** SHA-256 加密（密码不存明文） */
  async function zhang_hash(text) {
    if (global.crypto && global.crypto.subtle) {
      var buf = await global.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return Array.prototype.map.call(new Uint8Array(buf), function (b) {
        return ('0' + b.toString(16)).slice(-2);
      }).join('');
    }
    // 兜底：非安全上下文时的简易散列
    var hash = 0;
    for (var i = 0; i < text.length; i++) {
      hash = (hash << 5) - hash + text.charCodeAt(i);
      hash |= 0;
    }
    return 'fallback_' + Math.abs(hash);
  }

  /* ---------------- 数据初始化 ---------------- */
  function zhang_loadDB() {
    var raw = localStorage.getItem(ZHANG_DB_KEY);
    if (raw) {
      try {
        return JSON.parse(raw);
      } catch (e) {
        console.warn('本地数据损坏，重新初始化');
      }
    }
    return null;
  }

  function zhang_saveDB() {
    localStorage.setItem(ZHANG_DB_KEY, JSON.stringify(zhang_db));
  }

  async function zhang_seed() {
    var db = zhang_loadDB();
    if (!db) {
      var res = await fetch('data/zhang_mails.json');
      var mailData = await res.json();
      var res2 = await fetch('data/zhang_contacts.json');
      var contactData = await res2.json();
      db = {
        mails: mailData.mails,
        contacts: contactData.contacts,
        seededAt: zhang_now()
      };
      localStorage.setItem(ZHANG_DB_KEY, JSON.stringify(db));
    }
    zhang_db = db;

    // 演示账号（密码 123456，SHA-256 存储）；已存在其他账号时也补齐演示账号
    var users = [];
    try {
      users = JSON.parse(localStorage.getItem(ZHANG_USERS_KEY) || '[]');
      if (!Array.isArray(users)) users = [];
    } catch (e) {
      users = [];
    }
    if (!users.some(function (u) {
      return u && u.account === '2157132028@qq.com';
    })) {
      users.unshift({
        id: 'u1',
        account: '2157132028@qq.com',
        qq: '2157132028',
        nickname: '子衿',
        signature: '愿你我都能在生活里保持热爱。',
        avatar: '',
        password: await zhang_hash('123456'),
        createdAt: '2026-03-01 10:00'
      });
      localStorage.setItem(ZHANG_USERS_KEY, JSON.stringify(users));
    }
    return db;
  }

  function zhang_ready() {
    if (!zhang_readyTask) {
      zhang_readyTask = zhang_seed();
    }
    return zhang_readyTask;
  }

  /* ---------------- 会话 ---------------- */
  function zhang_getToken() {
    return localStorage.getItem(ZHANG_TOKEN_KEY) || sessionStorage.getItem(ZHANG_TOKEN_KEY) || '';
  }

  function zhang_getUser() {
    var raw = localStorage.getItem(ZHANG_USER_KEY) || sessionStorage.getItem(ZHANG_USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }

  function zhang_saveSession(token, user, remember) {
    var store = remember ? localStorage : sessionStorage;
    var other = remember ? sessionStorage : localStorage;
    other.removeItem(ZHANG_TOKEN_KEY);
    other.removeItem(ZHANG_USER_KEY);
    store.setItem(ZHANG_TOKEN_KEY, token);
    store.setItem(ZHANG_USER_KEY, JSON.stringify(user));
  }

  function zhang_clearSession() {
    [localStorage, sessionStorage].forEach(function (store) {
      store.removeItem(ZHANG_TOKEN_KEY);
      store.removeItem(ZHANG_USER_KEY);
    });
  }

  function zhang_checkAuth() {
    var token = zhang_getToken();
    var user = zhang_getUser();
    if (!token || !user) return false;
    return true;
  }

  /* ---------------- 用户接口 ---------------- */
  async function zhang_login(account, password) {
    await zhang_ready();
    await zhang_sleep(320);
    var users = JSON.parse(localStorage.getItem(ZHANG_USERS_KEY) || '[]');
    if (!Array.isArray(users)) users = [];
    var hash = await zhang_hash(password);
    var input = String(account || '').trim();
    var user = users.find(function (u) {
      return u && (u.account === input || u.qq === input) && u.password === hash;
    });
    if (!user) return zhang_fail(1001, '账号或密码不正确');
    var token = 'tk_' + btoa(unescape(encodeURIComponent(user.account + ':' + Date.now()))).replace(/=/g, '');
    var safeUser = Object.assign({}, user);
    delete safeUser.password;
    return zhang_ok({ token: token, user: safeUser }, '登录成功');
  }

  async function zhang_register(payload) {
    await zhang_ready();
    await zhang_sleep(360);
    var users = JSON.parse(localStorage.getItem(ZHANG_USERS_KEY) || '[]');
    if (!Array.isArray(users)) users = [];
    var exists = users.some(function (u) {
      return u.account === payload.account || u.qq === payload.qq;
    });
    if (exists) return zhang_fail(1002, '该账号已注册，请直接登录');
    var user = {
      id: zhang_uid('u'),
      account: payload.account,
      qq: payload.qq || '',
      nickname: payload.nickname,
      signature: '这个人很懒，什么都没留下。',
      avatar: '',
      password: await zhang_hash(payload.password),
      createdAt: zhang_now()
    };
    users.push(user);
    localStorage.setItem(ZHANG_USERS_KEY, JSON.stringify(users));
    var safeUser = Object.assign({}, user);
    delete safeUser.password;
    return zhang_ok({ user: safeUser }, '注册成功');
  }

  async function zhang_updateProfile(patch) {
    await zhang_sleep(200);
    if (!zhang_checkAuth()) return zhang_fail(401, '未登录');
    var users = JSON.parse(localStorage.getItem(ZHANG_USERS_KEY) || '[]');
    var current = zhang_getUser();
    var idx = users.findIndex(function (u) {
      return u.account === current.account;
    });
    if (idx === -1) return zhang_fail(404, '用户不存在');
    ['nickname', 'signature', 'avatar'].forEach(function (k) {
      if (patch[k] !== undefined) users[idx][k] = patch[k];
    });
    localStorage.setItem(ZHANG_USERS_KEY, JSON.stringify(users));
    var safeUser = Object.assign({}, users[idx]);
    delete safeUser.password;
    localStorage.setItem(ZHANG_USER_KEY, JSON.stringify(safeUser));
    return zhang_ok(safeUser, '资料已保存');
  }

  async function zhang_changePassword(oldPwd, newPwd) {
    await zhang_sleep(260);
    if (!zhang_checkAuth()) return zhang_fail(401, '未登录');
    var users = JSON.parse(localStorage.getItem(ZHANG_USERS_KEY) || '[]');
    var current = zhang_getUser();
    var idx = users.findIndex(function (u) {
      return u.account === current.account;
    });
    if (idx === -1) return zhang_fail(404, '用户不存在');
    if (users[idx].password !== await zhang_hash(oldPwd)) return zhang_fail(1003, '原密码不正确');
    users[idx].password = await zhang_hash(newPwd);
    localStorage.setItem(ZHANG_USERS_KEY, JSON.stringify(users));
    return zhang_ok(null, '密码修改成功');
  }

  /* ---------------- 邮件接口 ---------------- */
  function zhang_matchFolder(mail, folder) {
    if (folder === 'star') return mail.starred && mail.folder !== 'deleted' && mail.folder !== 'spam';
    if (folder === 'all') return true;
    return mail.folder === folder;
  }

  function zhang_filterMails(options) {
    var opts = options || {};
    var folder = opts.folder || 'inbox';
    var kw = (opts.kw || '').trim().toLowerCase();
    var month = opts.month || '';
    var list = zhang_db.mails.filter(function (m) {
      if (!zhang_matchFolder(m, folder)) return false;
      if (month && (m.date || '').slice(0, 7) !== month) return false;
      if (kw) {
        var text = (m.subject + ' ' + m.fromName + ' ' + m.fromEmail + ' ' + m.toName + ' ' + m.preview).toLowerCase();
        if (text.indexOf(kw) === -1) return false;
      }
      return true;
    });
    list.sort(function (a, b) {
      return a.date < b.date ? 1 : a.date > b.date ? -1 : 0;
    });
    return list;
  }

  function zhang_counts() {
    var counts = { inbox: 0, spam: 0, draft: 0, deleted: 0, sent: 0, star: 0 };
    zhang_db.mails.forEach(function (m) {
      if (m.folder === 'inbox' && !m.read) counts.inbox++;
      if (m.folder === 'spam' && !m.read) counts.spam++;
      if (m.folder === 'draft') counts.draft++;
      if (m.folder === 'deleted') counts.deleted++;
      if (m.folder === 'sent') counts.sent++;
      if (m.starred && m.folder !== 'deleted' && m.folder !== 'spam') counts.star++;
    });
    return counts;
  }

  async function zhang_listMails(options) {
    await zhang_ready();
    await zhang_sleep(260);
    if (!zhang_checkAuth()) return zhang_fail(401, '未登录');
    if (!zhang_db) zhang_db = zhang_loadDB();
    var opts = Object.assign({ folder: 'inbox', kw: '', month: '', page: 1, size: 12 }, options || {});
    var all = zhang_filterMails(opts);
    var total = all.length;
    var pages = Math.max(1, Math.ceil(total / opts.size));
    var page = Math.min(Math.max(1, opts.page), pages);
    var start = (page - 1) * opts.size;
    return zhang_ok({
      list: all.slice(start, start + opts.size),
      total: total,
      page: page,
      size: opts.size,
      pages: pages,
      counts: zhang_counts()
    });
  }

  async function zhang_getMail(id) {
    await zhang_ready();
    await zhang_sleep(180);
    if (!zhang_checkAuth()) return zhang_fail(401, '未登录');
    var mail = zhang_db.mails.find(function (m) {
      return m.id === id;
    });
    if (!mail) return zhang_fail(404, '邮件不存在或已被删除');
    return zhang_ok(mail);
  }

  function zhang_patch(ids, patch) {
    zhang_db.mails.forEach(function (m) {
      if (ids.indexOf(m.id) > -1) Object.assign(m, patch);
    });
    zhang_saveDB();
  }

  async function zhang_markRead(ids) {
    await zhang_ready();
    if (!zhang_checkAuth()) return zhang_fail(401, '未登录');
    zhang_patch(ids, { read: true });
    return zhang_ok(zhang_counts());
  }

  async function zhang_markUnread(ids) {
    await zhang_ready();
    if (!zhang_checkAuth()) return zhang_fail(401, '未登录');
    zhang_patch(ids, { read: false });
    return zhang_ok(zhang_counts());
  }

  async function zhang_toggleStar(id) {
    await zhang_ready();
    if (!zhang_checkAuth()) return zhang_fail(401, '未登录');
    var mail = zhang_db.mails.find(function (m) {
      return m.id === id;
    });
    if (!mail) return zhang_fail(404, '邮件不存在');
    mail.starred = !mail.starred;
    zhang_saveDB();
    return zhang_ok({ starred: mail.starred, counts: zhang_counts() });
  }

  async function zhang_moveMails(ids, folder) {
    await zhang_ready();
    if (!zhang_checkAuth()) return zhang_fail(401, '未登录');
    zhang_patch(ids, { folder: folder });
    return zhang_ok(zhang_counts());
  }

  async function zhang_deleteMails(ids) {
    await zhang_ready();
    await zhang_sleep(200);
    if (!zhang_checkAuth()) return zhang_fail(401, '未登录');
    var remaining = [];
    zhang_db.mails.forEach(function (m) {
      if (ids.indexOf(m.id) === -1) {
        remaining.push(m);
      } else if (m.folder !== 'deleted') {
        m.folder = 'deleted';
        m.deletedAt = zhang_now();
        remaining.push(m);
      }
    });
    zhang_db.mails = remaining;
    zhang_saveDB();
    return zhang_ok(zhang_counts(), '已删除');
  }

  async function zhang_markAllRead(folder) {
    await zhang_ready();
    if (!zhang_checkAuth()) return zhang_fail(401, '未登录');
    zhang_db.mails.forEach(function (m) {
      if (zhang_matchFolder(m, folder)) m.read = true;
    });
    zhang_saveDB();
    return zhang_ok(zhang_counts());
  }

  async function zhang_sendMail(payload) {
    await zhang_ready();
    await zhang_sleep(420);
    if (!zhang_checkAuth()) return zhang_fail(401, '未登录');
    if (!payload.to) return zhang_fail(1004, '请填写收件人');
    if (!payload.subject) return zhang_fail(1005, '请填写主题');
    var user = zhang_getUser();
    var mail = {
      id: zhang_uid('m'),
      folder: 'sent',
      fromName: user.nickname,
      fromEmail: user.account,
      toName: payload.toName || payload.to,
      toEmail: payload.to,
      cc: payload.cc || '',
      subject: payload.subject,
      preview: String(payload.body || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60),
      body: payload.body || '<p></p>',
      date: zhang_now(),
      read: true,
      starred: false,
      important: false,
      attachments: payload.attachments || []
    };
    zhang_db.mails.unshift(mail);
    zhang_saveDB();
    return zhang_ok(mail, '发送成功');
  }

  async function zhang_saveDraft(payload) {
    await zhang_ready();
    await zhang_sleep(200);
    if (!zhang_checkAuth()) return zhang_fail(401, '未登录');
    var user = zhang_getUser();
    var draft = payload.id ? zhang_db.mails.find(function (m) {
      return m.id === payload.id;
    }) : null;
    if (draft) {
      draft.toEmail = payload.to || '';
      draft.toName = payload.to || '';
      draft.subject = payload.subject || '(无主题)';
      draft.body = payload.body || '';
      draft.preview = String(payload.body || '').replace(/<[^>]+>/g, ' ').trim().slice(0, 60);
      draft.date = zhang_now();
    } else {
      draft = {
        id: zhang_uid('d'),
        folder: 'draft',
        fromName: user.nickname,
        fromEmail: user.account,
        toName: payload.to || '',
        toEmail: payload.to || '',
        subject: payload.subject || '(无主题)',
        preview: String(payload.body || '').replace(/<[^>]+>/g, ' ').trim().slice(0, 60),
        body: payload.body || '',
        date: zhang_now(),
        read: true,
        starred: false,
        important: false,
        attachments: []
      };
      zhang_db.mails.unshift(draft);
    }
    zhang_saveDB();
    return zhang_ok(draft, '已保存到草稿箱');
  }

  /* ---------------- 通讯录接口 ---------------- */
  async function zhang_listContacts(kw, group) {
    await zhang_ready();
    await zhang_sleep(160);
    if (!zhang_checkAuth()) return zhang_fail(401, '未登录');
    var list = zhang_db.contacts.filter(function (c) {
      var matchGroup = !group || group === '全部' || c.group === group;
      var matchKw = !kw || (c.name + c.email + c.note).toLowerCase().indexOf(kw.toLowerCase()) > -1;
      return matchGroup && matchKw;
    });
    return zhang_ok(list);
  }

  async function zhang_addContact(payload) {
    await zhang_ready();
    await zhang_sleep(200);
    if (!zhang_checkAuth()) return zhang_fail(401, '未登录');
    var dup = zhang_db.contacts.some(function (c) {
      return c.email === payload.email;
    });
    if (dup) return zhang_fail(1006, '该邮箱已在通讯录中');
    var contact = {
      id: zhang_uid('c'),
      name: payload.name,
      email: payload.email,
      group: payload.group || '同学',
      phone: payload.phone || '',
      note: payload.note || ''
    };
    zhang_db.contacts.unshift(contact);
    zhang_saveDB();
    return zhang_ok(contact, '已添加到通讯录');
  }

  async function zhang_deleteContact(id) {
    await zhang_ready();
    if (!zhang_checkAuth()) return zhang_fail(401, '未登录');
    zhang_db.contacts = zhang_db.contacts.filter(function (c) {
      return c.id !== id;
    });
    zhang_saveDB();
    return zhang_ok(null, '已删除');
  }

  /* ---------------- 后台管理接口 ---------------- */
  async function zhang_adminStats() {
    await zhang_ready();
    if (!zhang_checkAuth()) return zhang_fail(401, '未登录');
    var counts = zhang_counts();
    var days = [];
    var latest = '';
    zhang_db.mails.forEach(function (m) {
      var d = String(m.date || '').slice(0, 10);
      if (d > latest) latest = d;
    });
    var anchor = latest ? new Date(latest.replace(/-/g, '/')) : new Date();
    if (isNaN(anchor.getTime())) anchor = new Date();
    for (var i = 13; i >= 0; i--) {
      var d = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - i);
      var key = d.getFullYear() + '-' + zhang_pad(d.getMonth() + 1) + '-' + zhang_pad(d.getDate());
      days.push({ date: key.slice(5), count: 0 });
    }
    var map = {};
    days.forEach(function (item, idx) {
      map[item.date] = idx;
    });
    zhang_db.mails.forEach(function (m) {
      var k = String(m.date || '').slice(5, 10);
      if (typeof map[k] === 'number') days[map[k]].count++;
    });
    var inbox = zhang_db.mails.filter(function (m) {
      return m.folder === 'inbox';
    });
    var unread = inbox.filter(function (m) {
      return !m.read;
    }).length;
    var users = [];
    try {
      users = JSON.parse(localStorage.getItem(ZHANG_USERS_KEY) || '[]');
    } catch (e) {
      users = [];
    }
    return zhang_ok({
      total: zhang_db.mails.length,
      contacts: zhang_db.contacts.length,
      users: users.length,
      unread: unread,
      read: inbox.length - unread,
      counts: counts,
      days: days
    });
  }

  async function zhang_adminListMails(options) {
    await zhang_ready();
    await zhang_sleep(180);
    if (!zhang_checkAuth()) return zhang_fail(401, '未登录');
    var opts = Object.assign({ kw: '', folder: 'all', page: 1, size: 8 }, options || {});
    var kw = String(opts.kw || '').trim().toLowerCase();
    var list = zhang_db.mails.filter(function (m) {
      var matchFolder = opts.folder === 'all' || m.folder === opts.folder;
      var matchKw = !kw || (m.subject + m.fromName + m.fromEmail + m.toEmail).toLowerCase().indexOf(kw) > -1;
      return matchFolder && matchKw;
    });
    var total = list.length;
    var size = Math.max(1, Number(opts.size) || 8);
    var pages = Math.max(1, Math.ceil(total / size));
    var page = Math.min(Math.max(1, Number(opts.page) || 1), pages);
    return zhang_ok({
      list: list.slice((page - 1) * size, page * size),
      total: total,
      page: page,
      pages: pages
    });
  }

  async function zhang_adminSaveMail(payload) {
    await zhang_ready();
    if (!zhang_checkAuth()) return zhang_fail(401, '未登录');
    if (!payload.subject) return zhang_fail(1005, '请填写邮件主题');
    var mail = payload.id ? zhang_db.mails.find(function (m) {
      return m.id === payload.id;
    }) : null;
    if (mail) {
      mail.subject = payload.subject;
      mail.fromName = payload.fromName || mail.fromName;
      mail.toEmail = payload.toEmail || mail.toEmail;
      mail.folder = payload.folder || mail.folder;
      mail.read = !!payload.read;
      mail.starred = !!payload.starred;
      mail.date = payload.date || mail.date;
      if (payload.body) {
        mail.body = payload.body;
        mail.preview = String(payload.body).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
      }
      zhang_saveDB();
      return zhang_ok(mail, '已保存修改');
    }
    var created = {
      id: zhang_uid('m'),
      folder: payload.folder || 'inbox',
      fromName: payload.fromName || '后台录入',
      fromEmail: 'admin@qq.com',
      toName: '子衿',
      toEmail: payload.toEmail || '2157132028@qq.com',
      subject: payload.subject,
      preview: String(payload.body || '').replace(/<[^>]+>/g, ' ').slice(0, 60),
      body: payload.body || '',
      date: payload.date || zhang_now(),
      read: !!payload.read,
      starred: !!payload.starred,
      important: false,
      attachments: []
    };
    zhang_db.mails.unshift(created);
    zhang_saveDB();
    return zhang_ok(created, '已新增邮件');
  }

  async function zhang_adminListUsers() {
    await zhang_ready();
    if (!zhang_checkAuth()) return zhang_fail(401, '未登录');
    var users = [];
    try {
      users = JSON.parse(localStorage.getItem(ZHANG_USERS_KEY) || '[]');
    } catch (e) {
      users = [];
    }
    return zhang_ok(users.map(function (u) {
      return {
        id: u.id,
        account: u.account,
        qq: u.qq,
        nickname: u.nickname,
        signature: u.signature,
        createdAt: u.createdAt
      };
    }));
  }

  async function zhang_adminUpdateUser(id, patch) {
    await zhang_ready();
    if (!zhang_checkAuth()) return zhang_fail(401, '未登录');
    var users = JSON.parse(localStorage.getItem(ZHANG_USERS_KEY) || '[]');
    var target = users.find(function (u) {
      return u.id === id;
    });
    if (!target) return zhang_fail(404, '用户不存在');
    if (patch.nickname !== undefined) target.nickname = patch.nickname;
    if (patch.signature !== undefined) target.signature = patch.signature;
    localStorage.setItem(ZHANG_USERS_KEY, JSON.stringify(users));
    var current = zhang_getUser();
    if (current && current.id === id) {
      current.nickname = target.nickname;
      current.signature = target.signature;
      localStorage.setItem(ZHANG_USER_KEY, JSON.stringify(current));
    }
    return zhang_ok(null, '用户资料已更新');
  }

  async function zhang_adminDeleteUser(id) {
    await zhang_ready();
    if (!zhang_checkAuth()) return zhang_fail(401, '未登录');
    var current = zhang_getUser();
    if (current && current.id === id) return zhang_fail(1007, '不能删除当前登录账号');
    var users = JSON.parse(localStorage.getItem(ZHANG_USERS_KEY) || '[]');
    var next = users.filter(function (u) {
      return u.id !== id;
    });
    if (next.length === users.length) return zhang_fail(404, '用户不存在');
    localStorage.setItem(ZHANG_USERS_KEY, JSON.stringify(next));
    return zhang_ok(null, '用户已删除');
  }

  async function zhang_adminSaveContact(payload) {
    await zhang_ready();
    if (!zhang_checkAuth()) return zhang_fail(401, '未登录');
    if (!payload.name) return zhang_fail(1008, '请填写联系人姓名');
    if (!payload.email) return zhang_fail(1009, '请填写邮箱');
    var contact = payload.id ? zhang_db.contacts.find(function (c) {
      return c.id === payload.id;
    }) : null;
    var dup = zhang_db.contacts.some(function (c) {
      return c.email === payload.email && (!contact || c.id !== contact.id);
    });
    if (dup) return zhang_fail(1006, '该邮箱已在通讯录中');
    if (contact) {
      contact.name = payload.name;
      contact.email = payload.email;
      contact.group = payload.group || contact.group;
      contact.phone = payload.phone || '';
      contact.note = payload.note || '';
      zhang_saveDB();
      return zhang_ok(contact, '联系人已更新');
    }
    var created = {
      id: zhang_uid('c'),
      name: payload.name,
      email: payload.email,
      group: payload.group || '同学',
      phone: payload.phone || '',
      note: payload.note || ''
    };
    zhang_db.contacts.unshift(created);
    zhang_saveDB();
    return zhang_ok(created, '联系人已新增');
  }

  /* ---------------- 统计接口 ---------------- */
  async function zhang_statOverview() {
    await zhang_ready();
    if (!zhang_checkAuth()) return zhang_fail(401, '未登录');
    var counts = zhang_counts();
    var total = zhang_db.mails.length;
    var senders = {};
    zhang_db.mails.forEach(function (m) {
      if (m.folder === 'inbox') senders[m.fromName] = (senders[m.fromName] || 0) + 1;
    });
    return zhang_ok({
      total: total,
      counts: counts,
      contacts: zhang_db.contacts.length,
      usedMB: Math.round(total * 0.86 * 10) / 10,
      totalMB: 1024,
      topSenders: Object.keys(senders).map(function (k) {
        return { name: k, count: senders[k] };
      }).sort(function (a, b) {
        return b.count - a.count;
      }).slice(0, 5)
    });
  }

  /* ---------------- 导出 ---------------- */
  global.ZHANG_API = {
    ready: zhang_ready,
    hash: zhang_hash,
    login: zhang_login,
    register: zhang_register,
    updateProfile: zhang_updateProfile,
    changePassword: zhang_changePassword,
    getToken: zhang_getToken,
    getUser: zhang_getUser,
    saveSession: zhang_saveSession,
    clearSession: zhang_clearSession,
    checkAuth: zhang_checkAuth,
    listMails: zhang_listMails,
    getMail: zhang_getMail,
    markRead: zhang_markRead,
    markUnread: zhang_markUnread,
    markAllRead: zhang_markAllRead,
    toggleStar: zhang_toggleStar,
    moveMails: zhang_moveMails,
    deleteMails: zhang_deleteMails,
    sendMail: zhang_sendMail,
    saveDraft: zhang_saveDraft,
    listContacts: zhang_listContacts,
    addContact: zhang_addContact,
    deleteContact: zhang_deleteContact,
    statOverview: zhang_statOverview,
    adminStats: zhang_adminStats,
    adminListMails: zhang_adminListMails,
    adminSaveMail: zhang_adminSaveMail,
    adminListUsers: zhang_adminListUsers,
    adminUpdateUser: zhang_adminUpdateUser,
    adminDeleteUser: zhang_adminDeleteUser,
    adminSaveContact: zhang_adminSaveContact,
    resetDemoData: function () {
      localStorage.removeItem(ZHANG_DB_KEY);
      return zhang_ready();
    }
  };
})(window);
