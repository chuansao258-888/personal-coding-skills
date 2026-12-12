# 运行时状态审计

仅当模块含并发、异步、重试/超时、持久化、网络/实时连接或安全边界时加载。初稿完成后逐节执行；任何一节发现语义错误，都要同步修正正文、参数表、失败矩阵、Mermaid 和面试答案中的同义表述。

## 1. 下游可见性台账

对每个关键输入、状态转换、失败信号和恢复动作，沿可达代码追到所有最终消费者：

| 触发源 | 内部状态与写权限 | 控制流结果 | 持久化结果 | 用户可见结果 | 运维可见结果 | 失败与恢复 | 证据 |
|---|---|---|---|---|---|---|---|

分别验证 transport、business、persistence、user-visible success。“事件已产生/回调已调用/消息已入队”不等于用户已收到或数据已提交。typed outcome 的 `status/blocked/partial/error/stopReason` 必须被调用者消费，不能只取 `response/data`；外部调用结果要证明进入下一权威消费者（memory、prompt、数据库、门禁或用户输出）。

## 2. 数字、计数与派生时间

所有“最多/至少/默认/总计 N（次、秒、条、token）”都要从声明点复算到停止条件：

- 声明默认值、部署配置值、本次运行有效值、运行时派生值分开写；未读取运行环境不得声称“当前有效值”。
- timer 的开始、暂停、重置、结束位置；超时是单 attempt、单阶段还是全局 deadline。
- `attempt/retry` 必须给出可复算公式：首次是否计数、递增点、终止比较符（`<` / `<=`）、最多总执行次数。例：`maxRetryCount=3` 且 `retryCount >= 3` 停止 → 3 次显式重试，连同首次最多 4 次。名称与循环不一致时以控制流为准并登记漂移。
- retry、repair、fallback 是否共享预算；clamp、单位换算、取整、0/负数/空值。
- 并发数、队列容量、限流配额是进程、节点、租户、用户还是集群级。
- 名称含 `actual/real/success/complete/dispatched/inserted` 的 counter，定位每个 increment，核对它在查重、CAS、callback start/complete、事务提交和最终消费的哪一侧，按真实增量点命名语义。

| 参数/常量 | 声明值 | 覆盖值 | 派生公式 | 计数/边界语义 | timer 范围 | 最终消费者 | 证据 |
|---|---:|---:|---|---|---|---|---|

## 3. 事件顺序、gate 与外部副作用

两个信号可能来自不同线程、回调、消息、事务或定时器时，至少检查 `A→B` 与 `B→A`：

| 事件 A | 事件 B | A→B 终态 | B→A 终态 | 状态所有者/同步原语 | 用户/持久化/指标影响 | 测试证据 |
|---|---|---|---|---|---|---|

点名实际使用的并发原语（`CountDownLatch`、原子类、线程池、`ScheduledExecutorService`、行锁、Redis 锁、CAS）及其竞争结果；异步/MQ 列 outbox、claim、锁所有权、续租、watchdog、DLQ、恢复与 Redis/数据库失败策略，点名 SQL/Lua。

重点：content/error/cancel/timeout/complete/commit/rollback 竞争；claim/renew/reclaim/release 与 lease 过期；outbox、发布、ACK 与重试；watchdog、shutdown 与崩溃；CAS/锁只保护赋值还是也保护副作用。

按源码求值顺序列出：

```text
pure gate -> budget reservation -> durable mutation/CAS -> external callback
          -> terminal commit -> result propagation -> final consumer
```

- `A() && B() && C()`、early return 或异常时，前面的 CAS/写入是否在后续预算、权限、deadline gate 失败后留下半推进状态；没有回滚、补偿或 recovery owner 就登记。
- 外部副作用与本地终态分两步时，结果拆成“明确未发生 / 明确已发生 / 未知（ambiguous）”。逐个检查 `publish -> markSent`、`callback -> journal commit`、`business write -> idempotency complete`、`retry publish -> original ACK`；ambiguous 分支需要 reconciliation owner，不能被 catch 统一盲重试。
- rollback/cleanup 是否同时维护 journal、outbox、索引、FK 和幂等键。
- 两种顺序结果不同而测试缺失时，写入限制或测试缺口。

