# CLI 插件接入历史核验

范围 740c67a880544c78f6cd9d55ddaf0363192c98b2 → e0fadedbe7d4f1be812ce979ddfd9a7a6bd0196d。由 node scripts/check-ocp.mjs 生成。
每节先列实际父子提交的 git diff --name-status，再列临时导出的独立构建结果。
A 从父版本加入新包和组合根，B 从父版本加入新包和配置。重放不产生 Git 提交。

## 2df8dad docs: establish plugin framework baseline and metrics

    M	doc/phase2/process.md
    M	docs/metrics/framework.md


## de165e0 feat: add standalone stats command plugin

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

## 677a0d5 feat: add standalone dir command plugin with filesystem adapter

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

## 577e9a7 feat: add composite box shape and attribute handler plugins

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

## e0faded feat: add independent dirty and box tree decorators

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
