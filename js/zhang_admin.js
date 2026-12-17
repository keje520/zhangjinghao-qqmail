/**
 * 文件：js/zhang_admin.js
 * 功能：后台管理（三实体增删改查、搜索分页、Canvas 数据看板）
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

  var zhang_state = { tab: 'mail', page: 1, kw: '', editing: null };
  var zhang_cache = { mails: null, contacts: null, users: null, stats: null };
  var zhang_pageSize = 8;

  var zhang_folderMap = {
    inbox: '收件箱',
    sent: '已发送',
    draft: '草稿箱',
    deleted: '已删除',
    spam: '垃圾箱'
  };

  /* ---------------- 图表绘制 ---------------- */
  function zhang_prepareCanvas(canvas, height) {
    var dpr = window.devicePixelRatio || 1;
    var width = canvas.parentNode.clientWidth - 36;
    width = Math.max(200, width);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, w: width, h: height };
  }

  function zhang_drawBar(canvas, labels, values) {
    var p = zhang_prepareCanvas(canvas, 220);
    var ctx = p.ctx;
    var pad = { top: 16, right: 8, bottom: 26, left: 28 };
    var w = p.w - pad.left - pad.right;
    var h = p.h - pad.top - pad.bottom;
    var max = Math.max.apply(null, values.concat([4]));
    ctx.clearRect(0, 0, p.w, p.h);
    ctx.font = '11px "Microsoft YaHei", Arial';
    ctx.textAlign = 'right';

    for (var i = 0; i <= 4; i++) {
      var y = pad.top + (h / 4) * i;
      ctx.strokeStyle = '#eef3fb';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(pad.left + w, y);
      ctx.stroke();
      ctx.fillStyle = '#9aa6b6';
      ctx.fillText(String(Math.round(max - (max / 4) * i)), pad.left - 6, y + 4);
    }

    var step = w / labels.length;
    var barW = Math.min(28, step * 0.44);
    labels.forEach(function (label, idx) {
      var value = values[idx] || 0;
      var barH = (value / max) * h;
      var x = pad.left + step * idx + (step - barW) / 2;
      var y = pad.top + h - barH;
      var grad = ctx.createLinearGradient(0, y, 0, pad.top + h);
      grad.addColorStop(0, '#4a91ff');
      grad.addColorStop(1, '#1a73ff');
      ctx.fillStyle = grad;
      zhang_roundRect(ctx, x, y, barW, Math.max(2, barH), 5);
      ctx.fill();
      ctx.fillStyle = '#5c6b80';
      ctx.font = '11px "Microsoft YaHei", Arial';
      ctx.textAlign = 'center';
      ctx.fillText(String(value), x + barW / 2, y - 6);
      ctx.fillStyle = '#7b8798';
      ctx.fillText(label, x + barW / 2, pad.top + h + 16);
    });
  }

  function zhang_drawLine(canvas, days) {
    var p = zhang_prepareCanvas(canvas, 220);
    var ctx = p.ctx;
    var pad = { top: 18, right: 10, bottom: 26, left: 28 };
    var w = p.w - pad.left - pad.right;
    var h = p.h - pad.top - pad.bottom;
    var values = days.map(function (d) {
      return d.count;
    });
    var max = Math.max.apply(null, values.concat([3]));
    ctx.clearRect(0, 0, p.w, p.h);
    ctx.font = '11px "Microsoft YaHei", Arial';

    for (var i = 0; i <= 3; i++) {
      var y = pad.top + (h / 3) * i;
      ctx.strokeStyle = '#eef3fb';
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(pad.left + w, y);
      ctx.stroke();
      ctx.fillStyle = '#9aa6b6';
      ctx.textAlign = 'right';
      ctx.fillText(String(Math.round(max - (max / 3) * i)), pad.left - 6, y + 4);
    }

    var points = days.map(function (d, idx) {
      return {
        x: pad.left + (w / Math.max(1, days.length - 1)) * idx,
        y: pad.top + h - (d.count / max) * h,
        value: d.count
      };
    });

    var area = ctx.createLinearGradient(0, pad.top, 0, pad.top + h);
    area.addColorStop(0, 'rgba(26, 115, 255, 0.22)');
    area.addColorStop(1, 'rgba(26, 115, 255, 0)');
    ctx.beginPath();
    ctx.moveTo(points[0].x, pad.top + h);
    points.forEach(function (pt) {
      ctx.lineTo(pt.x, pt.y);
    });
    ctx.lineTo(points[points.length - 1].x, pad.top + h);
    ctx.closePath();
    ctx.fillStyle = area;
    ctx.fill();

    ctx.beginPath();
    points.forEach(function (pt, idx) {
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.strokeStyle = '#1a73ff';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.stroke();

    points.forEach(function (pt, idx) {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 3, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.strokeStyle = '#1a73ff';
      ctx.lineWidth = 2;
      ctx.stroke();
      if (idx % 2 === 0) {
        ctx.fillStyle = '#8b97a8';
        ctx.textAlign = 'center';
        ctx.font = '10.5px "Microsoft YaHei", Arial';
        ctx.fillText(days[idx].date.slice(5), pt.x, pad.top + h + 16);
      }
    });
  }

  function zhang_drawDonut(canvas, read, unread) {
    var p = zhang_prepareCanvas(canvas, 220);
    var ctx = p.ctx;
    var cx = p.w / 2;
    var cy = 104;
    var radius = 66;
    var total = read + unread;
    ctx.clearRect(0, 0, p.w, p.h);

    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = '#eef3fb';
    ctx.lineWidth = 18;
    ctx.stroke();

    if (total) {
      var start = -Math.PI / 2;
      [
        { value: read, color: '#1a73ff' },
        { value: unread, color: '#ffb02e' }
      ].forEach(function (seg) {
        if (!seg.value) return;
        var angle = (seg.value / total) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, start, start + angle);
        ctx.strokeStyle = seg.color;
        ctx.lineWidth = 18;
        ctx.lineCap = 'butt';
        ctx.stroke();
        start += angle;
      });
    }

    ctx.fillStyle = '#1b2430';
    ctx.font = '600 22px "Microsoft YaHei", Arial';
    ctx.textAlign = 'center';
    ctx.fillText(String(unread), cx, cy + 2);
    ctx.fillStyle = '#9aa6b6';
    ctx.font = '12px "Microsoft YaHei", Arial';
    ctx.fillText('未读', cx, cy + 22);

    var legendY = 198;
    ctx.fillStyle = '#1a73ff';
    ctx.beginPath();
    ctx.arc(cx - 58, legendY, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6b7686';
    ctx.font = '12px "Microsoft YaHei", Arial';
    ctx.textAlign = 'left';
    ctx.fillText('已读 ' + read, cx - 46, legendY + 4);

    ctx.fillStyle = '#ffb02e';
    ctx.beginPath();
    ctx.arc(cx + 18, legendY, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6b7686';
    ctx.fillText('未读 ' + unread, cx + 30, legendY + 4);
  }

  function zhang_roundRect(ctx, x, y, w, h, r) {
    var radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  /* ---------------- 看板 ---------------- */
  function zhang_loadStats() {
    return api.adminStats().then(function (res) {
      if (res.code !== 0) return;
      var data = res.data;
      zhang_cache.stats = data;
      qs('#zhangStatMails').textContent = data.total;
      qs('#zhangStatContacts').textContent = data.contacts;
      qs('#zhangStatUsers').textContent = data.users;
      qs('#zhangStatUnread').textContent = data.unread;
      zhang_drawBar(qs('#zhangChartFolder'), ['收件箱', '已发送', '草稿', '已删除', '垃圾箱'], [
        data.counts.inbox || 0,
        data.counts.sent || 0,
        data.counts.draft || 0,
        data.counts.deleted || 0,
        data.counts.spam || 0
      ]);
      zhang_drawLine(qs('#zhangChartTrend'), data.days);
      zhang_drawDonut(qs('#zhangChartRead'), data.read, data.unread);
    });
  }

  /* ---------------- 表格 ---------------- */
  function zhang_theads() {
    if (zhang_state.tab === 'mail') return ['主题', '发件人', '文件夹', '日期', '状态', '操作'];
    if (zhang_state.tab === 'contact') return ['姓名', '邮箱', '分组', '电话', '操作'];
    return ['昵称', '账号', 'QQ', '签名', '注册时间', '操作'];
  }

  function zhang_renderThead() {
    qs('#zhangAdminThead').innerHTML = '<tr>' + zhang_theads().map(function (t) {
      return '<th>' + t + '</th>';
    }).join('') + '</tr>';
  }

  function zhang_mailRow(m) {
    return '<tr>' +
      '<td><div class="is-strong">' + ui.escape(m.subject || '(无主题)') + '</div>' +
      '<div class="is-muted">' + ui.escape((m.preview || '').slice(0, 26)) + '</div></td>' +
      '<td>' + ui.escape(m.fromName || '-') + '<div class="is-muted">' + ui.escape(m.fromEmail || '') + '</div></td>' +
      '<td><span class="zhang-tag">' + (zhang_folderMap[m.folder] || m.folder) + '</span></td>' +
      '<td class="is-muted">' + ui.escape(m.date || '') + '</td>' +
      '<td>' + (m.read ? '<span class="zhang-tag zhang-tag--grey">已读</span>' : '<span class="zhang-tag zhang-tag--orange">未读</span>') +
      (m.starred ? ' <span class="zhang-tag">星标</span>' : '') + '</td>' +
      '<td><div class="zhang-row-actions">' +
      '<button type="button" data-edit="' + m.id + '">编辑</button>' +
      '<button type="button" data-del="' + m.id + '">删除</button>' +
      '</div></td></tr>';
  }

  function zhang_contactRow(c) {
    return '<tr>' +
      '<td class="is-strong">' + ui.escape(c.name) + '</td>' +
      '<td>' + ui.escape(c.email) + '</td>' +
      '<td><span class="zhang-tag zhang-tag--green">' + ui.escape(c.group || '其他') + '</span></td>' +
      '<td class="is-muted">' + ui.escape(c.phone || '-') + '</td>' +
      '<td><div class="zhang-row-actions">' +
      '<button type="button" data-edit="' + c.id + '">编辑</button>' +
      '<button type="button" data-del="' + c.id + '">删除</button>' +
      '</div></td></tr>';
  }

  function zhang_userRow(u) {
    var current = api.getUser() || {};
    return '<tr>' +
      '<td class="is-strong">' + ui.escape(u.nickname) + (u.id === current.id ? ' <span class="zhang-tag">当前</span>' : '') + '</td>' +
      '<td>' + ui.escape(u.account) + '</td>' +
      '<td class="is-muted">' + ui.escape(u.qq || '-') + '</td>' +
      '<td class="is-muted">' + ui.escape((u.signature || '').slice(0, 20)) + '</td>' +
      '<td class="is-muted">' + ui.escape(u.createdAt || '') + '</td>' +
      '<td><div class="zhang-row-actions">' +
      '<button type="button" data-edit="' + u.id + '">编辑</button>' +
      (u.id === current.id ? '' : '<button type="button" data-del="' + u.id + '">删除</button>') +
      '</div></td></tr>';
  }

  function zhang_renderRows(list, total, page, pages) {
    var tbody = qs('#zhangAdminTbody');
    if (!list.length) {
      tbody.innerHTML = '<tr><td colspan="' + zhang_theads().length + '"><div class="zhang-admin__empty">没有匹配的数据</div></td></tr>';
    } else {
      tbody.innerHTML = list.map(function (item) {
        if (zhang_state.tab === 'mail') return zhang_mailRow(item);
        if (zhang_state.tab === 'contact') return zhang_contactRow(item);
        return zhang_userRow(item);
      }).join('');
    }
    qs('#zhangAdminCount').textContent = '共 ' + total + ' 条';
    qs('#zhangAdminPage').textContent = '第 ' + page + ' / ' + pages + ' 页';
    qs('#zhangAdminPrev').disabled = page <= 1;
    qs('#zhangAdminNext').disabled = page >= pages;
  }

  function zhang_loadTable() {
    var kw = zhang_state.kw;
    var page = zhang_state.page;
    if (zhang_state.tab === 'mail') {
      return api.adminListMails({ kw: kw, page: page, size: zhang_pageSize }).then(function (res) {
        if (res.code !== 0) return;
        zhang_cache.mails = res.data.list;
        zhang_state.page = res.data.page;
        zhang_renderRows(res.data.list, res.data.total, res.data.page, res.data.pages);
      });
    }
    if (zhang_state.tab === 'contact') {
      return api.listContacts(kw, '全部').then(function (res) {
        if (res.code !== 0) return;
        var all = res.data || [];
        var pages = Math.max(1, Math.ceil(all.length / zhang_pageSize));
        var cur = Math.min(page, pages);
        zhang_state.page = cur;
        var list = all.slice((cur - 1) * zhang_pageSize, cur * zhang_pageSize);
        zhang_cache.contacts = list;
        zhang_renderRows(list, all.length, cur, pages);
      });
    }
    return api.adminListUsers().then(function (res) {
      if (res.code !== 0) return;
      var all = (res.data || []).filter(function (u) {
        return !kw || (u.nickname + u.account + u.qq).toLowerCase().indexOf(kw.toLowerCase()) > -1;
      });
      var pages = Math.max(1, Math.ceil(all.length / zhang_pageSize));
      var cur = Math.min(page, pages);
      zhang_state.page = cur;
      var list = all.slice((cur - 1) * zhang_pageSize, cur * zhang_pageSize);
      zhang_cache.users = list;
      zhang_renderRows(list, all.length, cur, pages);
    });
  }

  /* ---------------- 弹窗表单 ---------------- */
  function zhang_field(label, inner) {
    return '<div class="zhang-admin__field"><label>' + label + '</label>' + inner + '</div>';
  }

  function zhang_openModal(mode, item) {
    zhang_state.editing = mode === 'edit' ? item : null;
    qs('#zhangAdminError').textContent = '';
    var title = (mode === 'edit' ? '编辑' : '新增') + (zhang_state.tab === 'mail' ? '邮件' : zhang_state.tab === 'contact' ? '联系人' : '用户');
    qs('#zhangAdminModalTitle').textContent = title;

    var html = '';
    if (zhang_state.tab === 'mail') {
      var m = item || {};
      html += zhang_field('邮件主题 *', '<input name="subject" maxlength="80" value="' + ui.escape(m.subject || '') + '" required>');
      html += '<div class="zhang-admin__field zhang-admin__field--row">' +
        '<div><label>发件人</label><input name="fromName" value="' + ui.escape(m.fromName || '') + '"></div>' +
        '<div><label>收件人邮箱</label><input name="toEmail" value="' + ui.escape(m.toEmail || '2157132028@qq.com') + '"></div>' +
        '</div>';
      html += '<div class="zhang-admin__field zhang-admin__field--row">' +
        '<div><label>所在文件夹</label><select name="folder">' +
        Object.keys(zhang_folderMap).map(function (k) {
          return '<option value="' + k + '"' + (m.folder === k ? ' selected' : '') + '>' + zhang_folderMap[k] + '</option>';
        }).join('') + '</select></div>' +
        '<div><label>日期</label><input name="date" value="' + ui.escape(m.date || '') + '" placeholder="2026-03-12 09:30"></div>' +
        '</div>';
      html += '<div class="zhang-admin__field zhang-admin__field--row">' +
        '<label class="zhang-admin__switch"><input type="checkbox" name="read"' + (m.read ? ' checked' : '') + '>已读</label>' +
        '<label class="zhang-admin__switch"><input type="checkbox" name="starred"' + (m.starred ? ' checked' : '') + '>星标</label>' +
        '</div>';
      html += zhang_field('正文（可含 HTML）', '<textarea name="body" rows="4">' + ui.escape(m.body || '') + '</textarea>');
    } else if (zhang_state.tab === 'contact') {
      var c = item || {};
      html += '<div class="zhang-admin__field zhang-admin__field--row">' +
        '<div><label>姓名 *</label><input name="name" maxlength="20" value="' + ui.escape(c.name || '') + '"></div>' +
        '<div><label>邮箱 *</label><input name="email" value="' + ui.escape(c.email || '') + '"></div>' +
        '</div>';
      html += '<div class="zhang-admin__field zhang-admin__field--row">' +
        '<div><label>分组</label><select name="group">' +
        ['同学', '老师', '同事', '家人', '工作', '其他'].map(function (g) {
          return '<option value="' + g + '"' + (c.group === g ? ' selected' : '') + '>' + g + '</option>';
        }).join('') + '</select></div>' +
        '<div><label>电话</label><input name="phone" maxlength="20" value="' + ui.escape(c.phone || '') + '"></div>' +
        '</div>';
      html += zhang_field('备注', '<input name="note" maxlength="40" value="' + ui.escape(c.note || '') + '">');
    } else {
      var u = item || {};
      html += zhang_field('昵称 *', '<input name="nickname" maxlength="12" value="' + ui.escape(u.nickname || '') + '">');
      html += zhang_field('个性签名', '<input name="signature" maxlength="60" value="' + ui.escape(u.signature || '') + '">');
      html += '<div class="zhang-admin__field zhang-admin__field--row">' +
        '<div><label>账号</label><input value="' + ui.escape(u.account || '') + '" disabled></div>' +
        '<div><label>QQ 号</label><input value="' + ui.escape(u.qq || '') + '" disabled></div>' +
        '</div>';
    }

    qs('#zhangAdminFields').innerHTML = html;
    qs('#zhangAdminModal').hidden = false;
    var first = qs('input,select,textarea', qs('#zhangAdminFields'));
    if (first) first.focus();
  }

  function zhang_closeModal() {
    qs('#zhangAdminModal').hidden = true;
    zhang_state.editing = null;
  }

  function zhang_submitForm(e) {
    e.preventDefault();
    var form = qs('#zhangAdminForm');
    var data = {};
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name) return;
      data[el.name] = el.type === 'checkbox' ? el.checked : el.value.trim();
    });
    var error = '';
    var promise = null;

    if (zhang_state.tab === 'mail') {
      if (!data.subject) error = '请填写邮件主题';
      if (!error) {
        data.id = zhang_state.editing ? zhang_state.editing.id : '';
        promise = api.adminSaveMail(data);
      }
    } else if (zhang_state.tab === 'contact') {
      if (!data.name) error = '请填写联系人姓名';
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(data.email)) error = '请输入正确的邮箱地址';
      if (!error) {
        data.id = zhang_state.editing ? zhang_state.editing.id : '';
        promise = api.adminSaveContact(data);
      }
    } else {
      if (!data.nickname) error = '请填写昵称';
      if (!error) promise = api.adminUpdateUser(zhang_state.editing.id, data);
    }

    if (error) {
      qs('#zhangAdminError').textContent = error;
      return;
    }
    var submitBtn = qs('#zhangAdminForm button[type="submit"]');
    submitBtn.disabled = true;
    promise.then(function (res) {
      submitBtn.disabled = false;
      if (res.code !== 0) {
        qs('#zhangAdminError').textContent = res.message;
        return;
      }
      ui.toast(res.message);
      zhang_closeModal();
      zhang_loadStats();
      zhang_loadTable();
    }).catch(function () {
      submitBtn.disabled = false;
      qs('#zhangAdminError').textContent = '保存失败，请重试';
    });
  }

  /* ---------------- 删除 ---------------- */
  function zhang_remove(id) {
    var tip = { mail: '确定删除这封邮件吗？', contact: '确定删除该联系人吗？', user: '确定删除该用户吗？' };
    ui.confirm({ title: '删除确认', text: tip[zhang_state.tab], okText: '确定删除', danger: true }).then(function (ok) {
      if (!ok) return;
      var promise = zhang_state.tab === 'mail' ? api.deleteMails([id]) :
        zhang_state.tab === 'contact' ? api.deleteContact(id) : api.adminDeleteUser(id);
      promise.then(function (res) {
        if (res.code !== 0) {
          ui.toast(res.message);
          return;
        }
        ui.toast(res.message);
        zhang_loadStats();
        zhang_loadTable();
      });
    });
  }

  /* ---------------- 绑定 ---------------- */
  function zhang_bind() {
    qsa('.zhang-admin__tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        qsa('.zhang-admin__tab').forEach(function (t) {
          t.classList.remove('is-active');
        });
        tab.classList.add('is-active');
        zhang_state.tab = tab.getAttribute('data-tab');
        zhang_state.page = 1;
        zhang_state.kw = '';
        qs('#zhangAdminSearch').value = '';
        zhang_renderThead();
        zhang_loadTable();
      });
    });

    qs('#zhangAdminSearch').addEventListener('input', ui.debounce(function (e) {
      zhang_state.kw = e.target.value.trim();
      zhang_state.page = 1;
      zhang_loadTable();
    }, 260));

    qs('#zhangAdminAdd').addEventListener('click', function () {
      zhang_openModal('add', null);
    });

    qs('#zhangAdminForm').addEventListener('submit', zhang_submitForm);

    qs('#zhangAdminTbody').addEventListener('click', function (e) {
      var editBtn = e.target.closest('[data-edit]');
      var delBtn = e.target.closest('[data-del]');
      if (editBtn) {
        var id = editBtn.getAttribute('data-edit');
        var pool = zhang_state.tab === 'mail' ? zhang_cache.mails : zhang_state.tab === 'contact' ? zhang_cache.contacts : zhang_cache.users;
        var item = (pool || []).find(function (x) {
          return x.id === id;
        });
        if (item) zhang_openModal('edit', item);
      }
      if (delBtn) zhang_remove(delBtn.getAttribute('data-del'));
    });

    qsa('#zhangAdminModal [data-close]').forEach(function (el) {
      el.addEventListener('click', zhang_closeModal);
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !qs('#zhangAdminModal').hidden) zhang_closeModal();
    });

    qs('#zhangAdminPrev').addEventListener('click', function () {
      if (zhang_state.page > 1) {
        zhang_state.page--;
        zhang_loadTable();
      }
    });

    qs('#zhangAdminNext').addEventListener('click', function () {
      zhang_state.page++;
      zhang_loadTable();
    });

    qs('#zhangAdminRefresh').addEventListener('click', function () {
      zhang_loadStats();
      zhang_loadTable();
      ui.toast('数据已刷新');
    });

    var logoutBtn = qs('#zhangAdminLogout');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', function () {
        ui.confirm({ title: '退出后台', text: '退出后需要重新输入管理员账号密码才能进入后台管理。', okText: '退出登录' }).then(function (ok) {
          if (!ok) return;
          var run = typeof api.adminLogout === 'function' ? api.adminLogout() : Promise.resolve();
          run.then(function () {
            window.location.reload();
          });
        });
      });
    }

    var resizeTimer = null;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        if (zhang_cache.stats) {
          var d = zhang_cache.stats;
          zhang_drawBar(qs('#zhangChartFolder'), ['收件箱', '已发送', '草稿', '已删除', '垃圾箱'], [
            d.counts.inbox || 0, d.counts.sent || 0, d.counts.draft || 0, d.counts.deleted || 0, d.counts.spam || 0
          ]);
          zhang_drawLine(qs('#zhangChartTrend'), d.days);
          zhang_drawDonut(qs('#zhangChartRead'), d.read, d.unread);
        }
      }, 160);
    });
  }

  document.addEventListener('DOMContentLoaded', async function () {
    zhang_renderThead();
    if (typeof window.zhang_admin_gate === 'function') {
      var ok = await window.zhang_admin_gate();
      if (!ok) return;
      var admin = null;
      try {
        admin = JSON.parse(localStorage.getItem('zhang_admin_profile') || 'null');
      } catch (e) {}
      if (admin && qs('#zhangAdminUser')) {
        qs('#zhangAdminUser').textContent = admin.name + ' · ' + admin.account;
      }
    }
    zhang_bind();
    zhang_loadStats();
    zhang_loadTable();
  });
})();
