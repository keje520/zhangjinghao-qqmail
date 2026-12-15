/**
 * 文件：js/zhang_login.js
 * 功能：登录页交互（选项卡、表单校验、图形验证码、登录态保持、Canvas 背景动画）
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

  var captcha = null;

  /* ---------- 选项卡 ---------- */
  function initTabs() {
    qsa('.zhang-login__tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        qsa('.zhang-login__tab').forEach(function (t) {
          t.classList.remove('is-active');
          t.setAttribute('aria-selected', 'false');
        });
        tab.classList.add('is-active');
        tab.setAttribute('aria-selected', 'true');
        qsa('[data-panel]').forEach(function (panel) {
          panel.hidden = panel.getAttribute('data-panel') !== tab.getAttribute('data-tab');
        });
      });
    });
  }

  /* ---------- 图形验证码 ---------- */
  function initCaptcha() {
    captcha = ui.captcha(qs('#zhangCaptcha'));
  }

  /* ---------- 密码可见切换 ---------- */
  function initPasswordToggle() {
    var btn = qs('#zhangTogglePwd');
    var input = qs('#zhangPassword');
    btn.addEventListener('click', function () {
      var isPwd = input.type === 'password';
      input.type = isPwd ? 'text' : 'password';
      btn.style.color = isPwd ? '#1a73ff' : '';
    });
  }

  /* ---------- 权限全选 ---------- */
  function initPermissions() {
    var all = qs('#zhangPermAll');
    var items = [qs('#zhangPerm1'), qs('#zhangPerm2')];
    all.addEventListener('change', function () {
      items.forEach(function (item) {
        item.checked = all.checked;
      });
    });
    items.forEach(function (item) {
      item.addEventListener('change', function () {
        all.checked = items.every(function (i) {
          return i.checked;
        });
      });
    });
  }

  /* ---------- 演示入口 ---------- */
  function initDemoLinks() {
    qsa('[data-demo-link]').forEach(function (link) {
      link.addEventListener('click', function (e) {
        e.preventDefault();
        ui.toast('「' + link.getAttribute('data-demo-link') + '」为演示入口，登录与邮箱功能可正常使用');
      });
    });
  }

  /* ---------- 二维码（本地 Canvas 绘制，纯演示） ---------- */
  function drawFakeQr(canvas, seed) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var size = canvas.width;
    var cells = 25;
    var cell = size / cells;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#1b2430';

    function rnd() {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    }

    for (var y = 0; y < cells; y++) {
      for (var x = 0; x < cells; x++) {
        var inFinder = (x < 7 && y < 7) || (x > cells - 8 && y < 7) || (x < 7 && y > cells - 8);
        if (inFinder) continue;
        if (rnd() > 0.52) {
          ctx.fillRect(x * cell, y * cell, cell, cell);
        }
      }
    }

    [[0, 0], [cells - 7, 0], [0, cells - 7]].forEach(function (pos) {
      ctx.fillStyle = '#1b2430';
      ctx.fillRect(pos[0] * cell, pos[1] * cell, 7 * cell, 7 * cell);
      ctx.fillStyle = '#fff';
      ctx.fillRect((pos[0] + 1) * cell, (pos[1] + 1) * cell, 5 * cell, 5 * cell);
      ctx.fillStyle = '#1b2430';
      ctx.fillRect((pos[0] + 2) * cell, (pos[1] + 2) * cell, 3 * cell, 3 * cell);
    });

    ctx.fillStyle = '#fff';
    ctx.fillRect(size / 2 - 14, size / 2 - 14, 28, 28);
    ctx.fillStyle = '#1a73ff';
    ctx.font = 'bold 15px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('QQ', size / 2, size / 2 + 1);
  }

  /* ---------- 模拟扫码登录 ---------- */
  function initScanLogin() {
    drawFakeQr(qs('#zhangQrCanvas'), 20260312);
    drawFakeQr(qs('#zhangWxCanvas'), 998877);
    qsa('[data-scan-login]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        btn.disabled = true;
        btn.textContent = '正在确认…';
        api.login('2157132028@qq.com', '123456').then(function (res) {
          if (res.code === 0) {
            api.saveSession(res.data.token, res.data.user, false);
            ui.toast('扫码登录成功，正在进入邮箱');
            setTimeout(function () {
              location.replace(getRedirect());
            }, 500);
          }
        });
      });
    });
  }

  /* ---------- 背景粒子（Canvas + requestAnimationFrame） ---------- */
  function initParticles() {
    var canvas = qs('#zhangLoginCanvas');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var dots = [];
    var w = 0;
    var h = 0;
    var raf = null;

    function resize() {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
    }

    function build() {
      dots = [];
      var count = Math.min(46, Math.round(window.innerWidth / 34));
      for (var i = 0; i < count; i++) {
        dots.push({
          x: Math.random() * w,
          y: Math.random() * h,
          r: Math.random() * 2.6 + 1,
          vx: (Math.random() - 0.5) * 0.28,
          vy: (Math.random() - 0.5) * 0.28,
          a: Math.random() * 0.35 + 0.12
        });
      }
    }

    function frame() {
      ctx.clearRect(0, 0, w, h);
      dots.forEach(function (d) {
        d.x += d.vx;
        d.y += d.vy;
        if (d.x < -10) d.x = w + 10;
        if (d.x > w + 10) d.x = -10;
        if (d.y < -10) d.y = h + 10;
        if (d.y > h + 10) d.y = -10;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(110, 170, 245, ' + d.a + ')';
        ctx.fill();
      });
      raf = requestAnimationFrame(frame);
    }

    resize();
    build();
    frame();

    window.addEventListener('resize', function () {
      resize();
      build();
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        cancelAnimationFrame(raf);
      } else {
        frame();
      }
    });
  }

  /* ---------- 登录表单 ---------- */
  function getRedirect() {
    var target = new URLSearchParams(location.search).get('redirect') || '';
    if (/^[a-zA-Z0-9_-]+\.html(\?[^#]*)?$/.test(target)) return target;
    return 'mail.html';
  }

  function setError(msg, field) {
    qs('#zhangLoginError').textContent = msg || '';
    qsa('#zhangLoginForm .zhang-input').forEach(function (input) {
      input.classList.remove('is-error');
    });
    if (field) field.classList.add('is-error');
  }

  function initForm() {
    var form = qs('#zhangLoginForm');
    var account = qs('#zhangAccount');
    var password = qs('#zhangPassword');
    var captchaInput = qs('#zhangCaptchaInput');
    var button = qs('#zhangLoginBtn');

    var lastAccount = localStorage.getItem('zhang_last_account');
    if (lastAccount) account.value = lastAccount;

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      setError('');

      var acc = account.value.trim();
      var pwd = password.value;

      if (!acc) {
        setError('请输入QQ号、邮箱或手机号', account);
        account.focus();
        return;
      }
      if (!/^(\d{5,12}|[^\s@]+@[^\s@]+\.[^\s@]{2,}|1[3-9]\d{9})$/.test(acc)) {
        setError('账号格式不正确，请输入QQ号 / 邮箱 / 手机号', account);
        account.focus();
        return;
      }
      if (!pwd) {
        setError('请输入密码', password);
        password.focus();
        return;
      }
      if (pwd.length < 6 || pwd.length > 20) {
        setError('密码长度需为 6-20 位', password);
        password.focus();
        return;
      }
      if (!captcha || !captcha.verify(captchaInput.value)) {
        setError('图形验证码不正确，请重新输入', captchaInput);
        if (captcha) captcha.refresh();
        captchaInput.value = '';
        captchaInput.focus();
        return;
      }

      button.disabled = true;
      button.textContent = '登录中…';

      api.login(acc, pwd).then(function (res) {
        if (res.code !== 0) {
          setError(res.message || '登录失败', account);
          button.disabled = false;
          button.textContent = '登 录';
          if (captcha) captcha.refresh();
          captchaInput.value = '';
          return;
        }
        var remember = qs('#zhangRemember').checked;
        api.saveSession(res.data.token, res.data.user, remember);
        localStorage.setItem('zhang_last_account', acc);
        ui.toast('登录成功，正在进入邮箱');
        setTimeout(function () {
          location.replace(getRedirect());
        }, 600);
      });
    });

    // 输入时清除错误提示
    qsa('#zhangLoginForm .zhang-input').forEach(function (input) {
      input.addEventListener('input', function () {
        input.classList.remove('is-error');
        if (!qs('#zhangLoginError').textContent) return;
        setError('');
      });
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    initTabs();
    initCaptcha();
    initPasswordToggle();
    initPermissions();
    initDemoLinks();
    initScanLogin();
    initParticles();
    initForm();
    // 预初始化本地数据（首次访问时创建演示账号与邮件库）
    if (api && api.ready) {
      api.ready().catch(function (err) {
        console.warn('数据初始化失败', err);
      });
    }
  });
})();
