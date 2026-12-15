/**
 * 文件：js/zhang_contacts.js
 * 功能：通讯录（分组筛选、关键词搜索、新增、删除、发邮件入口）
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

  var GROUPS = ['全部', '同学', '老师', '工作'];
  var state = { group: '全部', kw: '' };
  var allContacts = [];

  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function bindTopbar() {
    var input = qs('#zhangSearchInput');
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && input.value.trim()) {
        location.href = 'mail.html?folder=inbox&kw=' + encodeURIComponent(input.value.trim());
      }
    });
    qs('#zhangVipBtn').addEventListener('click', function () {
      ui.toast('演示站点：VIP 会员权益仅作界面展示');
    });
    qs('#zhangSettingsBtn').addEventListener('click', function () {
      location.href = 'profile.html?tab=security';
    });
  }

  function renderTabs() {
    qs('#zhangContactTabs').innerHTML = GROUPS.map(function (g) {
      var count = g === '全部' ? allContacts.length : allContacts.filter(function (c) {
        return c.group === g;
      }).length;
      return '<button type="button" class="' + (state.group === g ? 'is-active' : '') + '" data-group="' + g + '">' +
        g + ' <span style="opacity:.7">' + count + '</span></button>';
    }).join('');

    qsa('[data-group]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.group = btn.getAttribute('data-group');
        renderTabs();
        load();
      });
    });
  }

  function renderGrid(list) {
    var grid = qs('#zhangContactGrid');
    if (!list.length) {
      grid.innerHTML = '<div class="zhang-empty" style="grid-column:1/-1">' + ui.icon('contacts') +
        '<span>' + (state.kw ? '没有匹配的联系人' : '该分组下暂无联系人') + '</span></div>';
      return;
    }
    grid.innerHTML = list.map(function (c) {
      return '<div class="zhang-contact-card" data-contact="' + c.id + '" data-email="' + ui.escape(c.email) + '">' +
        ui.avatar(c.name, '', '') +
        '<div class="zhang-contact-card__meta">' +
        '  <div class="zhang-contact-card__name">' + ui.escape(c.name) + '<span class="zhang-contact-card__group">' + ui.escape(c.group) + '</span></div>' +
        '  <div class="zhang-contact-card__mail">' + ui.escape(c.email) + '</div>' +
        '  <div class="zhang-contact-card__note">' + ui.escape(c.note || c.phone || '') + '</div>' +
        '</div>' +
        '<div class="zhang-contact-card__ops">' +
        '  <button type="button" class="zhang-icon-btn" data-mail="' + c.id + '" title="发邮件">' + ui.icon('send') + '</button>' +
        '  <button type="button" class="zhang-icon-btn" data-del="' + c.id + '" title="删除联系人">' + ui.icon('trash') + '</button>' +
        '</div>' +
        '</div>';
    }).join('');

    qsa('[data-mail]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        var card = btn.closest('[data-contact]');
        var name = qs('.zhang-contact-card__name', card).textContent.trim();
        location.href = 'compose.html?to=' + encodeURIComponent(card.getAttribute('data-email')) + '&name=' + encodeURIComponent(name);
      });
    });

    qsa('[data-del]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        var id = btn.getAttribute('data-del');
        var card = btn.closest('[data-contact]');
        var name = qs('.zhang-contact-card__name', card).textContent.trim();
        ui.confirm({
          title: '删除联系人',
          text: '确定从通讯录中删除「' + name + '」吗？',
          okText: '删除',
          danger: true
        }).then(function (ok) {
          if (!ok) return;
          api.deleteContact(id).then(function () {
            ui.toast('已删除联系人');
            loadAll();
          });
        });
      });
    });

    qsa('[data-contact]').forEach(function (card) {
      card.addEventListener('click', function () {
        location.href = 'compose.html?to=' + encodeURIComponent(card.getAttribute('data-email'));
      });
    });
  }

  function load() {
    api.listContacts(state.kw, state.group).then(function (res) {
      if (res.code === 401) {
        location.replace('index.html?redirect=' + encodeURIComponent('contacts.html'));
        return;
      }
      if (res.code !== 0) {
        ui.toast(res.message, 'error');
        return;
      }
      renderGrid(res.data);
    });
  }

  function loadAll() {
    api.listContacts('', '全部').then(function (res) {
      if (res.code !== 0) return;
      allContacts = res.data;
      qs('#zhangContactCount').textContent = allContacts.length + ' 位联系人';
      renderTabs();
      load();
    });
  }

  /* ---------- 新增联系人弹窗 ---------- */
  function openAddDialog() {
    var mask = document.createElement('div');
    mask.className = 'zhang-mask';
    mask.innerHTML =
      '<div class="zhang-dialog zhang-form-dialog">' +
      '  <h3 class="zhang-dialog__title">添加联系人</h3>' +
      '  <form id="zhangContactForm" novalidate>' +
      '    <div class="zhang-field">' +
      '      <input class="zhang-input" id="zhangNewName" placeholder="姓名" maxlength="12">' +
      '      <span class="zhang-field__error" data-error="name"></span>' +
      '    </div>' +
      '    <div class="zhang-field">' +
      '      <input class="zhang-input" id="zhangNewEmail" placeholder="邮箱地址" maxlength="60">' +
      '      <span class="zhang-field__error" data-error="email"></span>' +
      '    </div>' +
      '    <div class="zhang-field">' +
      '      <select class="zhang-select" id="zhangNewGroup">' +
      '        <option value="同学">同学</option><option value="老师">老师</option><option value="工作">工作</option>' +
      '      </select>' +
      '    </div>' +
      '    <div class="zhang-field">' +
      '      <input class="zhang-input" id="zhangNewPhone" placeholder="手机号（选填）" maxlength="20">' +
      '    </div>' +
      '    <div class="zhang-field">' +
      '      <input class="zhang-input" id="zhangNewNote" placeholder="备注（选填）" maxlength="30">' +
      '    </div>' +
      '    <div class="zhang-dialog__footer" style="margin-top:18px">' +
      '      <button type="button" class="zhang-btn" data-close>取消</button>' +
      '      <button type="submit" class="zhang-btn zhang-btn--primary">保存</button>' +
      '    </div>' +
      '  </form>' +
      '</div>';
    document.body.appendChild(mask);
    requestAnimationFrame(function () {
      mask.classList.add('is-show');
    });

    function close() {
      mask.classList.remove('is-show');
      setTimeout(function () {
        mask.remove();
      }, 200);
    }

    function setError(key, msg) {
      qs('[data-error="' + key + '"]', mask).textContent = msg || '';
    }

    qs('[data-close]', mask).addEventListener('click', close);
    mask.addEventListener('click', function (e) {
      if (e.target === mask) close();
    });

    qs('#zhangContactForm', mask).addEventListener('submit', function (e) {
      e.preventDefault();
      setError('name', '');
      setError('email', '');
      var name = qs('#zhangNewName', mask).value.trim();
      var email = qs('#zhangNewEmail', mask).value.trim();
      if (!name) {
        setError('name', '请输入联系人姓名');
        return;
      }
      if (!EMAIL_RE.test(email)) {
        setError('email', '请输入正确的邮箱地址');
        return;
      }
      api.addContact({
        name: name,
        email: email,
        group: qs('#zhangNewGroup', mask).value,
        phone: qs('#zhangNewPhone', mask).value.trim(),
        note: qs('#zhangNewNote', mask).value.trim()
      }).then(function (res) {
        if (res.code !== 0) {
          setError('email', res.message);
          return;
        }
        close();
        ui.toast('已添加到通讯录');
        loadAll();
      });
    });
  }

  function init() {
    bindTopbar();
    qs('#zhangAddContactBtn').addEventListener('click', openAddDialog);
    var search = qs('#zhangContactSearch');
    search.addEventListener('input', ui.debounce(function () {
      state.kw = search.value.trim();
      load();
    }, 240));
    loadAll();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
