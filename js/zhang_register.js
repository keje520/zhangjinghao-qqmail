/**
 * 文件：js/zhang_register.js
 * 功能：注册页交互（自动生成邮箱、密码强度、表单校验、注册接口调用）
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

  function setFieldError(key, msg) {
    var el = qs('[data-error="' + key + '"]');
    if (el) el.textContent = msg || '';
  }

  function clearErrors() {
    qsa('.zhang-field__error').forEach(function (el) {
      el.textContent = '';
    });
    qsa('#zhangRegisterForm .zhang-input').forEach(function (input) {
      input.classList.remove('is-error');
    });
  }

  /* 密码强度：长度 + 字符种类 */
  function scorePassword(pwd) {
    var score = 0;
    if (pwd.length >= 6) score++;
    if (pwd.length >= 10) score++;
    if (/[a-zA-Z]/.test(pwd) && /\d/.test(pwd)) score++;
    if (/[^a-zA-Z0-9]/.test(pwd)) score++;
    return Math.min(score, 4);
  }

  function initStrength() {
    var pwd = qs('#zhangRegPwd');
    var box = qs('#zhangStrength');
    var bar = qs('.zhang-strength__bar span', box);
    var text = qs('.zhang-strength__text', box);
    var map = [
      { w: '0%', c: '#ff6b6b', t: '' },
      { w: '28%', c: '#ff6b6b', t: '弱' },
      { w: '55%', c: '#ffa726', t: '中' },
      { w: '78%', c: '#4caf82', t: '良' },
      { w: '100%', c: '#1a73ff', t: '强' }
    ];

    pwd.addEventListener('input', function () {
      var val = pwd.value;
      box.hidden = !val;
      var score = scorePassword(val);
      var item = map[score];
      bar.style.width = item.w;
      bar.style.background = item.c;
      text.textContent = item.t;
    });
  }

  function initAutoMail() {
    var qq = qs('#zhangRegQq');
    var mail = qs('#zhangRegMail');
    qq.addEventListener('input', function () {
      qq.value = qq.value.replace(/\D/g, '');
      mail.value = qq.value ? qq.value + '@qq.com' : '';
      setFieldError('qq', '');
      qq.classList.remove('is-error');
    });
  }

  function initCaptcha() {
    captcha = ui.captcha(qs('#zhangRegCaptcha'));
  }

  function initDemoLinks() {
    qsa('[data-demo-link]').forEach(function (link) {
      link.addEventListener('click', function (e) {
        e.preventDefault();
        ui.toast('「' + link.getAttribute('data-demo-link') + '」为演示入口');
      });
    });
  }

  function initSubmit() {
    var form = qs('#zhangRegisterForm');
    var button = qs('#zhangRegBtn');

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      clearErrors();

      var qq = qs('#zhangRegQq').value.trim();
      var nick = qs('#zhangRegNick').value.trim();
      var pwd = qs('#zhangRegPwd').value;
      var pwd2 = qs('#zhangRegPwd2').value;
      var captchaInput = qs('#zhangRegCaptchaInput');
      var agree = qs('#zhangRegAgree').checked;
      var ok = true;

      if (!/^\d{5,12}$/.test(qq)) {
        setFieldError('qq', 'QQ 号须为 5-12 位数字');
        qs('#zhangRegQq').classList.add('is-error');
        ok = false;
      }
      if (nick.length < 2 || nick.length > 12) {
        setFieldError('nick', '昵称长度需为 2-12 个字符');
        qs('#zhangRegNick').classList.add('is-error');
        ok = false;
      }
      if (!/^(?=.*[A-Za-z])(?=.*\d)[\S]{6,20}$/.test(pwd)) {
        setFieldError('pwd', '密码需为 6-20 位，且同时包含字母和数字');
        qs('#zhangRegPwd').classList.add('is-error');
        ok = false;
      }
      if (pwd2 !== pwd) {
        setFieldError('pwd2', '两次输入的密码不一致');
        qs('#zhangRegPwd2').classList.add('is-error');
        ok = false;
      }
      if (!captcha || !captcha.verify(captchaInput.value)) {
        setFieldError('captcha', '图形验证码不正确');
        captchaInput.classList.add('is-error');
        if (captcha) captcha.refresh();
        ok = false;
      }
      if (!agree) {
        setFieldError('agree', '请先阅读并同意服务协议');
        ok = false;
      }
      if (!ok) return;

      button.disabled = true;
      button.textContent = '注册中…';

      api.register({
        account: qq + '@qq.com',
        qq: qq,
        nickname: nick,
        password: pwd
      }).then(function (res) {
        if (res.code !== 0) {
          setFieldError('qq', res.message);
          qs('#zhangRegQq').classList.add('is-error');
          button.disabled = false;
          button.textContent = '立即注册';
          if (captcha) captcha.refresh();
          return;
        }
        return api.login(qq + '@qq.com', pwd).then(function (loginRes) {
          api.saveSession(loginRes.data.token, loginRes.data.user, true);
          ui.toast('注册成功，正在进入邮箱');
          setTimeout(function () {
            location.replace('mail.html');
          }, 700);
        });
      });
    });

    qsa('#zhangRegisterForm .zhang-input').forEach(function (input) {
      input.addEventListener('input', function () {
        input.classList.remove('is-error');
      });
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    initAutoMail();
    initStrength();
    initCaptcha();
    initDemoLinks();
    initSubmit();
  });
})();
