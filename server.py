# 文件：server.py
# 功能：本地服务器（127.0.0.1:8123）：静态文件 + 后台管理真实接口（Python + SQLite）
# 作者：张景皓
# 学号：24001010227
# 时间：2026-12-15
#
# 说明：
#   1) 前台 7 个页面仍走路径 C（js/zhang_api.js + localStorage），这是课程要求的 mock 方案；
#   2) 后台管理（admin.html）改为调用本文件的真实接口，数据落在 data/zhang_backend.db（SQLite）；
#   3) 管理员账号：admin / admin123（密码以 SHA-256 摘要入库，不存明文）。

import functools
import hashlib
import json
import os
import re
import secrets
import sqlite3
import sys
import time
import urllib.parse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
LOG_PATH = os.path.join(BASE_DIR, "server.log")
DB_PATH = os.path.join(BASE_DIR, "data", "zhang_backend.db")
PORT = int(os.environ.get("ZHANG_PORT", "8123"))
TOKEN_TTL = 8 * 3600


def init_log():
    """pythonw 启动时没有控制台，把输出重定向到日志文件。"""
    try:
        log = open(LOG_PATH, "a", encoding="utf-8", buffering=1)
    except OSError:
        return
    sys.stdout = log
    sys.stderr = log


def zhang_hash(text):
    return hashlib.sha256(str(text).encode("utf-8")).hexdigest()


def zhang_conn():
    conn = sqlite3.connect(DB_PATH, timeout=5)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


SCHEMA = """
CREATE TABLE IF NOT EXISTS admin_users (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  account     VARCHAR(32) NOT NULL UNIQUE,
  name        VARCHAR(32) NOT NULL,
  password    VARCHAR(64) NOT NULL,
  role        VARCHAR(16) NOT NULL DEFAULT 'admin',
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_tokens (
  token       VARCHAR(64) PRIMARY KEY,
  admin_id    INTEGER NOT NULL,
  expire_at   INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id          VARCHAR(32) PRIMARY KEY,
  account     VARCHAR(64) NOT NULL UNIQUE,
  qq          VARCHAR(16),
  nickname    VARCHAR(20) NOT NULL,
  signature   VARCHAR(60),
  avatar      TEXT,
  password    VARCHAR(64) NOT NULL,
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS mails (
  id          VARCHAR(32) PRIMARY KEY,
  user_id     VARCHAR(32) NOT NULL,
  folder      VARCHAR(12) NOT NULL DEFAULT 'inbox',
  from_name   VARCHAR(40) NOT NULL,
  from_email  VARCHAR(64) NOT NULL,
  to_name     VARCHAR(40),
  to_email    VARCHAR(64) NOT NULL,
  cc          VARCHAR(200),
  subject     VARCHAR(120) NOT NULL,
  preview     VARCHAR(200),
  body        TEXT,
  date        TEXT NOT NULL,
  read        INTEGER NOT NULL DEFAULT 0,
  starred     INTEGER NOT NULL DEFAULT 0,
  important   INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS mail_attachments (
  id       VARCHAR(32) PRIMARY KEY,
  mail_id  VARCHAR(32) NOT NULL,
  name     VARCHAR(120) NOT NULL,
  size     VARCHAR(16) NOT NULL
);

CREATE TABLE IF NOT EXISTS contacts (
  id          VARCHAR(32) PRIMARY KEY,
  user_id     VARCHAR(32) NOT NULL,
  name        VARCHAR(20) NOT NULL,
  email       VARCHAR(64) NOT NULL,
  group_name  VARCHAR(12) NOT NULL DEFAULT '同学',
  phone       VARCHAR(20),
  note        VARCHAR(80)
);

CREATE INDEX IF NOT EXISTS idx_mails_folder ON mails(folder, date);
CREATE INDEX IF NOT EXISTS idx_contacts_user ON contacts(user_id);
"""

