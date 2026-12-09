# 四六级学习台（cet-study）

个人学习项目：本地跑完整前后端 + SQLite，发布到 GitHub Pages 时自动切换为纯前端静态模式。

## 项目路径

```text
D:\工作\四六级\cet-study
```

## 双模式说明

| 模式 | 启动方式 | 数据层 | 用途 |
|---|---|---|---|
| 本地 API 模式 | `npm run dev` | Fastify + Prisma + SQLite（`apps/api/prisma/dev.db`） | 完整后端、导入词库、练数据库 |
| Pages 静态模式 | `npm run build:pages` | `public/data/seed.json`（core）+ `seed.advanced.json` + Dexie/IndexedDB | GitHub Pages 演示，无后端 |

前端通过 `VITE_STORAGE=api|browser` 选择 `ApiStore` 或 `BrowserStore`，页面代码不需要改。

### 词库分片（静态模式）

首屏只灌 core（基础 / 四级 / 六级 8,472 词，gzip 2.1 MB）；雅思 / 托福独有词放在
`seed.advanced.json`（5,224 词，gzip 498 KB），切到雅思/托福档、输入搜索词或点词库页的
「加载雅思 / 托福词库」按钮时才追加。API 模式数据全在 SQLite 里，不涉及分片。

## 常用命令

在 `D:\工作\四六级\cet-study` 下执行：

```bash
npm install                 # 安装依赖并生成 Prisma Client
npm run db:push             # 创建/同步 SQLite 表
npm run db:seed             # 从开源词库重建词库与题库
npm run export:seed         # 从 SQLite 导出 public/data/seed.json + seed.advanced.json
npm run smoke               # 静态数据冒烟测试
npm run typecheck           # 前后端类型检查
npm run dev                 # 同时启动 API(3000) 和 Web(5173)
npm run build               # 本地版构建
npm run build:pages         # Pages 静态版构建
npm run verify:ui           # UI 真实运行时验证（需先启动 dev 或 preview）
npm run db:clean-verify     # 清掉 verify:ui 写进 SQLite 的假复习记录
```

`verify:ui` 会自己拉起无头 Chrome，跑三组检查并截图到 `.verify-shots/`：

- 20 个路由的控制台错误扫描
- 23 个交互用例（点击、输入、交卷、提交对照等）的断言
- 移动端 390px 横向溢出检查

验证 Pages 版：

```bash
npm run preview -w apps/web -- --mode pages --port 4174
npm run verify:ui -- --base http://localhost:4174/cosy-s-cet-study
```

启动后打开：<http://localhost:5173/>

## Windows 双击脚本

Windows 下只需要一个 `start.bat`，双击即可。它会自动检查环境：缺依赖就安装，缺数据库就建库并导入词库，然后同时启动 API(3000) 和 Web(5173)。关掉窗口即停止服务。

| 用法 | 作用 |
|---|---|
| 双击 `start.bat` | 日常启动；首次运行会自动完成安装、建库、导入 |
| `start.bat reset` | 重建 SQLite 词库并重新导出 `seed.json`（**会清空学习记录**） |
| `start.bat build` | 构建 GitHub Pages 静态版到 `apps\web\dist` |
| `start.bat stop` | 停止占用 3000/5173 端口的本地服务 |
| `start.bat help` | 查看用法 |

> 脚本文件名和内容刻意用 ASCII，避免 Windows cmd 中文文件名/编码问题。

## 功能

18 个已上线模块，按「学习 → 技能训练 → 考试 → 数据」四组组织。

**词库按五档分级**：基础（高中及以前）/ 四级 / 六级 / 雅思 / 托福。一个词可同时属于多档（例如 `sustainable` 同属四级、六级、雅思、托福），
另用 `primaryLevel` 标出它**首次出现**的档位，界面上「仅本档新增」就是按这个字段过滤——
雅思档 7,279 词里只有 962 个是雅思新增，其余在四六级已经出现过。

### 学习

