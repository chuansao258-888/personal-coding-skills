---
name: module-introduction
description: Use when creating or updating a module introduction, architecture walkthrough, module README, onboarding guide, implementation explanation, technical interview guide, or interview answers in any repository. Produces an evidence-based Chinese document in one of three modes - Brief (module README), Deep (full technical deep dive), or Interview (adds answerable interview questions) - verifying every current-state claim against reachable code, configuration, migrations, tests, and runtime evidence, explaining why designs and parameters were chosen, and loading runtime, evaluation, visual, or interview references only when the module needs them.
---

# 模块完整介绍

为当前仓库生成可追溯、可验证、默认简体中文的模块文档：说明模块做什么、为什么这样设计、如何实现、参数从哪来、失败时怎样处理。

## 核心证据原则

- 正文、表格、图注用简体中文；代码标识符、配置键、SQL、协议字段保留原文。
- “完整”= 声明边界内每个已发现实现面都有去向：正文说明、明确排除或标为未验证。不得把抽样写成完整覆盖。
- 当前事实必须由可达代码、配置、迁移/schema、测试或运行产物证明。计划、实施记录、ADR 只提供入口、意图和历史，不证明当前实现。
- 文档与代码冲突时，分别写“文档声明”和“当前行为”，标记漂移并给出双方证据。
- 区分“当时明确记录的理由”“根据当前实现的推断”“现在回看的判断”；不把仓库继承的技术栈冒充模块选型，不编造历史。
- 每个影响行为的参数、阈值、重试、兜底和兼容分支都核对需求、消费者与验证；缺失时标为疑似过度工程化（`SIMP-02`）。
- 不泄露密钥、令牌、连接串、私有地址、用户数据或模型原始载荷；秘密只写变量名与来源。引用精确到文件和符号，只引最小代码片段。
- 保持用户范围：不借文档扩大成重构或实现工作。

## 选择交付模式

| 模式 | 用途 | 结构 |
|---|---|---|
| `Brief`（默认） | 模块 README、架构导读 | 6–8 章：范围与状态；定位与目标；整体架构（必含 Mermaid）；核心链路（正常与主要失败路径）；接口与配置表；限制与未验证项；覆盖台账。不写面试题，不强制生图。 |
| `Deep` | 完整技术深挖 | 增加：设计与选型、数据模型、参数来源表、关键代码深挖、可靠性/安全/可观测性、验证结果、演进指南；按模块特征加载领域审计参考。 |
| `Interview` | 面试、答辩、技术复盘 | 在 `Brief` 或 `Deep` 基础上加载面试契约，增加可口述答案与追问链。 |

用户未指定时按请求措辞选择并说明理由；小模块可合并章节，但不适用的章节写“不适用”并给出搜索证据。

## 工作流

1. **边界与路径。** 读取 `AGENTS.md`、README、工程标准、相关 ADR、计划与实施记录；运行 `git status --short --branch`。写出入口、出口、拥有的状态、直接依赖与消费者、明确排除的邻接能力。告知文档路径：遵循仓库惯例，否则 `docs/summary/<module-slug>.md`，图片放 `docs/summary/assets/`。过大的模块拆成主文档加中文附录并全部链接。
2. **证据清单与两本台账。** 用 `rg --files`、符号与配置键搜索、调用者追踪，在整个边界内独立发现实现面（入口、DTO、服务、仓储、调度器、消费者、提示词；配置、常量、开关；迁移、索引、缓存键、消息契约；测试、fixture、评测脚本、指标与运行产物），不局限于文档点名的文件。
   - **文档声明—代码验证台账**：`文档与声明 / 独立发现方式 / 当前实现证据 / 核验状态 / 差异与影响 / 正文去向`；状态只能是 `一致 | 部分实现 | 已漂移 | 仅计划 | 无法验证 | 文档遗漏`。勾选框和“已完成”字样不是证据。没有计划文档时记录搜索范围并继续。
   - **覆盖台账**：`类别 / 标识符 / 证据路径 / 正文位置 / 状态`；状态只能是 `已说明 | 明确排除 | 未验证`。重复实现要确认权威路径及旧路径是否可达。
