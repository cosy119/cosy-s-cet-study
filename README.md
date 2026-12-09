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

- 词库选择：CET4 / CET6
- 背词卡：认识 / 模糊 / 不认识
- 简化 SM-2 复习计划
- 错词本与掌握度统计
- 自制示例题库（无版权真题）
- 浏览器语音朗读
- JSON 备份导入/导出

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
│  ├─ src/stores/            # Pinia
│  └─ src/views/             # 页面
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
npm run db:push        -> SQLite 表创建成功
npm run db:seed        -> 写入 7599 个单词、5 道示例题
npm run export:seed    -> seed.json 5.14 MB
npm audit              -> found 0 vulnerabilities
npm run typecheck      -> 前后端类型检查通过
npm run build          -> 本地版构建通过
npm run build:pages    -> Pages 版构建通过，dist/data/seed.json 存在
SMOKE_API=1 npm run smoke -> 7 项检查全部 PASS
API 实测：health/meta/words/review/questions/stats/progress/exams 均 200
Vite 实测：localhost:5173 页面 200，/api/health 代理 200，/data/seed.json 200
```