# 数据表浏览（只读）：只允许查这几张业务表，防止任意 SQL
ZHANG_TABLE_DEFS = [
    ("mails", "邮件表", "全部邮件的收发记录，含主题、正文摘要、已读与星标"),
    ("contacts", "联系人表", "通讯录好友，按分组维护"),
    ("users", "用户表", "前台注册用户"),
    ("admin_users", "管理员表", "后台管理员账号，密码存 SHA-256"),
    ("admin_tokens", "登录令牌表", "管理员登录后签发的临时 token，8 小时过期"),
    ("mail_attachments", "附件表", "邮件附件清单，通过 mail_id 关联邮件表"),
]
ZHANG_TABLE_NAMES = tuple(t[0] for t in ZHANG_TABLE_DEFS)


def zhang_seed(conn):
    """首次启动把 data/*.json 导入数据库，并创建管理员账号。"""
    if conn.execute("SELECT COUNT(*) AS c FROM users").fetchone()["c"] == 0:
        users = [{
            "id": "u1",
            "account": "2157132028@qq.com",
            "qq": "2157132028",
            "nickname": "子衿",
            "signature": "愿你我都能在生活里保持热爱。",
            "avatar": "",
            "password": zhang_hash("123456"),
            "created_at": "2026-03-01 10:00",
        }]
        conn.executemany(
            "INSERT INTO users (id, account, qq, nickname, signature, avatar, password, created_at)"
            " VALUES (:id, :account, :qq, :nickname, :signature, :avatar, :password, :created_at)", users)

    if conn.execute("SELECT COUNT(*) AS c FROM mails").fetchone()["c"] == 0:
        path = os.path.join(BASE_DIR, "data", "zhang_mails.json")
        if os.path.exists(path):
            data = json.load(open(path, encoding="utf-8"))
            for m in data.get("mails", []):
                conn.execute(
                    "INSERT OR REPLACE INTO mails (id, user_id, folder, from_name, from_email, to_name, to_email,"
                    " cc, subject, preview, body, date, read, starred, important)"
                    " VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    (m.get("id"), "u1", m.get("folder", "inbox"), m.get("fromName", ""), m.get("fromEmail", ""),
                     m.get("toName", ""), m.get("toEmail", ""), m.get("cc", ""), m.get("subject", ""),
                     m.get("preview", ""), m.get("body", ""), m.get("date", ""),
                     1 if m.get("read") else 0, 1 if m.get("starred") else 0, 1 if m.get("important") else 0))
                for idx, att in enumerate(m.get("attachments") or []):
                    conn.execute("INSERT OR REPLACE INTO mail_attachments (id, mail_id, name, size) VALUES (?,?,?,?)",
                                 ("a%s_%s" % (m.get("id"), idx), m.get("id"), att.get("name", ""), att.get("size", "")))

    if conn.execute("SELECT COUNT(*) AS c FROM contacts").fetchone()["c"] == 0:
        path = os.path.join(BASE_DIR, "data", "zhang_contacts.json")
        if os.path.exists(path):
            data = json.load(open(path, encoding="utf-8"))
            for c in data.get("contacts", []):
                conn.execute(
                    "INSERT OR REPLACE INTO contacts (id, user_id, name, email, group_name, phone, note)"
                    " VALUES (?,?,?,?,?,?,?)",
                    (c.get("id"), "u1", c.get("name", ""), c.get("email", ""), c.get("group", "其他"),
                     c.get("phone", ""), c.get("note", "")))

    if conn.execute("SELECT COUNT(*) AS c FROM admin_users").fetchone()["c"] == 0:
        conn.execute(
            "INSERT INTO admin_users (account, name, password, role, created_at) VALUES (?,?,?,?,?)",
            ("admin", "管理员·张景皓", zhang_hash("admin123"), "super", "2026-12-15 09:00"))
    conn.commit()


def zhang_next_id(conn, table, prefix):
    row = conn.execute("SELECT id FROM %s WHERE id LIKE ? ORDER BY id DESC LIMIT 1" % table, (prefix + "%",)).fetchone()
    if not row:
        return prefix + "1001"
    num = re.sub(r"\D", "", row["id"]) or "1000"
    return prefix + str(int(num) + 1)


def zhang_mail_row(row):
    return {
        "id": row["id"], "folder": row["folder"], "fromName": row["from_name"], "fromEmail": row["from_email"],
        "toName": row["to_name"], "toEmail": row["to_email"], "cc": row["cc"], "subject": row["subject"],
        "preview": row["preview"], "body": row["body"], "date": row["date"],
        "read": bool(row["read"]), "starred": bool(row["starred"]), "important": bool(row["important"]),
    }


