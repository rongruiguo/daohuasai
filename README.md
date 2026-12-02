# 刀画数字档案 · 项目说明

> 非遗刀画「项目级素材库 / 资料库 / 档案库」课程演示版本。
> 纯前端 + 一个本地代理脚本 + DeepSeek 大模型接口，**不需要数据库、不需要框架、不需要构建工具**。

---

## 一、这个项目做了什么

把刀画作品整理成一套可检索、可讲解、可长期保存的数字档案，包含四个页面：

| 页面 | 文件 | 主要功能 |
| --- | --- | --- |
| 首页 | `index.html` | 品牌首屏、数据概览、精选作品、题材分类入口、AI 问答入口、项目说明 |
| 作品库 | `works.html` | 作品卡片网格、题材筛选、关键词搜索（实时）、排序、空状态、结果计数 |
| 作品详情 | `detail.html?id=xxx` | 大图 + 点击放大、档案信息表、作品简述、技法要点、关键词跳转、上下篇、同题材推荐 |
| 智能问答 | `chat.html` | 接入 DeepSeek、流式输出、档案检索增强（RAG）、回答附「参考档案」、离线演示兜底 |

**需求对照：**

- ✅ 导航跳转：四个页面顶部导航共用一套结构，当前页有高亮下划线
- ✅ 作品卡片展示：3 列网格，固定 4:5 画幅，悬停有轻微位移与放大
- ✅ 图片点击放大预览：自研灯箱组件（`common.js` 里的 `Lightbox`），支持 Esc 关闭、左右切换、点遮罩关闭
- ✅ 按分类筛选：五个题材胶囊，带每类作品数量
- ✅ 关键词搜索：标题、作者、年代、材质、技法、标签、描述全字段匹配，命中词高亮
- ✅ 接 DeepSeek：前端 `fetch` + 流式解析，服务端 `server.js` 代理解决跨域
- ✅ 数据内置：`assets/js/data.js`，12 件作品，复制即跑
- ✅ 国风简约：宣纸底 `#f6f1e7`、墨色字、朱红 `#9c2f22`、宋体标题、细线分隔、印章元素

---

## 二、目录结构

```
刀画数字档案/
├── index.html              首页
├── works.html              作品库（列表 + 筛选 + 搜索）
├── detail.html             作品详情（按 ?id= 取值）
├── chat.html               智能问答
├── server.js               本地静态服务 + DeepSeek 代理（零依赖）
├── package.json            npm start 入口（Node ≥ 18）
├── netlify.toml            Netlify 部署配置（发布目录 / 函数目录）
├── netlify/functions/      线上接口（Serverless 函数，本地运行时用不到）
│   ├── chat.mjs           POST /api/chat   转发 DeepSeek（流式透传）
│   └── health.mjs         GET  /api/health 健康检查
├── render.yaml             Render 部署配置（备用方案，未采用：该平台现要求绑卡验证）
├── .gitignore              忽略 node_modules / .env 等
├── README.md               本文件
└── assets/
    ├── css/
    │   └── style.css       全站样式，按功能分 10 个小节，带注释
    └── js/
        ├── data.js         作品数据 + 分类（改这里就能换数据）
        ├── common.js       公共工具：占位图生成、灯箱、检索函数
        ├── home.js         首页渲染
        ├── works.js        列表页：筛选 / 搜索 / 排序
        ├── detail.js       详情页渲染
        └── chat.js         问答页：配置、检索、请求、流式渲染
```

**加载顺序固定为：`data.js` → `common.js` → 页面自己的 js**。因为后两个依赖 `KNIFE_WORKS` 和 `CoverPainter`。

---

## 三、运行步骤

### 方式 A：完整模式（推荐，能用 AI 问答）

前置条件：装了 Node.js（18 以上，`node -v` 能输出版本号即可）。

```bash
# 1. 进入项目目录
cd 刀画数字档案

# 2. 启动服务（零依赖，不用 npm install）
node server.js

# 3. 浏览器打开
#    http://127.0.0.1:5173
```

终端会打印：

```
========================================================
  刀画数字档案 · 本地服务已启动
========================================================
  页面地址：  http://127.0.0.1:5173
  问答代理：  POST /api/chat  ->  api.deepseek.com
```

然后到「智能问答」页，右侧「模型设置」填入 DeepSeek API Key，点「保存设置」，即可在线提问。

> 也可以不填 Key：页面会自动进入**离线演示模式**，用本地档案拼出答案，功能链路照样完整。

