/**
 * 文件：js/zhang_compose.js
 * 功能：写信页（收件人联想、格式工具栏、附件、存草稿、发送、AI 写信演示）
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

  var attachments = [];
  var draftId = '';
  var dirty = false;
  var aiTimer = null;

  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function markDirty() {
    dirty = true;
    qs('#zhangDraftState').textContent = '未保存的修改';
    qs('#zhangDraftState').style.color = '#d97706';
  }

  function markSaved(text) {
    dirty = false;
    qs('#zhangDraftState').textContent = text || '已保存';
    qs('#zhangDraftState').style.color = '#4caf82';
  }

  function updateWordCount() {
    var text = qs('#zhangEditor').innerText.replace(/\s/g, '');
    qs('#zhangWordCount').textContent = text.length + ' 字';
  }

  /* ---------- 收件人联想 ---------- */
  function loadContacts() {
    api.listContacts().then(function (res) {
      if (res.code !== 0) return;
      qs('#zhangContactList').innerHTML = res.data.map(function (c) {
        return '<option value="' + ui.escape(c.email) + '">' + ui.escape(c.name) + '（' + ui.escape(c.group) + '）</option>';
      }).join('');
    });
  }

  /* ---------- 预填（转发 / 草稿 / 指定收件人） ---------- */
  function initPrefill() {
    var params = new URLSearchParams(location.search);
    var to = params.get('to');
    if (to) qs('#zhangComposeTo').value = to;

    var forwardId = params.get('forward');
    var draftParam = params.get('draft');

    if (forwardId) {
      api.getMail(forwardId).then(function (res) {
        if (res.code !== 0) return;
        var mail = res.data;
        qs('#zhangComposeSubject').value = '转发：' + mail.subject;
        qs('#zhangEditor').innerHTML = '<p><br></p><p style="color:#8a95a6;font-size:13px">-------- 转发的邮件 --------<br>' +
          '发件人：' + ui.escape(mail.fromName) + ' &lt;' + ui.escape(mail.fromEmail) + '&gt;<br>' +
          '时间：' + ui.escape(ui.formatFullDate(mail.date)) + '<br>' +
          '主题：' + ui.escape(mail.subject) + '</p>' + (mail.body || '');
        markDirty();
        updateWordCount();
      });
    } else if (draftParam) {
      api.getMail(draftParam).then(function (res) {
        if (res.code !== 0) return;
        var draft = res.data;
        draftId = draft.id;
        qs('#zhangComposeTo').value = draft.toEmail || '';
        qs('#zhangComposeSubject').value = draft.subject || '';
        qs('#zhangEditor').innerHTML = draft.body || '';
        markSaved('草稿已载入');
        updateWordCount();
      });
    }
  }

  /* ---------- 编辑器 ---------- */
  function initEditor() {
    var editor = qs('#zhangEditor');

    qsa('[data-cmd]').forEach(function (btn) {
      btn.addEventListener('mousedown', function (e) {
        e.preventDefault();
      });
      btn.addEventListener('click', function () {
        var cmd = btn.getAttribute('data-cmd');
        var value = btn.getAttribute('data-value') || null;
        if (cmd === 'createLink') {
          var url = prompt('请输入链接地址（以 http:// 或 https:// 开头）', 'https://');
          if (!url || !/^https?:\/\/.+/.test(url)) return;
          document.execCommand(cmd, false, url);
        } else {
          document.execCommand(cmd, false, value);
        }
        editor.focus();
        markDirty();
      });
    });

    editor.addEventListener('input', function () {
      markDirty();
      updateWordCount();
    });

    editor.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        send();
      }
    });
  }

  /* ---------- 附件 ---------- */
  function formatSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + ' KB';
    return (bytes / 1024 / 1024).toFixed(1) + ' MB';
  }

  function renderAttachments() {
    qs('#zhangAttachList').innerHTML = attachments.map(function (att, i) {
      return '<span class="zhang-chip">' + ui.icon('file') + ui.escape(att.name) + ' · ' + att.size +
        '<button type="button" data-remove-att="' + i + '" title="移除附件">' + ui.icon('close') + '</button></span>';
    }).join('');

    qsa('[data-remove-att]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        attachments.splice(parseInt(btn.getAttribute('data-remove-att'), 10), 1);
        renderAttachments();
        markDirty();
      });
    });
  }

  function initAttachments() {
    var input = qs('#zhangAttachInput');
    qs('#zhangAttachBtn').addEventListener('click', function () {
      input.click();
    });
    input.addEventListener('change', function () {
      Array.prototype.forEach.call(input.files, function (file) {
        if (attachments.length >= 5) {
          ui.toast('最多添加 5 个附件', 'error');
          return;
        }
        if (file.size > 20 * 1024 * 1024) {
          ui.toast('附件「' + file.name + '」超过 20MB 限制', 'error');
          return;
        }
        attachments.push({ name: file.name, size: formatSize(file.size) });
      });
      input.value = '';
      renderAttachments();
      markDirty();
    });
  }

  /* ---------- AI 写信助手（前端演示） ---------- */
  function buildLetter(subject, toName) {
    var who = toName || '老师';
    if (/答辩|报告|项目/.test(subject)) {
      return '您好，' + who + '：\n\n我是 2 班的张景皓，关于“' + (subject || '三级项目') +
        '”，现将相关情况向您汇报。\n\n目前已完成页面结构搭建、接口封装与主要交互功能，正在进行测试与细节优化。附件中为最新版本的项目说明，请您查阅。\n\n如有需要修改的地方，我会尽快调整。感谢您的指导！\n\n此致\n敬礼\n\n张景皓\n2026 年 3 月';
    }
    if (/请假|旷课/.test(subject)) {
      return '您好，' + who + '：\n\n我是 2 班的张景皓，因身体不适需请假一天（3 月 15 日），期间课程会通过同学笔记和课程平台补上，作业也会按时提交。\n\n给您添麻烦了，谢谢您的理解。\n\n学生：张景皓\n学号：24001010227';
    }
    if (/感谢|谢谢/.test(subject)) {
      return '您好，' + who + '：\n\n非常感谢您这段时间的帮助。上次关于接口调试的建议让我少走了很多弯路，项目已经顺利跑通。\n\n以后如果有需要我帮忙的地方，随时联系我。\n\n祝好\n张景皓';
    }
    return '您好，' + who + '：\n\n邮件已收到，关于“' + (subject || '相关事项') +
      '”，我这边会尽快确认并处理，预计今天内给您回复。\n\n如果有更紧急的情况，也可以直接电话联系我。\n\n谢谢！\n张景皓';
  }

  function initAiWrite() {
    var btn = qs('#zhangAiWrite');
    var editor = qs('#zhangEditor');

    btn.addEventListener('click', function () {
      if (aiTimer) return;
      var subject = qs('#zhangComposeSubject').value.trim();
      var to = qs('#zhangComposeTo').value.trim();
      var text = buildLetter(subject, to ? '收件人' : '');
      ui.toast('AI 正在根据主题生成正文…');
      clearInterval(aiTimer);
      var i = 0;
      var plain = editor.innerText.trim();
      if (plain) {
        editor.innerText = '';
      }
      aiTimer = setInterval(function () {
        i += 3;
        editor.innerText = text.slice(0, i);
        updateWordCount();
        if (i >= text.length) {
          clearInterval(aiTimer);
          aiTimer = null;
          markDirty();
          editor.focus();
        }
      }, 14);
    });

    btn.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') btn.click();
    });
  }

  /* ---------- 发送 / 草稿 ---------- */
  function getRecipients(input) {
    return input.value.split(/[,;，；\s]+/).filter(Boolean);
  }

  function validate() {
    var list = getRecipients(qs('#zhangComposeTo'));
    if (!list.length) {
      ui.toast('请填写收件人', 'error');
      qs('#zhangComposeTo').focus();
      return false;
    }
    var bad = list.filter(function (mail) {
      return !EMAIL_RE.test(mail);
    });
    if (bad.length) {
      ui.toast('收件人邮箱格式不正确：' + bad[0], 'error');
      qs('#zhangComposeTo').focus();
      return false;
    }
    var ccList = getRecipients(qs('#zhangComposeCc')).concat(getRecipients(qs('#zhangComposeBcc')));
    var badCc = ccList.filter(function (mail) {
      return !EMAIL_RE.test(mail);
    });
    if (badCc.length) {
      ui.toast('抄送/密送邮箱格式不正确：' + badCc[0], 'error');
      return false;
    }
    if (!qs('#zhangComposeSubject').value.trim()) {
      ui.toast('请填写邮件主题', 'error');
      qs('#zhangComposeSubject').focus();
      return false;
    }
    if (!qs('#zhangEditor').innerText.trim()) {
      ui.toast('邮件正文不能为空', 'error');
      return false;
    }
    return true;
  }

  function send() {
    if (!validate()) return;
    var btn = qs('#zhangSendBtn');
    btn.disabled = true;
    btn.textContent = '发送中…';

    api.sendMail({
      to: getRecipients(qs('#zhangComposeTo')).join(','),
      toName: getRecipients(qs('#zhangComposeTo'))[0],
      cc: getRecipients(qs('#zhangComposeCc')).join(','),
      subject: qs('#zhangComposeSubject').value.trim(),
      body: qs('#zhangEditor').innerHTML,
      attachments: attachments
    }).then(function (res) {
      if (res.code !== 0) {
        btn.disabled = false;
        btn.textContent = '发送';
        ui.toast(res.message, 'error');
        return;
      }
      ui.toast('邮件发送成功');
      if (draftId) {
        api.deleteMails([draftId]);
      }
      setTimeout(function () {
        location.href = 'mail.html?folder=sent';
      }, 700);
    });
  }

  function saveDraft(showToast) {
    var to = getRecipients(qs('#zhangComposeTo')).join(',');
    var subject = qs('#zhangComposeSubject').value.trim();
    var body = qs('#zhangEditor').innerHTML;
    if (!to && !subject && !qs('#zhangEditor').innerText.trim()) {
      if (showToast) ui.toast('没有可保存的内容', 'error');
      return Promise.resolve(false);
    }
    return api.saveDraft({ id: draftId, to: to, subject: subject, body: body }).then(function (res) {
      if (res.code !== 0) {
        if (showToast) ui.toast(res.message, 'error');
        return false;
      }
      draftId = res.data.id;
      markSaved('已保存到草稿箱');
      if (showToast) ui.toast('已保存到草稿箱');
      return true;
    });
  }

  function initActions() {
    qs('#zhangSendBtn').addEventListener('click', send);
    qs('#zhangSaveDraftBtn').addEventListener('click', function () {
      saveDraft(true);
    });

    qs('#zhangDiscardBtn').addEventListener('click', function () {
      ui.confirm({
        title: '舍弃这封邮件',
        text: '未保存的内容将被清空，确定舍弃吗？',
        okText: '舍弃',
        danger: true
      }).then(function (ok) {
        if (!ok) return;
        if (draftId) api.deleteMails([draftId]);
        location.href = 'mail.html?folder=inbox';
      });
    });

    qs('#zhangCloseCompose').addEventListener('click', function () {
      if (!dirty) {
        location.href = 'mail.html?folder=inbox';
        return;
      }
      saveDraft(false).then(function () {
        location.href = 'mail.html?folder=draft';
      });
    });

    qs('#zhangToggleCc').addEventListener('click', function () {
      qs('#zhangCcRow').classList.toggle('is-open');
      qs('#zhangBccRow').classList.toggle('is-open');
    });

    ['#zhangComposeTo', '#zhangComposeSubject', '#zhangComposeCc', '#zhangComposeBcc'].forEach(function (sel) {
      qs(sel).addEventListener('input', markDirty);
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
    loadContacts();
    initPrefill();
    initEditor();
    initAttachments();
    initAiWrite();
    initActions();
    updateWordCount();
  });
})();
