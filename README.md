# 集结点 RALLY POINT · 战队站

> 《战术小队 SQUAD》战队官网：招新报名 + 队员/行动管理 + 自家工具。
> 军事文件风，手机优先，带音效与动效。**静态可看，动态可收。**

**公网地址：https://ccz1442.github.io/rally-point/** （GitHub Pages 静态版）
**本机全功能：http://127.0.0.1:8787** （`node server\server.mjs` 后打开，带报名入库与管理台）

---

## 30 秒跑起来

```powershell
cd G:\AIX\ASDO
node server\server.mjs
```

打开：

| 地址 | 是什么 |
|---|---|
| http://127.0.0.1:8787 | 战队站首页 |
| http://127.0.0.1:8787/join.html | 报名表 |
| http://127.0.0.1:8787/admin.html | 管理台 |
| http://127.0.0.1:8787/tools/mortar.html | FUZISO 迫击炮计算器 |

管理令牌：`data\admin-token.txt`（首次启动自动生成）。手机同 Wi-Fi 访问用 `http://<本机IP>:8787`。

没有 Node 也能看：直接用浏览器打开 `site\index.html`（报名会自动降级成「报名卡」，可复制发给队长）。

---

## 目录

```
ASDO\
├─ PLAN.md               设计与落地决策（先读）
├─ README.md             你在看的
├─ site\                 可直接静态发布的站点（GitHub Pages 发的就是这个）
│  ├─ index.html         首页
│  ├─ join.html          报名表
│  ├─ admin.html         管理台
│  ├─ 404.html
│  ├─ tools\mortar.html  FUZISO 迫击炮计算器（原样搬入，来自 G:\AIX\FUZISO）
│  └─ assets\
├─ server\server.mjs     Node 22 零依赖后端（node:sqlite）
├─ data\                 rally.db（数据）+ admin-token.txt（令牌）——不进仓库
└─ tools\                素材生成 / 截图 / 端到端验收脚本
```

---

## 改成你的

### 1. 换名字、群号、社交链接

只改一个文件：`site\assets\js\brand.js`

```js
window.BRAND = {
  cn: "集结点", en: "RALLY POINT", ...
  qqGroup: "",     // 填了就会出现在「联系」里，空着显示 TBA
  discord: "", bilibili: "", douyin: "", email: ""
};
```

改完刷新即可，全站导航、页脚、报名卡、OG 文案跟着变（HTML 里的静态文案需要手动搜一遍旧名）。

### 2. 改编制人数 / 小队

`site\index.html` 里搜 `squads`，每张卡片是手动写的（ALPHA / BRAVO / CHARLIE / DELTA / 指挥组），改「已编 7/9」「缺 2 人」和进度条 `style="right:22%"`。
`server\server.mjs` 里改 `seats: 39` 与首次示例数据。

### 3. 管理台

1. 打开 `/admin.html`，粘贴 `data\admin-token.txt` 里的令牌
2. 四个页签：报名审核 / 队员名册 / 行动排期 / 导出备份
3. 首次启动写入了示例名册与行动；正式使用前点「清空示例数据」，再录真实队员
4. 每周点一次「导出报名 CSV」+ 复制一份 `data\` 文件夹

### 4. 换音效

`tools\make_assets.py` 里改参数，然后：

```powershell
python tools\make_assets.py
```

全部程序合成（numpy → mp3），无版权问题。

---

## 发布到公网

### A. GitHub Pages（已发布，零成本）

仓库：`https://github.com/ccz1442/rally-point`，`gh-pages` 分支 = `site\` 的内容。

更新：

```powershell
# 把 site\ 复制到一个临时目录，推 gh-pages
$tmp="$env:TEMP\rp-pages"; Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
Copy-Item site $tmp -Recurse
cd $tmp; git init -b gh-pages; git add -A; git commit -m "deploy"
git remote add origin https://github.com/ccz1442/rally-point.git
git push -f origin gh-pages
```

> 静态版没有后端：报名会降级成「报名卡」，管理台登录会失败。要真收报名，用 B 或 C。

### B. 自家电脑 + 内网穿透（招新期够用）

```powershell
node server\server.mjs
# 另开一个窗口，装 cloudflared 后：
cloudflared tunnel --url http://127.0.0.1:8787
```

会得到一个 `https://xxxx.trycloudflare.com` 的公网地址，能报名、能管理。**电脑关机就断。**

### C. 域名 + VPS（正式方案）

1. 买域名（¥60/年左右）+ 香港/新加坡 VPS（¥30–60/月，免备案）
2. 装 Node 22，把整个项目传上去
3. `node server/server.mjs`，用 systemd / pm2 守护
4. Nginx 反代 + Let's Encrypt 证书
5. 域名解析到 VPS，改 `site\*.html` 里的 canonical / og:url / sitemap

国内访问要求高再考虑国内云 + ICP 备案（2–3 周）。

---

## 验收（每次改完跑一遍）

```powershell
node server\server.mjs                  # 起服务
python tools\shot.py                    # 桌面 + 手机截图 → tools\_shots\
python tools\e2e.py                     # 报名在线 + 静态降级两条链路
python tools\verify_public.py           # 公网版：页面/资源/SEO/手机布局/报名降级
```

`tools\e2e.py` 需要静态服务在 8799：

```powershell
cd site; python -m http.server 8799 --bind 127.0.0.1
```

### 2026-12-09 实测结果

| 项 | 结果 |
|---|---|
| 公网首页 / 报名 / 管理 / 计算器 / sitemap / robots / manifest / OG / 音频 | 全部 HTTP 200 |
| 公网控制台错误、失败请求 | 0 |
| 手机 390×844 横向溢出 | 0px，报名页单列 354px |
| 公网报名（静态版） | 正确降级为「报名卡」并可复制 |
| 本机报名入库 | `POST /api/applications` → 201，后台可见 |
| 管理台鉴权 | 无令牌 401，错格式 400 |
| 名册 / 行动 CRUD | 增删改全部通过 |
| CSV 导出 | 200，带 BOM，Excel 直接打开 |

---

## 安全与底线

- 不收集身份证、手机号；报名只落本机 `data\rally.db`
- 管理令牌只存 `sessionStorage`，关标签页即失效
- 同 IP 报名限 5 次/小时，登录限 20 次/10 分钟
- 不做外挂：工具只做「人看人算」，不读内存、不注入、不自动操作
- 页脚保留非官方声明：与 Offworld Industries / 腾讯无关

## 技术栈

原生 HTML/CSS/JS（无构建、无 npm 包、无 CDN）+ Node 22 `node:sqlite` + 程序合成音效。
十年后还能直接打开。