def zhang_contact_row(row):
    return {"id": row["id"], "name": row["name"], "email": row["email"], "group": row["group_name"],
            "phone": row["phone"], "note": row["note"]}


def zhang_user_row(row):
    return {"id": row["id"], "account": row["account"], "qq": row["qq"], "nickname": row["nickname"],
            "signature": row["signature"], "avatar": row["avatar"], "createdAt": row["created_at"]}


class ZhangHandler(SimpleHTTPRequestHandler):
    server_version = "ZhangMail/2.0"

    # ---------- 基础 ----------
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate")
        self.send_header("Pragma", "no-cache")
        super().end_headers()

    def log_message(self, fmt, *args):
        try:
            sys.stdout.write("%s - %s\n" % (self.address_string(), fmt % args))
        except Exception:
            pass

    def zhang_json(self, data=None, code=0, message="ok", status=200):
        body = json.dumps({"code": code, "message": message, "data": data}, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def zhang_body(self):
        try:
            length = int(self.headers.get("Content-Length") or 0)
            raw = self.rfile.read(length) if length else b"{}"
            return json.loads(raw.decode("utf-8") or "{}")
        except Exception:
            return {}

    def zhang_token(self):
        return self.headers.get("X-Admin-Token") or ""

    def zhang_admin(self):
        token = self.zhang_token()
        if not token:
            return None
        conn = zhang_conn()
        try:
            row = conn.execute("SELECT * FROM admin_tokens WHERE token = ? AND expire_at > ?",
                               (token, int(time.time()))).fetchone()
            if not row:
                return None
            return conn.execute("SELECT * FROM admin_users WHERE id = ?", (row["admin_id"],)).fetchone()
        finally:
            conn.close()

    def zhang_need_admin(self):
        admin = self.zhang_admin()
        if not admin:
            self.zhang_json(None, 401, "管理员未登录或登录已过期", 401)
            return None
        return admin

    # ---------- 路由 ----------
    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        if not parsed.path.startswith("/api/"):
            return super().do_GET()
        query = urllib.parse.parse_qs(parsed.query)
        path = parsed.path

        if path == "/api/admin/ping":
            return self.zhang_json({"service": "zhang-mail-backend", "db": "sqlite", "time": time.strftime("%Y-%m-%d %H:%M:%S")})

        if path == "/api/admin/me":
            admin = self.zhang_need_admin()
            if admin:
                return self.zhang_json({"id": admin["id"], "account": admin["account"], "name": admin["name"],
                                        "role": admin["role"]})

        if path == "/api/admin/stats":
            if not self.zhang_need_admin():
                return
            return self.zhang_stats()

        if path == "/api/admin/db-info":
            if not self.zhang_need_admin():
                return
            return self.zhang_db_info()

        if path == "/api/admin/tables":
            if not self.zhang_need_admin():
                return
            return self.zhang_tables()

        if path == "/api/admin/table":
            if not self.zhang_need_admin():
                return
            return self.zhang_table(query)

        if path == "/api/admin/mails":
            if not self.zhang_need_admin():
                return
            return self.zhang_list_mails(query)

        if path == "/api/admin/contacts":
            if not self.zhang_need_admin():
                return
            return self.zhang_list_contacts(query)

        if path == "/api/admin/users":
            if not self.zhang_need_admin():
                return
            conn = zhang_conn()
            try:
                rows = conn.execute("SELECT * FROM users ORDER BY created_at DESC").fetchall()
                return self.zhang_json([zhang_user_row(r) for r in rows])
            finally:
                conn.close()

        return self.zhang_json(None, 404, "接口不存在", 404)

    def do_POST(self):
        path = urllib.parse.urlparse(self.path).path
        if not path.startswith("/api/"):
            return self.zhang_json(None, 405, "不支持", 405)
        body = self.zhang_body()

        if path == "/api/admin/login":
            return self.zhang_login(body)

        if path == "/api/admin/logout":
            token = self.zhang_token()
            conn = zhang_conn()
            try:
                conn.execute("DELETE FROM admin_tokens WHERE token = ?", (token,))
                conn.commit()
            finally:
                conn.close()
            return self.zhang_json(None, 0, "已退出登录")

        if path == "/api/admin/mails":
            if not self.zhang_need_admin():
                return
            return self.zhang_save_mail(body, None)

        if path == "/api/admin/contacts":
            if not self.zhang_need_admin():
                return
            return self.zhang_save_contact(body, None)

        return self.zhang_json(None, 404, "接口不存在", 404)

    def do_PUT(self):
        path = urllib.parse.urlparse(self.path).path
        if not path.startswith("/api/"):
            return self.zhang_json(None, 405, "不支持", 405)
        body = self.zhang_body()

        m = re.match(r"^/api/admin/mails/([\w\-]+)$", path)
        if m:
            if not self.zhang_need_admin():
                return
            return self.zhang_save_mail(body, m.group(1))

        m = re.match(r"^/api/admin/contacts/([\w\-]+)$", path)
        if m:
            if not self.zhang_need_admin():
                return
            return self.zhang_save_contact(body, m.group(1))

        m = re.match(r"^/api/admin/users/([\w\-]+)$", path)
        if m:
            if not self.zhang_need_admin():
                return
            return self.zhang_update_user(m.group(1), body)

        return self.zhang_json(None, 404, "接口不存在", 404)

    def do_DELETE(self):
        path = urllib.parse.urlparse(self.path).path
        if not path.startswith("/api/"):
            return self.zhang_json(None, 405, "不支持", 405)

        m = re.match(r"^/api/admin/mails/([\w\-]+)$", path)
        if m:
            if not self.zhang_need_admin():
                return
            conn = zhang_conn()
            try:
                conn.execute("DELETE FROM mail_attachments WHERE mail_id = ?", (m.group(1),))
                cur = conn.execute("DELETE FROM mails WHERE id = ?", (m.group(1),))
                conn.commit()
                if cur.rowcount == 0:
                    return self.zhang_json(None, 404, "邮件不存在", 404)
                return self.zhang_json(None, 0, "邮件已删除，数据库已同步")
            finally:
                conn.close()

        m = re.match(r"^/api/admin/contacts/([\w\-]+)$", path)
        if m:
            if not self.zhang_need_admin():
                return
            conn = zhang_conn()
            try:
                cur = conn.execute("DELETE FROM contacts WHERE id = ?", (m.group(1),))
                conn.commit()
                if cur.rowcount == 0:
                    return self.zhang_json(None, 404, "联系人不存在", 404)
                return self.zhang_json(None, 0, "联系人已删除，数据库已同步")
            finally:
                conn.close()

        m = re.match(r"^/api/admin/users/([\w\-]+)$", path)
        if m:
            if not self.zhang_need_admin():
                return
            conn = zhang_conn()
            try:
                if conn.execute("SELECT COUNT(*) AS c FROM users").fetchone()["c"] <= 1:
                    return self.zhang_json(None, 400, "至少保留一个用户，无法删除")
                cur = conn.execute("DELETE FROM users WHERE id = ?", (m.group(1),))
                conn.commit()
                if cur.rowcount == 0:
                    return self.zhang_json(None, 404, "用户不存在", 404)
                return self.zhang_json(None, 0, "用户已删除，数据库已同步")
            finally:
                conn.close()

        return self.zhang_json(None, 404, "接口不存在", 404)

    # ---------- 业务 ----------
    def zhang_login(self, body):
        account = (body.get("account") or "").strip()
        password = body.get("password") or ""
        if not account or not password:
            return self.zhang_json(None, 400, "请输入管理员账号和密码", 400)
        conn = zhang_conn()
        try:
            row = conn.execute("SELECT * FROM admin_users WHERE account = ?", (account,)).fetchone()
            if not row or row["password"] != zhang_hash(password):
                return self.zhang_json(None, 401, "管理员账号或密码错误", 401)
            token = secrets.token_hex(24)
            conn.execute("INSERT INTO admin_tokens (token, admin_id, expire_at) VALUES (?,?,?)",
                         (token, row["id"], int(time.time()) + TOKEN_TTL))
            conn.execute("DELETE FROM admin_tokens WHERE expire_at < ?", (int(time.time()),))
            conn.commit()
            return self.zhang_json({
                "token": token, "expireIn": TOKEN_TTL,
                "admin": {"id": row["id"], "account": row["account"], "name": row["name"], "role": row["role"]}
            }, 0, "登录成功")
        finally:
            conn.close()

    def zhang_stats(self):
        conn = zhang_conn()
        try:
            total = conn.execute("SELECT COUNT(*) AS c FROM mails").fetchone()["c"]
            contacts = conn.execute("SELECT COUNT(*) AS c FROM contacts").fetchone()["c"]
            users = conn.execute("SELECT COUNT(*) AS c FROM users").fetchone()["c"]
            counts = {}
            for key, value in conn.execute("SELECT folder, COUNT(*) AS c FROM mails GROUP BY folder").fetchall():
                counts[key] = value
            read = conn.execute("SELECT COUNT(*) AS c FROM mails WHERE folder='inbox' AND read=1").fetchone()["c"]
            unread = conn.execute("SELECT COUNT(*) AS c FROM mails WHERE folder='inbox' AND read=0").fetchone()["c"]

            # 以库中最新邮件日期为锚点，取最近 14 天趋势
            latest = conn.execute("SELECT MAX(substr(date,1,10)) AS d FROM mails").fetchone()["d"] or time.strftime("%Y-%m-%d")
            anchor = time.mktime(time.strptime(latest, "%Y-%m-%d"))
            days = []
            for i in range(13, -1, -1):
                day = time.strftime("%Y-%m-%d", time.localtime(anchor - i * 86400))
                c = conn.execute("SELECT COUNT(*) AS c FROM mails WHERE substr(date,1,10) = ?", (day,)).fetchone()["c"]
                days.append({"date": day, "count": c})

            return self.zhang_json({
                "total": total, "contacts": contacts, "users": users, "unread": unread, "read": read,
                "counts": counts, "days": days,
                "source": "sqlite", "db": os.path.relpath(DB_PATH, BASE_DIR).replace("\\", "/")
            })
        finally:
            conn.close()

    def zhang_db_info(self):
        conn = zhang_conn()
        try:
            info = {
                "db_path": DB_PATH,
                "db_size_kb": round(os.path.getsize(DB_PATH) / 1024, 1) if os.path.exists(DB_PATH) else 0,
                "sqlite_version": sqlite3.sqlite_version,
                "tables": {}
            }
            for t in ("admin_users", "admin_tokens", "users", "mails", "mail_attachments", "contacts"):
                info["tables"][t] = conn.execute("SELECT COUNT(*) AS c FROM %s" % t).fetchone()["c"]
            return self.zhang_json(info)
        finally:
            conn.close()

    def zhang_tables(self):
        """返回数据库概览：库文件、大小、每张表的行数与列数（只读）"""
        conn = zhang_conn()
        try:
            tables = []
            for name, label, desc in ZHANG_TABLE_DEFS:
                cols = conn.execute("PRAGMA table_info(%s)" % name).fetchall()
                tables.append({
                    "name": name, "label": label, "desc": desc, "cols": len(cols),
                    "rows": conn.execute("SELECT COUNT(*) AS c FROM %s" % name).fetchone()["c"],
                })
            return self.zhang_json({
                "db": os.path.relpath(DB_PATH, BASE_DIR).replace("\\", "/"),
                "size_kb": round(os.path.getsize(DB_PATH) / 1024, 1) if os.path.exists(DB_PATH) else 0,
                "sqlite": sqlite3.sqlite_version,
                "engine": "SQLite",
                "tables": tables,
            })
        finally:
            conn.close()

    def zhang_table(self, query):
        """按表名分页读取数据（表名走白名单，只读，支持关键字过滤）"""
        name = (query.get("name") or [""])[0].strip()
        if name not in ZHANG_TABLE_NAMES:
            return self.zhang_json(None, 400, "表名不在白名单内", 400)
        kw = (query.get("kw") or [""])[0].strip()
        try:
            page = max(1, int((query.get("page") or ["1"])[0] or 1))
            size = max(1, min(100, int((query.get("size") or ["20"])[0] or 20)))
        except ValueError:
            return self.zhang_json(None, 400, "分页参数不合法", 400)

        conn = zhang_conn()
        try:
            cols = conn.execute("PRAGMA table_info(%s)" % name).fetchall()
            columns = [{"name": c["name"], "type": c["type"] or "TEXT", "pk": bool(c["pk"])} for c in cols]

            where, args = [], []
            if kw:
                text_cols = [c["name"] for c in cols if (c["type"] or "").upper() not in ("INTEGER", "REAL")]
                if text_cols:
                    where.append("(" + " OR ".join("%s LIKE ?" % c for c in text_cols) + ")")
                    args += ["%" + kw + "%"] * len(text_cols)
            sql_where = (" WHERE " + " AND ".join(where)) if where else ""

            total = conn.execute("SELECT COUNT(*) AS c FROM %s%s" % (name, sql_where), args).fetchone()["c"]
            pages = max(1, (total + size - 1) // size)
            page = min(page, pages)

            names = [c["name"] for c in cols]
            if name == "mails":
                order = "date DESC, id DESC"
            elif "id" in names:
                order = "id"
            else:
                order = "rowid"

            rows = conn.execute("SELECT * FROM %s%s ORDER BY %s LIMIT ? OFFSET ?" % (name, sql_where, order),
                                args + [size, (page - 1) * size]).fetchall()

            labels = {}
            for n, label, _ in ZHANG_TABLE_DEFS:
                labels[n] = label
            return self.zhang_json({
                "name": name, "label": labels.get(name, name), "columns": columns,
                "rows": [dict(r) for r in rows], "total": total, "page": page, "pages": pages, "size": size,
            })
        finally:
            conn.close()

    def zhang_list_mails(self, query):
        kw = (query.get("kw") or [""])[0].strip()
        folder = (query.get("folder") or [""])[0].strip()
        page = max(1, int((query.get("page") or ["1"])[0] or 1))
        size = max(1, min(50, int((query.get("size") or ["8"])[0] or 8)))
        where, args = [], []
        if kw:
            where.append("(subject LIKE ? OR from_name LIKE ? OR from_email LIKE ? OR preview LIKE ?)")
            args += ["%" + kw + "%"] * 4
        if folder:
            where.append("folder = ?")
            args.append(folder)
        sql_where = (" WHERE " + " AND ".join(where)) if where else ""
        conn = zhang_conn()
        try:
            total = conn.execute("SELECT COUNT(*) AS c FROM mails" + sql_where, args).fetchone()["c"]
            pages = max(1, (total + size - 1) // size)
            page = min(page, pages)
            rows = conn.execute("SELECT * FROM mails" + sql_where + " ORDER BY date DESC, id DESC LIMIT ? OFFSET ?",
                                args + [size, (page - 1) * size]).fetchall()
            return self.zhang_json({"list": [zhang_mail_row(r) for r in rows], "total": total,
                                    "page": page, "pages": pages, "size": size})
        finally:
            conn.close()

    def zhang_list_contacts(self, query):
        kw = (query.get("kw") or [""])[0].strip()
        group = (query.get("group") or [""])[0].strip()
        where, args = [], []
        if kw:
            where.append("(name LIKE ? OR email LIKE ? OR phone LIKE ?)")
            args += ["%" + kw + "%"] * 3
        if group and group != "全部":
            where.append("group_name = ?")
            args.append(group)
        sql_where = (" WHERE " + " AND ".join(where)) if where else ""
        conn = zhang_conn()
        try:
            rows = conn.execute("SELECT * FROM contacts" + sql_where + " ORDER BY group_name, name", args).fetchall()
            return self.zhang_json([zhang_contact_row(r) for r in rows])
        finally:
            conn.close()

    def zhang_save_mail(self, body, mail_id):
        subject = (body.get("subject") or "").strip()
        if not subject:
            return self.zhang_json(None, 400, "请填写邮件主题", 400)
        preview = re.sub(r"<[^>]+>", "", body.get("preview") or body.get("body") or "")[:60]
        date = (body.get("date") or "").strip() or time.strftime("%Y-%m-%d %H:%M")
        conn = zhang_conn()
        try:
            if mail_id:
                cur = conn.execute(
                    "UPDATE mails SET subject=?, from_name=?, from_email=?, to_email=?, folder=?, date=?,"
                    " read=?, starred=?, body=?, preview=? WHERE id=?",
                    (subject, body.get("fromName") or "", body.get("fromEmail") or "", body.get("toEmail") or "",
                     body.get("folder") or "inbox", date, 1 if body.get("read") else 0,
                     1 if body.get("starred") else 0, body.get("body") or "", preview, mail_id))
                conn.commit()
                if cur.rowcount == 0:
                    return self.zhang_json(None, 404, "邮件不存在", 404)
                return self.zhang_json({"id": mail_id}, 0, "邮件已保存到数据库")
            new_id = zhang_next_id(conn, "mails", "m")
            conn.execute(
                "INSERT INTO mails (id, user_id, folder, from_name, from_email, to_name, to_email, cc, subject,"
                " preview, body, date, read, starred, important) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (new_id, "u1", body.get("folder") or "inbox", body.get("fromName") or "管理员", "admin@qq.com",
                 "子衿", body.get("toEmail") or "2157132028@qq.com", "", subject, preview, body.get("body") or "",
                 date, 1 if body.get("read") else 0, 1 if body.get("starred") else 0, 0))
            conn.commit()
            return self.zhang_json({"id": new_id}, 0, "邮件已新增到数据库")
        finally:
            conn.close()

    def zhang_save_contact(self, body, contact_id):
        name = (body.get("name") or "").strip()
        email = (body.get("email") or "").strip()
        if not name or not email:
            return self.zhang_json(None, 400, "请填写联系人姓名和邮箱", 400)
        conn = zhang_conn()
        try:
            dup = conn.execute("SELECT id FROM contacts WHERE email = ? AND id <> ?", (email, contact_id or "")).fetchone()
            if dup:
                return self.zhang_json(None, 400, "该邮箱已存在于通讯录", 400)
            if contact_id:
                cur = conn.execute(
                    "UPDATE contacts SET name=?, email=?, group_name=?, phone=?, note=? WHERE id=?",
                    (name, email, body.get("group") or "其他", body.get("phone") or "", body.get("note") or "", contact_id))
                conn.commit()
                if cur.rowcount == 0:
                    return self.zhang_json(None, 404, "联系人不存在", 404)
                return self.zhang_json({"id": contact_id}, 0, "联系人已保存到数据库")
            new_id = zhang_next_id(conn, "contacts", "c")
            conn.execute("INSERT INTO contacts (id, user_id, name, email, group_name, phone, note) VALUES (?,?,?,?,?,?,?)",
                         (new_id, "u1", name, email, body.get("group") or "其他", body.get("phone") or "",
                          body.get("note") or ""))
            conn.commit()
            return self.zhang_json({"id": new_id}, 0, "联系人已新增到数据库")
        finally:
            conn.close()

    def zhang_update_user(self, user_id, body):
        nickname = (body.get("nickname") or "").strip()
        if not nickname:
            return self.zhang_json(None, 400, "请填写昵称", 400)
        conn = zhang_conn()
        try:
            cur = conn.execute("UPDATE users SET nickname=?, signature=? WHERE id=?",
                               (nickname, body.get("signature") or "", user_id))
            conn.commit()
            if cur.rowcount == 0:
                return self.zhang_json(None, 404, "用户不存在", 404)
            return self.zhang_json({"id": user_id}, 0, "用户信息已更新到数据库")
        finally:
            conn.close()


def main():
    init_log()
    conn = zhang_conn()
    try:
        conn.executescript(SCHEMA)
        zhang_seed(conn)
    finally:
        conn.close()

    handler = functools.partial(ZhangHandler, directory=BASE_DIR)
    try:
        httpd = ThreadingHTTPServer(("127.0.0.1", PORT), handler)
    except OSError as exc:
        print("端口 %s 被占用，启动失败：%s" % (PORT, exc))
        return
    print("已启动：http://127.0.0.1:%s 目录：%s 数据库：%s" % (PORT, BASE_DIR, DB_PATH))
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        httpd.server_close()


if __name__ == "__main__":
    main()
