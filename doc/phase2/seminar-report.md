# SVG 编辑器插件式重构的架构决策与效果分析

高级软件开发课程 · 小组 Lab Phase 2 第二部分 · CLI 讨论稿

**讨论问题**　给编辑器增加一种有内部结构、专用属性和持久化语义的图形，需要改动哪些已有模块？以 `box` 为例，框架定型后，一个插件包就能定义其创建、属性编辑和读写行为，接入时只需在组合根或配置中选用该包。代价集中在此前的框架改造，包括容器约束、注册校验和快照一致性检查。下文分别考察框架建设成本与后续接入成本。

## 一、重构背景与设计目标

[Phase 1 §4.3–4.4](../../requirements/phase1.md) 已规定一条编辑命令对应一个撤销单元，并预留复合图形 `box`。[Phase 2 第二部分](../../requirements/phase2.md) 进一步要求通过四个扩展点接入新行为。判断原设计能否支持这一变化，需要分别考察已有对象的多态执行能力和新对象的接入方式。

![图 1　Phase 1 的模块依赖，命令登记集中在分发器，图形构造集中在固定工厂](images/cli-before.png)

图 1 中已有可复用的分层。以 `final`（`31e406e`）为准，[EditorService.execute](https://github.com/WSYits/svg-editor-lab/blob/31e406e5ca1ed965e63d6202d9ebcf3f4519854b/src/application/EditorService.ts#L155-L166) 已在文档副本上执行命令，备好历史与会话后再发布。真正限制扩展的是以下三处依赖。

- **命令的入口固定。** [CommandDispatcher](https://github.com/WSYits/svg-editor-lab/blob/31e406e5ca1ed965e63d6202d9ebcf3f4519854b/src/cli/CommandDispatcher.ts#L29-L63) 在构造时登记 19 条命令。即使 `stats` 只读，也要修改分发器。`set` 还会先查询属性种类，新增的 `label` 可能在编辑命令执行前就被拒绝。
- **图形目录固定。** [ShapeFactory](https://github.com/WSYits/svg-editor-lab/blob/31e406e5ca1ed965e63d6202d9ebcf3f4519854b/src/domain/ShapeFactory.ts#L30-L45) 用静态表列出六种图形。`CreateCommand`、`EditorService`、`SvgCodec` 分别实例化工厂。它们共享固定定义，却无法按会话选择一组实现。
- **普通组的假设进入了树和文件格式。** [TreeOwnership.group](https://github.com/WSYits/svg-editor-lab/blob/31e406e5ca1ed965e63d6202d9ebcf3f4519854b/src/domain/TreeOwnership.ts#L158) 直接构造普通组，[SvgCodec](https://github.com/WSYits/svg-editor-lab/blob/31e406e5ca1ed965e63d6202d9ebcf3f4519854b/src/svg/SvgCodec.ts#L129-L135) 先按标签建父节点，再插入子节点。若一个容器在构造时就必须有矩形和标题，先建空组会违背其结构要求。

因此，重构保留文档所有权、历史和 XML 校验，将具体命令、图形、属性语义和行尾标签移到插件。验收时先关闭可选插件，检查既有行为是否保持一致，再以框架基线 F（`740c67a`）为起点，检查接入新包时内核与已有插件是否保持不变。

## 二、架构设计、模块划分与依赖关系

![图 2　Phase 2 的依赖关系，上方为插件装配，下方为编辑与展示路径，右侧为公开契约](images/cli-after.png)

| 模块 | 主要职责 | 关键依赖方向 |
|---|---|---|
| 组合根 | 选择插件，组装运行对象 | [main.ts](../../src/main.ts) 调用 [defaults.ts](../../src/host/defaults.ts)，向应用和展示层注入注册结果 |
| 加载器与宿主 | 定位模块、激活插件、校验并发布 | [PluginLoader](../../src/host/PluginLoader.ts) 调用 [PluginHost](../../src/host/PluginHost.ts)，后者经注册事务生成新注册表 |
| CLI | 解释输入、分发请求、展示结果 | 分发器调用命令与应用服务，展示器读取视图和标签 |
| 应用层 | 协调编辑、历史和保存基线 | `EditorService` 使用领域对象、编解码器和 [FileStore](../../src/io/FileStore.ts) 接口 |
| 领域层 | 维护图形归属和结构约束 | `SvgDocument` 委托 `TreeOwnership`，后者调用容器约束 |
| SVG 转换 | 解析和生成 SVG | `SvgCodec` 经 Provider 创建领域对象，不访问文件或会话 |
| 内置及可选插件 | 实现具体行为 | 插件依赖内核定义的[公开契约](../../src/extensions/index.ts)，不直接访问正式会话和历史栈 |

**装配边界**　两种方式都先固定装配 19 条内置命令和六种基础图形。五个新增包（统计、目录、box、类型标签、星号）可在启动时独立启停。A 在组合根选择延迟导入的包，B 通过[配置](../../plugins.config.json)选择。当前实现对[任务书 §1](../../requirements/phase2.md#L69-L71)中“禁用任何插件”的支持限于可选包，配置未提供关闭内置包的选项。

**运行时谁依赖谁？** 内核通过四个接口调用插件对象，`src/` 中具体插件包的导入集中于 `defaults.ts`。下表区分插件可改变的行为和内核保留的控制权。换言之，四个扩展点只开放会随业务演进的变化点；跨插件的全局不变量（单次编辑原子撤销、IO 历史边界、树归属无环与唯一 ID、XML 安全校验）全部收口在内核，不对外开放覆盖。

| 扩展点 | 内核在哪里交出控制权 | 内核保留的决定 |
|---|---|---|
| `Command` | [分发器](../../src/cli/CommandDispatcher.ts#L29-L48) 查注册表后调用命令，`stats` 读取冻结视图，`dir` 无需文档 | 分词、文档门禁、参数个数及结果分类。未登记的命令仍报未知命令 |
| `ShapeProvider` | [ShapeFactory](../../src/domain/ShapeFactory.ts) 取创建描述并构造图形，[SvgCodec](../../src/svg/SvgCodec.ts#L83) 选择转换实现 | 同一组 Provider 支持帮助、创建与读写。统一检查 ID、XML 及结构，解码时无扩展匹配则尝试基础标签 |
| `AttributeHandler` | [SetAttributeCommand](../../src/application/commands/SetAttributeCommand.ts#L20) 先匹配，再向唯一命中者交付候选子树的访问权 | 无命中时沿用原属性规则，冲突或处理失败拒绝此次编辑 |
| `TreeDecorator` | [Presenter](../../src/cli/Presenter.ts#L42) 逐行收集可选标签 | 统一生成基础行，按注册顺序追加，单个标签出错时报告并跳过，未启用时保留原行 |

以 `set n2 label "处理数据 v2"` 为例，[内置命令](../../plugins/builtin-commands/index.ts#L44) 将原始值交给 [EditRequests.set](../../src/application/EditRequests.ts)，由 [EditorService.execute](../../src/application/EditorService.ts#L183-L201) 在候选文档上执行。[BoxAttributeHandler](../../plugins/shape-box/BoxAttributeHandler.ts) 把标题改写为 `n2-label` 的 `text`。只有应用层能发布新会话并记录一次历史。这样，插件知道标题存在哪里，应用层知道何时提交，两者都无需重复对方的规则。

## 三、关键设计决策

| ADR | 决策 | 主要收益 | 主要代价 |
|---|---|---|---|
| 001 | 在原分层上引入插件 | 复用树和历史规则 | 迁移内置实现与测试 |
| 002 | 分离两层命令，共享图形目录 | 查询不写历史，创建与读写一致 | 维护请求协议及工厂依赖 |
| 003 | 先匹配属性，拒绝歧义 | 加载顺序不改变写入语义 | 需遍历处理器，不能隐式叠加 |
| 004 | 无插件降级，识别后严格校验 | 保留标准 SVG 与结构约束 | 降级编辑可能破坏可恢复性 |
| 005 | 按保存内容判定变化 | 恢复原值即可清除星号 | 保存基线并比较整棵树 |
| 006 | 逐插件暂存，核对清单后发布 | 避免部分注册 | 维护清单，激活须同步完成 |

### 1. 为什么保留分层，并区分两种命令？

[ADR-001](adr/001-architecture-boundaries.md) 选择增量改造。整体重写会重新承担树归属、历史和文件兼容的回归风险，仅向旧分发器追加分支又会延续固定依赖。[ADR-002](adr/002-command-shape-extensions.md) 将 CLI 请求与文档编辑分开，查询可直接返回输出，编辑返回待执行对象，读写和撤销等走文档请求。代价是分发器仍需识别结果种类，新增一种文档操作可能需要扩充协议。

图形侧也避免为创建、帮助和读写各建一份目录。实际实现由 [EditorService](../../src/application/EditorService.ts#L38) 用已注册的 Provider 初始化编解码器，再复用 `codec.shapes`。这避免了不同入口认识的图形不一致，也使创建服务依赖编解码器持有的工厂。从更严格的分层看，这保留了一处轻量耦合：`ShapeFactory` 属于领域创建能力，挂在 `SvgCodec` 实例下意味着纯内存编辑也需先构造编解码器；后续若需替换格式或拆离序列化，可将 `ShapeFactory` 上提到组合根或 `EditorService` 构造，再把同一实例注入 `SvgCodec`。

### 2. 两个处理器都能改同一属性时，谁生效？

[ADR-003](adr/003-attribute-handler-contract.md) 放弃白名单先行和首个命中优先。前者会挡住新属性，后者让加载顺序悄悄决定业务语义。所有处理器用冻结视图匹配，唯一命中者通过受限查询访问候选目标与后代。匹配成本随处理器数量增加，多个插件也无法隐式叠加写入。

[失败用例](../../test/box-integration.test.ts#L102-L117) 刻意先修改标题再撤销，留下可重做记录。随后让两个处理器争用 `fill`，再让单个处理器处理 `stroke` 时先改矩形颜色后抛错。两次失败后，树视图、保存路径和历史均与之前一致，重做仍能恢复新标题。这比单独检查错误消息更能说明为何命中后不能再回退。

### 3. 没装插件和装了插件却发现文件损坏，是否应同样处理？

[ADR-004](adr/004-composite-svg-degradation.md) 将领域类型、基础展示类型和 XML 标签分开。[BoxProvider](../../plugins/shape-box/BoxProvider.ts) 通过上下文创建矩形和文字，保存为带 `data-kind="box"` 的标准 `g`。解码先确定 ID，扩展匹配优先于基础匹配，同级歧义拒绝。选定 Provider 后先递归构造子节点，再交由父节点校验完整结构。因为 [matchesSvg](../../src/svg/SvgCodec.ts#L165-L167) 在子节点构建前执行，当前架构只能依据标签和父节点自身标记（`data-kind="box"`）确定性识别扩展图形，不支持仅凭子节点形态反向推断普通 `<g>` 为 `box`；这是为避免启发式误判和回溯所做的取舍。

仅给普通组加标记无法保护必要部件。安装插件时，[BoxShape](../../plugins/shape-box/BoxShape.ts) 要求直接子节点包含类型正确的 `<id>-rect` 和 `<id>-label`，缺件则拒绝整次读取。未安装时可按普通组读写并保留标记，但不再保护标题。[往返测试](../../test/box-integration.test.ts#L119-L153) 展示了这一取舍的后果。降级后原样保存可恢复，删去标题再保存则无法按 box 读回。

### 4. 撤销回保存点后，星号是否应该消失？

[ADR-005](adr/005-dirty-tree-decoration.md) 选择比较内容。按编辑次数标记容易实现，却解释不了重复写入原值或撤销后内容相同的情形。成功读入或保存更新基线，失败保留旧基线。新画布没有基线，根和新增节点立即标星。[星号插件](../../plugins/tree-star/ModifiedStarDecorator.ts) 比较属性、元数据、父级与子序列等，差异向祖先传播。同级换位只改变容器的子序列，子节点自身无需标星。

[状态测试](../../test/modified-star.test.ts#L48-L87) 还揭示了历史与保存状态的区别。调整画布尺寸会重置历史，但尺寸改回保存值时星号可消失。计算代价是构造全树视图并比较，实例内缓存只让同一次查询的各行共享结果。

### 5. 插件声明和实际注册不一致时，何时拒绝？

[ADR-006](adr/006-plugin-assembly-manifest.md) 选择逐插件暂存。以 [shape-box](../../plugins/shape-box/index.ts) 为例，若先发布图形再发现属性处理器注册失败，用户会得到能创建却不能正确改标题的对象。[注册事务](../../src/host/RegistrationTransaction.ts#L15-L40) 在同步激活后关闭注册入口，再由[清单](../../src/host/PluginManifest.ts)核对类别与名称集合，全部通过才替换注册表。[即使插件捕获了重名异常](../../test/plugin-host.test.ts#L86)，事务仍会失败。

这种做法避免逐项撤销，[加载测试](../../test/plugin-loader.test.ts#L73)也验证了单个插件失败后仍可继续加载。配置装配（`plugins.config.json`）通过 `package.json` 的 `contributes` 声明四类贡献；[PluginLoader](../../src/host/PluginLoader.ts#L55-L108) 先通过路径检查或临时覆写 ESM `parentURL` 完成模块定位，再动态求值，从而将「顶层模块不存在（`plugin not found`）」与「传递依赖缺失或模块求值抛错（`plugin failed to load`）」明确区分。代价是额外的声明、运行时校验和同步激活约束。与候选文档事务一样，框架能丢弃自己尚未发布的状态，无法撤销插件自行产生的外部副作用。

## 四、设计模式及效果分析

**Command**　[公开 Command](../../src/extensions/Command.ts) 封装 CLI 请求。[应用层 Command](../../src/application/commands/Command.ts) 保留了原抽象类名，与[早期改名设想](design.md#L36)有区别，公开的 `EditCommand` 则是编辑请求接口。以 [MoveCommand](../../src/application/commands/MoveCommand.ts) 为例，对象保存 ID 和位移，执行时才在候选文档定位接收者并调用 `move`。调用方无需掌握几何算法。[HistoryManager](../../src/application/HistoryManager.ts) 保存文档快照，撤销不要求每个命令实现逆操作，代价是复制和保留快照。

**Composite**　叶子与 [ContainerShape](../../src/domain/ContainerShape.ts) 共享 `Shape` 抽象，容器把移动和缩放递归委派给子节点。普通组和 box 因而能共用同一个移动命令。结构操作则有不同的约束。[TreeOwnership](../../src/domain/TreeOwnership.ts#L175-L208) 在变更前校验受影响的子序列，并询问 `canUngroup()`，防止通过解组或重新分组抽走标题。

**Adapter**　[DirCommand](../../plugins/command-dir/DirCommand.ts)（Client）只要求 [DirectoryReader.list](../../plugins/command-dir/DirectoryReader.ts)（Target）返回名称和类别。[NodeDirectoryAdapter](../../plugins/command-dir/NodeDirectoryAdapter.ts)（Adapter）将 Node 的 `readdirSync` 和 `Dirent`（Adaptee）转为该接口，排序及展示交给命令。[测试](../../test/dir.test.ts) 因而能以替身验证排序，再用真实临时目录检验类型映射与失败行为。

**Decorator 的适用边界**　经典装饰器持有同接口的被包装对象并逐层委派。这里 [BoxTypeLabel](../../plugins/tree-box-label/BoxTypeLabel.ts) 和星号插件都只返回后缀，由 `Presenter` 统一拼接。它们具有附加展示行为的效果，结构上属于有序回调。好处是可[独立启停和交换顺序](../../test/box-label.test.ts)，限制是无法借此改写基础行或控制整棵树的遍历。

**依赖倒置与开闭原则**　前者解释源码依赖如何改变。例如 [GroupCommand](../../src/application/commands/GroupCommand.ts) 把创建普通组的能力传入领域操作，树模块无需导入具体组类。后者要看真实变更范围。已有契约能表达的新增行为可以局部接入，但[注册校验](../../src/host/RegistrationTransaction.ts#L73-L79)要求扩展复用已有 SVG 标签及内容模型。若要支持全新的 XML 元素，仍需重新审视内核和兼容规则。

## 五、架构重构效果与质量验证

CLI 交付版 `19b0032` 已通过 [PR #1](https://github.com/WSYits/svg-editor-lab/pull/1) 合入 `main`，合并提交为 `895b353`，两者文件树一致。

### 1. 保留了哪些行为？

依据[过程记录 §7、§11–12、§17–18](process.md)和[工程报告 §7](https://github.com/WSYits/svg-editor-lab/blob/19b0032d59375d9fa571ac07400604c87ac729e2/doc/README.md#L182)，`final`、F 和 CLI 验收快照 `e0faded` 分别通过 716、741、762 项测试，均为零失败、零跳过。T7 按名称和出现次数核对了原测试。部分测试随依赖注入调整了入口，因此还需独立验证用户可观察的行为。

[兼容脚本](../../scripts/check-phase1.mjs) 独立构建 `final`，用三组共 56 条命令比较标准输出和保存的 SVG。关闭可选插件时，A、B 均与 `final` 逐字节相同。这个结论限于所测会话。新增的 [box 会话](../transcript/box.txt) 保留了位置和标题的撤销语义，但仍显示 `undo completed`，树排版沿用原格式。默认双标签还会显示星号，与 Phase 1 任务书 §6.1 B 示例有差异。

### 2. 新插件到底改了哪些文件？

开发主线四次接入都同时改了代码装配和配置，两个标签也在同一提交中加入。为分别检验两种方式，[独立演示](ocp.md) 从 F 出发，按统计、目录、box、类型标签、星号的次序各做五次提交。以 box 为例，A（`04aef81`）新增包并修改 `src/host/defaults.ts`，B（`49dbe85`）新增同一包并修改 `plugins.config.json`。

[演示分支 A](https://github.com/WSYits/svg-editor-lab/tree/demo/cli-ocp-a) 和[演示分支 B](https://github.com/WSYits/svg-editor-lab/tree/demo/cli-ocp-b) 均已推送。远程独立核验检查了十次提交的父子关系和文件差异，确认内核、加载器和既有插件均未改动。该核验未独立重跑全量测试。

[本地核验脚本](../../scripts/check-demo.mjs) 按提交独立构建，在相同插件顺序、输入、初始文件和工作目录下比较 A/B。五个阶段的对应会话均一致。尤其是 box 会话，从无标签到仅类型再到双标签，标准输出依次为 802、814、832 字节，保存的 SVG 始终为相同的 540 字节。在这组会话中，标签改变了展示，未改变保存内容。两种装配可能共享同一缺陷，正确性还需由前述状态断言独立检验。

### 3. 可扩展性花了多少成本？

下表每格为非空代码行数（LOC，含注释）与圈复杂度总和（CC）。[度量脚本](../../scripts/metrics.mjs) 统计生产 TypeScript 源码，按函数及分支等累加 CC，排除测试、依赖和构建产物。报告终点是 `e0faded`，其 `src/` 与 `plugins/` 和 CLI 交付版 `19b0032` 相同。

| 范围 | [final](../../docs/metrics/current.md) | [框架 F](../../docs/metrics/framework.md) | [接入五个包后](../../docs/metrics/after-framework.md) |
|---|---:|---:|---:|
| 内核 | 2098 / 721 | 2157 / 789 | 2157 / 789 |
| 装配处 | 12 / 0 | 287 / 148 | 295 / 155 |
| 插件 | 0 / 0 | 415 / 125 | 653 / 221 |
| CLI 合计 | 2110 / 721 | 2859 / 1062 | 3105 / 1165 |

框架阶段增加 749 行、341 点 CC，包含原有实现迁移，不能把插件目录的 415 行都算作新功能。分发器 CC 从 55 降到 51，编解码器却从 113 升到 147，注册事务本身也有 70。接入阶段增加的 246 行中，238 行在插件，8 行在装配处。**重构将后续修改集中到了插件，系统总复杂度仍然上升。** 内核零改动由 Git 差异佐证，单凭总量不变无法排除等量替换。

## 六、与智能体协作的经验与反思

ChatGPT 辅助任务分析、架构讨论、阶段规划和远程 Git 核验，Codex 负责本地源码分析、实现、测试和文档维护。开发者控制任务范围和阶段进度、确认设计决策并执行 Git 操作。[过程记录 §7–8、§12](process.md) 记载了开发者对固定内置装配、单次编辑提交、降级策略、保存点语义及框架基线 F 的确认。

- **用已有代码检查建议。** [C03](process.md#L54-L58) 记录了智能体自查时发现的遗漏。若只在编辑命令内部增加属性处理器，旧 CLI 仍会提前拒绝新属性。修正后的契约规定先匹配再解析。[集成测试](../../test/extension-integration.test.ts#L43) 分别验证了新增属性与改写既有属性语义。这个案例说明，审查接口时要沿输入路径一直查到首次可能拒绝请求的位置。
- **先用反例检验框架，再接入正式插件。** T3 在 F 之前复现了[嵌套克隆丢失类型](../../test/container-provider.test.ts#L112)和[非法输出中断会话](../../test/cli-process.test.ts#L199)等问题。前者促使[快照复制](../../src/domain/SvgDocument.ts#L71)递归检查类型、顺序和元数据，后者促使分发器在展示前检查结果。分阶段验收使这些修正计入框架成本。
- **提前设计证据。** T7 的独立重放可以验证可行性，却无法改变原提交同时修改两处装配的事实。T8 才补齐独立提交。以后可在确认契约时同步约定每步允许改动的路径、反例和比较基准，减少事后重建证据的工作。
- **引入搭档独立审校对抗同源盲区。** 定稿前由第二位成员独立对照任务书、`final` 及 `main` 源码复核讨论稿与关联文档，修正了 `design.md` 引用行号和部分文档中演示分支推送状态的过时表述，并补充识别出外部自定义 `EditCommand` 的结构宏命令边界、`SvgCodec` 标记驱动识别时序及 `codec.shapes` 的轻量依赖债。这验证了实现者之外的第二视角有助于发现同源生成阶段容易略过的接口与文档边界。

协作中，AI 生成代码和测试的速度可能超过开发者理解跨模块行为的速度。若实现和测试断言都来自同一智能体对需求的理解，二者可能同时遗漏需求。例如，只断言 A/B 输出相同，两边的通用撤销反馈就能同时通过，掩盖与示例的差异。更可靠的做法是让开发者先说明失败后哪些状态必须不变，再由独立审查者从任务书和旧版行为推导反例。远程查验 Git 可以验证改动范围，行为正确性仍需另行验证。

## 七、总结与局限性

本次设计在五个可选包上验证了四类预期变化。最有价值的边界是由插件定义图形和属性的含义，由内核统一维护树、历史与提交规则。对于未纳入现有契约的变化，仍需重新评估改动范围。例如，外部命令插件返回的自定义 [EditCommand](../../src/extensions/Command.ts#L22-L24) 在 [EditorService](../../src/application/EditorService.ts#L188-L193) 中仅获授 `{ findById }` 候选查询权限：它能把多图形的属性或几何批量编辑封装为单个撤销单元，却无法绕过 `TreeOwnership` 直接增删或重挂节点，因此暂不支持在一个撤销单元内组合多步结构变更（如 `duplicate` 克隆插入或“对齐并编组”）。未来若需结构宏命令，需要内核补充受控的候选文档写门面或编辑命令组合器。

当前插件以可信代码在进程内运行，注册回滚不能提供安全隔离。全量快照和树比较也有时间与内存成本，现有度量无法说明大文档下的响应速度。后续宜先按节点数、嵌套深度和历史长度测量编辑、撤销与树查询，再决定是否引入结构共享或增量比较。若开放第三方插件，还需另行设计权限与隔离机制。