## 4. 实时连接、广播与 after-commit durability

- 每个 success/direct/fallback/error/timeout/replay producer 是否填同一 correlation key；consumer 是否只对匹配的 turn/job/request 解锁、回滚或重试。
- 连接表 key 是 1:1 还是 1:N（多 tab、多设备、重连）；替换旧连接是否关闭；跨节点广播、broker 失败、本地 fallback、heartbeat、event ID、replay、gap 与 backpressure。临时通知与持久 authority 分开写。
- `afterCommit`、普通 `@Async` listener、内存队列、Pub/Sub 按真实语义描述：commit 后崩溃、callback 前崩溃、订阅断线时是否有 durable job/outbox、claim、retry、watchdog 或 reconciliation owner；没有就写 best-effort。
- 会话与运行锁：区分同步入口锁与完整运行锁、identity 与 sequence、持久消息与临时事件；UI 安全解锁是否真的取消后台任务。
- MQ：publish、confirm、ACK、NACK、reject、requeue、DLQ、close/cancel 的实际顺序与终局（`basicReject(false)` 不是 ACK；入队不是用户成功）。

## 5. 跨系统删除、索引、软删除与缓存新鲜度

- delete/detach/revoke 涉及父子表、缓存、搜索/向量索引、对象存储或远端系统时，从 migration/DDL 核对 FK/cascade、child→parent 顺序、事务内外位置、tombstone 和幂等清理；单个 `@Transactional` 不能写成跨系统原子。
- 正向索引与反向集合（token→user、user→tokens）的 create/rotate/delete/bulk revoke 是否原子；孤儿条目、并发重放、TTL 漂移。
- 软删除查询可见性与 unique index（是否 partial）、重建/重注册语义、错误映射一起验证；“查不到”不等于“可复用”。
- 本地安全快照缓存的 TTL、negative cache、mutation invalidation、跨实例传播与最大陈旧授权窗口；token claim 或 UI currentUser 不是最新权限。
- 认证授权：前端路由/菜单只是体验，后端边界才强制；核对 issuer/audience/type、即时或延迟撤销、refresh rotation、Cookie 属性、登录限流与枚举。

## 6. Deadline、大小上限与校验声明

- 声称 deadline/timeout 已执行时，追到真实 transport：剩余时间是否进入 per-request connect/read timeout、reactive cancellation 或线程中断。只在调用前后读时间，不能约束阻塞期间。
- 声称 body/file/response 有上限时，说明检查发生在读取前、流式累计中还是完整缓冲后，单位是 wire bytes、chars、items 还是 tokens；完整缓冲后检查长度不是内存或传输上限。
- 文件上传：接收上限、路径规范化、内容/恶意扫描、commit 后摄取的 durability，以及 detach/delete 时的外部索引与存储清理。
- “校验/安全/隔离/授权/拒绝”逐项列实际检查条件、未检查条件、失败落点与绕过后果；扩展名/MIME/正则/非空/单次 probe/prompt 约束不能写成严格格式证明或安全扫描。

## 7. 符号、配置与指标定向核对

1. 从文档提取反引号中的类、方法、key、meter 名和协议动作，逐个搜索确认逐字存在、可达、注册路径正确。
2. 配置：YAML 是字面值还是 `${...}`；环境变量靠 placeholder、relaxed binding、系统属性还是 CLI；最终 binder 与优先级。不要把 env 文档当作 YAML 已接线。
3. 指标：注册处的 meter 名、类型、标签；所有记录调用点；哪些分支不记录。不要发明标签，不要把只在 timeout 记录的 timer 写成全部请求延迟。
4. HTTP/SSE/事件：精确状态码、envelope、字段、事件顺序；helper 是否省略字段，前一步异常是否截断后续事件。
5. Redis/数据库：创建、过期、删除、空结构、TTL 与崩溃回收的真实语义；TTL 不是业务超时，helper 调用不是已提交。
6. 无法从代码或运行证据确认时，标为推断或本轮未验证，不用框架惯例补齐。