### 方式 B：纯静态预览（只看页面，不接大模型）

直接双击 `index.html` 即可浏览首页、作品库、详情页。
但**问答页在 `file://` 下只能离线演示**——浏览器会拦截对 `api.deepseek.com` 的跨域请求。

### 端口被占用怎么办

```bash
# macOS / Linux
PORT=5174 node server.js

# Windows PowerShell
$env:PORT=5174; node server.js
```

---

## 三·五、线上部署（Netlify，已上线）

线上地址：**https://daohuasai.netlify.app**

### 本地和线上的差别

本地靠 `server.js` 起服务、代理 `/api/chat`；线上没有 Node 常驻进程，
同样的事由 `netlify/functions/` 下的两个 Serverless 函数接手，路径不变，
所以前端代码一行都不用改：

| 能力 | 本地 | 线上 |
| --- | --- | --- |
| 静态页面 | `server.js` 直接读文件 | Netlify CDN |
| `POST /api/chat` | `server.js` 转发 | `netlify/functions/chat.mjs` |
| `GET /api/health` | `server.js` 返回 | `netlify/functions/health.mjs` |

### 部署方式（三选一）

**方式 1：Netlify 页面 + GitHub（推代码自动部署，推荐）**

1. 登录 app.netlify.com → Add new site → Import an existing project → GitHub
2. 授权后选仓库 `rongruiguo/daohuasai`，分支 `main`
3. 构建设置会被 `netlify.toml` 自动填好（发布目录 `.`、函数目录 `netlify/functions`）
4. 点 Deploy，之后每次 `git push` 都会自动重新部署

**方式 2：命令行（改完代码立即上线）**

```bash
npm i -g netlify-cli
netlify login
netlify deploy --prod --dir . --functions netlify/functions
```

**方式 3：手动上传（注意函数会丢）**

控制台拖拽上传 zip 只会发布静态文件，`/api/*` 会 404。
要带函数必须走方式 1 或方式 2。

### 配 DeepSeek Key（两种，任选）

- **平台环境变量（推荐）**：Site configuration → Environment variables →
  新增 `DEEPSEEK_API_KEY`，值填 `sk-xxxx`，Scope 选 All → 保存后
  在 Deploys 里点 Trigger deploy 重新部署一次。
  之后 `/api/health` 会返回 `serverKey: true`，问答页自动进在线模式，前端不用填 Key。
- **页面临时填**：打开问答页 → 右侧「模型设置」填入 Key，存在浏览器本地，
  只对当前浏览器有效，适合临时演示。

> Key 只在服务端使用，`/api/health` 只返回"有没有配"，不会把 Key 发到前端。



### 1. 拿 Key

到 DeepSeek 开放平台控制台创建 API Key（形如 `sk-xxxx`），充值后即可调用。
本项目用的是 `POST https://api.deepseek.com/chat/completions`，兼容 OpenAI 的 Chat Completions 格式。

### 2. 前端怎么调（核心代码，`assets/js/chat.js`）

```js
const res = await fetch('/api/chat', {          // 注意：不是直连 api.deepseek.com
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': 'Bearer ' + config.apiKey
  },
  body: JSON.stringify({
    model: config.model,          // deepseek-chat / deepseek-reasoner
    messages: messages,           // [system(含档案资料), ...最近几轮]
    stream: true,
    temperature: 0.6,
    max_tokens: 800
  })
});

// 流式解析 SSE：每行以 "data:" 开头，最后一条是 data: [DONE]
const reader = res.body.getReader();
const decoder = new TextDecoder('utf-8');
let buffer = '', full = '';
while (true) {
  const chunk = await reader.read();
  if (chunk.done) break;
  buffer += decoder.decode(chunk.value, { stream: true });
  const lines = buffer.split('\n');
  buffer = lines.pop();
  for (const line of lines) {
    if (!line.startsWith('data:')) continue;
    const payload = line.slice(5).trim();
    if (payload === '[DONE]') continue;
    const json = JSON.parse(payload);
    const delta = json.choices?.[0]?.delta;
    if (delta?.content) { full += delta.content; render(full); }
  }
}
```

### 3. 服务端怎么转发（`server.js`）

```js
const upstream = await fetch('https://api.deepseek.com/chat/completions', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'Authorization': auth },
  body: JSON.stringify(payload)
});

// 状态码和 content-type 原样返回，body 逐块 pipe 给浏览器，流式不丢
res.writeHead(upstream.status, { 'Content-Type': upstream.headers.get('content-type') });
Readable.fromWeb(upstream.body).pipe(res);
```

