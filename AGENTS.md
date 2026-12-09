# 集结点 RALLY POINT · 工作区规则

> 工作区：`G:\AIX\ASDO` ｜ 项目：SQUAD 战队站（招新 + 管理）
> 用户：语音输入、句子短、有同音错字；要「能点开的东西」，文字不算交付。

## 这个区干什么

只干一件事：**战队站**。前端在 `site\`，后端在 `server\`，数据在 `data\`，素材生成脚本在 `tools\`。

## 目录

```
ASDO\
├─ PLAN.md            设计与落地决策（先读这个）
├─ README.md          怎么跑、怎么发、怎么换名、怎么备份
├─ site\              可直接静态发布的站点
│  ├─ index.html      首页
│  ├─ join.html       报名
│  ├─ admin.html      管理台
│  ├─ tools\mortar.html  FUZISO 迫击炮计算器（来自 G:\AIX\FUZISO）
│  └─ assets\         css / js / audio / img
├─ server\            Node 22 零依赖后端（node:sqlite）
├─ data\              rally.db + admin-token.txt（不进仓库）
└─ tools\             音效/OG 图生成脚本
```

## 红线

1. **不碰别的区**：`G:\AIX\FUZISO`、`E:\ZQXM`、`F:\UF1` 只读；要改先复制过来。
2. **不做外挂**：本站只做「人看人算」的辅助，不读游戏内存、不注入、不自动操作。
3. **不编游戏数值**：兵力/射程/半径这类数，必须来自 `FUZISO\10-知识\` 或官方；没出处就写「以游戏内为准」。
4. **不收集身份证/手机号**；报名数据只落本机。
5. **页脚保留非官方声明**：与 Offworld Industries / 腾讯无关。

## 怎么验

- 起服务：`node server\server.mjs`（默认 8787）
- 健康检查：`curl http://127.0.0.1:8787/api/health`
- 页面截图：`python tools\shot.py`（Playwright，桌面 + 手机）
- 完成门禁：说「好了」必须带 HTTP 200 或截图路径。

## 品牌改一处

`site\assets\js\brand.js` 里的 `BRAND` 对象：中文名、英文名、呼号、Slogan、群号、社交链接、编制数。改这里，全站跟着变。
