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
| Pages 静态模式 | `npm run build:pages` | `public/data/seed.json` + Dexie/IndexedDB | GitHub Pages 演示，无后端 |

前端通过 `VITE_STORAGE=api|browser` 选择 `ApiStore` 或 `BrowserStore`，页面代码不需要改。

## 常用命令

在 `D:\工作\四六级\cet-study` 下执行：

```bash
npm install                 # 安装依赖并生成 Prisma Client
npm run db:push             # 创建/同步 SQLite 表
npm run db:seed             # 从开源词库重建词库与示例题
npm run export:seed         # 从 SQLite 导出 public/data/seed.json
npm run smoke               # 静态数据冒烟测试
npm run typecheck           # 前后端类型检查
npm run dev                 # 同时启动 API(3000) 和 Web(5173)
npm run build               # 本地版构建
npm run build:pages         # Pages 静态版构建
npm run verify:ui           # UI 真实运行时验证（需先启动 dev 或 preview）
```

`verify:ui` 会自己拉起无头 Chrome，跑三组检查并截图到 `.verify-shots/`：

- 15 个路由的控制台错误扫描
- 11 个交互用例（点击、输入、交卷、提交对照等）的断言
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

13 个已上线模块，按「学习 → 技能训练 → 考试 → 数据」四组组织。

### 学习

| 模块 | 说明 |
|---|---|
| 总览 | 今日目标环形进度、4 张指标卡、14 天趋势图、结果分布、词库分类 |
| 学习路径 | 模块地图 + GitHub 资源接入清单（含许可证与接入状态） |
| 背词卡 | 翻面回忆，认识 / 模糊 / 不认识三档，键盘 空格/R/1/2/3 |
| 词库浏览 | 搜索 7599 词，按 CET4 / CET6、掌握状态筛选，分页 + 发音 + 来源标注 |

### 技能训练

| 模块 | 说明 | 依赖 |
|---|---|---|
| 打字听写 | 看词打字 / 听音拼写，Enter 检查，拼错自动进错词本 | SpeechSynthesis |
| 精听训练 | 逐句听写，0.6x / 0.8x / 1x 变速，逐词 LCS 比对命中率 | SpeechSynthesis |
| 阅读精读 | 粘贴任意英文，按 7599 词词库标注生词 / 未收录 / 基础词，点词入库 | 本地词库索引 |
| 翻译训练 | 中译英（逐词对齐 + 关键词覆盖）/ 英译中（关键词覆盖），记录本地历史 | 词库例句 |
| 写作训练 | 议论文 / 图表 / 书信三类骨架 + 14 条句型库 + 六项实时自查 | 词库拼写校验 |
| 发音跟读 | 标准音朗读、MediaRecorder 录音回放、语音识别逐词评分；不支持时降级自评 | Web Speech + MediaRecorder |

### 考试

| 模块 | 说明 |
|---|---|
| 模考中心 | 从 7599 词自动组卷（词义选择 / 拼写填空 / 听音写词），计时、答题卡、交卷判分、错题自动入库 |
| 本地题库 | 自制 5 道示例题，客观题自动判分 |
| 错词本 | 按错误次数排序，卡片式复习 |

### 数据

| 模块 | 说明 |
|---|---|
| 学习统计 | 4 指标卡、14 天堆叠柱状图、结果饼图、掌握进度、分类图、当前建议 |
| 设置与备份 | 数据模式、JSON 备份导入导出、数据来源许可证表 |

### 技术要点

- **复习算法**：`ts-fsrs@5.4.2`（MIT）FSRS，前后端同构实现（`apps/web/src/data/srs.ts`、`apps/api/src/srs.ts`）
- **图表**：Apache ECharts 6 按需引入（Bar / Line / Pie + CanvasRenderer），`BaseChart.vue` 统一封装
- **双模式存储**：`StudyStore` 接口 + `ApiStore` / `BrowserStore`，页面代码不感知模式
- **词典索引**：`loadDict()` 直读 `public/data/seed.json`，模块级缓存，供阅读标注、自动组卷、语料抽取使用
- **按词回写**：`recordWord(word, result)` 解决 seed id 与 SQLite 自增 id 不同源的问题
- **代码分割**：路由按需加载 + vendor 手动分包（vue / element-plus / echarts / vendor）

## 数据规模（当前验证结果）

- 词条：7599（CETVocabulary 5278 + KyleBing 补充 2321）
- 释义：19527
- 例句：5276
- 标签：14532
- 示例题：5
- `seed.json`：约 5.14 MB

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
│  │                        # srs.ts(FSRS) stats.ts dict.ts text.ts speech.ts
│  ├─ src/components/        # BaseChart(ECharts 封装)
│  ├─ src/styles/            # theme.css 设计 token
│  ├─ src/stores/            # Pinia
│  └─ src/views/             # 15 个页面
├─ scripts/                  # 导入、导出、冒烟测试
├─ data/sources/             # 词库缓存（gitignore，不提交）
├─ public/data/seed.json     # Pages 静态数据快照（提交）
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
15 个路由控制台零错误                          -> 15/15
13 项交互用例（含点击/输入/提交）零错误          -> 13/13
  总览 / 学习路径 / 精听 / 阅读标注 / 模考组卷 /
  模考答题 / 写作自查 / 翻译对照 / 发音 / 统计 /
  模考交卷判分 / 精听逐词比对 / 词库分页
移动端 390px 全部 15 个路由无横向溢出            -> 15/15

# 数据写入实测
API 模式：POST /api/progress {word,result} -> 200，SQLite learned 0 → 24
Pages 模式：IndexedDB cet-study v10，words 7599 / progress 84 / logs 84

# 界面截图
.tmp-shots/*.png（临时验证产物，已 gitignore）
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
