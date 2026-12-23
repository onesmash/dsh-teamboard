# TeamBoard — 验收记录（公开摘要）

## 自动化测试

```bash
node --test tests/p0.test.mjs tests/p1.test.mjs tests/groups.test.mjs
```

结果：**64 tests / 64 pass / 0 fail**。

- `tests/p0.test.mjs`（31 条）：工具层核心 —— split/父子边、守卫 `children_pending`、`force_complete/force_delete`、notes 上限与截断、提醒调度（50/75/90/overdue、idle 15 分钟、每小时限频、离线 pending、TTL 24h、pause/resume、全部完成即停）、设置截止、`set_group` 移组、权限（lead-only、owner、非成员 forbidden）、工具可见性（4 个主工具可用；`teamboard_group` 另列）。
- `tests/p1.test.mjs`（18 条）：Host API `/api/teamboard` —— roots/status、`group`、`set`、`board` 页面代理写、`encourage`、`enable_team`；离线读投影、空闲会话懒建 overlay、`sessionId` 上溯 root、错误码（`team_mode_disabled`、`lead_offline`、`children_pending`、`group_not_found`、`group_completed` 等）。
- `tests/groups.test.mjs`（11 条）：一个 root 多任务组 —— 建组/选中、`group_id` 只读别组不切 active、split 继承与 Agent Teams 裸任务归 active、组级截止/暂停/提醒隔离、整棵子树移组（notes/任务截止/父子边随迁、跨组 set_parent 拒绝）、API group/select/rename/pause/resume、legacy 无 roots 元数据懒迁移、`maxGroups=30` → `group_limit`、组停止/启动（控制消息、不补发已过档位、幂等）与全部完成 `allDone` → `group_completed`。

## 实机验证摘要

已在安装的 DSH web profile 上验证：插件安装与热重载（`dsh plugin add` + profile bundles 切换触发 HMR）；storage domain 读写与旧记录懒迁移（`trees` + `roots` 两表）；`teamboard_status/split/set/note/group` 工具调用；`/api/teamboard` 各 action；提醒从生成到 `agent.steer()` 投递并在会话中成为 user 消息、长 turn 中在下一步边界可见；全部完成即停；页面在会话顶部 TeamBoard 视图 tab 渲染（结构、组条、详情下钻、多组切换/停止/启动/已完成状态经离线预览与视觉核对）。

## 已知边界

- 页面点击的端到端验收依赖 DSH Web GUI 登录态；欢迎在本地安装后确认。
- DSH 版本为 `0.3.0-rc.4`（`engines.dsh`）；依赖宿主内部原语（`ctx.storageDomain` / `ctx.tools.guard` / `ctx.agentTeams` / `agent.steer`），其它版本可能需要适配。
- 「负责人」不在页面显示：Agent Teams 的 owner 只表示认领/被指派者，不代表实际执行者。
