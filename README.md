# TeamBoard

在 DeepSeek Harness (DSH) 里给 **Agent Teams 任务板**加一层：**多任务组（同一 root 多棵具名树）**、父子完成/删除守卫、截止与提醒、notes 与审计。

> TeamBoard 与 DSH 内置的 **Timeline** 插件互相独立、并存：TeamBoard 管 Agent Teams 团队任务板（`teamboard_*` 工具），Timeline 管单会话规划（`timeline_*` 工具）。不要拿 Timeline 做 TeamBoard 的请求。

## 功能

- **多任务组（一个 root 可有多组，≤30）**：同一会话/团队里互不相关的任务分组存放、分组显示；每组独立的父子树、进度、截止、提醒、notes、提醒记录与审计。
- **任务归属**：`teamboard_split` 的子任务继承父任务所在组，顶层任务进 `group_id` 指定组或当前组；Agent Teams 看板上直接新建的裸任务在同步时归当前组；`teamboard_set action:"set_group"` 把任务及整棵子树移组（notes、任务截止、父子边随迁；禁止跨组 `set_parent`）。
- **组停止 / 启动（参考 Timeline 的 pause / continue）**：`pause` 停掉该组自动提醒并向 lead 发 `[TeamBoard 停止]` 控制消息；`resume` 恢复提醒并消费已过档位（不补发），向 lead 发 `[TeamBoard 启动]`；全部任务完成的组 `allDone=true`，`pause`/`resume`/`encourage` 返回 `group_completed`，页面显示「已完成」而不是停止按钮。
- **截止与提醒**：树级与任务级截止在 50% / 75% / 90% 与 overdue 提醒；15 分钟无活动发 idle；每树每小时最多 6 条；root 离线时 pending，TTL 24h，上线后补投；无安静时段；全部任务完成即停止自动提醒。
- **提醒投递**：用 `agent.steer()` 把带唯一 `id`、`role:'user'` 的消息放进 inbox 的 next-step 队列（在线立即在下一步边界被消费为对话里的 user 消息；离线保留 pending）。旧版无 id 的残留提醒会被清理。
- **notes**：任务级/组级 note，kind = `note | progress | blocker | landed | announce`（`announce` 仅 lead）；>2000 字符截断；每任务 50 条、每组 100 条。
- **守卫**：内置 `team_task_update` 的 `complete` / `delete` 在该任务还有未完成子任务时被拦下（`children_pending`）；`teamboard_set` 的 `force_complete` / `force_delete` 可带 note 强制绕过。允许/拦截都记审计。
- **页面**：会话顶部视图 tab 栏的 **TeamBoard**（`conversation.view`，id `teamboard`）。任务组条（每组完成数/总数、「停止/启动」按钮、已停/已完成徽标、＋新建任务组）、hero 进度与截止/提醒状态、鼓励输入、可折叠任务树、点任务进详情（描述、子任务、依赖、notes、当前组、更多操作、任务级设/清截止、移组）、notes 与提醒记录。
- **审计**：每次动作记录 `{at, actorType, actorSessionId?, action, treeId, taskId?, result, revision}`（最多 1000 条/组）；页面写操作用 `actorType: 'user'`。

## 安装

要求 DSH ≥ `0.3.0-rc.4`（web profile；`package.json` 的 `engines.dsh` 对应此版本）。

```bash
git clone https://github.com/onesmash/dsh-teamboard.git
cd dsh-teamboard
npm install                        # 安装 zod（DSH 插件解析不到 link 目录外的依赖）
dsh plugin --profile web add "$(pwd)"
```

装好后在已开启 **Agent Teams** 的会话里，顶部视图 tab 栏会出现 **TeamBoard**；让 lead 调 `teamboard_status` 即可建树。

## 工具（5 个）

