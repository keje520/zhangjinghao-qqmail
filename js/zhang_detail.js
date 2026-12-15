/**
 * 文件：js/zhang_detail.js
 * 功能：邮件详情页（URL 传参取 id、详情渲染、星标、删除、附件预览、快捷回复、AI 摘要演示）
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

  var params = new URLSearchParams(location.search);
  var mailId = params.get('id');
  var folder = params.get('folder') || 'inbox';
  var current = null;
  var summaryTimer = null;

  function stripTags(html) {
    var div = document.createElement('div');
    div.innerHTML = html || '';
    return (div.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function goBack() {
    if (document.referrer && document.referrer.indexOf(location.origin) === 0 && history.length > 1) {
      history.back();
    } else {
      location.href = 'mail.html?folder=' + encodeURIComponent(folder);
    }
  }

  function refreshCounts() {
    api.listMails({ folder: folder, size: 1 }).then(function (res) {
      if (res.code !== 0) return;
      qsa('[data-count]').forEach(function (el) {
        var val = res.data.counts[el.getAttribute('data-count')] || 0;
        el.textContent = val > 99 ? '99+' : val;
      });
    });
  }

  /* ---------- 附件预览 ---------- */
  function openAttachment(att) {
    var mask = document.createElement('div');
    mask.className = 'zhang-mask';
    mask.innerHTML =
      '<div class="zhang-dialog">' +
      '  <h3 class="zhang-dialog__title">附件预览</h3>' +
      '  <p class="zhang-dialog__text">' + ui.escape(att.name) + '<br>大小：' + ui.escape(att.size) + '<br><span style="color:#9aa5b4;font-size:12.5px">演示环境：下载内容为示例文本文件</span></p>' +
      '  <div class="zhang-dialog__footer">' +
      '    <button type="button" class="zhang-btn" data-close>取消</button>' +
      '    <button type="button" class="zhang-btn zhang-btn--primary" data-download>下载附件</button>' +
      '  </div>' +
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

    qs('[data-close]', mask).addEventListener('click', close);
    mask.addEventListener('click', function (e) {
      if (e.target === mask) close();
    });
    qs('[data-download]', mask).addEventListener('click', function () {
      var content = 'QQ邮箱演示附件\n\n文件名：' + att.name + '\n大小：' + att.size +
        '\n所属邮件：' + (current ? current.subject : '') + '\n\n本文件由三级项目演示页面生成，仅用于展示附件下载交互。';
      var blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = att.name.replace(/\.[^.]+$/, '') + '-演示附件.txt';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () {
        URL.revokeObjectURL(a.href);
      }, 2000);
      ui.toast('附件已开始下载');
      close();
    });
  }

  /* ---------- AI 摘要（前端演示，不暴露任何密钥） ---------- */
  function buildSummary(mail) {
    var text = stripTags(mail.body);
    var first = text.slice(0, 88);
    var tail = text.length > 88 ? '…' : '';
    var extra = '';
    if (mail.attachments && mail.attachments.length) {
      extra = ' 邮件包含 ' + mail.attachments.length + ' 个附件（' + mail.attachments.map(function (a) {
        return a.name;
      }).join('、') + '），请注意查收。';
    }
    if (mail.important) {
      extra += ' 该邮件被标记为重要邮件，建议优先处理。';
    }
    return '这是一封来自「' + mail.fromName + '」的邮件，主题为“' + mail.subject + '”。要点：' + first + tail + extra + ' 发送时间：' + ui.formatFullDate(mail.date) + '。';
  }

  function typeSummary(text) {
    var el = qs('#zhangAiText');
    var btn = qs('#zhangAiBtn');
    if (!el) return;
    clearInterval(summaryTimer);
    el.innerHTML = '<span class="zhang-ai-box__cursor"></span>';
    btn.disabled = true;
    btn.textContent = '生成中…';
    var i = 0;
    summaryTimer = setInterval(function () {
      i += 1;
      el.innerHTML = ui.escape(text.slice(0, i)) + (i < text.length ? '<span class="zhang-ai-box__cursor"></span>' : '');
      if (i >= text.length) {
        clearInterval(summaryTimer);
        btn.disabled = false;
        btn.textContent = '重新生成';
      }
    }, 18);
  }

  /* ---------- 详情渲染 ---------- */
  function render(mail) {
    current = mail;
    var host = qs('#zhangDetail');
    var user = api.getUser() || {};
    var bodyId = 'zhangMailBody';

    host.innerHTML =
      '<div class="zhang-detail__toolbar">' +
      '  <button type="button" class="zhang-back" id="zhangBackBtn">' +
      ui.icon('arrow-left') + '返回' +
      '  </button>' +
      '  <div class="zhang-detail__actions">' +
      '    <button type="button" class="zhang-btn" id="zhangReplyBtn">' + ui.icon('reply') + '回复</button>' +
      '    <button type="button" class="zhang-btn" id="zhangForwardBtn">' + ui.icon('forward') + '转发</button>' +
      '    <button type="button" class="zhang-btn" id="zhangStarBtn">' + ui.icon('star') + (mail.starred ? '取消星标' : '星标') + '</button>' +
      '    <button type="button" class="zhang-btn" id="zhangDeleteBtn">' + ui.icon('trash') + '删除</button>' +
      '  </div>' +
      '</div>' +
      '<h1 class="zhang-detail__subject">' + ui.escape(mail.subject) + '</h1>' +
      '<div class="zhang-detail__meta">' +
      '  ' + ui.avatar(mail.fromName, '', '') +
      '  <div class="zhang-detail__meta-main">' +
      '    <div class="zhang-detail__from">' + ui.escape(mail.fromName) + '<span>&lt;' + ui.escape(mail.fromEmail) + '&gt;</span></div>' +
      '    <div class="zhang-detail__to">发送给：' + ui.escape(mail.toName || user.nickname || '我') + '　' + ui.escape(mail.toEmail || '') + '</div>' +
      '  </div>' +
      '  <div class="zhang-detail__time">' + ui.escape(ui.formatFullDate(mail.date)) + '</div>' +
      '</div>' +
      '<div class="zhang-ai-box">' +
      '  <div class="zhang-ai-box__head">' + ui.icon('ai') + 'AI 智能摘要<span class="zhang-ai-box__tag">演示功能</span>' +
      '    <button type="button" class="zhang-link" id="zhangAiBtn" style="margin-left:auto;border:0;background:none;font-size:13px">生成摘要</button>' +
      '  </div>' +
      '  <p class="zhang-ai-box__body" id="zhangAiText">点击「生成摘要」，AI 会自动概括这封邮件的要点。</p>' +
      '</div>' +
      '<div class="zhang-mail-body" id="' + bodyId + '">' + mail.body + '</div>' +
      (mail.attachments && mail.attachments.length ?
        '<div class="zhang-attachments">' +
        '<div class="zhang-attachments__title">附件（' + mail.attachments.length + '）</div>' +
        mail.attachments.map(function (att, index) {
          return '<button type="button" class="zhang-attachment" data-att="' + index + '" style="text-align:left;cursor:pointer">' +
            '<span class="zhang-attachment__icon">' + ui.icon('file') + '</span>' +
            '<span class="zhang-attachment__meta"><span class="zhang-attachment__name">' + ui.escape(att.name) + '</span>' +
            '<span class="zhang-attachment__size">' + ui.escape(att.size) + '</span></span>' +
            '<span class="zhang-attachment__dl">' + ui.icon('download') + '</span>' +
            '</button>';
        }).join('') + '</div>' : '') +
      '<div class="zhang-quick-reply">' +
      '  <div class="zhang-quick-reply__head">' +
      '    <span>快捷回复</span>' +
      '    <button type="button" class="zhang-link" id="zhangAiReply" style="border:0;background:none;font-size:13px">' + ui.icon('ai') + ' AI 帮我回复</button>' +
      '  </div>' +
      '  <textarea class="zhang-textarea" id="zhangReplyText" placeholder="输入回复内容，支持 Ctrl + Enter 快速发送"></textarea>' +
      '  <div class="zhang-quick-reply__foot">' +
      '    <span style="font-size:12.5px;color:#9aa5b4">回复给：' + ui.escape(mail.fromEmail) + '</span>' +
      '    <button type="button" class="zhang-btn zhang-btn--primary" id="zhangSendReply">发送回复</button>' +
      '  </div>' +
      '</div>' +
      '<div class="zhang-related" id="zhangRelated"></div>';

    bindActions(mail);
    loadRelated(mail);
    refreshCounts();
    document.title = mail.subject + ' - QQ邮箱';
  }

  function bindActions(mail) {
    qs('#zhangBackBtn').addEventListener('click', goBack);

    qs('#zhangReplyBtn').addEventListener('click', function () {
      qs('#zhangReplyText').focus();
      qs('.zhang-quick-reply').scrollIntoView({ behavior: 'smooth', block: 'center' });
    });

    qs('#zhangForwardBtn').addEventListener('click', function () {
      location.href = 'compose.html?forward=' + encodeURIComponent(mail.id);
    });

    qs('#zhangStarBtn').addEventListener('click', function () {
      api.toggleStar(mail.id).then(function (res) {
        if (res.code !== 0) return;
        mail.starred = res.data.starred;
        var btn = qs('#zhangStarBtn');
        btn.innerHTML = ui.icon('star') + (mail.starred ? '取消星标' : '星标');
        btn.style.color = mail.starred ? '#ffb400' : '';
        ui.toast(mail.starred ? '已添加星标' : '已取消星标');
        qsa('[data-count]').forEach(function (el) {
          var val = res.data.counts[el.getAttribute('data-count')] || 0;
          el.textContent = val > 99 ? '99+' : val;
        });
      });
    });

    qs('#zhangDeleteBtn').addEventListener('click', function () {
      ui.confirm({
        title: '删除邮件',
        text: '删除后可在「已删除」中找到这封邮件。',
        okText: '删除',
        danger: true
      }).then(function (ok) {
        if (!ok) return;
        api.deleteMails([mail.id]).then(function () {
          ui.toast('邮件已删除');
          setTimeout(function () {
            location.href = 'mail.html?folder=' + encodeURIComponent(folder);
          }, 400);
        });
      });
    });

    qsa('[data-att]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var att = mail.attachments[parseInt(btn.getAttribute('data-att'), 10)];
        if (att) openAttachment(att);
      });
    });

    qs('#zhangAiBtn').addEventListener('click', function () {
      typeSummary(buildSummary(mail));
    });

    qs('#zhangAiReply').addEventListener('click', function () {
      var textarea = qs('#zhangReplyText');
      var text = '您好，' + mail.fromName + '：\n\n邮件已收到。关于“' + mail.subject +
        '”，我这边会尽快核对并处理，稍后给您详细回复。如有紧急事项，也可以直接电话联系我。\n\n谢谢！\n' + (api.getUser() || {}).nickname;
      textarea.value = '';
      var i = 0;
      ui.toast('AI 正在生成回复内容…');
      var timer = setInterval(function () {
        i += 3;
        textarea.value = text.slice(0, i);
        if (i >= text.length) {
          clearInterval(timer);
          textarea.focus();
        }
      }, 16);
    });

    qs('#zhangSendReply').addEventListener('click', function () {
      var textarea = qs('#zhangReplyText');
      var text = textarea.value.trim();
      if (!text) {
        ui.toast('请先输入回复内容', 'error');
        textarea.focus();
        return;
      }
      var btn = qs('#zhangSendReply');
      btn.disabled = true;
      api.sendMail({
        to: mail.fromEmail,
        toName: mail.fromName,
        subject: 'Re: ' + mail.subject,
        body: '<p>' + ui.escape(text).replace(/\n/g, '</p><p>') + '</p>'
      }).then(function (res) {
        btn.disabled = false;
        if (res.code !== 0) {
          ui.toast(res.message, 'error');
          return;
        }
        textarea.value = '';
        ui.toast('回复已发送，可在「已发送」中查看');
      });
    });

    qs('#zhangReplyText').addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        qs('#zhangSendReply').click();
      }
    });
  }

  function loadRelated(mail) {
    var host = qs('#zhangRelated');
    if (!host) return;
    api.listMails({ folder: 'inbox', kw: mail.fromName, size: 5 }).then(function (res) {
      if (res.code !== 0) return;
      var list = res.data.list.filter(function (m) {
        return m.id !== mail.id;
      }).slice(0, 4);
      if (!list.length) return;
      host.innerHTML = '<div class="zhang-related__title">' + ui.icon('inbox') + '来自「' + ui.escape(mail.fromName) + '」的其他邮件</div>' +
        list.map(function (m) {
          return '<a class="zhang-related__item" href="detail.html?id=' + encodeURIComponent(m.id) + '&folder=inbox">' +
            '<span class="zhang-related__subject">' + ui.escape(m.subject) + '</span>' +
            '<span class="zhang-related__date">' + ui.escape(ui.formatDate(m.date)) + '</span>' +
            '</a>';
        }).join('');
    });
  }

  function showEmpty(message) {
    qs('#zhangDetail').innerHTML = '<div class="zhang-empty">' +
      ui.icon('mail-open') +
      '<span>' + ui.escape(message) + '</span>' +
      '<a class="zhang-btn zhang-btn--primary" href="mail.html?folder=inbox" style="margin-top:8px">返回收件箱</a>' +
      '</div>';
  }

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

  function init() {
    bindTopbar();
    if (!mailId) {
      showEmpty('缺少邮件 id 参数，请从列表页进入');
      return;
    }
    api.getMail(mailId).then(function (res) {
      if (res.code === 401) {
        location.replace('index.html?redirect=' + encodeURIComponent(location.pathname.split('/').pop() + location.search));
        return;
      }
      if (res.code !== 0) {
        showEmpty(res.message || '邮件不存在');
        return;
      }
      render(res.data);
      if (res.data.read === false) {
        api.markRead([res.data.id]).then(refreshCounts);
      }
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