3. **架构与运行链路。** 从当前入口、注册、开关到最终消费者亲自还原：`入口 -> 协议转换 -> 编排 -> 核心规则/状态所有者 -> 适配 -> 外部依赖 -> 持久化/响应/事件`。覆盖正常、空结果、拒绝、校验失败、超时、取消、依赖失败、并发冲突、降级与清理；未注册、被禁用或被替代的代码不写成活跃链路。重要选择写成 `问题与约束 -> 候选方案 -> 采用方案 -> 理由 -> 收益 -> 代价 -> 短板 -> 复评触发条件`，并标选择所有者。
4. **参数来源（Deep）。** 每个影响行为的参数记录：外部键、语义与单位、声明位置、来源与优先级、默认值来源、绑定与转换、校验与修正、最终消费者、行为影响、可观测性与保密。区分声明默认值、部署配置值、本次运行有效值和运行时派生值；进入外部请求的参数写完整映射链；硬编码常量注明依据或“仓库未记录依据”。
5. **关键机制深挖（Deep）。** 用“约束 → 机制 → 可观察结果 → 代价”解释，优先用表 `机制 / 权威符号 / 调用路径 / 核心步骤 / 状态或并发 / 参数 / 异常语义 / 测试证据`。按模块特征补充：RAG/解析列格式、解析器、分块、OCR 与回退；LLM 路由/流式列模型选择、提示词组装、工具调用、首包探测、缓冲提交/丢弃、取消、fallback 与熔断代际；数据契约列 schema、索引、唯一约束、版本、幂等键与清理。源码没有的机制写“未实现/未发现”。
6. **编写、图示与终检。** 每个重要模块至少一个 Mermaid 图；对 Mermaid、数字、路径、类名、配置键和测试名逐一复核；运行下方校验；所有 `未验证` 都在限制章节可见；未运行的测试、E2E、benchmark 或图片生成不写成已完成。

## 按需加载

| 条件 | 加载 |
|---|---|
| 并发、异步、重试/超时、持久化、网络或实时连接、认证与安全边界 | [运行时状态审计](references/runtime-state-audit.md) |
| 评测、benchmark、E2E、preflight、health probe | [评测与 Benchmark 审计](references/eval-benchmark-audit.md) |
| 需要生成架构位图，或属于多文档套件 | [图像与多文档套件](references/visual-and-multidoc.md) |
| `Interview` 模式 | [面试问答证据契约](references/interview-answer-contract.md) |

## 证据标记

`代码证据`、`产物证据`、`决策/历史文档证据`（只证明当时意图）、`文档声明核验`（附台账状态）、`推断`（写明依据）、`未验证`。

## 校验

```powershell
git diff --check -- <changed-files>
python -X utf8 <module-introduction-skill>/scripts/validate_module_doc.py <doc-and-appendices>
```

脚本检查结构、Mermaid、覆盖台账、占位符、明显秘密、私密路径、临时图片、本地图片与相对链接，并对强承诺词给出复核提示；它不能替代代码证据审查。对每个提示词逐句反证：描述的是代码路径、某次运行还是历史声明？是否忽略空结果、部分成功、取消或反序？文档被 Git 忽略时仍要运行。纯文档修改不伪造构建需求。

## 衔接

- 模块尚未实现：先用 `$feature-implementer`，不用文档代替实现。
- 文档验收：`$cross-review`，遵守其轮次上限；只有事实错误、证据缺失、泄密等 P1 阻塞。死链、占位符、尾随空格等能由校验脚本证明的修复按 `Deterministic` 自动关闭。
- 具体文档 finding：`$apply-review-fix` 最小修复；判定为误报或过度要求时标 `DISPUTED` 上抛。
