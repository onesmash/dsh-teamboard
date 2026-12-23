/**
 * TeamBoard v1 — P1 Host API 验收（/api/teamboard）。
 * 覆盖 AC-5.1–5.5、6.2/6.3/6.4（Host 侧标记）、6.8 / 6.9（主机侧）、8.5。
 * 跑法：node --test tests/p1.test.mjs
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { makeHarness } from './harness.mjs'
import { __internal as TT } from '../index.js'

const realNow = Date.now
let NOW = 0
test.before(() => { Date.now = () => NOW })
test.after(() => { Date.now = realNow })

function at(hms, d = '2026-12-23') { return Date.parse(`${d}T${hms}+08:00`) }

async function fresh(time = '10:00:00') {
  NOW = at(time)
  const h = makeHarness()
  await h.boot()
  const root = h.makeAgent('root-1')
  await h.agentTeams.setEnabled(root, true)
  return { h, root }
}
function mk(h, root, subject) { return h.agentTeams.createTask(root, { subject, description: subject, writeScopes: [] }) }
const tick = () => new Promise((r) => setTimeout(r, 0))
const treeOf = (h, rootId = 'root-1') => h.state.storageTables.get('trees').get(rootId)

test('API roots / status（在线）：返回 root 列表与实时状态', async () => {
  const { h, root } = await fresh()
  await mk(h, root, 'A')
  const st = await TT.opStatus(root, {})
  assert.equal(st.ok, true)
  const roots = await h.api('roots')
  assert.equal(roots.ok, true)
  assert.equal(roots.roots.length, 1)
  assert.equal(roots.roots[0].rootId, 'root-1')
  assert.equal(roots.roots[0].rootOnline, true)

  const s = await h.api('status', { rootId: 'root-1' })
  assert.equal(s.ok, true)
  assert.equal(s.rootOnline, true)
  assert.equal(s.teamEnabled, true)
  assert.equal(s.total, 1)
  assert.equal(s.tasks[0].subject, 'A')
  assert.equal(s.staleSeconds, 0)
  assert.ok(Array.isArray(s.nudges))
})

test('AC-5.1 页面鼓励（root 在线）：root 收到含进度 d/t 与剩余时间的消息', async () => {
  const { h, root } = await fresh()
  const A = await mk(h, root, 'A')
  await mk(h, root, 'B')
  await mk(h, root, 'C')
  const t = h.agentTeams.getTask(root, A.id)
  await h.agentTeams.updateTask(root, { taskId: A.id, expectedRevision: t.revision, action: 'claim' })
  await h.agentTeams.updateTask(root, { taskId: A.id, expectedRevision: t.revision + 1, action: 'complete' })
  await TT.opStatus(root, {})
  await TT.opSet(root, { action: 'set_deadline', deadline_at: NOW + 8 * 60000 })

  const r = await h.api('encourage', { rootId: 'root-1', text: '继续推进' })
  assert.equal(r.ok, true)
  assert.equal(r.nudge.status, 'delivered')
  assert.equal(root._followups.length, 1)
  const text = root._followups[0].content[0].text
  assert.match(text, /继续推进/)
  assert.match(text, /进度 1\/3/)
  assert.match(text, /剩余 8 分钟/)
})

test('AC-5.2 同一棵树 1 分钟内第二次鼓励 → rate_limited，不产生记录', async () => {
  const { h, root } = await fresh()
  await mk(h, root, 'A')
  await TT.opStatus(root, {})
  const r1 = await h.api('encourage', { rootId: 'root-1', text: 'first' })
  assert.equal(r1.ok, true)
  const before = treeOf(h).nudges.length
  const r2 = await h.api('encourage', { rootId: 'root-1', text: 'second' })
  assert.equal(r2.code, 'rate_limited')
  assert.equal(treeOf(h).nudges.length, before)
  assert.equal(root._followups.length, 1)

  NOW += 61 * 1000
  const r3 = await h.api('encourage', { rootId: 'root-1', text: 'third' })
  assert.equal(r3.ok, true)
  assert.equal(root._followups.length, 2)
})

test('AC-5.4 root 离线鼓励 → pending 不唤醒；上线后同一 nudge 投递一次；超 24h expired', async () => {
  const { h, root } = await fresh()
  await mk(h, root, 'A')
  await TT.opStatus(root, {})
  h.state.live.delete(root.id)
  const r = await h.api('encourage', { rootId: 'root-1', text: '离线鼓励' })
  assert.equal(r.ok, true)
  assert.equal(r.nudge.status, 'pending')
  assert.equal(root._followups.length, 0)

  h.state.live.set(root.id, root)
  NOW += 1000
  h.emit('agent/created', { agent: root })
  await tick(); await tick()
  assert.equal(root._followups.length, 1)
  const nn = treeOf(h).nudges.find((x) => x.id === r.nudge.id)
  assert.equal(nn.status, 'delivered')
  assert.equal(nn.attempts, 1)

  // 离线再鼓励一次（超过 1 分钟了）→ pending → 25h 后扫描 expired
  NOW += 61000
  h.state.live.delete(root.id)
  const r2 = await h.api('encourage', { rootId: 'root-1', text: '又离线' })
  assert.equal(r2.nudge.status, 'pending')
  NOW += 25 * 3600 * 1000
  await TT.runReminderScan(NOW)
  assert.equal(treeOf(h).nudges.find((x) => x.id === r2.nudge.id).status, 'expired')
})

test('AC-5.5 提醒记录可查（status.nudges）；rate_limited 不产生记录', async () => {
  const { h, root } = await fresh()
  await mk(h, root, 'A')
  await TT.opStatus(root, {})
  await h.api('encourage', { rootId: 'root-1', text: 'one' })
  await h.api('encourage', { rootId: 'root-1', text: 'two' }) // rate_limited
  const s = await h.api('status', { rootId: 'root-1' })
  const human = s.nudges.filter((n) => n.kind === 'human_encourage')
  assert.equal(human.length, 1)
  assert.equal(human[0].status, 'delivered')
  assert.ok(human[0].deliveredAt)
})

test('AC-6.2 Host 侧：root 离线 status 读投影（rootOnline=false, lead_offline 提示）', async () => {
  const { h, root } = await fresh()
  await mk(h, root, 'A')
  const st = await h.api('status', { rootId: 'root-1' })
  assert.equal(st.total, 1)
  h.state.live.delete(root.id)
  const s2 = await h.api('status', { rootId: 'root-1' })
  assert.equal(s2.ok, true)
  assert.equal(s2.rootOnline, false)
  assert.ok(s2.notices.includes('lead_offline'))
  assert.equal(s2.total, 1)
  assert.equal(s2.tasks[0].subject, 'A')
  assert.ok(s2.projectionAt !== null)
  // 离线任务板写 → lead_offline
  const r = await h.api('board', { rootId: 'root-1', op: 'create', subject: 'X' })
  assert.equal(r.code, 'lead_offline')
})

test('AC-6.3 错误态：team state 不可用 → team_state_unavailable（页面据此禁写）', async () => {
  const { h, root } = await fresh()
  await mk(h, root, 'A')
  // 伪造 isEnabled 抛 TEAM_STATE_CORRUPT
  const orig = h.agentTeams.isEnabled
  h.agentTeams.isEnabled = () => { const e = new Error('corrupt'); e.code = 'TEAM_STATE_CORRUPT'; throw e }
  try {
    const s = await h.api('status', { rootId: 'root-1' })
    assert.equal(s.ok, false)
    assert.equal(s.code, 'team_state_unavailable')
  } finally { h.agentTeams.isEnabled = orig }
})

test('AC-6.4 Team mode 中途关闭：page status 仍返回只读投影 + teamEnabled=false；写入 team_mode_disabled', async () => {
  const { h, root } = await fresh()
  await mk(h, root, 'A')
  await h.api('status', { rootId: 'root-1' })
  await h.agentTeams.setEnabled(root, false)
  const s = await h.api('status', { rootId: 'root-1' })
  assert.equal(s.ok, true)
  assert.equal(s.teamEnabled, false)
  assert.ok(s.notices.includes('team_mode_disabled'))
  assert.equal(s.total, 1, '最后投影仍可读')

  const w = await h.api('board', { rootId: 'root-1', op: 'create', subject: 'B' })
  assert.equal(w.code, 'team_mode_disabled')
  const w2 = await h.api('set', { rootId: 'root-1', op: 'pause_reminders' })
  assert.equal(w2.code, 'team_mode_disabled')
})

test('AC-6.8 页面 force_complete（root 在线）→ 成功、审计 actorType=user；离线 → lead_offline', async () => {
  const { h, root } = await fresh()
  const P = await mk(h, root, 'P')
  const c = await mk(h, root, 'c')
  await TT.opStatus(root, {})
  await TT.opSet(root, { action: 'set_parent', task_id: c.id, parent_id: P.id })

  const r = await h.api('set', { rootId: 'root-1', op: 'force_complete', taskId: P.id, note: 'page force' })
  assert.equal(r.ok, true)
  assert.equal(h.agentTeams.getTask(root, P.id).status, 'completed')
  const s = await h.api('status', { rootId: 'root-1', include_audit: true })
  const e = s.audit.find((a) => a.action === 'force_complete')
  assert.ok(e)
  assert.equal(e.actorType, 'user')

  h.state.live.delete(root.id)
  const P2 = await mk(h, root, 'P2')
  const r2 = await h.api('set', { rootId: 'root-1', op: 'force_complete', taskId: P2.id, note: 'offline' })
  assert.equal(r2.code, 'lead_offline')
})

test('AC-6.9 root 离线也能 pause/resume；expected_revision 过期 → revision_conflict', async () => {
  const { h, root } = await fresh()
  await mk(h, root, 'A')
  const s = await h.api('status', { rootId: 'root-1' })
  const rev = s.tree.revision
  h.state.live.delete(root.id)
  const p = await h.api('set', { rootId: 'root-1', op: 'pause_reminders', expected_revision: rev })
  assert.equal(p.ok, true)
  assert.equal(p.remindersPaused, true)
  const bad = await h.api('set', { rootId: 'root-1', op: 'resume_reminders', expected_revision: rev })
  assert.equal(bad.code, 'revision_conflict')
  assert.equal(bad.current_revision, rev + 1)
  const ok = await h.api('set', { rootId: 'root-1', op: 'resume_reminders', expected_revision: rev + 1 })
  assert.equal(ok.ok, true)
})

test('AC-8.5 页面代理写（root 在线）：create → claim → complete → reassign → delete，审计 actorType=user', async () => {
  const { h, root } = await fresh()
  await TT.opStatus(root, {})

  const c = await h.api('board', { rootId: 'root-1', op: 'create', subject: 'UI task', description: 'from page' })
  assert.equal(c.ok, true)
  const id = c.task.id
  const s0 = await h.api('status', { rootId: 'root-1' })
  assert.ok(s0.tasks.some((t) => t.id === id && t.subject === 'UI task'))

  assert.equal((await h.api('board', { rootId: 'root-1', op: 'claim', taskId: id })).ok, true)
  assert.equal((await h.api('board', { rootId: 'root-1', op: 'complete', taskId: id })).ok, true)
  assert.equal(h.agentTeams.getTask(root, id).status, 'completed')

  const c2 = await h.api('board', { rootId: 'root-1', op: 'create', subject: 'UI task 2' })
  const r = await h.api('board', { rootId: 'root-1', op: 'reassign', taskId: c2.task.id, ownerId: 'sub-1' })
  assert.equal(r.ok, true)
  assert.equal(h.agentTeams.getTask(root, c2.task.id).ownerId, 'sub-1')
  assert.equal((await h.api('board', { rootId: 'root-1', op: 'delete', taskId: c2.task.id })).ok, true)

  const s = await h.api('status', { rootId: 'root-1', include_audit: true })
  for (const a of ['ui_create_task', 'ui_claim_task', 'ui_complete_task', 'ui_assign_task', 'ui_delete_task']) {
    const e = s.audit.find((x) => x.action === a)
    assert.ok(e, `audit ${a}`)
    assert.equal(e.actorType, 'user')
  }
})

test('AC-8.5/2.1 页面代理 complete 也守 children_pending（不能绕过父子规则）', async () => {
  const { h, root } = await fresh()
  await TT.opStatus(root, {})
  const p = await h.api('board', { rootId: 'root-1', op: 'create', subject: 'parent' })
  const c = await h.api('board', { rootId: 'root-1', op: 'create', subject: 'child', parent_id: p.task.id })
  assert.equal(c.ok, true)
  assert.equal((await h.api('board', { rootId: 'root-1', op: 'claim', taskId: p.task.id })).ok, true)
  const r = await h.api('board', { rootId: 'root-1', op: 'complete', taskId: p.task.id })
  assert.equal(r.ok, false)
  assert.equal(r.code, 'children_pending')
  assert.match(r.message, /children_pending: 1/)
})

test('页面一键开启 Team mode：root 离线 → lead_offline；在线 → 开启', async () => {
  const { h, root } = await fresh()
  await h.agentTeams.setEnabled(root, false)
  const off = await h.api('enable_team', { rootId: 'root-1' })
  assert.equal(off.ok, true)
  assert.equal(await h.agentTeams.isEnabled(root), true)

  h.state.live.delete(root.id)
  const r = await h.api('enable_team', { rootId: 'root-1' })
  assert.equal(r.code, 'lead_offline')
})

test('API 错误：未知 action → invalid_argument；不存在的 root → new_root_no_tree', async () => {
  const { h } = await fresh()
  const r = await h.api('nope', {})
  assert.equal(r.code, 'invalid_argument')
  const s = await h.api('status', { rootId: 'no-such-root' })
  assert.equal(s.code, 'new_root_no_tree')
})

test('sessionId 入口：status/board 用 sessionId 自动解析 root（含 subagent 会话）；未开 team 也可拿到可启用状态', async () => {
  const { h, root } = await fresh()
  await mk(h, root, 'A')
  await TT.opStatus(root, {})
  const st = await h.api('status', { sessionId: 'root-1' })
  assert.equal(st.ok, true)
  assert.equal(st.rootId, 'root-1')
  assert.equal(st.total, 1)

  const sub = h.makeAgent('sub-1', { root })
  const st2 = await h.api('status', { sessionId: 'sub-1' })
  assert.equal(st2.ok, true)
  assert.equal(st2.rootId, 'root-1')

  const c = await h.api('board', { sessionId: 'sub-1', op: 'create', subject: 'from session' })
  assert.equal(c.ok, true)

  h.makeAgent('root-2')
  const off = await h.api('status', { sessionId: 'root-2' })
  assert.equal(off.ok, true)
  assert.equal(off.teamEnabled, false)
  assert.ok(off.notices.includes('team_mode_disabled'))
  assert.equal(off.total, 0)
  const en = await h.api('enable_team', { sessionId: 'root-2' })
  assert.equal(en.ok, true)
  const on = await h.api('status', { sessionId: 'root-2' })
  assert.equal(on.teamEnabled, true)
  assert.equal(on.total, 0)
})

test('空闲会话（无 live Agent）：sessionId status 从 session log 的 agentTeam projection 读任务', async () => {
  const { h, root } = await fresh()
  await mk(h, root, 'A')
  await TT.opStatus(root, {})
  h.state.live.delete(root.id)
  const st = await h.api('status', { sessionId: 'root-1' })
  assert.equal(st.ok, true)
  assert.equal(st.rootId, 'root-1')
  assert.equal(st.rootOnline, false)
  assert.ok(st.notices.includes('lead_offline'))
  assert.equal(st.total, 1)
  assert.equal(st.tasks[0].subject, 'A')
})

test('空闲会话 + Team mode 开 + 还没建树：status 用 log 投影建 overlay 并显示任务', async () => {
  const { h } = await fresh()
  const root2 = h.makeAgent('root-2')
  await h.agentTeams.setEnabled(root2, true)
  await h.agentTeams.createTask(root2, { subject: 'T2', description: 'T2', writeScopes: [] })
  h.state.live.delete(root2.id)
  const st = await h.api('status', { sessionId: 'root-2' })
  assert.equal(st.ok, true)
  assert.equal(st.rootId, 'root-2')
  assert.equal(st.rootOnline, false)
  assert.equal(st.total, 1)
  assert.equal(st.tasks[0].subject, 'T2')
})

test('空闲会话 + Team mode 关：status 返回 teamEnabled=false + team_mode_disabled，不报 new_root_no_tree', async () => {
  const { h } = await fresh()
  const root3 = h.makeAgent('root-3')
  h.state.live.delete(root3.id)
  const st = await h.api('status', { sessionId: 'root-3' })
  assert.equal(st.ok, true)
  assert.equal(st.teamEnabled, false)
  assert.ok(st.notices.includes('team_mode_disabled'))
  assert.equal(st.total, 0)
})
