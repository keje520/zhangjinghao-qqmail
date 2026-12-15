# QQ邮箱仿站（高级网页设计I 三级项目）

> 作者：张景皓　学号：24001010227　班级：2 班　完成时间：2026-03-12
>
> 参考对象：QQ邮箱网页版（登录页、收件箱页）　端：PC 端　后端路径：路径 C（本地 JSON + 封装的 API 模块）

## 一、项目概况

本项目使用 **原生 HTML5 + CSS3 + ES6**（不依赖 Vue / React / jQuery / Bootstrap，无任何 CDN 资源）实现一个可交互的邮件类网站，包含登录、注册、收件箱、邮件详情、写信、通讯录、个人中心共 7 个前台页面。

页面结构、配色、图标与交互均参考 QQ 邮箱，登录页与收件箱页为高精度还原页；所有图片、图标、字体均为本地资源（`images/` 下的 SVG 图标库与手绘插画，无外链）。

演示账号：`2157132028@qq.com`　密码：`123456`（图形验证码以页面显示为准）

## 二、技术架构

| 层次 | 实现方式 |
| --- | --- |
| 结构层 | HTML5 语义化标签，每页含页头、主体、页脚，统一 viewport |
| 样式层 | 单一外部样式 `css/zhangjinghao.css`，Flex + Grid 布局，CSS 变量统一配色 |
| 行为层 | 原生 ES6（`const/let`、箭头函数、Promise、async/await、模板字符串） |
| 数据层 | `data/*.json` 作为初始数据，`js/zhang_api.js` 封装为统一响应格式的异步接口，写入 localStorage 持久化 |
| 鉴权 | 登录返回 token 存入 localStorage / sessionStorage，页面头部统一拦截，未登录跳转登录页 |
| 图标 | 本地 SVG Sprite（`images/zhang_icons.svg`），`<use>` 引用，共 30+ 个图标 |
| 动效 | Canvas 粒子、CSS transition、CSS animation、骨架屏、打字机效果 |

目录结构：

```
qqmail/
├── index.html          登录页（一级，高精度还原）
├── register.html       注册页
├── mail.html           收件箱 / 列表页（二级）
├── detail.html         邮件详情页（三级，URL 传参）
├── compose.html        写信页
├── contacts.html       通讯录
├── profile.html        个人中心
├── start.bat           一键启动本地服务器
├── README.md
├── agents.md           项目规范（命名 / 目录 / 代码风格）
├── css/
│   └── zhangjinghao.css
├── js/
│   ├── zhang_api.js        数据与接口层（统一响应、登录鉴权、CRUD、分页搜索）
│   ├── zhang_common.js     公共工具、侧边栏、弹窗、轻提示、验证码
│   ├── zhang_login.js      登录页
│   ├── zhang_register.js   注册页
│   ├── zhang_mail.js       收件箱
│   ├── zhang_detail.js     邮件详情
│   ├── zhang_compose.js    写信
│   ├── zhang_contacts.js   通讯录
│   └── zhang_profile.js    个人中心
├── data/
│   ├── zhang_mails.json    邮件数据（30 封，含收件箱 / 已发送 / 草稿 / 已删除 / 垃圾箱）
│   └── zhang_contacts.json 通讯录数据（8 位联系人）
├── images/
│   ├── zhang_icons.svg     本地图标库
│   └── zhang_bird.svg      登录页手绘飞鸟插画
├── docs/
│   └── 接口文档.md
└── shots/                  运行截图
```

## 三、本地运行

项目使用 `fetch` 加载 JSON，**必须通过本地服务器打开**，直接双击 HTML 会因浏览器安全策略导致数据加载失败。

固定访问地址：**http://127.0.0.1:8123/index.html**（端口固定为 8123，`server.py` 已关闭缓存，改代码刷新即生效）

方式一（推荐）：双击 `start.bat` 或桌面上的「QQ邮箱（本地）」快捷方式，脚本会在后台拉起服务并打开页面。

开机自启：已创建启动项「QQ邮箱本地服务」，登录 Windows 后服务自动在后台运行，直接访问上面的地址即可，无需再开任何窗口。

服务实现：`server.py`（基于 `http.server`，绑定 127.0.0.1:8123，日志写入 `server.log`）。若端口被占用，日志中会给出提示。

方式二：在 VS Code 中安装 Live Server 插件，右键 `index.html` → Open with Live Server。

方式三：命令行执行：

```bash
cd qqmail
python -m http.server 8123
```

然后访问 `http://127.0.0.1:8123/index.html`。

## 四、功能清单

### 1. 登录 / 注册
- 账号格式校验（QQ 号 / 邮箱 / 手机号）、密码长度校验、图形验证码（Canvas 绘制，点击刷新）
- QQ 扫码 / 微信扫码登录面板（演示），一键模拟扫码登录
- “下次自动登录”：勾选写入 localStorage，不勾选写入 sessionStorage
- 注册页 QQ 号自动生成邮箱、密码强度条、两次密码一致性校验、协议勾选校验
- 密码使用 SHA-256 加密后存储，不保存明文

