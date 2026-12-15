# CLI 框架度量

仅统计 Git 提交。复算命令为 `node scripts/metrics.mjs 740c67a880544c78f6cd9d55ddaf0363192c98b2 e0fadedbe7d4f1be812ce979ddfd9a7a6bd0196d`。
脚本 SHA-256 为 `f231b58a1f36262c6b9a68075fa07d3e0fd9cc0adab27c31873a1f4642c51ed9`，Node v24.22.3，TypeScript 7.0.2。

统计 src 与 plugins 的 .ts 文件，src/main.ts 和 src/host 为装配处，plugins 为插件，其他 src 为内核。
排除声明、测试、test-probe、依赖、构建目录和非 TS 文件。VSCode 单列（顶层 vscode* 或 *-vscode 目录，零表示未发现匹配源码）。
LOC 为非空物理行，含注释。圈复杂度 CC 按 TS AST 累加，每个有函数体的函数、方法、构造器、访问器、箭头函数计 1，
每个 if、循环、非 default case、catch、条件表达式及二元 &&、||、?? 各加 1，含模块顶层分支。类型声明无基础分。

|范围|文件数 前→后|LOC 前→后|ΔLOC|CC 前→后|ΔCC|
|---|---:|---:|---:|---:|---:|
|内核|43→43|2157→2157|0|789→789|0|
|装配处|6→6|287→295|+8|148→155|+7|
|插件|10→24|415→653|+238|125→221|+96|
|CLI|59→73|2859→3105|+246|1062→1165|+103|
|VSCode|0→0|0→0|0|0→0|0|

