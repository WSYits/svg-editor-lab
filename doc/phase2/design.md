# Phase 2 CLI 插件式重构 — 架构设计方案

- 2026-12-14 确认 T1 公共契约。六份 ADR 已实施，CLI 验收快照为 `e0faded`，验收结果及保留差异见 §9–10。
- 小组三部分分仓提交，本仓库仅交付 Phase 2 第二部分 CLI。
- 兼容基线：`final`（`31e406e5ca1ed965e63d6202d9ebcf3f4519854b`）。
- 需求依据：[Phase 1](../../requirements/phase1.md) §2–6.1、[Phase 2](../../requirements/phase2.md) 第二部分 §1–7。
- 历史依据为 [Phase 1 工程报告](../README.md#svg-editor-lab--phase-1-工程报告)，也可执行 `git show final:doc/README.md`。
- 开发规范：[AGENTS.md](../../AGENTS.md)。原计划见 [plan.md](plan.md)，决策见 [ADR](adr/)，实际过程见 [process.md](process.md)。

本文保留 T1 的设计依据和示意图，并注明实际实现与原方案的差异。接口以[公开源码](../../src/extensions/index.ts)为准，运行时调用位置见[工程报告 §1](../README.md#1-扩展点清单)。

## 1. 背景与目标

Phase 1 是基于 TypeScript、Node.js 的命令行 SVG 编辑器，已有六种图形、19 条命令、Composite 领域模型、Command 编辑命令、快照式 Undo/Redo、SVG 受控子集读写及 IO 隔离。T0 复测 716 项通过，环境差异见过程记录 §7。

Phase 1 采用分层设计，但扩展仍集中在固定位置：`CommandDispatcher` 私有命令表与 `ShapeFactory` 静态图形表；`SetAttributeCommand` 仅调用图形自身的属性设置方法；`Presenter.tree` 固定生成行文本。因此 Phase 2 的目标是建立稳定内核与独立插件，而非重新实现所有功能。

### 1.1 需求与设计目标

| 目标 | 依据或性质 | 验证方式 |
| --- | --- | --- |
| 四个扩展点及其注册、调用、缺省行为 | P2 §1 | 最小独立实现及测试 |
| stats、dir、box、属性语义、两个树标签 | P2 §2–5 | 专项测试及会话 |
| 内核不依赖具体插件，接入插件内核零改动 | P2 §1、4–6 | import 审查、Git diff |
| 两种装配共用注册路径且输出一致 | P2 §6 | 实际构建产物上的 A/B 比较 |
| 原有功能、错误优先级和输出兼容 | P2 §1、6 | 禁用可选插件，与 final 比较 |
| 增量重构、复用已有事务及测试、避免过度设计 | 项目设计选择 | 审查改动范围及回归 |

不实现热加载/卸载、插件市场、远程安装、版本依赖求解或第三方沙箱。插件为可信的进程内代码，公开 API 是工程约束而非安全沙箱。

## 2. Phase 1 基线与重构目标（基于 final）

| 文件/类 | 现状 | 目标改动 |
| --- | --- | --- |
| `src/cli/CommandDispatcher.ts` | 私有 `Map`；构造时直接注册 19 条命令；help 复用命令表 | 注入注册查询，移出具体命令定义；保持分词/门禁/参数错误顺序 |
| `src/application/commands/Command.ts` | `execute(candidate: SvgDocument): CommandResult` | 原拟改名 `EditCommand`。实际保留抽象类名 `Command`，另定义公开的 [EditCommand](../../src/extensions/Command.ts#L22-L24) 接口 |
| `src/domain/ShapeFactory.ts` | 静态六种图形定义；create/describe/describeSvg/attributeKind | 使用会话共享 Provider；不再固定类型列表 |
| `src/application/commands/CreateCommand.ts` | 自行 new ShapeFactory；直接插入并生成摘要 | 注入创建能力；支持通用操作摘要 |
| `src/application/EditorService.ts` | 自行查询工厂；候选快照、统一提交；冻结查询投影 | 注入共享契约；保持事务；提供只读保存基线 |
| `src/application/commands/SetAttributeCommand.ts` | 定位图形后直接 setAttribute | 在候选文档内匹配 AttributeHandler，缺省保留原规则 |
| `src/domain/GroupShape.ts`、`TreeOwnership.ts` | 组递归几何、所有权/顺序管理；直接创建 GroupShape | 抽取通用容器能力、注入普通分组创建、候选结构校验 |
| `src/svg/SvgCodec.ts` | 私有工厂；先建父再插入子；type 即 XML 标签 | 共享 Provider，分离领域类型与 XML 标签，自底向上构建 |
| `src/cli/Presenter.ts`、`src/application/QueryView.ts` | 固定 tree 渲染，视图没有保留属性与基线 | 通用行尾组合及只读展示/状态数据 |
| `src/main.ts` | 显式创建 Service/Codec/Dispatcher/IO | 统一组合根、宿主及配置加载 |
| `EditorSession`、`HistoryManager`、`Tokenizer`、`FileStore` | 已有隔离、历史与 IO 能力 | 优先复用，必要变化须独立验证 |

T0 实测及环境限制见 [过程记录 §7](process.md)。

## 3. 总体架构与依赖

保留原有分层，引入微内核式插件架构。内核负责稳定机制，插件实现变化的行为，宿主负责发现、选择、加载、校验与装配。

### 3.1 重构前模块依赖图（Phase 1）

```plantuml
@startuml
skinparam componentStyle rectangle
component "main.ts" as Main
component CLI
component Application as App
component Domain
component "SvgCodec" as Svg
interface FileStore
interface Terminal
component "LocalFileStore" as FS
component "ConsoleTerminal" as CT
component saxes
Main --> CLI
Main --> App
Main --> Svg
Main --> FS
Main --> CT
CLI --> App
CLI --> Terminal
App --> Domain
App --> Svg
App --> FileStore
Svg --> Domain
Svg --> saxes
FS ..|> FileStore
CT ..|> Terminal
@enduml
```

### 3.2 T1 目标架构（逻辑依赖）

```plantuml
@startuml
skinparam componentStyle rectangle
package "Host / composition" {
  component "Composition root A/B" as Root
  component "PluginLoader" as Loader
  component "PluginHost" as Host
  Root --> Loader
  Root --> Host
  Loader --> Host
}
package "Core" {
  component CLI
  component Application as App
  component Domain
  component "SvgCodec" as Svg
  component "IO contracts" as IO
  interface "Public extension contracts\nCommand / ShapeProvider / AttributeHandler / TreeDecorator" as API
  component "Registries (internal)" as Reg
  CLI --> App
  CLI --> IO
  App --> Domain
  App --> Svg
  App --> IO
  Svg --> Domain
  CLI --> API
  App --> API
  Svg --> API
  Reg --> API
  API --> Domain : public abstractions only
}
package Plugins {
  component "Builtin commands" as BC
  component "Builtin shapes" as BS
  component "stats / dir" as CD
  component "box (shape + attributes)" as Box
  component "modified-star / box label" as Labels
}
component "Concrete IO adapters" as Adapters
Root --> CLI
Root --> App
Root --> Svg
Root --> Adapters
Root --> BC
Root --> BS
Root ..> Box : A: explicit assembly example
Host --> Reg
Host --> API
BC ..> API
BS ..> API
CD ..> API
Box ..> API
Labels ..> API
Adapters ..|> IO
@enduml
```

图中 API 是逻辑上的契约集合，不要求所有接口物理集中于同一文件或同一层；例如领域侧 Provider 契约不得反向依赖 CLI。`extensions/index.ts` 作为插件导出门面，内核内部直接引用所属层的细粒度契约，而不是通过聚合入口导入所有模块。

### 3.3 职责与依赖约束

- Domain：图形、通用容器、文档、所有权、几何及结构规则；不依赖应用、CLI、XML、IO、宿主或具体插件。
- Application：事务、会话、历史及公开编辑/查询能力；依赖领域、编解码及抽象 IO，不依赖 CLI 内部。
- CLI：分词、通用命令查找、门禁及结果格式化；不直接修改领域状态。
- SVG：通用 XML 解析、转义、校验、资源限制及 Provider 调用；不访问文件系统和会话。
- 公开 API：扩展接口、只读数据视图、有限编辑能力及公开领域抽象，不暴露 TreeOwnership、EditorService、HistoryManager 或可写注册表。
- 插件：只依赖公开 API、自身模块及必要的外部适配能力。不得导入其他具体插件或宿主内部实现；需要基础图形时通过已注册的公开创建能力获得。
- 宿主：实例化及连接具体实现、装配、清单和注册事务，不承担具体编辑语义。

上图保留设计时的逻辑关系。实际由 [EditorService](../../src/application/EditorService.ts#L38) 构造编解码器，显式插件导入集中在 [defaults.ts](../../src/host/defaults.ts)。实际依赖图见[工程报告](../README.md#重构前后依赖图)，导入审查记录见 [T3](process.md#L160-L165)。

### 3.4 主要目录

```text
src/
  domain/               # Shape、ContainerShape、SvgDocument、TreeOwnership 等
  application/          # 编辑事务、会话、历史、公开能力实现
  cli/                  # Tokenizer、Dispatcher、Presenter、Repl
  svg/                  # 通用 SvgCodec
  io/                   # 文件和终端能力
  extensions/           # 公开 API 门面、扩展契约及内部注册设施（按依赖调整）
  host/                 # PluginHost、PluginLoader、配置及清单校验
  main.ts               # 顶层装配/启动入口
plugins/
  builtin-commands/
  builtin-shapes/
  command-stats/
  command-dir/
  shape-box/            # Provider、BoxShape、AttributeHandler
  tree-star/
  tree-box-label/
plugins.config.json
test/
scripts/
doc/phase2/
docs/metrics/
```

默认插件提供基础图形及 CLI 命令。内置命令通过公开上下文中的 [EditRequests](../../src/application/EditRequests.ts) 构造编辑请求，沿用内核已有的十种编辑行为。测试包 `plugins/test-probe` 不参与默认装配。

## 4. 扩展点设计

以下片段节选公开接口。内核定义扩展点，插件以类或实例实现。注册表按类别和名称组织，各 CLI 实例独立，保持注册顺序并拒绝同类重名。

### 4.1 Command

CLI 命令与文档编辑事务分开。查询和环境命令不进入 Undo/Redo。

```ts
interface Command {
  readonly name: string;
  readonly syntax: string;
  readonly requiresDocument: boolean;
  readonly minArgs: number;
  readonly maxArgs: number;
  execute(args: readonly Token[], context: CommandContext): CommandOutput | EditCommand | DocumentRequest;
}
```

`Token` 保留值及引号信息。[CommandContext](../../src/extensions/Command.ts) 提供只读查询和编辑请求构造器，`dir` 另行注入目录适配器。查询返回 `CommandOutput`，编辑返回单个 `EditCommand`，文档操作及撤销重做返回单个 `DocumentRequest`。只有内核执行并提交请求。

分发器先分词、查表，检查文档与参数个数，再由具体命令解释参数并返回输出或请求。help 使用同一命令注册表和图形创建描述。内置命令的注册顺序与 final 一致。

#### stats（P2 §2.1）

独立插件 `command-stats`；无参数，需要文档。按当前子节点顺序 DFS，叶子类型按首次出现顺序计数，容器单独计数，画布根不计入；空容器不能因无子节点误判为叶子，公开视图需有明确容器能力字段。不进入历史，不改变文档及 dirty。空文档输出 `(total 0, containers 0)`；其余格式按任务书。

#### dir 与 Adapter（P2 §2.2–2.3）

独立插件 `command-dir` 无需参数和文档。目录访问使用以下[接口](../../plugins/command-dir/DirectoryReader.ts)。

```ts
interface DirectoryEntry {
  readonly name: string;
  readonly kind: 'directory' | 'file' | 'other';
}
interface DirectoryReader {
  list(path: string): readonly DirectoryEntry[];
}
```

- 客户端 DirCommand 依赖目标接口 DirectoryReader。适配器 NodeDirectoryAdapter 转换 Node.js 的 readdirSync 与 Dirent。[独立测试](../../test/dir.test.ts#L23-L42)注入实现 list 的对象作为替身。
- 获取命令执行时的进程 cwd（注入 `() => string`，生产使用 process.cwd），不使用 SVG 路径、不 chdir、不递归、不跟随符号链接。
- 隐藏项保留，`.`/`..` 排除；目录在前，普通文件在后，各组按确定性的名称升序（采用 JS 字符串码元比较，不依赖系统 locale）。特殊项显示 `[OTHER]  name`，置于文件之后并单独排序。
- 任务书正文规定标记后两个空格，而示例 `[FILE] demo.svg` 为一个空格。按正文使用两个空格；空目录及读取失败格式严格遵守任务书。
- 读取失败 `error: cannot read directory: <path>`，随后仍可执行命令；不修改文档、路径、cwd、dirty、Undo/Redo。测试替身和真实临时目录均需覆盖；A/B 比较时固定目录，日志写到目录外。

### 4.2 ShapeProvider

将图形创建和转换语义从固定工厂抽出，整个会话共享同一 Provider 查询能力。CLI 参数描述与 XML 描述独立；领域 type、标准 XML 标签、基础展示标签分别定义。

```ts
interface ShapeProvider {
  readonly type: string;
  readonly displayType: string;
  readonly defaultGroup?: boolean;
  describeCreation(): CreationDescription;
  editableKind(attribute: string): AttributeKind | undefined;
  describeSvg(): SvgShapeDescription;
  create(request: ShapeCreationRequest, context: ShapeCreationContext): ShapeCreationResult;
  matchesSvg(element: SvgElementView): boolean;
  fromSvg(element: SvgElementView, children: readonly Shape[], context: ShapeCreationContext): Shape;
  toSvg(shape: Shape): SvgElementData;
}
interface ShapeCreationResult {
  readonly shape: Shape;
  readonly summary?: string;
}
```

- `ShapeFactory` 从共享的 Provider 集合中查找类型、描述和默认分组实现，校验构造结果。
- `ShapeCreationContext` 提供通过注册的基础 Provider 创建独立子图形的能力；不允许直接修改当前文档、历史或注册表。所有新增子树完成后一次插入。普通 group 创建也必须通过注入能力，避免 TreeOwnership 直接 new 具体 GroupShape。
- `SvgShapeDescription` 必须说明标准 XML 标签、内容种类（容器/文本/空）、属性描述及基础/扩展识别层级，不能仅凭 matchesSvg 布尔结果推断优先级。注册时检查必要元数据；解析时扩展匹配优先、无扩展则基础匹配、同层多匹配拒绝。
- `SvgElementView/Data` 为结构化数据，不提供原始 XML 拼接接口。由 codec 统一递归子节点，Provider 仅转换本节点及接收已构建子节点；编码返回的数据仍须接受通用安全与资源约束。
- 基础 Provider 负责原有属性参数和数值规则。默认 set 由 editableKind 独立描述，不能从创建参数或 XML 属性推导。
- 创建摘要可选；默认沿用 final 原格式（含 in 后缀），插件特有摘要通过通用结果契约返回。读回不生成编辑历史或成功编辑摘要。

### 4.3 AttributeHandler

```ts
interface AttributeHandler {
  readonly name: string;
  handles(shape: ReadonlyShapeView, attribute: string): boolean;
  apply(context: AttributeContext, shapeId: string, attribute: string, value: string): AttributeResult;
}
interface AttributeContext {
  findShape(id: string): Shape | undefined;
}
```

上下文仅可查找候选目标及其子树，不泄漏正式状态或历史。候选图形也不能在提交后形成正式状态的可变别名，沿用 EditorSession clone 隔离。`handles` 接收冻结视图，无副作用；`apply` 同步执行。`AttributeResult` 可含通用摘要；不返回内部对象或回调。

`set` 先定位目标，再匹配处理器；在匹配之前不得执行原白名单或强制数字转换。0 个命中：按 final 的属性种类、数值解析、白名单和错误顺序处理；1 个：由处理器校验原字符串并执行；多个：拒绝并报 `error: ambiguous attribute handler: <id>/<attr>`。已命中而处理失败时不再默认回退。一次 set 只提交一次编辑事务，即使多个子部件被修改；部分修改后抛错时文档、默认路径、Undo/Redo 及禁用状态不变。

### 4.4 TreeDecorator

```ts
interface TreeDecorator {
  readonly name: string;
  decorate(node: TreeNodeView, context: TreeDecorationContext): string | undefined;
}
```

`TreeNodeView` 区分画布根和图形。图形视图包含实际类型、展示类型、ID、父级、属性、保留元数据、容器能力与子节点。`TreeDecorationContext` 提供冻结的完整文档视图与保存基线，子树查询也使用同一比较范围。展示器逐行按注册顺序追加非空单行标签，每项前加一个空格，遇到异常则诊断并跳过该项。无标签时沿用 final 的基础行。这里采用有序回调，未使用经典 Decorator 的逐层对象包装。

### 4.5 扩展点清单

| 接口 | 调用位置 | 实现 | 缺省行为 | 违反契约 |
| --- | --- | --- | --- | --- |
| Command | `CommandDispatcher.execute` | 内置、stats、dir | 原 19 命令 | 未注册报 unknown command；参数/业务错误按统一规则 |
| ShapeProvider | 工厂创建/描述、Codec 构建/编码、普通分组创建 | 六种基础、box | 原六种图形、未知类型报错 | 重名拒绝；读入/创建失败不提交 |
| AttributeHandler | `SetAttributeCommand.execute` | box 属性 | 原白名单 | 多命中拒绝，失败不回退且历史不变 |
| TreeDecorator | `Presenter.tree` | modified-star、box-type-label | 原 tree | 跳过异常或非法标签并诊断；查询不改变文档 |

实际文件、函数、缺省处理及错误行为见[工程报告 §1](../README.md#1-扩展点清单)，测试与回放见[工程报告 §7](../README.md#7-复验度量与交付边界)。

## 5. 复合图形与事务

### 5.1 通用容器抽象

采用 `ContainerShape extends Shape`，统一子节点访问、几何操作、clone、结构约束。普通 `GroupShape` 和 `BoxShape` 为具体实现，前者保持原有语义。核心树管理只依赖容器能力，不认识 box。

```ts
abstract class ContainerShape extends Shape {
  canUngroup(): boolean { return true; }
  validateChildren(children: readonly Shape[]): void { /* ordinary group permits any valid child list */ }
}
```

容器基类通过 TreeOwnership 登记真实成员。普通组创建由注入工厂提供，所有权模块只引用容器类型，不导入具体组实现。框架须先检查全局唯一 ID、无环、单一归属、合法目标及所有候选子节点列表；多态校验应在原子发布前执行，避免边修改边校验。group、addto、remove、ungroup、front/back 等所有结构变更路径都须覆盖，包括跨父级操作。禁止公开绕过校验的 claim/release、临时所有权 token 或单独组增删入口。构造时避免调用依赖子类尚未初始化字段的虚方法。普通分组和解组顺序保持 final。

### 5.2 Box 领域语义（P1 §4.4，P2 §3–4）

`create box <id> <x> <y> <w> <h> "<标题>" [in <containerId>]`。内部为 `<id>-rect` 与 `<id>-label`，类型分别 rect/text。必要子部件为直接子节点，允许额外子节点及嵌套 box（项目选择）。默认框体和文字位置参考 P1 §4.4/§6.1：示例 `n1 120 100 160 60` 的矩形 fill `#4a90d9`、文字 `(140,135)`；项目采用 `(x + w/8, y + h/2 + 5)` 作为初始文字位置，属于根据示例选定的模板。允许部件重排及合法属性编辑，保持直接归属、派生 ID 和类型。

- Provider 完整构建子树，校验必要部件，再由文档一次插入，派生 ID 与全局 ID 冲突则整条失败。
- 支持整体 move、scale、delete，允许被 group 和 in 嵌套。必要部件删除/移走导致非法时拒绝，包含间接 group/addto 路径；删除完整 box 合法。必要部件位置/顺序及其他属性操作的合法范围需要显式测试，不能因保护而禁止合法普通组操作。
- `ungroup box` 拒绝，错误为 `error: cannot ungroup composite shape: <id>`，包括顶层 box；普通顶层组仍使用原有错误。具体错误优先级由通用多态解组契约实现，而非核心判断 box 名。
- `set fill` 修改内部矩形，`set label` 修改内部文字；处理器通过公开方法执行。其他属性无处理器命中时使用对应的原规则。
- clone 保留真实类型、ID、几何、样式、保留元数据、子部件和顺序；不退化为 Group。验证历史快照、Undo/Redo、读回。原有组几何失败回滚契约需检查所有新类型，保证已有效属性可恢复及必要的不变量。

### 5.3 复用编辑事务

```plantuml
@startuml
actor User
participant Dispatcher
participant "EditorService" as Service
participant "Candidate document" as Candidate
participant "Registered handler" as Handler
User -> Dispatcher : set id attr value
Dispatcher -> Service : execute(edit command)
Service -> Candidate : clone current document
Service -> Handler : match frozen view / apply on candidate
alt success and valid candidate
  Service -> Service : prepare result + history + new session
  Service -> Service : publish one state
else failure
  Service -> Service : discard candidate; preserve current state
end
Service --> Dispatcher : result or error
@enduml
```

保留原子发布、同步写重入防护、结果与历史准备先于发布；候选引用不得跨执行污染正式状态。Undo/Redo 先准备全部快照及历史，再一次发布。成功 init/read/save/canvas 修改（包括相同尺寸）继续建立历史边界；读和保存失败不改变任何正式状态。查询及 dir/stats 不进入事务历史。不能宣称回滚进程终止、断电或任意插件外部副作用。

## 6. SVG 编解码与降级

Provider 负责图形语义，Codec 负责通用 XML 规则。采用自底向上建树，以便复合图形在构造完成时就合法：

1. 原有 UTF-8 字节上限、完整 XML 1.0 字符预检、XML 解析、命名空间和内容安全约束。
2. 预遍历所有节点，沿用原缺失 ID 分配、警告顺序、全局重复 ID 拒绝及资源限制。
3. 按标准标签校验内容，按标记选择 Provider，再递归构建子节点并构造本节点。识别后结构错误不得回退基础匹配。
4. 在完整候选文档中验证领域约束；成功后由应用服务提交，失败保留旧文档和历史。

扩展匹配优先于基础标签匹配，优先层级和冲突策略通过通用 Provider 元数据实现。box 保存为标准 `<g id="n1" data-kind="box">` 及实际 rect/text 子树；不输出 `<box>` 或非标准 label 属性。已安装插件且结构合法时恢复 BoxShape；已安装但必要部件缺失或类型错误时，拒绝整个读入。未安装时使用基础 g Provider 并保留安全的 `data-kind` 元数据，图形视觉与基础编辑能力不损失，box 特殊语义降级；如果以后重装插件而结构仍合法，可以恢复。重复 ID 始终拒绝，不能靠降级消除。

保留 Phase 1 受控 SVG 子集（见历史报告与 AGENTS.md）；不可放松字符、DTD/PI、资源引用、transform/CSS、单位/坐标映射、保留属性白名单等规则以迁就插件。Codec 仍不访问文件、不打印。插件数据必须经统一校验及转义。保存时先完成所有业务准备，再按原有 FileStore 原子替换语义执行，写入成功后发布新会话及保存基线。

## 7. 树标签与 dirty

按内容与保存基线差异判断 dirty，子节点修改向祖先传播，新建节点标记；多个标签按注册顺序拼接。未保存的新画布根标记。类型标签和星号分别为独立插件，不互相调用；类型标签根据真实领域 type 判断，降级普通 g 即使保留 data-kind 也不标 `(box)`。基础展示类型由通用契约提供，box 无标签时基础行 `g#id`。

应用层从同一已提交状态提供当前文档与保存基线的冻结视图，保存前准备新基线，写盘成功后随会话发布。`ModifiedStarDecorator` 在实例字段中维护比较缓存，不订阅命令事件。

| 操作 | 比较基线 | 预期 |
| --- | --- | --- |
| init 成功 | 无保存基线（`undefined`） | 画布和所有新节点标星 |
| read/save 成功 | 替换为当前内容 | 清除星号 |
| read/save 失败 | 不变 | 状态不变 |
| 编辑/resize | 不变 | 根据差异标记（resize 仍建立历史边界） |
| undo/redo | 不变 | 重算差异 |
| tree/show/help/stats/dir | 不变 | 无编辑副作用 |

比较字段覆盖类型、ID、属性、保留元数据、父节点、子节点列表及顺序、画布属性。星号插件为基线中的节点建立 ID 索引，比较属性映射时不受键插入顺序影响；删除节点通过父节点子序列变化传播，跨组移动比较新旧父级，顺序变化标记受影响容器及祖先，单纯同级移位不标记节点。不依赖 XML 排版或哈希碰撞概率。未发生内容变化的编辑可以进入原历史，但不必显示星号。保存后再次编辑再 undo 到保存点，星号消失；redo 重新出现。保存仍是原有历史边界。

## 8. 插件宿主与装配

### 8.1 插件公开接口与清单

```ts
interface Plugin {
  activate(context: PluginContext, options?: unknown): void;
}
interface PluginContext {
  registerCommand(command: Command): void;
  registerShape(provider: ShapeProvider): void;
  registerAttribute(handler: AttributeHandler): void;
  registerDecorator(decorator: TreeDecorator): void;
}
```

每次激活创建独立扩展实例，不能依赖 ESM 缓存默认导出天然隔离状态。默认导出为无状态 Plugin 实例（activate 内 new 实际扩展对象）。激活同步，只做初始化及注册，不执行不可回滚业务副作用。

以下节选自 [box 包清单](../../plugins/shape-box/package.json)。未声明的贡献类别视为空集合。

```json
{
  "name": "@svgframe/plugin-shape-box",
  "contributes": {
    "shapes": ["box"],
    "attributes": ["box-attributes"]
  }
}
```

本方案将 box 类型标签另设独立插件，其 package.json 声明 decorators；与任务书允许一个插件提供多类贡献的示例兼容。清单校验不能依赖计数、顺序或插件自述的替代清单。类别内重名拒绝；不同类别同名允许。验证清单结构、名称、重复声明及实际注册，具体异常文案遵循 P2 §6，未指定者记录约定。

### 8.2 原子注册

```plantuml
@startuml
start
:获取插件、package.json 和 options;
:创建候选注册状态与激活上下文;
:activate（每次注册检查冲突）;
:关闭激活上下文;
if (无错误且声明集合等于实际注册?) then (yes)
  :一次提交全部注册;
else (no)
  :丢弃全部暂存注册并报告错误;
endif
:继续下一插件;
stop
@enduml
```

暂存注册覆盖四类贡献，正式 registry 不暴露给插件。发现重复后事务失效，即使插件捕获异常也不得提交；激活结束后上下文不能继续注册。校验通过后宿主一次替换注册表。失败不影响已成功插件，也无法撤销插件自行产生的外部副作用。

### 8.3 双装配

A：唯一顶层组合根通过延迟 import 显式选择新增插件，传入真实 package.json 清单和 options，经 PluginHost 同一加载路径激活。B：通用 loader 根据根目录配置读取模块名，解析默认导出与清单后交给相同 Host；加载器不能硬编码具体包名或映射。两种方式使用同样的默认内置能力、扩展实例初始化、错误报告与注册顺序。

```json
{
  "plugins": [
    { "module": "./plugins/command-stats" },
    { "module": "./plugins/command-dir" },
    { "module": "./plugins/shape-box" },
    { "module": "./plugins/tree-box-label" },
    { "module": "./plugins/tree-star", "enabled": true }
  ]
}
```

框架编译范围纳入 `plugins/**/*.ts`。本地目录先读取该目录的 `package.json`，按其 `main` 指向 `dist/plugins/<目录>/index.js` 的相对路径解析，再按文件 URL 导入。包名按配置位置解析 ESM 入口并关联所属包清单。相对路径基于配置文件目录；包名按运行时模块解析规则；enabled 缺省 true，false 完全跳过；options 原样传给插件，由插件按需校验。启动 cwd 与配置文件目录不得混淆。配置整体非法时仅启动内置能力。默认内置命令和图形同样经注册路径装配，不因关闭可选插件而失效。

| 情况 | 输出（P2 §6） |
| --- | --- |
| 顶层模块不存在 | `error: plugin not found: <module>` |
| 无默认导出 | `error: plugin has no default export: <module>` |
| 清单不一致 | `error: plugin manifest mismatch: <name> (declared: …, registered: …)` |
| activate 抛错 | `error: plugin failed to activate: <name> (<reason>)` |
| 同类重名 | `error: duplicate registration: <category>/<name>` |
| 配置非法 | `error: invalid plugin config` |

模块存在但求值失败或传递依赖缺失，应按加载失败报告而非顶层模块不存在，使用项目补充格式 `error: plugin failed to load: <module> (<reason>)`。清单缺失/非法、默认导出不符合契约也应明确报告，继续其他插件。普通插件故障不导致 CLI 退出；内置默认能力是否完整必须独立检查，不把缺失内置能力宣称为兼容成功。

## 9. 验收设计与课程证据

| 对象 | 证据 |
| --- | --- |
| 默认能力 | 重新运行原有测试；禁用全部可选插件，与 final 实际会话输出比较 |
| 四扩展点 | 最小类实现注册、调用、缺省与异常测试；正式插件独立测试 |
| stats/dir | DFS、空文档、顺序、真实目录与替身、未 init、历史不变、A/B 一致 |
| box | 子树 ID 冲突、嵌套、move/scale/delete、必要部件保护、clone、读回及降级、重复 ID 拒绝 |
| 属性事务 | 命中/未命中/冲突、部分修改失败且 Redo 保留、一次 undo/redo |
| 树标签 | 单独启用/共存/禁用、保存与失败、祖先传播、undo/redo、内核渲染器零差异 |
| 宿主 | 四条规定失败、重复注册、回滚、捕获异常、无效配置、模块依赖失败、继续加载 |
| OCP | 独立接入提交，A 只改一个顶层装配文件；B 不改已有运行代码；新增插件目录排除后检查实际内核与既有插件路径 |
| 双装配 | 基础、box、stats/dir 会话；集合、顺序、options、初始文件、cwd 相同，逐字节输出比较 |
| 度量 | Git 历史脚本按内核/装配/插件分类，行数与圈复杂度增量，排除依赖和产物，VSCode 单列 |

框架基线 F（`740c67a`）完成四个扩展点与默认行为回归，首次度量随 `2df8dad` 入库。原开发线四次接入均同时修改两处装配。[独立演示](ocp.md)从 F 出发，分别验证 A/B 各五次接入，两种标签的提交均未修改内核或渲染器。

[兼容性复验](../README.md#测试与兼容性)对照 final 的实际输出。P1 §6.1 B 的 12 条命令另行回放，分别比较无标签、仅类型、仅星号和双标签。原方案只在不改变历史边界且无需逆操作时考虑增加摘要。实际保留快照历史与 `undo completed`，撤销恢复位置和标题，但反馈和树排版与示例有差异。

[工程报告](../README.md)列出扩展点、装配说明、PlantUML、目录适配器、ADR 与测试。[验收快照度量](../../docs/metrics/current.md)与[交付候选度量](../../docs/metrics/final-delivery.md)均由 Git 历史生成，统计内容一致。小组分仓安排与任务书 §7 同仓要求的差异见[项目首页](../../README.md)。

## 10. T1 决策与实施差异

- 开发者确认 ADR-001–005 的核心行为。19 条命令与六种图形固定装配，只有五个新增包可独立启停。是否要求禁用内置包、逐字复现示例反馈及排版，尚无教师确认记录。
- ADR-006 与接口细节按授权确定。[加载器测试](../../test/plugin-loader.test.ts)和[宿主测试](../../test/plugin-host.test.ts)覆盖 ESM 入口、清单定位、失败回滚与继续加载。原分工为建议，搭档的实际审校见[过程记录 §19](process.md#L229-L235)。
- ADR-005 原拟保存初始空文档并另标未保存状态，实际以无基线表示尚未保存。自定义编辑请求仅获得候选查询能力，不能直接组合多步结构修改。具体限制见[讨论报告第三章](seminar-report.md#三关键设计决策)。
