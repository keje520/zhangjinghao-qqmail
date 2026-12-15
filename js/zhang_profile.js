/**
 * 文件：js/zhang_profile.js
 * 功能：个人中心（资料编辑、头像上传、Tab 切换、修改密码、存储统计、退出登录）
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

  var currentUser = null;

  function fillUser(user) {
    currentUser = user;
    qs('#zhangProfileName').textContent = user.nickname;
    qs('#zhangProfileAccount').textContent = user.account;
    qs('#zhangProfileCreated').textContent = (user.createdAt || '').slice(0, 10);
    qs('#zhangInputNick').value = user.nickname;
    qs('#zhangInputSign').value = user.signature || '';
    qs('#zhangInputAccount').value = user.account;
    qs('#zhangInputQq').value = user.qq || '';

    var avatar = qs('#zhangProfileAvatar');
    if (user.avatar) {
      avatar.innerHTML = '<img src="' + ui.escape(user.avatar) + '" alt="头像">';
    } else {
      avatar.textContent = ui.initial(user.nickname);
    }

    qsa('[data-user-name]').forEach(function (el) {
      el.textContent = user.nickname + ' · ' + user.account;
    });
    qsa('[data-user-avatar]').forEach(function (el) {
      if (user.avatar) {
        el.innerHTML = '<img src="' + ui.escape(user.avatar) + '" alt="头像">';
      } else {
        el.textContent = ui.initial(user.nickname);
      }
    });
  }

  /* ---------- Tab ---------- */
  function initTabs() {
    function activate(tab) {
      qsa('.zhang-profile__tab').forEach(function (btn) {
        btn.classList.toggle('is-active', btn.getAttribute('data-tab') === tab);
      });
      qsa('[data-pane]').forEach(function (pane) {
        pane.classList.toggle('is-active', pane.getAttribute('data-pane') === tab);
      });
      if (tab === 'storage') loadStorage();
    }

    qsa('.zhang-profile__tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        activate(btn.getAttribute('data-tab'));
        history.replaceState(null, '', 'profile.html?tab=' + btn.getAttribute('data-tab'));
      });
    });

    var tab = new URLSearchParams(location.search).get('tab') || 'account';
    activate(['account', 'security', 'storage'].indexOf(tab) > -1 ? tab : 'account');
  }

  /* ---------- 资料保存 ---------- */
  function initProfileForm() {
    qs('#zhangProfileForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var nickname = qs('#zhangInputNick').value.trim();
      var signature = qs('#zhangInputSign').value.trim();
      if (nickname.length < 2 || nickname.length > 12) {
        ui.toast('昵称长度需为 2-12 个字符', 'error');
        qs('#zhangInputNick').focus();
        return;
      }
      api.updateProfile({ nickname: nickname, signature: signature }).then(function (res) {
        if (res.code !== 0) {
          ui.toast(res.message, 'error');
          return;
        }
        fillUser(res.data);
        ui.toast('资料已保存');
      });
    });

    qs('#zhangResetProfile').addEventListener('click', function () {
      var user = api.getUser();
      if (user) {
        fillUser(user);
        ui.toast('已还原为当前保存的资料');
      }
    });
  }

  /* ---------- 头像上传 ---------- */
  function initAvatar() {
    var input = qs('#zhangAvatarInput');
    qs('#zhangAvatarBtn').addEventListener('click', function () {
      input.click();
    });
    input.addEventListener('change', function () {
      var file = input.files && input.files[0];
      if (!file) return;
      if (!/^image\//.test(file.type)) {
        ui.toast('请选择图片文件', 'error');
        return;
      }
      if (file.size > 2 * 1024 * 1024) {
        ui.toast('图片大小不能超过 2MB', 'error');
        return;
      }
      var reader = new FileReader();
      reader.onload = function () {
        var dataUrl = reader.result;
        api.updateProfile({ avatar: dataUrl }).then(function (res) {
          if (res.code !== 0) {
            ui.toast(res.message, 'error');
            return;
          }
          fillUser(res.data);
          ui.toast('头像已更新');
        });
      };
      reader.readAsDataURL(file);
    });
  }

  /* ---------- 修改密码 ---------- */
  function initPwdForm() {
    function setError(key, msg) {
      var el = qs('[data-error="' + key + '"]');
      if (el) el.textContent = msg || '';
    }

    qs('#zhangPwdForm').addEventListener('submit', function (e) {
      e.preventDefault();
      setError('old', '');
      setError('new', '');
      setError('confirm', '');

      var oldPwd = qs('#zhangOldPwd').value;
      var newPwd = qs('#zhangNewPwd').value;
      var confirmPwd = qs('#zhangNewPwd2').value;
      var ok = true;

      if (!oldPwd) {
        setError('old', '请输入原密码');
        ok = false;
      }
      if (!/^(?=.*[A-Za-z])(?=.*\d)[\S]{6,20}$/.test(newPwd)) {
        setError('new', '新密码需为 6-20 位，且包含字母和数字');
        ok = false;
      }
      if (newPwd !== confirmPwd) {
        setError('confirm', '两次输入的新密码不一致');
        ok = false;
      }
      if (!ok) return;

      api.changePassword(oldPwd, newPwd).then(function (res) {
        if (res.code !== 0) {
          setError('old', res.message);
          return;
        }
        ui.toast('密码修改成功，请牢记新密码');
        qs('#zhangOldPwd').value = '';
        qs('#zhangNewPwd').value = '';
        qs('#zhangNewPwd2').value = '';
      });
    });
  }

  /* ---------- 存储空间 ---------- */
  function loadStorage() {
    api.statOverview().then(function (res) {
      if (res.code !== 0) return;
      var data = res.data;
      var percent = Math.min(100, (data.usedMB / data.totalMB) * 100);
      qs('#zhangUsedText').textContent = data.usedMB + ' MB';
      qs('#zhangStoragePercent').textContent = percent.toFixed(1) + '%';
      var bar = qs('#zhangStorageBar');
      bar.style.width = '0%';
      setTimeout(function () {
        bar.style.width = Math.max(1.5, percent) + '%';
      }, 60);

      qs('#zhangStorageList').innerHTML =
        '<div class="zhang-storage__item">' + ui.icon('inbox') + '收件箱<b>' + data.counts.inbox + ' 封未读 / 共 ' + (data.total - data.counts.sent - data.counts.draft - data.counts.deleted) + ' 封</b></div>' +
        '<div class="zhang-storage__item">' + ui.icon('send') + '已发送<b>' + data.counts.sent + ' 封</b></div>' +
        '<div class="zhang-storage__item">' + ui.icon('draft') + '草稿箱<b>' + data.counts.draft + ' 封</b></div>' +
        '<div class="zhang-storage__item">' + ui.icon('trash') + '已删除<b>' + data.counts.deleted + ' 封</b></div>' +
        '<div class="zhang-storage__item">' + ui.icon('contacts') + '通讯录<b>' + data.contacts + ' 位</b></div>';
    });
  }

  function initStorageActions() {
    qs('#zhangRefreshStorage').addEventListener('click', function () {
      loadStorage();
      ui.toast('统计已刷新');
    });

    qs('#zhangCleanDeleted').addEventListener('click', function () {
      api.listMails({ folder: 'deleted', size: 999 }).then(function (res) {
        if (res.code !== 0) return;
        var ids = res.data.list.map(function (m) {
          return m.id;
        });
        if (!ids.length) {
          ui.toast('已删除中没有邮件，无需清理');
          return;
        }
        ui.confirm({
          title: '清理已删除邮件',
          text: '「已删除」中的 ' + ids.length + ' 封邮件将被彻底删除，且无法恢复。',
          okText: '清理',
          danger: true
        }).then(function (ok) {
          if (!ok) return;
          api.deleteMails(ids).then(function () {
            ui.toast('已彻底清理 ' + ids.length + ' 封邮件');
            loadStorage();
          });
        });
      });
    });
  }

  /* ---------- 安全操作 ---------- */
  function initSecurity() {
    var saved = localStorage.getItem('zhang_login_protect');
    qs('#zhangLoginProtect').checked = saved !== 'false';
    qs('#zhangLoginProtect').addEventListener('change', function (e) {
      localStorage.setItem('zhang_login_protect', String(e.target.checked));
      ui.toast(e.target.checked ? '已开启登录保护' : '已关闭登录保护');
    });

    qs('#zhangLogoutBtn').addEventListener('click', function () {
      ui.confirm({
        title: '退出登录',
        text: '退出后需要重新输入账号密码登录，确定退出吗？',
        okText: '退出'
      }).then(function (ok) {
        if (!ok) return;
        api.clearSession();
        location.replace('index.html');
      });
    });

    qs('#zhangResetDemo').addEventListener('click', function () {
      ui.confirm({
        title: '恢复演示数据',
        text: '将清空本地修改（邮件、联系人、搜索历史），恢复到初始演示数据。',
        okText: '恢复',
        danger: true
      }).then(function (ok) {
        if (!ok) return;
        localStorage.removeItem('zhang_search_history');
        api.resetDemoData().then(function () {
          ui.toast('演示数据已恢复');
          setTimeout(function () {
            location.reload();
          }, 700);
        });
      });
    });
  }

  /* ---------- 顶栏 ---------- */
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

  document.addEventListener('DOMContentLoaded', function () {
    bindTopbar();
    var user = api.getUser();
    if (user) fillUser(user);
    initTabs();
    initProfileForm();
    initAvatar();
    initPwdForm();
    initStorageActions();
    initSecurity();
  });
})();