---

## 五、跨域问题：原因与三种解法

### 为什么会跨域

浏览器有**同源策略**：页面在 `http://127.0.0.1:5173`，请求 `https://api.deepseek.com`，协议、域名、端口三项都不同，属于跨域。
DeepSeek 的响应头里没有 `Access-Control-Allow-Origin`，浏览器在**收到响应后**把内容拦掉，控制台报：

```
Access to fetch at 'https://api.deepseek.com/chat/completions' from origin
'http://127.0.0.1:5173' has been blocked by CORS policy:
No 'Access-Control-Allow-Origin' header is present on the requested resource.
```

注意：**这是浏览器行为，不是接口坏了**。用 Postman / curl 请求同一个地址是通的，因为命令行没有同源策略。

### 解法对比

| 方案 | 做法 | 优点 | 缺点 | 本项目 |
| --- | --- | --- | --- | --- |
| **① 本地代理（推荐）** | 页面请求同源的 `/api/chat`，由 Node 服务转发到 DeepSeek | 一行命令启动，无额外依赖；Key 可以不暴露在前端；流式可用 | 需要本机装 Node | ✅ 已内置 `server.js` |
| ② 后端代理 | 用 Spring Boot / Flask / Express 写一个转发接口 | 生产环境标准做法，可加鉴权、限流、日志 | 要另起一套后端 | 课程后期可替换成这个 |
| ③ 部署平台代理 | Vercel / Cloudflare Workers / Nginx 反代 `/api/*` | 上线即用，不占本机 | 需要部署配置 | 上线时用 |
| ④ 关掉浏览器安全策略 | Chrome 启动加 `--disable-web-security` | 立刻能通 | 极不安全，不能写进交付；其他人电脑上无效 | ❌ 不采用 |

### 一句话总结答辩话术

> 前端不直连大模型，所有请求走同源的 `/api/chat`，由本机 Node 代理转发。这样既绕开了浏览器的同源策略，也让 API Key 不必写死在页面里。

---

## 六、真实图片（已替换）

本项目已把 12 件作品全部换成**刘书妤的原作翻拍**，图片放在 `assets/images/kn-01.jpg` ~ `kn-12.jpg`，`data.js` 里每件作品都有 `image` 字段，页面上不再出现「示例图 · 待替换」的占位图。

12 件作品的编号按创作时间排序（落款取自画面右下角或下缘）：

| 编号 | 作品 | 年代 | 题材 |
| --- | --- | --- | --- |
| kn-01 | 捧花的小仓鼠 | 2023.6.18 | 动物萌宠 |
| kn-02 | 蓝色小怪兽 | 2024.5.5 | 卡通创想 |
| kn-03 | 圣诞小狗 | 2024.12.22 | 动物萌宠 |
| kn-04 | 薯条小鸡 | 2025.3.4 | 动物萌宠 |
| kn-05 | 云山飞瀑 | 2025.5.31 | 山水风景 |
| kn-06 | 一朵玫瑰 | 2025.8.5 | 花卉静物 |
| kn-07 | 树下的小狐狸 | 2025.9.19 | 动物萌宠 |
| kn-08 | 背带裤小鸡 | 未署年月（归 2025） | 动物萌宠 |
| kn-09 | 荷 | 未署年月（归 2025） | 花卉静物 |
| kn-10 | 秋涧 | 2026.1.25 | 山水风景 |
| kn-11 | 窗前花影 | 2026.1.29 | 花卉静物 |
| kn-12 | 气球与单车 | 2026.4.14 | 城市小景 |

原照多为 1280×1706 竖图，已统一压到长边 1200px、质量 82，单张 120–280KB，12 张合计约 2.1MB。

### 再加新作品时的两步

**第 1 步：把图片放进 `assets/images/`**，命名沿用 `kn-13.jpg` 这类英文小写编号。

**建议规格**：宽度 1000–1600px，JPG 质量 80，单张控制在 300KB 以内。比例不是 4:5 也能用，页面会 `object-fit: cover` 裁切，但主体可能被裁到边缘，拍摄时尽量留白。

**第 2 步：在 `data.js` 里加一条作品**，关键是 `image` 字段：

```js
{
  id: 'kn-13',
  title: '新作品名',
  category: '动物萌宠',        // 必须是 KNIFE_CATEGORIES 里已有的 key
  author: '刘书妤',
  year: '2026',
  // …其他字段…
  image: 'assets/images/kn-13.jpg'
}
```

