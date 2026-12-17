# SVG 编辑器插件化重构

高级软件开发技术 · 小组 Lab Phase 2 第二部分

本仓库交付用 TypeScript 和 Node.js 实现的 SVG 命令行编辑器。小组将 VSCode 扩展、CLI 和 deepseek harness 插件分三个仓库提交。[任务书 §7](requirements/phase2.md#L369-L391) 原文要求同仓交付并打 `p2` 标签。分仓是小组安排，尚无教师确认记录。

## 功能与范围

保留 Phase 1 的 19 条命令和六种基础图形（`rect`、`circle`、`ellipse`、`line`、`text`、`g`）。支持有序图形树、嵌套分组、几何和属性编辑、撤销与重做，以及受控 SVG 子集的文件读写。导入不支持 `transform`、CSS、脚本和外部资源。内置能力和可选插件共用注册机制。

| 可选包 | 行为 |
| --- | --- |
| [command-stats](plugins/command-stats/) | `stats` 按树顺序统计叶子类型和容器数量 |
| [command-dir](plugins/command-dir/) | `dir` 列出进程当前目录的直接子项，无需打开文档 |
| [shape-box](plugins/shape-box/) | 创建带标题的复合框，`fill` 修改内部矩形，`label` 修改标题。未启用插件时可按普通组读回 |
| [tree-box-label](plugins/tree-box-label/) | 在复合框的树行末尾追加 `(box)` |
| [tree-star](plugins/tree-star/) | 用 `*` 标记未保存的变化及受影响的祖先节点 |

每条成功编辑对应一个撤销单元。成功新建、读入、保存或调整画布尺寸会清空历史。查询和失败的编辑保留历史。插件在当前进程内运行，只加载可信代码。

## 安装、构建与运行

CLI 验收使用 Node.js 24.22.3 和 npm 11.19.0。在仓库根目录执行以下命令，已克隆仓库可跳过前两行。

```sh
git clone https://github.com/WSYits/svg-editor-lab.git
cd svg-editor-lab
npm ci
npm run build
npm start
```

`npm run cli` 可重新构建并启动。构建后也可选择以下任一入口，保留仓库中的插件目录和各包的 `package.json`。

| 入口 | 命令 | 选择插件的方式 |
| --- | --- | --- |
| A 代码装配 | `node dist/src/main.js` | 默认启动。修改 [defaults.ts](src/host/defaults.ts) 中的导入列表后重新构建 |
| B 配置装配 | `node dist/src/main.js --config plugins.config.json` | 按[配置](plugins.config.json)顺序加载。相对模块路径从配置所在目录解析，设置 `enabled: false` 后重启即可禁用该项 |
| 仅内置能力 | `node dist/src/main.js --builtins` | 关闭全部可选包，用于对照 Phase 1 |

A 和仓库提供的 B 配置均启用上表五个包。两种入口都固定装配内置命令和基础图形。配置示例、选项和加载错误见[工程报告 §6](doc/README.md#6-双装配与失败处理)。

在默认入口逐行输入以下命令。第一次 `tree` 可看到类型和星号，撤销后标题恢复，填充色保留。

```text
init 640 360
create box n1 120 100 160 60 "开始"
set n1 fill #f5a623
set n1 label "处理中"
tree
undo
tree
stats
```

输入 `help` 查看语法，在空行按 Ctrl-D 结束。也可用 `node dist/src/main.js < doc/transcript/box.txt` 回放[完整会话](doc/transcript/box.txt)，该会话会在当前目录写入或替换 `flowchart-box.svg`。

## 验证与版本

`final`（`31e406e`）是 Phase 1 兼容基线。框架基线为 `740c67a`，CLI 验收快照为 `e0faded`，当时 762 项测试通过，零失败、零跳过。CLI 版 `19b0032` 由 [PR #1](https://github.com/WSYits/svg-editor-lab/pull/1) 合入 `main`，讨论稿由 `c7f318b` 加入，搭档审校由 [PR #2](https://github.com/WSYits/svg-editor-lab/pull/2) 合入。验收快照、CLI 版和审校合并提交 `9b41371` 的生产源码一致。最终交付版本以 `p2` 标签为准。

[最终交付候选度量报告](docs/metrics/final-delivery.md)比较 `final` 与 `3c1dd49`，统计内容与验收快照一致。打标后运行 `node scripts/metrics.mjs final p2`，核对第 6 行起的统计内容与候选报告是否一致。

| 命令 | 检查范围 |
| --- | --- |
| `npm run typecheck` | 严格类型检查 |
| `npm test` | 重新构建并运行全部自动化测试 |
| `node scripts/check-phase1.mjs` | 三组共 56 条命令，对照 `final` 的输出和保存文件 |
| `node scripts/check-box.mjs` | 复合框、属性、撤销、保存与标签组合 |
| `node scripts/check-ocp.mjs` | 原开发提交差异与两种装配的独立重放 |
| `node scripts/check-demo.mjs` | 两条演示分支的十次接入及对应会话 |

脚本复验需先构建，并具备 Git 历史、`final` 和 tar。最后一项还需取得 [A 分支](https://github.com/WSYits/svg-editor-lab/tree/demo/cli-ocp-a) 和 [B 分支](https://github.com/WSYits/svg-editor-lab/tree/demo/cli-ocp-b) 的提交对象。仅下载主线压缩包无法复验 Git 差异。

## 文档索引

- [讨论报告](doc/phase2/seminar-report.md)与[工程报告](doc/README.md)涵盖架构图、扩展点、取舍、兼容性及示例差异。
- [设计说明](doc/phase2/design.md)、[六份 ADR](doc/phase2/adr/)、[原开发计划](doc/phase2/plan.md)和[过程记录](doc/phase2/process.md)保留设计依据及人机协作记录。
- [开闭原则核验](doc/phase2/ocp.md)区分开发历史与演示提交。[框架度量](docs/metrics/framework.md)、[后续接入度量](docs/metrics/after-framework.md)和[验收快照总增量](docs/metrics/current.md)均由[脚本](scripts/metrics.mjs)生成。
- 任务书原文见 [Phase 1](requirements/phase1.md) 和 [Phase 2](requirements/phase2.md)。