### 2. 收件箱
- 数据由 JSON + 接口驱动渲染，支持收件箱 / 星标 / 已发送 / 草稿箱 / 已删除 / 垃圾箱切换
- 关键词搜索（防抖 + 搜索历史 localStorage + 回车搜索 + `/` 聚焦）
- 按月份筛选、每页 12/20 条切换、紧凑模式、分页
- 多选、全选 / 半选、批量删除、批量举报、全部已读、标记已读 / 未读
- 单封星标、重要邮件与附件标记、未读数角标、骨架屏加载

### 3. 邮件详情
- 通过 `detail.html?id=xxx` 传参，用 `URLSearchParams` 解析后调用详情接口
- 发件人信息、正文、附件列表、附件预览与下载（生成演示文件）
- 星标、删除、转发、快捷回复（Ctrl + Enter 发送）
- AI 智能摘要（打字机输出，纯前端演示，不暴露任何密钥）
- 同发件人其他邮件推荐

### 4. 写信
- 收件人联想（读取通讯录）、抄送 / 密送、格式工具栏（加粗、斜体、下划线、列表、引用、链接）
- 附件选择（最多 5 个、20MB 限制）、存草稿、舍弃、发送校验
- AI 写信助手：根据主题生成正文（前端演示）
- 发送成功后写入“已发送”并在列表置顶

### 5. 通讯录 / 个人中心
- 通讯录：分组筛选、搜索、新增（表单校验、邮箱去重）、删除、一键发邮件
- 个人中心：资料编辑、头像上传（本地转 DataURL）、修改密码（校验原密码）、登录保护开关、存储空间统计（进度条动画）、清理已删除邮件、退出登录、恢复演示数据

### 6. 交互与动画（对应实验要求）

| 类型 | 实现 | 位置 |
| --- | --- | --- |
| JS | 选项卡 | 登录页三种登录方式、个人中心三个 Tab |
| JS | 搜索过滤 + 防抖 | 收件箱、通讯录 |
| JS | 本地存储 | 登录态、搜索历史、列表偏好、星标 / 邮件数据 |
| JS | 表单校验 | 登录、注册、写信、修改密码、新增联系人 |
| JS | 分页 / 多选批量操作 | 收件箱 |
| JS | 滚动监听 | 详情页返回顶部按钮 |
| 动画 | Canvas 粒子 | 登录页背景（requestAnimationFrame） |
| 动画 | CSS transition | 卡片悬停、按钮、下拉菜单 |
| 动画 | CSS animation | 骨架屏微光、星标弹跳、Toast、扫码线、打字光标 |

## 五、数据与接口

统一响应格式：

```json
{ "code": 0, "message": "ok", "data": {} }
{ "code": 401, "message": "未登录", "data": null }
```

接口清单（详见 `docs/接口文档.md`）：

| 接口 | 方法 | 路径（模块方法） | 说明 |
| --- | --- | --- | --- |
| 列表 | GET | `listMails({folder,page,size})` | 分页列表，返回 total / pages / counts |
| 详情 | GET | `getMail(id)` | 按 id 返回单条数据 |
| 搜索 | GET | `listMails({kw})` | 关键词过滤并分页 |
| 登录 | POST | `login(account,password)` | 返回 token 与用户信息 |
| 注册 | POST | `register(payload)` | 校验账号唯一性 |
| 发送 | POST | `sendMail(payload)` | 写入已发送 |
| 存草稿 | POST | `saveDraft(payload)` | 新建或更新草稿 |
| 删除 | DELETE | `deleteMails(ids)` | 移入已删除 / 彻底删除 |
| 星标 | PUT | `toggleStar(id)` | 切换星标状态 |
| 通讯录 | GET/POST/DELETE | `listContacts / addContact / deleteContact` | 通讯录 CRUD |
| 统计 | GET | `statOverview()` | 个人中心存储统计 |

> 路径 C 说明：接口层以 `js/zhang_api.js` 模拟后端，返回结构与真实 RESTful 接口一致，后续接入真实后端只需替换该文件的实现。

## 六、运行截图

| 登录页 | 收件箱 |
| --- | --- |
| ![登录页](shots/login.png) | ![收件箱](shots/mail.png) |

| 邮件详情 | 写信 |
| --- | --- |
| ![详情](shots/detail.png) | ![写信](shots/compose.png) |

| 通讯录 | 个人中心 |
| --- | --- |
| ![通讯录](shots/contacts.png) | ![个人中心](shots/profile.png) |

## 七、说明

- 项目为课程练习作品，界面参考 QQ 邮箱，未使用其任何图片、字体或代码资源。
- 侧边栏“文件云盘 / 日历 / 记事本 / 每日悦读 / VIP 会员”为界面对应入口，点击会给出演示提示；邮件核心功能均已实现并可操作。
- 所有数据保存在浏览器 localStorage，点击“个人中心 → 安全设置 → 恢复演示数据”可恢复初始状态。