`common.js` 里的 `CoverPainter.getImage()` 会先看 `image`，有就用真图，没有才画占位图。

### 常见坑

- **路径写错**：必须是相对 `index.html` 的路径，`assets/images/xxx.jpg`，不要写 `C:\...`
- **文件名带空格或中文**：部分服务器对 URL 编码处理不一致，建议全用英文小写 + 连字符
- **换完刷新还是旧图**：浏览器缓存，`Ctrl + F5` 强刷
- **图片太大导致滚动卡顿**：批量压到 300KB 以内，列表页已经用了 `loading="lazy"` 懒加载

---

## 七、修改数据的教程

### 新增一件作品

在 `data.js` 的 `KNIFE_WORKS` 数组末尾追加一个对象：

```js
{
  id: 'kn-13',                         // 唯一，不能和已有重复
  title: '江畔初雪',
  category: '雪景',                     // 必须是 KNIFE_CATEGORIES 里已有的 key
  author: '佚名',
  year: '2024',
  size: '70 × 90 cm',
  material: '布面油画',
  technique: ['刀刮留白', '干擦'],
  tags: ['江畔', '初雪', '晨'],
  description: '两三句话，说明画面内容和处理方式。',
  highlights: ['第一条技法要点', '第二条', '第三条'],
  source: '征集入藏',
  condition: '保存完好',
  palette: ['#33454e', '#e2e6e3', '#8fa3a8'],   // 换真图后可删
  featured: false                                // true 会出现在首页精选
}
```

保存后刷新页面即可，**首页统计、分类数量、筛选结果都会自动更新**，不需要改任何模板。

### 新增一个题材分类

1. 在 `KNIFE_CATEGORIES` 里加一项：`{ key: '书法', desc: '……' }`
2. 给作品对象的 `category` 改成这个 key
3. 分类卡片、筛选胶囊会自动多出来一项

### 改配色 / 字体

打开 `assets/css/style.css` 最上面的 `:root`：

```css
--paper: #f6f1e7;    /* 底色，改成冷灰就是另一种气质 */
--accent: #9c2f22;   /* 主色（朱红），按钮、标题、印章都跟着变 */
--serif: "Noto Serif SC", "Songti SC", "SimSun", serif;
```

只改这几个变量，整站风格统一变化，不用逐条找颜色。

---

## 八、常见问题

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| 页面白屏、控制台 `KNIFE_WORKS is not defined` | `data.js` 没加载成功，多半是路径写错 | 检查 `<script src>` 路径大小写 |
| 问答报 `Failed to fetch` | 没启动 `server.js`，或端口不对 | 用 `node server.js` 启动后访问它给的地址 |
| 报 404（接口） | 用了 VSCode Live Server 等静态服务器，没有 `/api/chat` | 改用 `node server.js` |
| 报 401 | Key 错误或过期 | 重新填 Key；确认没有多余空格 |
| 报 402 | 账户余额不足 | 到控制台充值 |
| 报 429 | 请求太频繁 | 等几秒再发 |
| 端口占用 | 5173 被别的程序占了 | `PORT=5174 node server.js` |
| 图片不显示 | 路径不对 / 文件名大小写不一致 | Windows 不区分大小写，Linux 服务器区分，统一用小写 |

---

## 九、答辩演示脚本（约 3 分钟）

1. **首页（30s）**：讲定位——"三库合一"，统计数字是从数据里实时算的，不是写死的。
2. **作品库（40s）**：点「动物萌宠」胶囊 → 结果只剩 5 件；搜索框输入「绒毛」→ 命中标签与描述，关键词变红；点「清除筛选」回到全部。
3. **详情页（40s）**：点开《气球与单车》→ 点大图放大看落款「刘书妤 2026.4.14」→ 讲档案字段（来源、保存状况）和三条技法要点 → 点标签「黄昏」跳回列表搜索。
4. **问答页（60s）**：先不填 Key 演示离线模式，说明"检索 → 拼提示词 → 作答 → 附出处"的链路；再填 Key 演示真实流式输出。
5. **收尾（30s）**：讲跨域为什么必须走代理，以及后续接数据库、对象存储的方向。

> 演示前把 Key 填好并提问一次，确认网络可用；没网就用离线模式，不影响流程完整性。

---

## 十、本方案的局限