| 工具 | 说明 |
|---|---|
| `teamboard_status` | 读 root 的任务组与当前（或 `group_id` 指定）组的任务树、progress/counts、notes、提醒记录；`include_audit` 带审计分页；`max_tasks` ≤100。 |
| `teamboard_group` | **仅 lead**：`start {title, description?}` 新建并选中组；`select {id}` 切换；`rename {id?, title?, description?}`；`pause {id?}` 停止；`resume {id?}` 启动。`title` ≤120、`description` ≤320，每组 ≤30。 |
| `teamboard_split` | **仅 lead**：`parent_id {task_id?}` 在父任务下建子任务（`subject`/`description` 或 `children[]`），子任务继承父任务所在组；顶层任务进 `group_id` 或当前组。 |
| `teamboard_set` | **仅 lead**：`set_parent`、`set_deadline` / `clear_deadline`（`task_id` 可省＝整组）、`force_complete`、`force_delete`（需 `note`）、`pause_reminders` / `resume_reminders`、`set_group {task_id, group_id}`；可选 `group_id`、`expected_revision`。 |
| `teamboard_note` | `task_id` 可省＝整组 notes；`kind` ∈ `note/progress/blocker/landed/announce`（`announce` 仅 lead）。 |

所有工具带 `group_id` 参数处默认作用于当前组；`teamboard_group start/select {id}` 切换的是当前组（影响之后默认的读写，`status group_id` 只读不切换）。

## 页面 API

页面通过 fetch 路由 `POST /api/teamboard`（`{action, ...}`）：

`roots`、`status`（支持 `sessionId` 从任意成员会话上溯到 root；支持 `group_id` 只读）、`group {op: start|select|rename|pause|resume, id?, title?, description?}`、`set`、`board {op: create|claim|complete|delete|reassign}`、`encourage {text, group_id?}`、`enable_team`。

## 数据与存储

- 使用 DSH 宿主原语 `ctx.storageDomain`（domain 名沿用 `tasktree`，版本 1），落盘 `~/.dsh/storages/tasktree.json` 的 JSON 后端。两张表：
  - `trees`：每任务组一条记录，默认组 key = `rootId`（兼容旧单树记录，零迁移即可读），其他组 key = `<rootId>::<groupId>`。
  - `roots`：每 root 一条 `{rootId, activeGroupId, groups: {gid: {id,title,description,createdAt,updatedAt,stopped,stoppedAt}}, taskGroup: {taskId→gid}, lastTeamEnabled, ...}`。
- 旧库没有 `roots` 记录的 root：读取时合成等价 meta（默认组 `default` = 旧树、旧任务都归 `default`），首次写入时补落 `roots`；不丢数据。
- 写路径按 root 串行（promise queue），每组独立 revision CAS；元数据只在真变化时写 `roots`。
- 任务本体（status/owner/blockedBy/writeScopes/revision）永远读 Agent Teams；TaskTree/TeamBoard 只存 overlay。⚠️ **负责人（owner）不在页面显示**：Agent Teams 的 owner 是认领/被指派者，不等于实际执行者（例如 lead 先 claim 再 spawn 子代理时 owner 仍是 lead）。

## 测试

```bash
node --test tests/p0.test.mjs tests/p1.test.mjs tests/groups.test.mjs
```

**64 tests / 64 pass / 0 fail**：P0 31 条（AC-1.x–8.x 核心）、P1 18 条（Host API 与页面代理写）、多任务组 11 条（建组/选中、只读别组、split 继承与裸任务归属、组级截止/暂停/提醒隔离、`set_group` 子树迁移、组停止/启动与控制消息、API group、legacy 懒迁移、`maxGroups`、`allDone`/`group_completed`）。

## 兼容性 / 已知边界

- 默认 root 解析：有 live Agent 用 caller；否则沿 `parentSession` 上溯 ≤8 跳；空闲会话从 Session log 的 `agentTeam` 投影读取。
- 根列表 / 旧非会话入口：只列已建 overlay 的 root。
- 依赖 DSH 的 `ctx.storageDomain`、`ctx.tools.guard`、`ctx.agentTeams`、`ctx.agents`、`ctx.subagents`、`agent.steer` / `agent.inbox`；不同 DSH 版本的内部 API 若有变化需适配。
- 页面实机点击验收依赖 DSH Web GUI 登录态；`tests/` 提供可复跑的 Host 测试。

## License

MIT

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