| 模块 | 说明 |
|---|---|
| 总览 | 今日目标环形进度、4 张指标卡、14 天趋势图、结果分布、词库分类 |
| 学习路径 | 模块地图 + GitHub 资源接入清单（含许可证与接入状态） |
| 背词卡 | 翻面回忆，认识 / 模糊 / 不认识三档，键盘 空格/R/1/2/3；可按档位筛复习队列 |
| 学习计划 | 选档位 + 30/60/90 天，按「剩余词数 ÷ 剩余天数」算每日配额，随进度滚动重算；含今日完成度、打卡日历、预计完成日。计划存在 `settings` 表，两种模式都持久化 |
| 词库浏览 | 搜索全库 13,696 词，五档分级筛选 + 「仅本档新增」开关，展开看搭配 / 辨析 / 近反义 / 英美音标 |
| 短语与搭配 | 23,337 条：204 条人工精选必背 + 雅思搭配库自动提取（动词短语 / 动词搭配 / 介词短语 / 固定搭配 / 过渡连接 / 习语） |
| 好句库 | 7,297 句，按 CEFR（A1–C2）和 19 个话题筛选，朗读整句；默认把 B1/B2 的实用句排前面 |
| 语法句式 | 12 个专题（时态 / 被动 / 定语从句 / 名词性从句 / 状语从句 / 非谓语 / 虚拟语气 / 倒装 / 主谓一致 / 情态动词 / 比较结构 / 介词搭配），每专题含要点、正误对比、配套练习 |

### 技能训练

| 模块 | 说明 | 依赖 |
|---|---|---|
| 打字听写 | 看词打字 / 听音拼写，Enter 检查，拼错自动进错词本 | SpeechSynthesis |
| 精听训练 | 逐句听写，0.6x / 0.8x / 1x 变速，逐词 LCS 比对命中率 | SpeechSynthesis |
| 阅读精读 | 粘贴任意英文，按全库 13,696 词词库标注生词 / 未收录 / 基础词，点词入库 | 本地词库索引 |
| 翻译训练 | 中译英（逐词对齐 + 关键词覆盖）/ 英译中（关键词覆盖），记录本地历史 | 词库例句 |
| 写作训练 | 议论文 / 图表 / 书信三类骨架 + 101 条作文万能句（6 类功能）+ 六项实时自查 | 词库拼写校验 |
| 发音跟读 | 标准音朗读、MediaRecorder 录音回放、语音识别逐词评分；不支持时降级自评 | Web Speech + MediaRecorder |

### 考试

| 模块 | 说明 |
|---|---|
| 模考中心 | 按档位从全库 13,696 词自动组卷（词义选择 / 拼写填空 / 听音写词），计时、答题卡、交卷判分、错题自动入库 |
| 模拟套卷 | 四级 / 六级各一套完整模拟卷：选词填空、仔细阅读、翻译、写作，含计时、客观题判分、逐题解析、参考译文与范文。**卷子按历年题型自建，不含真题原文** |
| 本地题库 | 45 道自建题（词汇辨析 / 固定搭配 / 语法），交卷自动判分并显示逐题解析 |
| 错词本 | 按错误次数排序，卡片式复习 |

### 数据

| 模块 | 说明 |
|---|---|
| 学习统计 | 4 指标卡、14 天堆叠柱状图、结果饼图、掌握进度、分类图、当前建议 |
| 设置与备份 | 数据模式、主题（跟随系统 / 浅色 / 深色）、JSON 备份导入导出、数据来源许可证表 |

### 技术要点

