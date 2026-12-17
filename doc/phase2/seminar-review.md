# SVG 编辑器讨论课备问与核对清单

**仅供组内准备，不随[讨论稿](seminar-report.md)提交。** 12 月 18 日上午提交前，优先核实以下事项。代码位置以 `19b0032` 为准，旧实现单独标注 `final`。

CLI 版 `19b0032` 已通过 [PR #1](https://github.com/WSYits/svg-editor-lab/pull/1) 合入 `main`（`895b353`）。两条 OCP 演示分支均已推送，十个提交的父子关系和文件差异已经过远程独立核验。全量测试沿用[原验收记录](process.md#L215)，远程核验未独立重跑。

## 一、需要人工确认的结论

| 待核事项 | 已有证据和建议表述 |
|---|---|
| 教师对“禁用任何插件”的理解是否包括内置包？ | [任务书 §1](../../requirements/phase2.md#L69-L71) 同时要求保留默认能力。[defaults.ts](../../src/host/defaults.ts#L7-L32) 固定装配 19 条命令与六种图形，可独立启停的是五个新增包。避免承诺任意移除内置包仍功能完整。 |
| 示例输出是否要求逐字复现？ | [§6.1 B](../../requirements/phase1.md#L482-L517) 有具体撤销反馈，[实现](../../src/application/EditorService.ts#L207-L218) 统一输出 `undo completed`。树排版沿用旧版，只开启类型标签时最接近原示例。标题坐标按[公式](../../plugins/shape-box/BoxProvider.ts#L22-L31)计算，未测量字体。[dir](../../plugins/command-dir/DirCommand.ts#L25) 依[正文](../../requirements/phase2.md#L99-L117)用两个空格。请确认课堂如何说明这些差异。 |
| 有无可归属到个人的额外审查记录？ | [过程 §2、§7–8、§12](process.md) 可区分智能体自查与开发者确认；[过程 §19](process.md) 记录了定稿前由第二位成员完成的源码与文档独立审校（含行号修正、跨文档状态同步及边界分析），可作为搭档评审的真实证据。 |
| 现场能否复验十次接入？ | [T8](process.md#L223) 记录的是推送前的状态。现场若要运行[提交核验](../../scripts/check-demo.mjs#L8-L35)，需取得两条演示分支末端 `0e3f4bb`、`d76e023` 及历史，仅有主线压缩包不够。 |
| 指标对应的版本是否仍适用于最终提交？ | 现有[度量](../../docs/metrics/current.md)止于 `e0faded`，与 `19b0032` 的生产源文件一致。本地仅见 `final` 标签。若另有 `p2`，需按相同口径复核后才能引用为该标签数据。 |

## 二、老师可能追问的问题

### 架构与模式

**1. Phase 1 的哪两处代码迫使新增功能修改内核？**

看 `final:src/cli/CommandDispatcher.ts` 第 29–63 行及 `final:src/domain/ShapeFactory.ts` 第 30–45 行。前者固定了命令登记，后者固定了图形目录。对照[新分发器](../../src/cli/CommandDispatcher.ts#L29-L48)和[工厂](../../src/domain/ShapeFactory.ts#L10)，新实现来自外部装配。

**2. 分发器仍有 switch，算违反开闭原则吗？**

[这里](../../src/cli/CommandDispatcher.ts#L70-L81)分派固定的文档请求种类，不枚举插件命令名。新增查询可以直接返回行数据。若增加新的文档生命周期操作，可能仍需扩展[请求联合类型](../../src/extensions/Command.ts#L25-L39)及其执行分支。开闭原则有适用范围。

**3. 两种 Command 是同一个接口吗？插件能自己提交两次吗？**

[CLI Command](../../src/extensions/Command.ts#L32) 返回输出或请求。应用层的[抽象类](../../src/application/commands/Command.ts#L16)仍叫 Command。看 [EditorService 第 188–199 行](../../src/application/EditorService.ts#L188-L199)，内置编辑对象取得完整候选及编辑上下文，自定义编辑对象只收到查找候选图形的入口。正常契约下发布权在应用层。

**4. box 依赖 rect 和 text，还能说插件解耦吗？**

[BoxProvider.create](../../plugins/shape-box/BoxProvider.ts#L22) 按类型请求基础能力，没有导入具体类。这保留了对基础类型及其参数语义的运行时依赖。[BoxShape](../../plugins/shape-box/BoxShape.ts#L6) 校验直接部件，[树模块](../../src/domain/TreeOwnership.ts#L103-L108)检查迁出和迁入双方，不能靠换父节点绕过约束。

**5. 为什么标签按顺序组合，属性处理器却拒绝多命中？**

[标签](../../src/cli/Presenter.ts#L42-L54)只读，各自追加文本，顺序可见且可测试。[属性写入](../../src/application/commands/SetAttributeCommand.ts#L28-L47)可能覆盖彼此结果。当前协议没有定义合并规则，因此拒绝歧义。标签未包装并调用另一个同接口对象，不能据名称认定为经典 Decorator。

**6. 给文件系统套一个类就是 Adapter 吗？**

关键在[转换目录项](../../plugins/command-dir/NodeDirectoryAdapter.ts#L4)以满足命令要求的[目标接口](../../plugins/command-dir/DirectoryReader.ts)。[替身测试](../../test/dir.test.ts#L23)验证业务排序，[真实目录测试](../../test/dir.test.ts#L88)检验特殊项和 cwd。若命令仍直接处理 Dirent，隔离收益就会减弱。

### 失败、兼容与验证

**7. 怎样证明一次失败没有吞掉 Redo？**

打开[冲突与部分失败测试](../../test/box-integration.test.ts#L102-L117)。先保存、改标题、撤销。再触发冲突和写后异常，比较状态，最后实际执行重做。对照[会话构造](../../src/application/EditorSession.ts#L8)和[编辑提交](../../src/application/EditorService.ts#L183)说明为何候选引用不会直接成为正式文档。

**8. 保存会清空历史，为什么还能撤销回保存点？**

撤销的是保存后的下一次编辑，其前态恰好是保存内容。[历史栈](../../src/application/HistoryManager.ts#L22-L30)决定能否撤销，[保存基线](../../src/application/EditorService.ts#L82-L96)决定是否标星。[测试](../../test/modified-star.test.ts#L53-L69)还验证了保存失败、改回原值及重做。

**9. 为什么有插件反而可能打不开文件？**

[匹配](../../src/svg/SvgCodec.ts#L83-L96)选中扩展后，[构造](../../src/svg/SvgCodec.ts#L161-L175)失败会中止读取。缺少 box 插件时由基础组处理。看[删除标题后的读回](../../test/box-integration.test.ts#L141-L153)，避免把损坏的业务对象静默当作完整 box。

**10. 插件捕获重名异常，能否留下部分注册？模块存在但依赖缺失呢？**

[注册事务](../../src/host/RegistrationTransaction.ts#L22-L40)保留失败状态，激活结束后再次检查。[重名测试](../../test/plugin-host.test.ts#L86)覆盖自行捕获异常。[加载器](../../src/host/PluginLoader.ts#L55-L69)先定位后求值，传递依赖故障归为加载失败。[连续失败测试](../../test/plugin-loader.test.ts#L73)检查错误顺序和后续加载。

**11. 代码量上涨、A/B 输出相同，能说明架构更好吗？**

[分阶段度量](../../docs/metrics/after-framework.md)支持修改范围更集中，无法证明开发用时、性能或缺陷率降低。A/B 比较检验装配一致性，[旧版对照](../../scripts/check-phase1.mjs)检验兼容性，[领域断言](../../test/box-integration.test.ts#L84)检验语义。三者回答不同问题。

**12. 有哪些可信的人机协作例子？**

用[过程 C03](process.md#L54-L58)说明智能体如何从旧代码发现前置校验问题，再用[内置 set](../../plugins/builtin-commands/index.ts#L44)和[集成测试](../../test/extension-integration.test.ts#L43)说明修正结果。注意将智能体自查与人工发现缺陷区分开。

### 设计取舍与审查

**13. 多态和插件架构各解决什么问题？一个插件只能实现一个接口吗？**

多态让调用方通过统一接口执行不同实现。插件架构还决定实现如何被选择、加载、校验和注册。[box 入口](../../plugins/shape-box/index.ts) 同时注册图形和属性处理器，两种行为分别被调用，却按一个包[共同提交或丢弃](../../src/host/RegistrationTransaction.ts#L15-L40)。

**14. 为什么选这四个扩展点，撤销为何没有单独开放？**

[任务书 §1](../../requirements/phase2.md#L52-L65) 指定了四类变化。它们分别改变命令入口、图形类型、属性语义和行尾展示。一次编辑对应一次撤销是跨插件约束，交给[应用服务](../../src/application/EditorService.ts#L183-L201)统一维护，避免插件自行改变历史粒度。

**15. 什么时候选代码装配，什么时候选配置装配？**

插件集合随版本发布、希望构建时检查导入关系时选 [A](../../src/host/defaults.ts#L17-L27)。同一套已构建的包需按环境切换时选 [B](../../src/host/PluginLoader.ts#L36-L65)。B 仍要提供可加载的模块和清单，修改配置后需重新启动。

**16. OCP 的零修改结论能推广到支持任意 SVG 元素吗？**

不能。以 F 为起点，五个包都能沿已有契约接入。box 复用了 `g`。若新增基础词汇之外的标签，[注册校验](../../src/host/RegistrationTransaction.ts#L73-L79)就会拒绝，需重审编解码及无插件读回策略。可对照[冲突测试](../../test/container-provider.test.ts#L97)。

**17. 哪项实际取舍由开发者确认？怎样检查 AI 的方案？**

开发者[限定了历史摘要的改造成本](process.md#L140-L144)，优先保留原有撤销行为。最终[恢复逻辑](../../src/application/EditorService.ts#L207-L218)沿用通用反馈。审查时应分别核对位置、标题是否恢复和反馈是否符合示例，避免同源测试只验证实现已有的行为。

**18. 外部命令插件能实现“批量对齐”或“克隆并编组”且只占一个 Undo 单元吗？**

要分两类看。对照 [EditCommand](../../src/extensions/Command.ts#L22-L24) 与 [EditorService 第 188–193 行](../../src/application/EditorService.ts#L188-L193)，外部自定义编辑对象拿到的候选上下文只有 `findById`，可以查找多个已有图形并批量修改几何或属性（如批量对齐），整体仍是一个原子 Undo 单元；但无法直接向候选文档插入、删除或重挂节点，且 `context.edits` 返回的单条编辑请求无法在插件侧合并提交，因此像 `duplicate` 这类复合结构宏命令目前不能零修改内核实现。这是防止插件绕过 `TreeOwnership` 不变量的刻意收缩，后续可通过受控候选写门面或命令组合器扩展。

**19. 手写一个普通 `<g>` 里面放了 `<rect>` 和 `<text>`，装了 `box` 插件后读入会自动变成 `box` 吗？**

不会。看 [SvgCodec 第 165–167 行](../../src/svg/SvgCodec.ts#L165-L167)，解码器先拿当前元素标签和自身属性/保留元数据调用 `matchesSvg` 选定唯一 Provider，之后才递归构建子节点。因此只认显式标记 `data-kind="box"`，不做基于子节点结构的启发式猜测，避免把用户恰好画成“矩形+文字”的普通分组误劫持为受限复合图形。

**20. 如果某个树标签插件在每个节点上都抛异常，输出会怎样？**

看 [Presenter 第 42–54 行](../../src/cli/Presenter.ts#L42-L54)，异常捕获位于逐行收集标签的 `#tags()` 内，因此不会中断 `tree` 主输出，也不会影响其他正常标签；但当前未按单次查询做错误去重或熔断，若该插件每个节点都抛错，stderr 会逐行重复输出 `error: tree decorator failed: <name>`。后续若需抑制噪音，可在单次 `tree()` 调用内维护失败插件集合做一次熔断。

## 三、现场快速定位

以下只读命令可在仓库根目录执行。前两条展示同一 box 包的两种接入差异，第三条核对度量终点，最后一条查看旧版前置校验。

```sh
git diff --name-status 04aef81^ 04aef81
git diff --name-status 49dbe85^ 49dbe85
git diff --exit-code e0faded 19b0032 -- src plugins
git show final:src/cli/CommandDispatcher.ts | sed -n '49,53p'
```

若时间只够讲一个案例，先展示两次 box 接入差异，再打开第 7 问的失败测试，最后用第 9 问说明降级的代价。完整提交表与复验条件见 [OCP 记录](ocp.md)。

## 四、合入总文档时的路径

若总文档位于 `doc/README.md`，可直接链接 `phase2/seminar-report.md`。若并入正文，按原目标重新计算相对路径。两图应引用 `phase2/images/cli-before.png` 和 `phase2/images/cli-after.png`，本目录文档及 ADR 加 `phase2/` 前缀，`../transcript/` 改为 `transcript/`，仓库根目录资源由 `../../` 改为 `../`。保留行号与固定版本链接。
