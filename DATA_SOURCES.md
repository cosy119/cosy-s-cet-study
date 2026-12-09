# 数据来源与许可证

本项目只整合开源词库数据与自制示例题，不提供任何受版权保护的真题、答案或听力音频。

## 1. CETVocabulary

- 仓库：<https://github.com/exam-data/CETVocabulary>
- 用途：核心词库，5278 词，提供词频、音标、释义、CEFR、例句等字段。
- 许可：**CC BY-NC-SA 4.0**
- 本地缓存：`data/sources/cet_full_list.json`（不提交仓库）
- 说明：个人非商业本地使用；若公开分发衍生数据，需署名、保持非商业并采用相同方式共享。

## 2. KyleBing/english-vocabulary

- 仓库：<https://github.com/KyleBing/english-vocabulary>
- 用途：补充 CET4/CET6 词表中未出现在 CETVocabulary 的词，共 2321 个补充词条。
- 许可：**BSD-3-Clause**
- 本地缓存：`data/sources/cet4.json`、`data/sources/cet6.json`（不提交仓库）
- 说明：允许再分发与商用，需保留版权声明。

## 3. 参考但未复制代码的项目

- <https://github.com/RealKai42/qwerty-learner>（GPL-3.0）：参考打字背词交互，未复制代码。
- <https://github.com/zyronon/TypeWords>（GPL-3.0）：参考错词本/记忆曲线设计，未复制代码。
- <https://github.com/luohui1/CETPath>（MIT）：参考本地研习与 FSRS 思路，未复制代码。

## 4. 示例题

`questions` 表中的 5 道题为本项目自制，仅用于验证答题与判分流程，不涉及版权真题。

## 5. `seed.json` 说明

`public/data/` 下是从 SQLite 导出的静态快照，按首屏体积拆成两片：

- `seed.json`（core）：基础 / 四级 / 六级为主档位的 8,472 个词条，含释义、例句、标签、英美音标、搭配、辨析、近反义、词族；另含 `levels`、`levelCounts`（五档全量计数）、`totalWords`、`advanced`（分片元信息）、5 道自制示例题、3 条数据来源记录。
- `seed.advanced.json`（advanced）：只在雅思 / 托福词表里出现过的 5,224 个词条，字段结构与 core 一致。

静态模式首屏只加载 core；切到雅思/托福档、输入搜索词、或点词库页的「加载雅思 / 托福词库」按钮时才追加 advanced。
两份文件的 `id` 全局唯一且互补，学习进度按 `wordId` 关联，加载顺序不影响记录。

不包含任何用户学习记录。用户学习记录本地存 SQLite，Pages 模式存浏览器 IndexedDB。
