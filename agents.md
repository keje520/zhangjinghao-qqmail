# agents.md —— 项目规则

> 张景皓 / 24001010227 / 《高级网页设计I》三级项目
> 本文件用于约束本项目的命名、目录、代码风格与协作方式，后续维护须遵守。

## 一、命名约定

1. 所有 CSS 类名、id 使用 `zhang-` 前缀，例如 `.zhang-sidebar`、`.zhang-mail-row`、`#zhangSidebar`。
2. 所有 JS 变量、函数、常量使用 `zhang_` 前缀（模块内部私有变量除外），例如 `zhang_listMails`、`zhang_db`、`ZHANG_API`。
3. 数据表 / 数据文件以姓名拼音开头：`zhang_mails`、`zhang_contacts`、`zhang_users`。
4. localStorage 键统一使用 `zhang_` 前缀：`zhang_token`、`zhang_user`、`zhang_mail_db_v1`、`zhang_search_history`。
5. 文件、目录全部使用英文小写，多个单词用下划线或连字符，禁止中文文件名。

## 二、目录约定

```
css/      外部样式（全站唯一入口 zhangjinghao.css）
js/       公共脚本与页面脚本，按页面命名：zhang_<page>.js
data/     初始 JSON 数据（路径 C）
images/   本地图片与 SVG 图标库
docs/     接口文档等项目文档
shots/    运行截图
```

- 页面文件统一放在根目录，入口为 `index.html`。
- 不在项目中提交 `node_modules/`、`.env`、`*.log` 等无关文件。

## 三、代码风格

1. 使用 ES6+：`const` / `let`、箭头函数、Promise、async/await、模板字符串；不使用第三方框架与库。
2. 每个文件头部注释必须包含：文件路径、功能说明、作者、学号、时间。
3. 缩进 2 个空格，语句以分号结尾，字符串优先使用单引号（HTML 模板中按需使用反引号）。
4. 函数职责单一，命名使用动词开头：`renderList`、`bindEvents`、`handleDelete`。
5. DOM 查询统一走 `ZHANG_UI.qs / qsa`，事件统一使用 `addEventListener`，禁止行内 `onclick`。
6. 所有用户输入在插入 DOM 前必须经过 `ZHANG_UI.escape` 转义，防止 XSS。

## 四、接口与鉴权约定

1. 所有接口返回统一结构：`{ code, message, data }`，成功 `code = 0`，未登录 `code = 401`。
2. 需要登录的接口在实现内部调用 `zhang_checkAuth()`，未登录直接返回 401。
3. 页面级拦截统一在 `<head>` 中调用 `zhang_guard()`，跳转地址带 `redirect` 参数。
4. 新增接口时同步更新 `docs/接口文档.md`。

## 五、资源约定

1. 图片、图标、字体全部本地化，禁止 CDN、外链图片与在线字体。
2. 图标统一使用 `images/zhang_icons.svg` 中的 symbol，页面通过 `<svg><use href="...#i-xxx">` 引用。
3. 不使用带文字的截图充当页面图片，页面文字一律由 HTML + CSS 实现。

## 六、Git 提交约定

- 提交信息使用 Conventional Commits 前缀：`feat:`、`fix:`、`docs:`、`style:`、`refactor:`。
- 每完成一个可运行功能提交一次，禁止一次性提交全部代码。
