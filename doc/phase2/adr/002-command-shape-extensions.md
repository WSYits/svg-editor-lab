# ADR-002：命令与图形扩展机制

- 状态：Accepted（2026-12-14，用户确认核心行为），已在 CLI 验收快照 `e0faded` 中实施
- 草案日期：2026-12-14
- 依据：P2 §1–2、§4；design.md §4.1–4.2；plan.md T1–T3。原始要求见 [Phase 1](../../../requirements/phase1.md)、[Phase 2](../../../requirements/phase2.md)；设计见 [design.md](../design.md)，原计划见 [plan.md](../plan.md)。

## 背景

final 的 CommandDispatcher 私有 Map 注册 19 条 CLI 命令，原 Command 抽象仅承担候选文档编辑。ShapeFactory 私有静态 Map 维护六种图形；CreateCommand、EditorService、SvgCodec 各自创建工厂。只读 stats 和无文档 dir 不适合强行进入编辑事务。

## 备选方案

- 扩大原编辑 Command 职责：复用名称，但混淆只读命令与历史事务。
- 使用两层命令契约，并共享 Provider 查询能力：保留历史机制，同时开放 CLI 注册。
- 每个模块独立注册图形：接入简单，但创建、帮助和读写可能不一致。

## 决策

采用两层命令与共享 Provider。CLI Command 描述名称、语法、文档门禁、参数及执行；原编辑行为通过 EditCommand 请求复用，只有编辑进入事务。不机械增加双层包装；help 从注册表与创建描述生成；通用多行结果支持 stats/dir。Provider 提供创建描述、XML 描述、构造和结构化编解码转换；领域 type、标准 XML 标签及基础展示类型分离。create、help、默认属性查询、SvgCodec 共用注册信息。group 通过注入的创建能力生成普通容器。扩展子树通过公开上下文创建基础图形，不导入具体插件。可选创建摘要由通用结果传递，无摘要保持 final 原格式。

## 决策依据、影响与代价

新增命令和图形无需改分派器；描述一致性更好。需调整构造注入、公开数据契约和测试；若 ShapeFactory 只剩转发可合并，避免多余抽象。

## T1 约定的验证范围

- 四个扩展点最小测试中的 Command、ShapeProvider 分别验证注册、调用、缺省。
- help 顺序、参数门禁、错误优先级、六种图形及 19 条命令回归。
- stats 按 DFS 首次出现顺序计数，空容器不误判；dir 不需文档，适配器替身与真实临时目录验证，不改变历史。
- 新 Provider 的创建、读写、通用摘要与零修改接入。

## 实施与验证证据

[CLI 命令接口](../../../src/extensions/Command.ts)返回输出、编辑请求或文档请求。应用层抽象类仍叫 [Command](../../../src/application/commands/Command.ts)，`EditCommand` 是公开请求接口。[EditorService](../../../src/application/EditorService.ts#L183-L201) 复用编解码器中的图形工厂，只有应用层能提交编辑。自定义编辑请求只能通过 `findById` 查找候选图形。

[命令测试记录](../process.md#L180-L198)覆盖统计顺序、目录替身、真实目录和历史不变。`dir` 采用两个空格，特殊项排在文件之后。[图形扩展测试](../../../test/container-provider.test.ts)覆盖帮助、创建、子树校验及 SVG 读回。
