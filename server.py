# 文件：server.py
# 功能：本地静态服务器（127.0.0.1:8123），关闭浏览器缓存并写日志，用于运行 QQ 邮箱仿站
# 作者：张景皓
# 学号：24001010227
# 时间：2026-03-12

import functools
import os
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
LOG_PATH = os.path.join(BASE_DIR, "server.log")
PORT = int(os.environ.get("ZHANG_PORT", "8123"))


def init_log():
    """pythonw 启动时没有控制台，这里把输出重定向到日志文件，避免写 stderr 报错。"""
    try:
        log = open(LOG_PATH, "a", encoding="utf-8", buffering=1)
    except OSError:
        return
    sys.stdout = log
    sys.stderr = log


class ZhangHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate")
        self.send_header("Pragma", "no-cache")
        super().end_headers()

    def log_message(self, fmt, *args):
        try:
            sys.stdout.write("%s - %s\n" % (self.address_string(), fmt % args))
        except Exception:
            pass


def main():
    init_log()
    handler = functools.partial(ZhangHandler, directory=BASE_DIR)
    try:
        httpd = ThreadingHTTPServer(("127.0.0.1", PORT), handler)
    except OSError as exc:
        print("端口 %s 被占用，启动失败：%s" % (PORT, exc))
        return
    print("已启动：http://127.0.0.1:%s 目录：%s" % (PORT, BASE_DIR))
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        httpd.server_close()


if __name__ == "__main__":
    main()