1. **数据在 JS 文件里**：12 件作品没问题，上千件就会让 `data.js` 变成几 MB，首屏加载明显变慢；也没有分页、增量加载。
2. **检索很粗**：用的是「2 字切词 + 字符串包含」，同义词（"留白" vs "刮白"）、错别字、语义相近的问题都命中不了。
3. **没有真正的数据库**：改数据要改代码、要重新部署；多人协作会互相覆盖；没有版本历史和权限控制。
4. **图片没有资产管理**：真实项目里一张高清扫描件可能几十 MB，需要缩略图、多分辨率、EXIF、版权信息，现在只是原图直出。
5. **Key 在前端**：虽然只存 `localStorage`，但仍是"用户自己的 Key"模式；正式对外服务必须把 Key 收到服务端，并加登录、限流、计费。
6. **无鉴权、无后台**：谁打开页面都能看全部数据，没有"内部档案 / 公开素材"的分级。
7. **单机代理**：`server.js` 只监听 `127.0.0.1`，不能直接部署到公网；也没有并发控制、超时重试、日志落盘。
8. **没有测试与监控**：纯手工验证，接口挂了只能靠用户反馈。

---

## 十一、后续做大批量数据的方向

按"先解决存得下，再解决查得快，最后解决用得好"的顺序推进：

### 1. 存储分层

| 层 | 存什么 | 选型建议 |
| --- | --- | --- |
| 对象存储 | 原图、高清扫描件、视频、修复过程记录 | 阿里云 OSS / 腾讯云 COS / MinIO（私有化）；按 `作品ID/年份/文件名` 分目录 |
| 关系库 | 作品元信息、作者、分类、来源、保存状况、版权 | MySQL / PostgreSQL；一张 `works` 主表 + `authors` / `categories` / `techniques` 关联表 |
| 检索库 | 全文检索、标签组合筛选 | Elasticsearch / OpenSearch；中文分词用 IK，字段按"标题加权 > 标签 > 描述"设 boost |
| 向量库 | 语义检索、以图搜图 | Milvus / pgvector；图片用 CLIP 出向量，文本用 embedding |
| 缓存 | 热门列表、详情页 | Redis；列表接口缓存 5 分钟，详情缓存 1 小时 |

### 2. 数据模型建议

```
works(id, title, category_id, author_id, year, size, material,
      description, source, condition, copyright, cover_key, created_at)
work_images(id, work_id, object_key, width, height, type, sort)
work_techniques(work_id, technique_id)      -- 多对多
work_tags(work_id, tag_id)                  -- 多对多
authors(id, name, region, biography)
```

关键点：**图片存对象存储的 key，不存完整 URL**。换 CDN 域名时只改配置，不用刷库。

### 3. 检索升级

- 第一阶段：Elasticsearch 全文检索，解决"搜得准"
- 第二阶段：向量检索 + 关键词混合（Hybrid），解决"说法不一样也能搜到"
- 第三阶段：以图搜图（上传一张局部照片，找到同源作品），对非遗档案很有价值——可用于辨伪、溯源

### 4. 大模型侧升级

- 现在是"关键词粗筛 3 件 → 塞进提示词"，作品多了会塞不下
- 改成标准 RAG：文本切块 → embedding → 向量库召回 Top-K → 重排 → 拼提示词
- 加引用标注（回答里标 `[1][2]`，对应档案编号），可追溯性更强
- 把"技法词典"单独做成知识图谱，回答技法问题时更结构化

### 5. 工程与治理

- 后端换成 Spring Boot / FastAPI，接口统一 `/api/v1/*`，加 JWT 鉴权
- 图片上传走"客户端直传对象存储 + 服务端签名"，避免大文件过服务器
- 元数据录入做成后台表单 + 批量 Excel 导入，配审核流（录入 → 校对 → 发布）
- 备份：数据库每日全量 + binlog 增量，对象存储开跨区域复制
- 监控：接口耗时、失败率、模型 token 消耗，按天出报表

### 6. 展示层

- 列表改虚拟滚动 / 服务端分页，首屏只拉 20 条
- 详情页图片用 `srcset` 多分辨率 + WebP/AVIF，千件作品也能秒开
- 加"时间轴""地图分布""技法关系图"三个视图，把档案从"列表"变成"可探索的知识网络"

---

## 十二、声明

- 本项目为课程作业演示，12 件作品均为**刘书妤**（北方 · 吉大画室）的原作翻拍，署名与年代取自画面落款；两件未署年月的作品按画风归入 2025 年。
- 原画尺寸尚未丈量，故 `size` 字段统一标为「原画尺寸待丈量」。
- 作品版权归作者本人，展示与转载需经作者同意；引用真实作品前请确认授权来源。