- **复习算法**：`ts-fsrs@5.4.2`（MIT）FSRS，前后端同构实现（`apps/web/src/data/srs.ts`、`apps/api/src/srs.ts`）
- **图表**：Apache ECharts 6 按需引入（Bar / Line / Pie + CanvasRenderer），`BaseChart.vue` 统一封装
- **双模式存储**：`StudyStore` 接口 + `ApiStore` / `BrowserStore`，页面代码不感知模式
- **词典索引**：`loadDict()` 直读 `public/data/seed.json` + `seed.advanced.json` 合并，模块级缓存，供阅读标注、自动组卷、语料抽取使用（这些模块本来就需要完整词表）
- **按词回写**：`recordWord(word, result)` 解决 seed id 与 SQLite 自增 id 不同源的问题
- **代码分割**：路由按需加载 + vendor 手动分包（vue / element-plus / echarts / vendor）
- **数据管线**：`scripts/build-library.mjs`（原始词表 → seed.json / seed.advanced.json / phrases.json / sentences.json）→ `scripts/import-words.ts`（两份 seed → SQLite）。单一事实来源是 seed 文件，避免两套解析逻辑分叉
- **内容库懒加载**：短语 / 好句 / 万能句不进 IndexedDB，`data/library.ts` 首次访问页面时才 fetch，首页不必为 3 MB 搭配库买单
- **词库分片懒加载**：`BrowserStore` 先灌 core，`loadAdvanced()` 幂等追加雅思/托福分片；分档计数与总量存的是全量值，界面数字不随分片加载变化
- **分级派生**：词表标签打底，CEFR 兜底（A1/A2 → 基础，B1 → 四级，B2 → 六级），否则雅思词库里的 `that`/`they` 会被误标成「仅雅思」

## 数据规模（当前验证结果）

| 项目 | 数量 | 说明 |
|---|---|---|
| 词条 | 13,696 | 原 7,599 + 雅思独有 1,746 + 托福/中学独有 4,351 |
| 分级 | 基础 4,163 / 四级 5,081 / 六级 5,223 / 雅思 7,279 / 托福 10,366 | 一个词可属多档 |
| 主档位新增 | 基础 4,163 / 四级 1,988 / 六级 2,321 / 雅思 962 / 托福 4,262 | 「仅本档新增」用 |
| 释义 | 26,742 | |
| 例句 | 8,732 | |
| 标签 | 32,112 | |
| 短语搭配 | 23,337 | 精选 204 + 自动提取 23,133 |
| 好句 | 7,297 | 12–32 词，带中文 |
| 作文万能句 | 101 | 6 类功能 |
| 题库 | 45 | 自建，不含版权真题 |

发布体积（gzip 后）：`seed.json` core 8.02 MB → **2.1 MB**（首屏），`seed.advanced.json` 2.56 MB → 498 KB（按需），`phrases.json` 2.9 MB → 566 KB，`sentences.json` 2.0 MB → 713 KB。拆片前是单文件 11.1 MB → 2.6 MB。

## GitHub Pages 部署

仓库名：`cosy-s-cet-study`。  
远程地址：<https://github.com/cosy119/cosy-s-cet-study.git>  
部署后地址：<https://cosy119.github.io/cosy-s-cet-study/>

1. 把仓库推到 GitHub（仓库名 `cosy-s-cet-study`）。
2. 仓库 Settings → Pages → Build and deployment → Source 选 **GitHub Actions**。
3. 推送到 `main` 分支即自动部署。
4. 工作流在 `.github/workflows/deploy.yml`，会自动用 `${{ github.event.repository.name }}` 设置 Vite base。
5. `apps/web/.env.pages` 里的 `VITE_BASE=/cosy-s-cet-study/` 与仓库名一致；Actions 也会自动用仓库名覆盖。

当前状态：已 `git init`、关联 origin、首次提交 `4222691` 并推送到 `main`。首次部署 workflow run #1 已触发。若 Pages 仍显示 404，请到 Settings → Pages → Build and deployment → Source 选 **GitHub Actions**。

如果手动构建 Pages 版，注意 `apps/web/.env.pages` 中的 `VITE_BASE` 要与你的仓库名一致；Actions 会自动覆盖它。

## 目录结构