|文件|分类|职责|LOC 前→后|CC 前→后|ΔCC|
|---|---|---|---:|---:|---:|
|plugins/builtin-commands/BuiltinCommand.ts|插件|内置命令参数与执行|9→9|1→1|0|
|plugins/builtin-commands/index.ts|插件|builtin-commands 激活与注册|59→59|38→38|0|
|plugins/builtin-shapes/BuiltinProvider.ts|插件|内置图形创建与 SVG 转换|41→41|25→25|0|
|plugins/builtin-shapes/CircleShape.ts|插件|CircleShape 图形行为|50→50|9→9|0|
|plugins/builtin-shapes/EllipseShape.ts|插件|EllipseShape 图形行为|53→53|9→9|0|
|plugins/builtin-shapes/GroupShape.ts|插件|GroupShape 图形行为|9→9|3→3|0|
|plugins/builtin-shapes/LineShape.ts|插件|LineShape 图形行为|53→53|9→9|0|
|plugins/builtin-shapes/RectShape.ts|插件|RectShape 图形行为|53→53|9→9|0|
|plugins/builtin-shapes/TextShape.ts|插件|TextShape 图形行为|55→55|11→11|0|
|plugins/builtin-shapes/index.ts|插件|builtin-shapes 激活与注册|33→33|11→11|0|
|plugins/command-dir/DirCommand.ts|插件|分组排序并展示当前目录|0→26|0→10|+10|
|plugins/command-dir/DirectoryReader.ts|插件|目录项及读取契约|0→7|0→0|0|
|plugins/command-dir/NodeDirectoryAdapter.ts|插件|将 Node Dirent 转换为目录项|0→10|0→4|+4|
|plugins/command-dir/index.ts|插件|command-dir 激活与注册|0→8|0→2|+2|
|plugins/command-stats/StatsCommand.ts|插件|按树顺序统计叶子类型及容器|0→26|0→5|+5|
|plugins/command-stats/index.ts|插件|command-stats 激活与注册|0→7|0→1|+1|
|plugins/shape-box/BoxAttributeHandler.ts|插件|转发框体填充和标题设置|0→18|0→13|+13|
|plugins/shape-box/BoxProvider.ts|插件|构造复合子树与转换 SVG 分组|0→44|0→18|+18|
|plugins/shape-box/BoxShape.ts|插件|保护必要部件并深克隆|0→18|0→12|+12|
|plugins/shape-box/index.ts|插件|shape-box 激活与注册|0→9|0→1|+1|
|plugins/tree-box-label/BoxTypeLabel.ts|插件|标注真实复合框类型|0→7|0→3|+3|
|plugins/tree-box-label/index.ts|插件|tree-box-label 激活与注册|0→7|0→1|+1|
|plugins/tree-star/ModifiedStarDecorator.ts|插件|比较保存基线并传播星号|0→44|0→25|+25|
|plugins/tree-star/index.ts|插件|tree-star 激活与注册|0→7|0→1|+1|
|src/application/CommandResult.ts|内核|编辑反馈|10→10|3→3|0|
|src/application/DocumentIoResult.ts|内核|读写反馈|15→15|6→6|0|
|src/application/EditRequests.ts|内核|构造编辑请求|27→27|10→10|0|
|src/application/EditorService.ts|内核|协调编辑、查询与 IO 事务|228→228|68→68|0|
|src/application/EditorSession.ts|内核|隔离文档及保存路径|26→26|8→8|0|
|src/application/HistoryManager.ts|内核|撤销与重做栈|61→61|22→22|0|
|src/application/QueryView.ts|内核|只读查询投影|9→9|0→0|0|
|src/application/commands/AddToCommand.ts|内核|AddToCommand 编辑操作|17→17|2→2|0|
|src/application/commands/BackCommand.ts|内核|BackCommand 编辑操作|15→15|2→2|0|
|src/application/commands/Command.ts|内核|Command 编辑操作|15→15|0→0|0|
|src/application/commands/CreateCommand.ts|内核|CreateCommand 编辑操作|23→23|5→5|0|
|src/application/commands/DeleteCommand.ts|内核|DeleteCommand 编辑操作|14→14|2→2|0|
|src/application/commands/FrontCommand.ts|内核|FrontCommand 编辑操作|15→15|2→2|0|
|src/application/commands/GroupCommand.ts|内核|GroupCommand 编辑操作|17→17|4→4|0|
|src/application/commands/MoveCommand.ts|内核|MoveCommand 编辑操作|20→20|3→3|0|
|src/application/commands/ScaleCommand.ts|内核|ScaleCommand 编辑操作|18→18|3→3|0|
|src/application/commands/SetAttributeCommand.ts|内核|SetAttributeCommand 编辑操作|49→49|18→18|0|
|src/application/commands/UngroupCommand.ts|内核|UngroupCommand 编辑操作|14→14|2→2|0|
|src/application/decimal.ts|内核|解析十进制数|7→7|3→3|0|
|src/cli/CommandDispatcher.ts|内核|分词、命令门禁和分发|76→76|51→51|0|
|src/cli/CommandOutput.ts|内核|展示数据契约|13→13|0→0|0|
|src/cli/Presenter.ts|内核|格式化输出与组合标签|80→80|50→50|0|
|src/cli/Repl.ts|内核|终端会话循环|45→45|12→12|0|
|src/cli/Tokenizer.ts|内核|命令词法分析|39→39|16→16|0|
|src/domain/ContainerShape.ts|内核|容器约束与组合变换|51→51|19→19|0|
|src/domain/PreservedAttributes.ts|内核|验证保留属性|64→64|45→45|0|
|src/domain/Shape.ts|内核|图形与公共样式|69→69|24→24|0|
|src/domain/ShapeFactory.ts|内核|图形描述与构造|44→44|22→22|0|
|src/domain/SvgDocument.ts|内核|画布与文档树|80→80|36→36|0|
|src/domain/TreeOwnership.ts|内核|树归属与结构操作|263→263|116→116|0|
|src/extensions/AttributeHandler.ts|内核|AttributeHandler 扩展契约|14→14|0→0|0|
|src/extensions/Command.ts|内核|Command 扩展契约|34→34|0→0|0|
|src/extensions/Plugin.ts|内核|Plugin 扩展契约|14→14|0→0|0|
|src/extensions/Registry.ts|内核|有序注册快照|35→35|8→8|0|
|src/extensions/ShapeProvider.ts|内核|ShapeProvider 扩展契约|50→50|0→0|0|
|src/extensions/TreeDecorator.ts|内核|TreeDecorator 扩展契约|26→26|0→0|0|
|src/extensions/index.ts|内核|公开 API|8→8|0→0|0|
|src/extensions/synchronous.ts|内核|拒绝异步回调结果|8→8|3→3|0|
|src/host/PluginHost.ts|装配处|激活插件与发布注册表|32→32|11→11|0|
|src/host/PluginLoader.ts|装配处|解析清单与加载模块|100→100|36→36|0|
|src/host/PluginManifest.ts|装配处|比对贡献集合|33→33|23→23|0|
|src/host/RegistrationTransaction.ts|装配处|暂存及校验注册|86→86|70→70|0|
|src/host/defaults.ts|装配处|组装内置能力与选择加载模式|23→31|8→15|+7|
|src/io/ConsoleTerminal.ts|内核|控制台适配|97→97|44→44|0|
|src/io/FileStore.ts|内核|文件访问契约|6→6|0→0|0|
|src/io/LocalFileStore.ts|内核|本地文件读写|107→107|33→33|0|
|src/io/Terminal.ts|内核|终端契约|8→8|0→0|0|
|src/main.ts|装配处|启动 CLI|13→13|0→0|0|
|src/svg/SvgCodec.ts|内核|安全解析和序列化 SVG|326→326|147→147|0|
