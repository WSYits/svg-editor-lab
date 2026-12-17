# CLI 插件开闭原则核验

## T8 独立 Git 演示 · 2026-12-15

**10 个提交通过差异核验，五个阶段的同条件 A/B 会话逐字节相同。** 两条分支均从 F `740c67a880544c78f6cd9d55ddaf0363192c98b2` 出发。插件与 `phase2` 快照 `0194e552c80e962ff7e807a16cc53691b93207fd` 的对应目录逐文件相同。原开发提交及下方 T7 证据保留。两条演示分支（[demo/cli-ocp-a](https://github.com/WSYits/svg-editor-lab/tree/demo/cli-ocp-a)、[demo/cli-ocp-b](https://github.com/WSYits/svg-editor-lab/tree/demo/cli-ocp-b)）均已推送至远端，复验须在已获取这两条分支 Git 对象的仓库执行。

- A · `demo/cli-ocp-a`。每步新增一个包，只修改 `src/host/defaults.ts`。根配置始终等于 F，使用无参启动。
- B · `demo/cli-ocp-b`。每步新增同一个包，只修改 `plugins.config.json`。完整 src 目录始终等于 F，使用 `--config` 指向对应提交的根配置。
- 两边均未改动内核、Presenter、PluginLoader、已有插件、根 package.json 或锁文件。新增包内的 package.json 提供 main 与 contributes。两个标签分别有自己的父子差异。加载器仅依赖通用解析、清单和宿主契约，不含插件名称表。

### 实测结果

表格来自 `node scripts/check-demo.mjs`。新增文件数按单个分支计算。基础、命令和 box 三列为 A/B 相同的 stdout 字节数，横线表示还未接入 box。退出码均为 0，stderr 均为空。

|新增包|新增文件数|A 提交|B 提交|基础|命令|box|
|---|---:|---|---|---:|---:|---:|
|command-stats|3|f49ac5fdfa27532292f7cf1560aeb0128cb2339f|eaa45cb293c86223f7f165abacb846997b29b2dc|1054|303|—|
|command-dir|5|2fbd4a4a0a158008267daf378dc275037a742fa0|e0fedd53214c9ade7c823f21299937b6be85ff9b|1054|387|—|
|shape-box|5|04aef81dec6e7b640655cbea1d788c8f02d46364|49dbe8553fcb4c86b4e44892efae5be50aaa628f|1054|387|802|
|tree-box-label|3|139e09c7c281baf93a75b9f94c42eb8a11aa9b8c|26d2a54af81adc9407181407ed339cb77804513b|1054|387|814|
|tree-star|3|0e3f4bb7f866dc7d814f52dd5bdfb68f9c49d656|d76e023d4039fa8c3b14cf394f44f9306c6a861f|1066|387|832|

- 基础会话取 Phase 1 第 6 节全部 19 条命令，固定 `other.svg` 输入。所有阶段的 `demo.svg` 与独立构建的 final 版本一致。前四阶段 stdout 与 final 一致，最后一步按规则出现星号。关闭全部可选插件时另用 `node scripts/check-phase1.mjs` 核对 final。
- [命令会话](../transcript/commands.txt)固定 docs 子目录、.env 与 demo.svg 两个空文件，所有日志在目录外。第一步未接入 dir，跳过两行 dir。
- [第 6.1 节版本 B](../transcript/box.txt)含全部 12 条命令。三个阶段分别验证无标签、仅两个 `(box)`、类型标签与九个星号共存。A/B 各阶段保存的 SVG 均为 540 字节，SHA-256 为 `84d17b63868bf39327c9343f1dbf2782eb186b06df5e18d9842f8bacb2f78f06`。与示例的通用 Undo 和排版差异见[工程报告](../README.md)。

### 复验方法

在仓库根目录按锁文件安装依赖后运行。脚本固定分支末端 SHA，不依赖当前检出分支的运行源码。它检查每个提交的唯一父版本、相关路径存在、新包先前不存在、全仓库差异清单及已有源码零差异。随后把各提交的实际运行文件独立导出到 dist 临时目录，逐份编译，在同一工作目录、相同初始文件和插件顺序下比较 stdout、SVG，完成后清理临时目录。

```sh
git merge-base 0e3f4bb d76e023
git log --reverse --oneline 740c67a..0e3f4bb
git log --reverse --oneline 740c67a..d76e023
node scripts/check-demo.mjs
git diff --exit-code 740c67a d76e023 -- src
git diff --exit-code 740c67a 0e3f4bb -- src ':(exclude)src/host/defaults.ts'
git diff --exit-code 0e3f4bb d76e023 -- plugins
git grep -nE 'import|require|switch' d76e023 -- src/host/PluginLoader.ts
```

逐项抽查示例，替换为表内任意一对 SHA 和对应包目录即可。每次先核对完整清单，A 只允许组合根这一项修改，B 只允许根配置这一项修改。

```sh
A=139e09c7c281baf93a75b9f94c42eb8a11aa9b8c
B=26d2a54af81adc9407181407ed339cb77804513b
for C in "$A" "$B"; do
  git diff --name-status "$C^" "$C"
  git ls-tree "$C^" -- src plugins
  git ls-tree "$C" -- src plugins/tree-box-label
done
git diff --exit-code "$A^" "$A" -- src plugins ':(exclude)plugins/tree-box-label/**' ':(exclude)src/host/defaults.ts'
git diff --exit-code "$B^" "$B" -- src plugins ':(exclude)plugins/tree-box-label/**'
```

### 依赖图复验

[重构前](images/cli-before.png)与[重构后](images/cli-after.png)来自工程报告前两段 PlantUML，使用 Java 17、PlantUML 1.2025.4 和内置 Smetana 布局。逐图检查中文、连线、箭头和边界。两图各 12 个组件。将对应代码块原样保存为 .puml，执行 `java -Djava.awt.headless=true -jar plantuml.jar -charset UTF-8 -tpng 文件名.puml`。渲染器不属于项目依赖。

---

## T7 原开发历史与临时重放

范围 740c67a880544c78f6cd9d55ddaf0363192c98b2 → e0fadedbe7d4f1be812ce979ddfd9a7a6bd0196d。由 node scripts/check-ocp.mjs 生成。
每节先列实际父子提交的 git diff --name-status，再列临时导出的独立构建结果。
A 从父版本加入新包和组合根，B 从父版本加入新包和配置。重放不产生 Git 提交。

### 2df8dad docs: establish plugin framework baseline and metrics

    M	doc/phase2/process.md
    M	docs/metrics/framework.md


### de165e0 feat: add standalone stats command plugin

    M	doc/phase2/process.md
    M	plugins.config.json
    A	plugins/command-stats/StatsCommand.ts
    A	plugins/command-stats/index.ts
    A	plugins/command-stats/package.json
    M	scripts/check-phase1.mjs
    M	src/host/defaults.ts
    M	test/cli-process.test.ts
    A	test/fixtures/plugins-disabled.json
    A	test/stats.test.ts

实际提交同时修改组合根与配置。核实新增路径并排除新包、组合根后，src 与 plugins 差异为空。
- stats / stdout，A=B，303 字节，SHA-256 `dad315049838e88710d61eb7dbb2a05f9d23861d51ffb723a474819f446e9a10`

### 677a0d5 feat: add standalone dir command plugin with filesystem adapter

    M	doc/phase2/process.md
    M	plugins.config.json
    A	plugins/command-dir/DirCommand.ts
    A	plugins/command-dir/DirectoryReader.ts
    A	plugins/command-dir/NodeDirectoryAdapter.ts
    A	plugins/command-dir/index.ts
    A	plugins/command-dir/package.json
    M	src/host/defaults.ts
    A	test/dir.test.ts
    M	test/fixtures/plugins-disabled.json

实际提交同时修改组合根与配置。核实新增路径并排除新包、组合根后，src 与 plugins 差异为空。
- stats + dir / stdout，A=B，387 字节，SHA-256 `bcaf49b5883ef293f994df92672d8a06bcf0a6e1b416add9dc0a30c09c4c121b`

### 577e9a7 feat: add composite box shape and attribute handler plugins

    M	doc/phase2/process.md
    A	doc/transcript/box.txt
    M	plugins.config.json
    A	plugins/shape-box/BoxAttributeHandler.ts
    A	plugins/shape-box/BoxProvider.ts
    A	plugins/shape-box/BoxShape.ts
    A	plugins/shape-box/index.ts
    A	plugins/shape-box/package.json
    A	scripts/check-box.mjs
    M	src/host/defaults.ts
    A	test/box-integration.test.ts
    A	test/box-plugin.test.ts
    M	test/cli-process.test.ts
    M	test/fixtures/plugins-disabled.json

实际提交同时修改组合根与配置。核实新增路径并排除新包、组合根后，src 与 plugins 差异为空。
- stats + dir / stdout，A=B，387 字节，SHA-256 `bcaf49b5883ef293f994df92672d8a06bcf0a6e1b416add9dc0a30c09c4c121b`
- box / stdout，A=B，802 字节，SHA-256 `8aaf4d1c84e45704f46923b4b60754ea999dd3b6fbd3665d60fcba944a635aa5`
- box / svg，A=B，540 字节，SHA-256 `84d17b63868bf39327c9343f1dbf2782eb186b06df5e18d9842f8bacb2f78f06`

### e0faded feat: add independent dirty and box tree decorators

    M	doc/phase2/process.md
    M	plugins.config.json
    A	plugins/tree-box-label/BoxTypeLabel.ts
    A	plugins/tree-box-label/index.ts
    A	plugins/tree-box-label/package.json
    A	plugins/tree-star/ModifiedStarDecorator.ts
    A	plugins/tree-star/index.ts
    A	plugins/tree-star/package.json
    M	scripts/check-box.mjs
    M	src/host/defaults.ts
    A	test/box-label.test.ts
    M	test/fixtures/plugins-disabled.json
    A	test/modified-star.test.ts

实际提交同时修改组合根与配置。核实新增路径并排除新包、组合根后，src 与 plugins 差异为空。
- stats + dir / stdout，A=B，387 字节，SHA-256 `bcaf49b5883ef293f994df92672d8a06bcf0a6e1b416add9dc0a30c09c4c121b`
- box / stdout，A=B，832 字节，SHA-256 `6bfc28720d950513389390088f51e35315400b446dd96f9cb7da27413dd0e7d2`
- box / svg，A=B，540 字节，SHA-256 `84d17b63868bf39327c9343f1dbf2782eb186b06df5e18d9842f8bacb2f78f06`
