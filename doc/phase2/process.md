# Phase 2 CLI 开发过程与人机协作记录

- 建立日期：2026-12-14（课程所在地日期）
- 范围：Phase 2 第二部分 CLI 插件式重构；不代替其他组员的 VSCode / deepseek harness 实践记录。
- 交付状态（2026-12-17）　CLI 开发与验收 T0–T8 已完成。`19b0032` 经 PR #1 合入 `main`（`895b353`），搭档文档审校经 PR #2 合入（`9b41371`）。三部分分仓提交，本仓库只交付 CLI。任务书 §7 要求同仓，未见教师确认分仓的记录。最终交付版本以 `p2` 标签为准。
- 依据：[Phase 1 任务书](../../requirements/phase1.md)、[Phase 2 任务书](../../requirements/phase2.md)、[Phase 1 工程报告](../README.md#svg-editor-lab--phase-1-工程报告)、[协作约定](../../AGENTS.md)、[设计草案](design.md)、[开发计划](plan.md)、[ADR](adr/)。

本文按时间保留各阶段的操作、AI 提议、人工确认和当时尚未解决的问题。§1、§2、§5–§19 中的进度描述以记录时点为准，当前进度见 §3。准备阶段的人工操作依据开发者提供的终端输出，早期源码分析依据云端 ChatGPT 经 GitHub 读取的 `final` 文件。

## 1. 已发生的准备过程

| 日期 | 工作内容 | 人的参与 | AI 的参与 | 实际结果与证据 |
| --- | --- | --- | --- | --- |
| 2026-12-14 | 理解任务书、明确范围 | 提供两阶段任务书及讨论课要求，说明两人负责第二部分 | 梳理四个扩展点、新增插件、双装配、测试与交付要求 | 形成 CLI 范围及验收要点；全组统一提交安排待协调 |
| 2026-12-14 | 选择 Phase 1 基线 | 明确使用个人已有仓库 `WSYits/svg-editor-lab` | 读取 `final` 工程报告和代表性核心源码；比较远程 `main` 与 `final` | 二者在检查时均指向 `31e406e5ca1ed965e63d6202d9ebcf3f4519854b`；未重新运行测试 |
| 2026-12-14 | 总体架构与接口讨论 | 同意继续逐阶段讨论；尚未逐项确认全部接口和 ADR | 提议增量重构、分层微内核、四个公开扩展点、候选文档事务及宿主装配 | 形成候选方案，具体签名待 T0/T1 审查 |
| 2026-12-14 | 架构审查及任务规划 | 明确本地工作区尚未建立，随后按步骤执行环境准备 | 检查公开 API 边界、命令职责、注册异常绕过等问题；拟定分工、验收和提交顺序 | `design.md`、`plan.md` 的草案依据；分工尚未获搭档确认 |
| 2026-12-14 | 建立本地开发目录 | 执行 clone、切换目录及 `git switch -c phase2 final`，提供终端结果 | 提供命令并检查版本关系；解释 Starship 查询 Node 版本超时警告 | `~/projects/svg-editor-lab-phase2` 已建立；`phase2` 初始指向 `31e406e`，当时工作区干净；终端显示 Node v26.8.1 |
| 2026-12-14 | 添加任务书 | 复制 Phase 2 任务书，执行 `git add` / `git commit` | 建议独立提交需求依据，并核对终端结果 | `28c3cca` — `docs: add phase 2 lab requirements`；新增 412 行；提交后工作区干净 |
| 2026-12-14 | 检查现有指导文档 | 执行 `ls` / `find`，提供目录清单；询问本地文件夹设置方式 | 读取远程 `final:AGENTS.md`，识别旧规则与插件架构不一致；提供本地文件夹关联方法 | 发现已有 `AGENTS.md`，采用定向修订而非新建；项目本地文件夹关联是否保存成功尚未明确确认 |
| 2026-12-14 | 准备设计文档 | 下载并替换 AGENTS，放入 design、plan 和六份 ADR，提供 Git 与文件列表 | 生成 Markdown 文档，保留待确认问题和 Proposed 状态 | 最后一次终端输出：`phase2` 上 `AGENTS.md` 已修改，`doc/phase2/` 未跟踪；尚未提交本轮设计文件 |
| 2026-12-14 | 建立过程记录 | 提供六份 ADR 已就位的目录清单 | 整理本文件，区分历史事实、AI 自审、待办和证据缺口 | 开发者随后提供目录清单，确认 process.md 与 design、plan、六份 ADR 已就位；Git 显示 AGENTS.md 已修改、doc/phase2/ 未跟踪；尚未提交 |

### 1.1 可追溯的 Git 事实

| 标识 | 意义 | 证据状态 |
| --- | --- | --- |
| `final` / `31e406e` | Phase 1 兼容基准 | GitHub 比较结果及本地 `git log` 输出一致 |
| `28c3cca` | Phase 2 原始任务书独立提交 | 当时由终端输出确认，现已包含在 `main` 历史中 |
| 设计文档提交 | AGENTS、design、plan、ADR、process | 本地 Git 已核实 `fdea39f` |
| 框架基线 F | 四个扩展点及回归、首次度量完成 | 已确认普通提交 `740c67a`（见 §12） |
| `p2` | 最终交付标签 | 打标后运行 `node scripts/metrics.mjs final p2`，与[候选报告](../../docs/metrics/final-delivery.md)核对统计内容，见 §20 |

准备阶段尚无分支推送与搭档参与的证据。后续主线合并见本文开头，独立审校与演示分支状态见 §19。

## 2. 已发生的 AI 建议、检查与修正

以下记录设计阶段的智能体自查。记录时开发者已确定仓库并准备文档，尚未逐项确认方案。T1 的决策范围见 §8。

### C01：从重新开发收敛为增量重构

- 人的输入：明确采用之前完成的个人 SVG 编辑器仓库。
- AI 检查：`final` 中已有领域 / 应用 / CLI / SVG / IO 分层；`EditorService.execute()` 在候选快照执行并一次发布；原报告记载 716 项测试通过。
- 修正方向：保留原有领域规则、历史机制及回归资产，引入插件扩展和装配，不重写编辑器。
- 依据与影响：[ADR-001](adr/001-architecture-boundaries.md)。当前仅完成远程静态阅读，尚未验证本地基线。

### C02：区分 CLI 命令与编辑事务，避免复用方式错误

- AI 检查：`CommandDispatcher` 私有 Map 已有注册雏形，但构造函数直接登记具体命令；原 `Command.execute(candidate)` 仅针对编辑事务。
- 风险：直接让 `stats` / `dir` 继承编辑 Command 会混淆只读操作与历史，且 `dir` 应可在没有文档时运行。
- 修正方向：设计公开 CLI Command 契约，保留原编辑事务抽象；仅编辑命令进入候选文档提交。通过统一注册表生成 help。
- 依据与影响：[ADR-002](adr/002-command-shape-extensions.md)。实际命名、Context 和模块边界待确认。

### C03：属性处理器需要覆盖前置校验和失败事务

- AI 检查：`CommandDispatcher` 在构造 `SetAttributeCommand` 之前调用 `EditorService.getAttributeKind()`；该方法依赖现有 `ShapeFactory.attributeKind()`。因此只在 Set 命令内部加入处理器可能仍会拒绝 `label`。
- 修正方向：候选方案先识别处理器再决定属性转换/默认校验；无匹配回退，多个匹配拒绝，处理失败不回退；统一通过已有候选文档事务提交。
- 依据与影响：[ADR-003](adr/003-attribute-handler-contract.md)。待用部分修改后抛错和已有 Redo 栈测试证明，不宣称已经通过。

### C04：box 的结构和编解码不能依靠内核特判

- AI 检查：`ShapeFactory` 为固定定义表；`TreeOwnership` 直接构造 `GroupShape`；`GroupShape.clone()` 构造普通组；`SvgCodec` 按 SVG 标签创建图形，先父后子插入；`PreservedAttributes` 可保留合法 `data-*`。
- 风险：直接增加一个 box 分支可能破坏开闭原则；必要子部件可能被移走，克隆可能丢失类型，读回可能产生不完整的复合对象。
- 修正方向：共享 Provider、通用容器约束、保留插件对象克隆语义、自底向上构建；以标准 `g` 和扩展标记序列化，缺插件降级，已安装时非法结构拒绝（候选策略）。
- 依据与影响：[ADR-004](adr/004-composite-svg-degradation.md)。模板位置、反馈格式和结构约束边界仍待确认；所有改造未实施。

### C05：树标签不是简单拼接星号

- AI 检查：`Presenter.tree()` 递归格式化冻结 `ShapeView`；现有投影没有保存基线；Phase 1 保存会建立历史边界。
- 修正方向：独立注册行尾标签，按注册顺序组合；内容型 dirty 以保存基线为依据，祖先传播，保存失败不清除星号。状态实例隔离，具体生命周期通知与异常处理方案待评审。
- 模式审查：标签收集机制与经典 GoF Decorator 并非完全等同，最终报告需依据真实实现说明，而不是凭接口名断定采用了某种模式。
- 依据与影响：[ADR-005](adr/005-dirty-tree-decoration.md)。未编写或执行标签测试。

### C06：注册事务与配置加载不能被绕过

- AI 自审：若插件捕获重复注册异常后继续登记，单纯根据 `activate()` 是否返回判断成功存在漏洞；两套独立装配流程可能导致校验不一致。ESM 缓存也可能共享插件实例状态。
- 修正方向：暂存注册、记录事务失效、比较 contributes 名称集合后统一提交；A/B 共用激活路径；关闭已结束的注册上下文，处理实例隔离；动态加载不能固定枚举插件。
- 依据与影响：[ADR-006](adr/006-plugin-assembly-manifest.md)。具体模块解析与清单定位规则待验证；注册状态回滚不意味着任意插件外部副作用可回滚。

### C07：校对规范和验收口径

- 人的操作：列出仓库实际文件，确认已有 `AGENTS.md`；下载修订版并核对 Git 差异摘要。
- AI 检查及修正：原文件的固定命令、图形登记等约束需要针对 P2 修改，同时保留事务、树结构、XML 安全、文件 IO 和提交规范；`final` 实际反馈与任务书 box 示例存在差异，`dir` 的空格示例和正文也需明确口径。设计草案保留这些待确认事项，不修改原始任务书。
- 结果：已生成并放入 AGENTS、design、plan、六份 ADR；全面一致性审查尚未完成。没有实际代码修复或测试通过证据。

## 3. 阶段进度

| 节点 | 对应计划 | 应保存的证据 | 当前状态 |
| --- | --- | --- | --- |
| 基线审计 | T0 | 实际环境、源码位置、测试命令和结果、失败及风险 | G0 通过，详见 §7 |
| 公共契约评审 | T1 | 用户确认、技术取舍及 ADR | 已完成，见 §8 |
| 框架可扩展 | T2–T3 | 四扩展点测试、Phase 1 回归、首次度量、F commit | 已完成，见 §9–§12（F = `740c67a`） |
| 命令插件完成 | T4 | stats、dir 及 fake/真实目录适配器测试 | 已完成，见 §13–§14 |
| box 接入 | T5 | 结构、属性、读回降级、双装配及 Git diff | 已完成，见 §15 |
| 标签完成 | T6 | 独立启停、状态机、组合和实例隔离测试 | 已完成，见 §16 |
| 收尾 | T7–T8 | A/B 输出、架构图、度量、报告、OCP 独立分支 | CLI 验收与独立演示已完成，演示分支均已推送，详见 §17–§19 |

课程 §7 的 CLI 过程节点以普通提交记录。其他两个仓库的交付不在此填报。12 月 18 日上午是讨论课文档提交目标，不能据此推断标签已创建或课程验收已通过。

## 4. 后续每轮记录模板

每轮按实际情况追加一条记录。没有执行的项目写“未执行”，没有人工审查的项目写“待审查”，不要把建议直接改写为已完成事实。

```markdown
### Rxxx — <日期> / <任务编号与标题>

- 参与者、授权范围、起始分支及 commit：
- 人提出的需求或确认的决策：
- AI 的实际建议及依据（源码位置/任务书/ADR）：
- 审查人、发现的实际问题与复现方式（如无，说明）：
- 修正方案、取舍、相关 ADR 更新：
- 实际修改的文件、类及方法：
- 执行的验证命令、环境、真实结果及证据路径：
- 未验证项、失败项、剩余风险：
- 阶段退出条件是否满足：
- 提交 SHA / PR（仅实际发生后填写）：
- 下一步建议（不自动执行）：
```

重点记录能够说明人如何约束、审查、修正 AI 输出的代表性事件，而非堆积全部聊天内容。记录的测试、差异和度量应能通过命令或仓库文件复核；最终将真实案例和关键证据汇总到 `doc/README.md`。

## 5. 设计准备阶段的证据边界与待决事项（T0 前）

- Phase 1 报告记载 716 项测试通过，仅为历史结果；T0 必须重新核验环境和测试。
- 本轮没有实施 TypeScript 业务代码、编译候选接口、渲染或验收新架构图；未执行 Phase 2 测试、Git diff 架构证明或代码度量。
- 当时六份 ADR 仍为 Proposed，开发分工、公开契约和兼容口径见[设计初稿末节](https://github.com/WSYits/svg-editor-lab/blob/fdea39f3f6e90c4ba0838d358527935342f95b2f/doc/phase2/design.md)。T1 的确认范围见 §8。
- 下一步先检查本轮所有文档和原始需求的一致性，确认实际暂存清单，再由开发者决定提交。之后开展 T0，只读审计业务代码并保存真实验证结果。

## 6. 开发前文档一致性审查（2026-12-14）

云端 ChatGPT 对照两份原始任务书及生成的 AGENTS、design、plan、六份 ADR 和 process 进行静态审查；本地终端清单证明文件已就位，不证明所有文件内容完全一致。四扩展点、stats/dir、属性事务、box、树标签、双装配、OCP、度量及交付要求均已纳入设计或验收计划。发现 P1 §6.1 B 的 tree 示例仅含类型标签、不含 dirty 星号，因此将原会话复现与双标签专项验收分开；补充默认内置能力与可选插件禁用语义的待确认说明，更新过时的文档准备描述。其余候选设计保持 Proposed，特别是历史反馈、box 布局、dir 空格、模块及清单定位、公开契约与搭档分工需 T0/T1 处理。未执行代码、测试、PlantUML 渲染或 Git 提交，本审查不构成实现验收。

## 7. T0 基线审计（2026-12-14）

- 在 `phase2` 的 `fdea39f` 上核对 `final`（`31e406e`），仅文档有差异。审计结束时 Git 工作区干净。
- macOS arm64 上默认 Homebrew Node.js 26.8.1 缺少 `libsimdjson.33.dylib`，无法启动。临时调整进程 PATH，使用本机 Node.js 24.22.3 和 npm 11.19.0，未修复系统环境或升级依赖。
- `npm ci`、`npm run typecheck`、`npm run build`、`npm test` 均退出 0。716 项全部通过，0 失败、0 跳过，与历史报告一致。Phase 1 §6 和 §6.1 版本 A 实际回放通过。
- 人工审查通过 G0。后续可复用候选文档事务和快照历史，优先评审容器归属与克隆、属性前置校验、保存基线、box 会话反馈及 ESM 插件装配。六份 ADR 仍为 Proposed。

## 8. T1 公共契约确认（2026-12-14）

- 起点 `phase2` / `ecc1492`。用户确认固定内置装配、只读查询与单次编辑提交、复合容器保护与 SVG 降级、内容型 dirty 与独立标签。
- 用户限定历史摘要成本。优先保持 Phase 1 行为与 box 功能；若需改造历史机制，保留通用 Undo 并记录示例差异及原因。F 前评估，尚未实现。
- 按授权确定接口细节及双装配方案，更新 [设计](design.md)、[计划](plan.md) 和 [六份 ADR](adr/)。搭档分工、教师验收口径与 ESM 产物实测尚未确认。仅检查文档和 Git 差异，未运行功能测试。

## 9. T2 公共插件基础设施（2026-12-14）

- 起点 `phase2` / `2dfe908`。按本轮授权增加四个扩展接口、只读注册快照、限时注册上下文、宿主及加载器。每个插件独立暂存，重名使整次注册失效，清单校验通过后发布。
- T0 发现 ESM 不能直接导入目录。本轮将插件纳入 tsc 编译，按目录清单 main 找到构建产物，包名按配置目录的 ESM 条件解析。代码与配置装配均经同一宿主。测试包 `plugins/test-probe` 不参与默认启动。
- Node.js 24.22.3、npm 11.19.0 下，`npm run typecheck`、`npm run build`、`npm test` 均通过。原 716 项及 [宿主](../../test/plugin-host.test.ts)、[加载器](../../test/plugin-loader.test.ts) 新增 10 项共 726 项通过，0 失败、0 跳过。
- 尚未接入 CLI、迁移内置能力或验证真实业务会话的双装配一致性。未建立框架基线 F。

## 10. T2 内置能力集成（2026-12-14）

- 起点 `phase2` / `4700380`。依次迁移 19 条命令、接入属性处理器、迁移六种图形并抽取通用容器和 SVG 转换契约、接入只读树装饰与保存基线、统一默认装配。各步专项回归通过。原测试调整依赖注入及导入路径，SVG 限额测试改为监视 Provider.fromSvg，继续要求超限时零次构造。
- 可选 Provider 若重复定义基础 XML 标签，可能在构造编解码器时中断启动。改在注册事务中拒绝冲突并验证回滚。另验证插件编辑失败保留 Redo、候选引用隔离、属性冲突、容器约束、读回降级、标签故障隔离及配置失败回退。
- Node.js 24.22.3、npm 11.19.0 下 `npm run typecheck`、`npm run build`、`npm test` 均通过，736 项通过（本轮新增 10 项），0 失败、0 跳过。运行 `node dist/src/main.js` 及附加 `--config plugins.config.json`（空可选列表）两种入口，Phase 1 §6 和 §6.1 A 的 19、14 条命令分别得到逐字节一致的 stdout，路径归一化后 SHA-256 均与 T0 一致。
- 尚未接入正式业务插件，未验证其双装配会话。按本轮范围暂缓框架基线 F 与对应度量。

## 11. T3 框架集成验收（2026-12-14）

- 审查起点 `phase2` / `5ade5d2`。具体包导入仅见于装配侧 `src/host/defaults.ts`，插件仅通过公开入口依赖内核。四类扩展均有实例测试。按现有接口追加能力，代码方式在组合根选择，配置方式只需配置及新插件。正式插件的 Git 差异证据须在后续接入时取得。实例隔离以默认导出无状态、每次激活新建贡献对象为前提。
- 先新增回归，复现非法行数据终止 CLI、嵌套克隆降级、非布尔 SVG 匹配误命中。分发前校验输出，快照核对类型、ID、顺序、属性与元数据，SVG 匹配要求布尔值。同步插件回调返回 Promise 时拒绝并处理拒绝原因，避免未处理的异步异常中断会话。新增 5 项测试，覆盖注册回滚、候选及历史不变、后续命令可用。
- 核对 final 测试差异，未发现删除、跳过或放宽行为断言。Node 24.22.3 下 `npm run typecheck`、`npm run build`、`npm test` 均通过，741 通过、0 失败、0 跳过。`node scripts/check-phase1.mjs` 从 final 导出并独立编译，比较第 6 节、第 6.1 节 A 和补充会话（help、错误、树、历史边界），三组共 56 条命令，默认与空配置两种启动方式的 stdout 和保存 SVG 均与 final 逐字节一致。
- 初审度量由 `node scripts/metrics.mjs final 5ade5d2` 生成并复算一致。新增成本主要来自插件迁移及宿主加载、校验与回滚。报告只包含已提交源码，未包含本轮修复。技术验收通过，待人工提交后用同一脚本对实际候选 SHA 复算并记录 F。未提交、未打标签。

## 12. T3 框架基线 F 确认（2026-12-14）

- 用户正式确认普通提交 `740c67a880544c78f6cd9d55ddaf0363192c98b2` 为 F。`node scripts/metrics.mjs final 740c67a` 已更新[框架度量](../../docs/metrics/framework.md)，两次结果逐字节一致，包含 T3 修复。
- 沿用第 11 节验收结果，741 项通过，0 失败、0 跳过。三组共 56 条命令，默认装配和空配置的标准输出及保存 SVG 均与 `final` 逐字节一致。本轮仅复算度量，未重跑测试及兼容性会话。

### 后续插件 OCP 验收依据

按[任务书第二部分第 6 节](../../requirements/phase2.md)，从 F 追溯到各插件接入提交 `C`，逐次保留 `git diff --name-status C^ C`。A/B 可从同一有效起点分别演示。若需改动框架，须单独记录原因并重新验收基线。

- A 仅新增插件运行代码并修改一个顶层装配文件（`src/host/defaults.ts`）。B 仅新增插件并修改 `plugins.config.json`，已有运行代码零修改。测试、文档及依赖元数据变化逐项说明。
- 核对实际路径后，用 `git diff --exit-code C^ C -- src plugins ':(exclude)plugins/<新插件包>/**'` 检查既有运行代码，A 额外排除唯一获准的装配文件。内核、加载器、既有插件均须零差异，新增树标签时渲染器也须零差异。人工检查 `src/host/PluginLoader.ts` 无具体插件导入、映射或特判。
- 同输入、插件集合及顺序、选项、初始文件和工作目录下，A/B 输出逐字节一致。禁用全部新增插件后继续对照 `final` 验证兼容性。

## 13. T4 命令插件 stats（2026-12-14）

- 起点 `2df8dad`，运行源码与 F 一致。独立包 `plugins/command-stats` 经公共 Command 接口注册。默认代码装配 A 和 `--config plugins.config.json` 装配 B 启用同一实现。A 可用 `--builtins` 仅装配内置能力，B 可按插件设置 `enabled: false`。无文档走原门禁，空画布输出 `(total 0, containers 0)`。
- [专项测试](../../test/stats.test.ts) 验证容器能力、当前树 DFS 顺序、重排、历史及保存基线不变、help、独立禁用与 A/B 字节一致性。原进程测试用 `--builtins` 作为无可选插件的参照，避免启用后 help 多一行。兼容脚本使用禁用配置夹具，保留与 final 的完整比较，另比较启用后的 A/B。类型检查、构建和全量测试通过，744 通过，0 失败、0 跳过。`node scripts/check-phase1.mjs` 三组会话的 stdout 与 SVG 均通过比较。
- OCP 工作区证据：`git diff --exit-code 740c67a -- src plugins ':(exclude)src/host/defaults.ts' ':(exclude)plugins/command-stats/**'` 返回 0。`git status --short -uall` 核对新增运行文件仅为新包的 StatsCommand.ts、index.ts 和 package.json。通用加载器、内核及已有插件无变化。
- 从 `git archive 740c67a` 导出 src、plugins、package.json、tsconfig.json 及 plugins.config.json，复制为两份临时目录，各加入新包并分别覆盖下表单个文件。编译前用 `git diff --no-index --name-status` 分别对照 F，随后独立编译并运行同一会话，两个 stdout 均与工作区 A 的 965 字节逐字节一致。当前工作区同时包含两种接线，尚无接入提交，正式提交级差异待按第 12 节分别核验。

|方式|新增文件|唯一修改文件|
|---|---|---|
|A|新包三文件|`src/host/defaults.ts`|
|B|新包三文件|`plugins.config.json`|

验证输入依次为 `help`、`init`、`stats`、`create g a`、`create g b in a`、`create circle c 0 0 3 in b`、`create rect r 0 0 2 2`、`stats`、`undo`、`stats`、`redo`、`stats`。本轮未接入 dir。

## 14. T4 命令插件 dir（2026-12-14）

- [DirCommand](../../plugins/command-dir/DirCommand.ts) 是 Client，依赖可替换的 DirectoryReader（Target）。NodeDirectoryAdapter（Adapter）把 Node fs 的 readdirSync 与 Dirent（Adaptee）转换为目录项。执行时读取进程 cwd，仅列直接子项，保留隐藏项，排除 `.` 和 `..`。目录、普通文件、其他项分组按 UTF-16 码元升序，标记后两个空格。符号链接等显示 `[OTHER]`，不跟随目标。
- [4 项专项测试](../../test/dir.test.ts) 覆盖替身、真实临时目录、无文档、失败后继续、文档与保存基线及历史不变、help、独立启停及 A/B 一致性。禁用夹具增加 dir。类型检查、构建通过，`npm test` 748 通过、0 失败、0 跳过。`node scripts/check-phase1.mjs` 三组会话通过。
- `git diff --exit-code de165e0 -- src plugins ':(exclude)src/host/defaults.ts' ':(exclude)plugins/command-dir/**'` 返回 0。核对未跟踪文件和加载器，内核、加载器及已有插件均未改动。按第 13 节从 `de165e0` 独立导出 A/B，`git diff --no-index --name-status` 均仅新增 command-dir 五个文件，A 另改 `src/host/defaults.ts`，B 另改 `plugins.config.json`。分别编译，在同一固定目录（docs 子目录、.env 和 demo.svg 文件）执行 help、dir、init、create g root、stats、dir，stdout 均为 845 字节，逐字节相同。以上为提交前验证，正式提交差异待核验。

## 15. T5 复合图形与属性处理（2026-12-15）

- 起点 `677a0d50c3e8ee7cf0ddc2d4121215894c1a0f6f`。`plugins/shape-box` 同包注册 BoxProvider 和 BoxAttributeHandler。BoxShape 校验直接部件的派生 ID 及类型，允许重排、额外子节点与嵌套，拒绝破坏结构和解组。通过公共创建上下文生成矩形和文字，标题初始位置为 `(x + w/8, y + h/2 + 5)`。fill、label 各经一次候选编辑提交，分别修改矩形填充与文字。按 ADR-003/004 处理冲突、失败回滚、SVG 严格读回和无插件降级。
- [独立替身测试](../../test/box-plugin.test.ts)与[集成测试](../../test/box-integration.test.ts)共 8 项通过，覆盖子树冲突、结构保护、几何回滚、整体编辑与历史、属性冲突和部分失败、嵌套 SVG 往返与非法读入。原进程回归用 `--builtins` 验证 Phase 1 未知图形，保留全部断言。禁用配置夹具补充 box。Node 24.22.3 下 `npm run typecheck`、`npm run build`、`npm test` 通过，756 项通过、0 失败、0 跳过。`node scripts/check-phase1.mjs` 三组会话禁用时与 final 一致，启用时 A/B 一致。
- `git diff --exit-code 677a0d5 -- src plugins ':(exclude)src/host/defaults.ts' ':(exclude)plugins/shape-box/**'` 返回 0，结合未跟踪文件清单确认内核、加载器、既有插件无变化。提交前用 [node scripts/check-box.mjs](../../scripts/check-box.mjs) 从同一 Git 起点导出两份源码，以 `git diff --no-index --name-status` 核对后独立编译。两份均只新增 shape-box 下五个文件，A 另改 `src/host/defaults.ts`，B 另改 `plugins.config.json`。工作区包含两种接线，正式提交级 OCP 证据仍须分别核验。
- 同一空目录运行 [Phase 1 第 6.1 节版本 B](../transcript/box.txt) 全部 12 条命令。脚本核对移动、撤销、属性反馈和保存结果，确认 n2 位置恢复、保留新填充、标题恢复。A/B 逐字节相同，stdout 802 字节，SHA-256 `8aaf4d1c84e45704f46923b4b60754ea999dd3b6fbd3665d60fcba944a635aa5`；SVG 540 字节，SHA-256 `84d17b63868bf39327c9343f1dbf2782eb186b06df5e18d9842f8bacb2f78f06`。
- 与任务书示例的差异：沿用 final 的树排版和 `undo completed`。现有快照历史不保存逆向摘要，按 ADR-004 保留通用反馈。T5 基础行显示 `g#id`，`(box)` 标签留待 T6 独立接入后再验收。

## 16. T6 树标签（2026-12-15）

- 起点 `577e9a74e742a61d4bd230a5273d7b5bf26e651b`。`tree-box-label` 按真实类型标注 `(box)`，降级组不标。`tree-star` 按 ADR-005 比较当前内容与保存基线，缓存仅属于标签实例。未保存画布及新节点立即标星，子节点变化向祖先传播，同级重排只标容器及祖先。两包仅引用公开契约，沿用既有逐行回调，按注册顺序组合，默认 `(box) *`。
- [星号测试](../../test/modified-star.test.ts)与[类型及组合测试](../../test/box-label.test.ts)新增 6 项，覆盖元数据、保存及读写失败、撤销至保存点、重做、无变化编辑、删除、重挂、实例隔离、子树、分别启停和反向注册。禁用配置夹具加入两包。Node 24.22.3 下 `npm run typecheck`、`npm run build`、`npm test` 全通过，762 项通过，0 失败、0 跳过。`node scripts/check-phase1.mjs` 三组会话关闭可选插件后含 tree 的完整输出和 SVG 与 final 逐字节相同。
- [复验脚本](../../scripts/check-box.mjs) 从 Git 固定 T5 版本重放原始无标签会话，再从上述起点分别加入单个标签及两包，逐组独立构建 A/B。第 6.1 节版本 B 的 12 条命令，单开类型标签输出 814 字节（仅 n1、n2 两行追加类型），单开星号 820 字节，两者并存 832 字节。每组 A/B 逐字节相同，逐行核对预期后缀。保存 SVG 均与 T5 的 540 字节相同。通用 Undo 反馈和 tree 排版沿用第 15 节约定。
- `git diff --exit-code 577e9a7 -- src plugins ':(exclude)src/host/defaults.ts' ':(exclude)plugins/tree-star/**' ':(exclude)plugins/tree-box-label/**'` 返回 0。核对未跟踪文件及脚本的 `git diff --no-index --name-status`，每个标签独立新增三个包文件，A 仅另改 `src/host/defaults.ts`，B 仅另改 `plugins.config.json`。内核、渲染器、加载器与既有插件零修改。证据为提交前独立构建，两个正式接入提交的差异仍待核验。

## 17. T7 第二部分 CLI 综合验收（2026-12-15）

- 验收快照 `e0fadedbe7d4f1be812ce979ddfd9a7a6bd0196d`，起始工作区干净。范围仅限 CLI。更新[工程报告](../README.md)，逐节列出实际调用点、失败策略、装配、Adapter、重构前后依赖图和六份 ADR。保留 Phase 1 正文，仅将已迁移的 GroupShape 链接固定到历史版本。已检查本地链接和新增 PlantUML 的起止标记与节点引用，未找到本地 PlantUML 渲染器，未验证成图。
- Node 24.22.3、npm 11.19.0，`npm run typecheck`、`npm run build`、`npm test` 均成功。当前 762 项通过，0 失败、0 跳过。另逐文件运行 stats、dir、box-plugin、box-integration、modified-star、box-label 共 21 项，extension-integration 4 项，plugin-loader 和 plugin-host 共 11 项，全部通过。临时导出 final 独立编译，716 项通过，按名称及出现次数核对无缺失。
- `node scripts/check-phase1.mjs`、`node scripts/check-box.mjs` 通过。禁用可选插件时基础会话与 final 逐字节一致；第 6.1 节 B 按相同插件集合比较 A/B 一致，保留第 15、16 节所述 Undo、排版和标签差异。命令会话见[输入](../transcript/commands.txt)，固定目录及输出摘要见[历史核验](ocp.md)。
- `node scripts/check-ocp.mjs` 检查每个提交的父版本、真实路径、差异及新包清单，并分别从父版本重放 A/B。四次接入均保持内核、渲染器、加载器与既有插件不变。历史中四次都同时修改了组合根和配置，两个标签同一次接入。不能据独立重放认定已有方式 B 或逐标签独立提交。未改写历史。
- `scripts/metrics.mjs` 仅细化插件职责，沿用原统计规则。复算 final 至 F，除脚本摘要外与留存报告一致。[final 至候选](../../docs/metrics/current.md)、[F 至候选](../../docs/metrics/after-framework.md)与 OCP 报告重跑均逐字节一致。未修改业务代码、测试或其他小组内容。T7 当时仅度量至验收快照，独立提交证据见 §18，交付候选度量见 §20。

## 18. T8 本地独立演示与依赖图（2026-12-15）

- 从 `phase2` 的 `0194e55` 开始，经用户授权，从 F 分别建立 `demo/cli-ocp-a` 和 `demo/cli-ocp-b`，各五个独立提交。按 stats、dir、box、类型标签、星号顺序接入，全部插件文件取自已验收版本。原分支历史保留。T8 本地核验时两条演示分支尚未合并或推送，后续推送情况见 §19。
- [核验报告](ocp.md)记录十个 SHA 与复验命令。`node scripts/check-demo.mjs` 两次核验一致，真实提交分别构建，A 仅新增包并修改组合根，B 仅新增包并修改配置，各阶段输出与保存文件逐字节一致。弥补 T7 仅有重放证据的限制。远程复验需要取得这两条分支的 Git 对象。
- 使用 PlantUML 1.2025.4 与 Smetana 在本地渲染并检查[重构前](images/cli-before.png)、[重构后](images/cli-after.png)两图。已回到 phase2。类型检查、构建、762 项测试和 Phase 1 三组兼容会话均通过。该阶段未修改业务实现或创建标签。

## 19. 讨论稿定稿前搭档独立审校（2026-12-17）

- 参与者与范围：由第二部分搭档（`UchinaItachi06`）基于 `main`（`c7f318b`）及 `final`（`31e406e`）开展只读源码与文档独立审查，随后仅修订文档分支 `docs/seminar-review`，不改动 `src/`、`plugins/`、测试或标签。
- 逐项核验结果：核对[当时的讨论稿](https://github.com/WSYits/svg-editor-lab/blob/c7f318b41f2fbaebd535cb7c95247e28444a89b6/doc/phase2/seminar-report.md)中的代码行号、测试断言与 §5.3 度量表，修正了原第四章中指向当时设计文档的行号（31 改为 36）。[现行讨论报告](seminar-report.md)已调整为六章。
- 跨文档同步：确认远端已存在 `demo/cli-ocp-a`（`0e3f4bb`）和 `demo/cli-ocp-b`（`d76e023`），同步更新 `doc/README.md`、`ocp.md`、`plan.md` 与本文件顶部/§3 进度表中的过时状态表述，保留各历史小节原貌。
- 补充的独立设计分析：在正式讨论稿及 [seminar-review.md](seminar-review.md)（新增 Q18–Q20）中补充阐明四点内容——（1）内核收口全局不变量、扩展点仅开放变化点的边界原则；（2）外部自定义 `EditCommand` 仅获授 `{ findById }` 导致的“结构宏命令”演进边界；（3）`SvgCodec` 在子节点构造前执行 `matchesSvg` 形成的“显式标记驱动识别”权衡，以及 `EditorService` 经 `codec.shapes` 复用工厂的轻量耦合债；（4）`PluginLoader` 先定位后求值的故障区分与 `Adapter` 四角色显式标注。
- 验证与限制：本轮为纯文档审校与修改，未修改生产源码与测试，未重新运行自动化测试套件；完整差异经 `git diff` 核对仅限 `doc/` 目录。

## 20. 最终交付候选度量（2026-12-17）

开发者在 `main` 的 `3c1dd49` 上执行 `node scripts/metrics.mjs final HEAD > /tmp/svg-p2-metrics.md`。脚本输出原样保存为[候选报告](../../docs/metrics/final-delivery.md)。与[验收快照度量](../../docs/metrics/current.md)相比，第 6 行起无差异。两次统计的终点提交和 Node.js 版本不同，均保留原始报告头。标签复算与候选版本核对是打标后的独立步骤。
