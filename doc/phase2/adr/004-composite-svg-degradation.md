# ADR-004：复合图形与 SVG 读回降级

- 状态：Accepted（2026-12-14，用户确认核心行为），已在 CLI 验收快照 `e0faded` 中实施
- 草案日期：2026-12-14
- 依据：P1 §4.4、§6.1；P2 §3–4；design.md §5–6；plan.md T2B、T5。原始要求见 [Phase 1](../../../requirements/phase1.md)、[Phase 2](../../../requirements/phase2.md)；设计见 [design.md](../design.md)，原计划见 [plan.md](../plan.md)。

## 背景

box 是有业务语义的容器，保存为标准 g 并携带 data-kind="box"。现有 GroupShape.clone 创建普通 GroupShape，TreeOwnership 直接创建具体组，SvgCodec 先父后子构建。新增复合类型需要保护必要子节点并保证快照及无插件读回。

## 备选方案

- 内核按 box 名特殊处理：直接但违反 OCP。
- 只用普通组及元数据：实现少，但结构约束和类型语义容易失效。
- 公共容器能力与多态校验，Provider 负责转换；非法已识别复合图形可严格拒绝或警告降级。

## 决策

采用第三种并选择严格拒绝已识别但不合法的 box。ContainerShape 提供通用容器操作、canUngroup、validateChildren；核心对全部受影响候选子序列预校验后原子发布。box 必须保留直接子节点 <id>-rect（rect）与 <id>-label（text），允许额外子节点和嵌套；完整 box 可移动、缩放、删除；必要部件不得因结构操作丢失；ungroup box 拒绝（包括顶层），普通组仍按 final 规则。完整子树构建后一次插入，全局重复 ID 失败；clone 保留实际类型与元数据。SVG 先完成 XML 及 ID 预检查，再自底向上构建子树。扩展 Provider 匹配优先，同层冲突拒绝；box 保存为标准 g 与实际子树。未装插件使用基础 g Provider 并保留安全 data-kind；安装且合法则还原；已安装但必要部件缺失或类型错误则整个 read 失败；重复 ID 始终拒绝。

## 决策依据、影响与代价

避免内核依赖 box，保留标准 SVG 视觉内容和基础编辑能力；严格拒绝能暴露损坏文件，但装插件后某些降级编辑过的文件可能无法读入。自底向上建树增加迁移风险，需保留原 ID 补全及警告顺序、XML 安全和资源约束。

## T1 约定的验证范围

- 创建及派生 ID 冲突、嵌套、move/scale/delete、group/addto、必要子部件保护、ungroup 错误。
- clone、undo/redo 后真实类型、属性、结构保留；几何失败回滚。
- 有插件往返、无插件普通 g 降级与安全元数据保留、非法结构及重复 ID 拒绝，旧文档及历史不变。
- P1 §6.1 B 会话功能与反馈核验；P1 XML 安全及图形树回归。

## 实施与验证证据

[BoxShape](../../../plugins/shape-box/BoxShape.ts) 保护必要直接部件并拒绝解组。[SvgCodec](../../../src/svg/SvgCodec.ts#L161-L175) 先选 Provider，再构造子树。无插件时降级为普通组，若此时删去标题再保存，重启用插件后会拒绝读入。[集成测试](../../../test/box-integration.test.ts)覆盖派生 ID 冲突、结构保护、快照、往返与损坏文件。

[T5–T6 回放](../process.md#L200-L213)核对了版本 B 的 12 条命令。历史栈保留完整快照，未增加逆操作摘要。位置和标题能恢复，反馈沿用 `undo completed`，树排版和默认星号与示例有差异，未确认教师是否要求逐字一致。