```text
cet-study/
├─ start.bat                 # 一键本地启动 / 重建数据 / 构建 Pages / 停止服务
├─ apps/api/                 # Fastify + Prisma + SQLite
│  ├─ prisma/schema.prisma
│  └─ src/index.ts
├─ apps/web/                 # Vue3 前端
│  ├─ src/data/              # StudyStore / ApiStore / BrowserStore
│  │                        # srs.ts(FSRS) stats.ts dict.ts text.ts speech.ts library.ts
│  ├─ src/components/        # BaseChart(ECharts 封装)
│  ├─ src/styles/            # theme.css 设计 token
│  ├─ src/stores/            # Pinia
│  └─ src/views/             # 17 个页面
├─ scripts/                  # build-library.mjs(数据管线) / import-words.ts / verify-ui.mjs
├─ data/sources/             # 原始词表缓存（gitignore，不提交）
├─ data/curated/             # 人工精选短语与作文万能句（提交）
├─ public/data/              # 发布快照：seed / phrases / sentences / writing.json（提交）
└─ .github/workflows/        # Pages 部署
```

## 合规

- 不内置任何真题 PDF、答案或听力音频。
- 数据来源与许可证见 [DATA_SOURCES.md](./DATA_SOURCES.md)。
- 你的项目代码使用 MIT LICENSE；第三方数据按各自许可执行。

## 验证记录

已实际执行并通过：

```text
npm audit              -> found 0 vulnerabilities
npm run typecheck      -> 前后端类型检查通过
npm run build          -> 本地版构建通过（vendor 分包，无 chunk 警告）
npm run build:pages    -> Pages 版构建通过，dist/data/seed.json 存在

# 真实运行时验证（Chrome DevTools Protocol，非静态推断）
npm run verify:ui（本地 API 模式）
  20 个路由控制台零错误                        -> 20/20
  23 项交互用例零错误                          -> 23/23
  移动端 390px 全部 20 个路由无横向溢出        -> 20/20

npm run verify:ui -- --base http://localhost:4174/cosy-s-cet-study（Pages 静态模式）
  同上三组，全部通过

关键断言实测值：
  词库总量          13,696（分档 chip 6 个）
  雅思「仅本档新增」 962 词，首词 practitioner（C1）
  短语库            204 条精选 / 24 卡片 / 8 个类型 tab
  介词短语 tab      首条 in terms of
  好句库            20 卡片，首句 16 词
  作文万能句        6 类 tab，图表作文 15 条
  语法句式          12 专题，首专题 4 要点 / 3 组正误对比 / 4 道练习
  模拟套卷          2 套卷，选词填空 15 选项 10 空、阅读 2 篇 10 题
  交卷后            得分卡出现，10 条阅读解析 + 10 条填空答案
  学习计划          4 张指标卡 + 14 格打卡日历 + 4 项档位规模，环形进度正常
  本地题库          45 道，交卷后显示正确答案、你的选择与逐题解析

# 数据落地实测
API 模式：SQLite words 13,696 / meanings 26,742 / examples 8,732 / tags 32,112
Pages 模式：IndexedDB cet-study v10，words 13,696；
            phrases 23,337 / sentences 7,297 / writing 101（懒加载 fetch）

# 分级查询实测
GET /api/words?level=IELTS&primary=1&limit=2  -> total 962, practitioner / salvage
GET /api/words?level=CET4&primary=1&limit=2   -> total 1,988
GET /api/words?level=CET4&primary=1&status=LEARNED&limit=1 -> total 42（有任何复习记录即算已学）
GET /api/review?limit=3&level=CET4            -> 只返回带 CET4 标签的词；到期复习词优先，其次按档位（四级→六级→基础）补新词
GET /api/stats?days=90                        -> daily 长度 90（统计页默认 14）
GET /api/settings/studyPlan                   -> 未设置时 200 + {"value":null}，不报 404
PUT /api/settings/studyPlan {"value":"{...}"} -> upsert 学习计划
```

构建产物体积（gzip）：

```text
element-plus  815 kB -> 256 kB
echarts       558 kB -> 191 kB
vendor        258 kB ->  89 kB
vue           116 kB ->  45 kB
index          20 kB ->   8 kB
各页面 chunk  2-13 kB（按需加载）
```
