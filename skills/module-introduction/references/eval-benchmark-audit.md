# 评测与 Benchmark 审计

仅当模块含评测、benchmark、E2E、preflight 或 health probe 时加载。生产运行链与评测链必须分开；评测脚本、stub、fixture 或 judge 不是生产能力。

## 1. 必答维度

| 维度 | 必须回答 |
|---|---|
| 评测对象 | 哪个生产入口、版本、配置或离线产物？ |
| 数据集 | 来源、版本、样本数、字段、切分、过滤、去重、隐私与许可 |
| 执行器与 judge | 谁调用被测系统；evaluator 的规则、库、模型、prompt、版本与随机性 |
| 指标与阈值 | 公式、方向、聚合、空值/失败样本处理；阈值来源，是门禁、告警还是观察 |
| 真实性 | real provider、fixture、stub、synthetic 分别覆盖什么、不证明什么 |
| 血缘 | manifest、原始输出、汇总、hash、时间戳、commit、dirty 状态、diff/patch 绑定 |
| promotion 与复现 | 谁读取结果、何时晋级、失败如何阻断；命令、种子、环境、秘密要求 |

吞吐与容量报告区分 submitted、accepted、started、completed、failed、timed out、rejected；队列 `ready` 与 `unacknowledged/in-flight` 分开；合成模型或绕过生产路由的结果显式标注。

## 2. 血缘与输入绑定

- manifest 为 `dirty=true` 时，产物只能绑定到“该 commit 上的已修改工作树”；没有保存并校验 diff/patch digest，不能声称可由干净 commit 复现。
- 正文嵌入的 hash/checksum 按当前 checkout 字节重算，并检查生成工具是否在 Git 换行转换前计算了平台相关字节；记录规范化方式。
- 对 report 中每个 dataset、baseline、candidate、config、split、manifest digest，找到它声称绑定的**精确文件**重算。
- 搜索 artifact root、tracked resources 与忽略目录中同 suite、runId、文件名的 shadow artifact，比较 schema、类别、样本数与 hash，确定唯一权威输入。
- 指标可用当前输入复算但 hash 不匹配时，只能写“核心数值可复算；原报告输入血缘已漂移”，不能写“完全可复现”。

## 3. 代理字段的证明强度

不按字段名判断证据强度。对引用的每个 status、counter、boolean、provenance 字段，追到写入代码与公式：

- `inserted=true` 可能只是 `chunkCount > 0`；`pass` 可能只表示没有结构化异常；`completed` 可能允许空结果；`matched=false` 可能没有门禁读取。
- 统计 total / true / false / missing / failure，列出非成功项分类，说明为何仍能 pass/accept。
- 标明字段是外部回执、行为 probe、派生代理、诊断还是标签，以及它是硬门禁、告警、诊断还是无人消费。外部成功只能由 response、ack、查询回读或持久化证据证明。

## 4. E2E、preflight 与 probe

从报告字段追到真实动作与外部回执：preflight 是否真的调用了目标 endpoint、provider、浏览器旅程或生产入口。固定零值、硬编码 `true`、只检查配置/工具暴露、允许 unavailable 的断言只证明弱条件，不能命名为 transport smoke、live success 或端到端成功。fixture 必须可在仓库或明确依赖中定位，并记录启动方式、版本与未覆盖边界。

## 5. 计时与采样反证

- 注释、测试名、参数名声称“完整等待”“固定采样间隔”“覆盖某分支”时，追到实际 guard、循环、sleep、时间戳与断言边界。
- 断言只有能区分相邻候选行为时才证明强语义：`elapsed > TTFT` 不能证明还等待了完整 stream duration。
- 循环先执行外部命令再 sleep 100 ms 时，100 ms 只是循环 sleep；实际采样间隔从产物时间戳计算，外部命令开销不能忽略。
