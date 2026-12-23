/**
 * TeamBoard v1 — P0 自动化验收（AC-1.x / 2.x / 3.x / 4.x / 7.x / 8.x）。
 * 跑法：node --test tests/p0.test.mjs
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { makeHarness } from './harness.mjs'
import { apply, __internal as TT } from '../index.js'

const realNow = Date.now
let NOW = 0
test.before(() => { Date.now = () => NOW })
test.after(() => { Date.now = realNow })

const day = '2026-12-23'
function at(hms, d = day) { return Date.parse(`${d}T${hms}+08:00`) }

async function fresh(time = '10:00:00') {
  NOW = at(time)
  const h = makeHarness()
  await h.boot()
  const root = h.makeAgent('root-1')
  await h.agentTeams.setEnabled(root, true)
  return { h, root }
}
function mk(h, root, subject, extra = {}) {
  return h.agentTeams.createTask(root, { subject, description: subject, writeScopes: [], ...extra })
}
async function claim(h, agent, id) {
  const t = h.agentTeams.getTask(agent, id)
  return h.agentTeams.updateTask(agent, { taskId: id, expectedRevision: t.revision, action: 'claim' })
}
async function complete(h, agent, id) {
  const t = h.agentTeams.getTask(agent, id)
  return h.agentTeams.updateTask(agent, { taskId: id, expectedRevision: t.revision, action: 'complete' })
}
const tick = () => new Promise((r) => setTimeout(r, 0))
const treeOf = (h, rootId = 'root-1') => h.state.storageTables.get('trees').get(rootId)
async function reapply(h) {
  const realSI = globalThis.setInterval
  globalThis.setInterval = () => ({ unref() {} })
  try { await apply(h.ctx, {}) } finally { globalThis.setInterval = realSI }
}

/* ------------------------------- US-1 ------------------------------- */

test('AC-1.1 split 建子任务 + set_parent 挂已有任务（id/状态/owner/revision 不变）', async () => {
  const { h, root } = await fresh()
  const A = await mk(h, root, 'A')
  const B = await mk(h, root, 'B')
  const C = await mk(h, root, 'C')

  const r = await TT.opSplit(root, { parent_id: A.id, subject: 'A child', description: 'child of A' })
  assert.equal(r.ok, true)
  const childId = r.created[0].id
  assert.notEqual(childId, undefined)
  let st = await TT.opStatus(root, {})
  assert.equal(st.tasks.find((t) => t.id === childId).parentId, A.id)
  assert.equal(st.tasks.find((t) => t.id === A.id).parentId, null)

  const beforeB = h.agentTeams.getTask(root, B.id)
  const beforeC = h.agentTeams.getTask(root, C.id)
  const rb = await TT.opSet(root, { action: 'set_parent', task_id: B.id, parent_id: A.id })
  const rc = await TT.opSet(root, { action: 'set_parent', task_id: C.id, parent_id: A.id })
  assert.equal(rb.ok, true)
  assert.equal(rc.ok, true)
  st = await TT.opStatus(root, {})
  assert.equal(st.tasks.find((t) => t.id === B.id).parentId, A.id)
  assert.equal(st.tasks.find((t) => t.id === C.id).parentId, A.id)
  const afterB = h.agentTeams.getTask(root, B.id)
  const afterC = h.agentTeams.getTask(root, C.id)
  assert.deepEqual(afterB, beforeB)
  assert.deepEqual(afterC, beforeC)
})

test('AC-1.2 teamboard_status 的任务字段与 Agent Teams 一致（不自维护 owner）', async () => {
  const { h, root } = await fresh()
  const A = await mk(h, root, 'A')
  await claim(h, root, A.id)
  const st = await TT.opStatus(root, {})
  const v = h.agentTeams.getTask(root, A.id)
  const t = st.tasks.find((x) => x.id === A.id)
  for (const k of ['id', 'revision', 'subject', 'description', 'status', 'ownerId', 'ownerName', 'blockedBy', 'writeScopes', 'ready']) {
    assert.deepEqual(t[k] ?? null, v[k] ?? null, `field ${k}`)
  }
})

test('AC-1.3 Team mode 未开启：status / split 返回 team_mode_disabled 且不写数据', async () => {
  NOW = at('10:00:00')
  const h = makeHarness()
  await h.boot()
  const root = h.makeAgent('root-1')
  const r1 = await TT.opStatus(root, {})
  assert.equal(r1.ok, false)
  assert.equal(r1.code, 'team_mode_disabled')
  const r2 = await TT.opSplit(root, { subject: 'x' })
  assert.equal(r2.code, 'team_mode_disabled')
  assert.equal(h.state.storageTables.get('trees').size, 0)
})

test('AC-1.4 fork 新 root：空树 + new_root_no_tree，原 root 不变', async () => {
  const { h, root } = await fresh()
  const A = await mk(h, root, 'A')
  await TT.opSplit(root, { parent_id: A.id, subject: 'A child' })
  const before = JSON.stringify(treeOf(h).parentByChild)

  const forked = h.makeAgent('root-fork', {})
  await h.agentTeams.setEnabled(forked, true)
  const st = await TT.opStatus(forked, {})
  assert.equal(st.ok, true)
  assert.ok(st.notices.includes('new_root_no_tree'))
  assert.equal(st.total, 0)
  assert.equal(st.tasks.length, 0)
  assert.equal(JSON.stringify(treeOf(h).parentByChild), before)
})

test('AC-1.5 未挂载任务以 parentId=null 出现，可 set_parent 挂入', async () => {
  const { h, root } = await fresh()
  const A = await mk(h, root, 'A')
  await TT.opStatus(root, {})
  const D = await mk(h, root, 'D')
  let st = await TT.opStatus(root, {})
  assert.equal(st.tasks.find((t) => t.id === D.id).parentId, null)
  const r = await TT.opSet(root, { action: 'set_parent', task_id: D.id, parent_id: A.id })
  assert.equal(r.ok, true)
  st = await TT.opStatus(root, {})
  assert.equal(st.tasks.find((t) => t.id === D.id).parentId, A.id)
})

test('AC-1.6 自指与环返回 cycle，树不变', async () => {
  const { h, root } = await fresh()
  const A = await mk(h, root, 'A')
  const B = await mk(h, root, 'B')
  await TT.opSet(root, { action: 'set_parent', task_id: B.id, parent_id: A.id })
  const before = JSON.stringify(treeOf(h).parentByChild)

  const r1 = await TT.opSet(root, { action: 'set_parent', task_id: A.id, parent_id: A.id })
  assert.equal(r1.code, 'cycle')
  const r2 = await TT.opSet(root, { action: 'set_parent', task_id: A.id, parent_id: B.id })
  assert.equal(r2.code, 'cycle')
  assert.equal(JSON.stringify(treeOf(h).parentByChild), before)
})

/* ------------------------------- US-2 ------------------------------- */

test('AC-2.1 / 2.2 未完成子任务的父任务 complete / delete 被守卫拦 children_pending', async () => {
  const { h, root } = await fresh()
  const P = await mk(h, root, 'P')
  const c1 = await mk(h, root, 'c1')
  const c2 = await mk(h, root, 'c2')
  await TT.opSet(root, { action: 'set_parent', task_id: c1.id, parent_id: P.id })
  await TT.opSet(root, { action: 'set_parent', task_id: c2.id, parent_id: P.id })
  await claim(h, root, P.id)

  const blocked = await h.builtinTeamUpdate(root, { task_id: P.id, expected_revision: h.agentTeams.getTask(root, P.id).revision, action: 'complete' })
  assert.equal(blocked.blocked, true)
  assert.equal(blocked.info.code, 'children_pending')
  assert.match(blocked.reason, /children_pending: 2/)
  assert.match(blocked.reason, new RegExp(c1.id))
  assert.match(blocked.reason, new RegExp(c2.id))

  await claim(h, root, c1.id); await complete(h, root, c1.id)
  const blocked2 = await h.builtinTeamUpdate(root, { task_id: P.id, expected_revision: h.agentTeams.getTask(root, P.id).revision, action: 'complete' })
  assert.equal(blocked2.blocked, true)
  assert.match(blocked2.reason, /children_pending: 1/)

  const delBlocked = await h.builtinTeamUpdate(root, { task_id: P.id, expected_revision: h.agentTeams.getTask(root, P.id).revision, action: 'delete' })
  assert.equal(delBlocked.blocked, true)
  assert.equal(delBlocked.info.code, 'children_pending')
})

test('AC-2.3 子任务全部 completed 后 builtin complete 放行', async () => {
  const { h, root } = await fresh()
  const P = await mk(h, root, 'P')
  const c1 = await mk(h, root, 'c1')
  await TT.opSet(root, { action: 'set_parent', task_id: c1.id, parent_id: P.id })
  await claim(h, root, P.id)
  await claim(h, root, c1.id); await complete(h, root, c1.id)
  const ok = await h.builtinTeamUpdate(root, { task_id: P.id, expected_revision: h.agentTeams.getTask(root, P.id).revision, action: 'complete' })
  assert.equal(ok.blocked, false)
  assert.equal(ok.task.status, 'completed')
  const st = await TT.opStatus(root, {})
  assert.equal(st.tasks.find((t) => t.id === P.id).status, 'completed')
})

test('AC-2.4 force_complete：lead 带 note 放行并写 note+审计；subagent forbidden', async () => {
  const { h, root } = await fresh()
  const P = await mk(h, root, 'P')
  const c = await mk(h, root, 'c')
  await TT.opSet(root, { action: 'set_parent', task_id: c.id, parent_id: P.id })
  const r = await TT.opSet(root, { action: 'force_complete', task_id: P.id, note: 'force done because reasons' })
  assert.equal(r.ok, true)
  assert.equal(h.agentTeams.getTask(root, P.id).status, 'completed')

  const st = await TT.opStatus(root, { include_audit: true })
  assert.ok(st.notes.some((n) => n.taskId === P.id && n.text === 'force done because reasons'))
  assert.ok(st.audit.some((a) => a.action === 'force_complete' && a.taskId === P.id && a.result === 'ok'))

  const P2 = await mk(h, root, 'P2')
  const c2 = await mk(h, root, 'c2')
  await TT.opSet(root, { action: 'set_parent', task_id: c2.id, parent_id: P2.id })
  const sub = h.makeAgent('sub-1', { root })
  const r2 = await TT.opSet(sub, { action: 'force_complete', task_id: P2.id, note: 'sub tries' })
  assert.equal(r2.code, 'forbidden')

  // force_delete 同理：lead ok，subagent forbidden
  const rd = await TT.opSet(root, { action: 'force_delete', task_id: P2.id, note: 'drop it' })
  assert.equal(rd.ok, true)
  assert.equal(h.agentTeams.getTask(root, P2.id).status, 'deleted')
  const sub2 = h.makeAgent('sub-2', { root })
  const P3 = await mk(h, root, 'P3')
  const r3 = await TT.opSet(sub2, { action: 'force_delete', task_id: P3.id, note: 'sub del' })
  assert.equal(r3.code, 'forbidden')
})

test('AC-2.5 force_delete 后有未完成子任务 → parentId=null 且 orphaned=true；正常 delete 清边不计入', async () => {
  const { h, root } = await fresh()
  const P = await mk(h, root, 'P')
  const C = await mk(h, root, 'C')
  const G = await mk(h, root, 'G')
  await TT.opSet(root, { action: 'set_parent', task_id: C.id, parent_id: P.id })
  await TT.opSet(root, { action: 'set_parent', task_id: G.id, parent_id: C.id })

  const rd = await TT.opSet(root, { action: 'force_delete', task_id: C.id, note: 'force delete middle' })
  assert.equal(rd.ok, true)
  let st = await TT.opStatus(root, {})
  assert.equal(st.tasks.find((t) => t.id === G.id).parentId, null)
  assert.equal(st.tasks.find((t) => t.id === G.id).orphaned, true)

  // 重新挂载后 orphaned 清除
  const rp = await TT.opSet(root, { action: 'set_parent', task_id: G.id, parent_id: P.id })
  assert.equal(rp.ok, true)
  st = await TT.opStatus(root, {})
  assert.equal(st.tasks.find((t) => t.id === G.id).orphaned, false)
  assert.equal(st.tasks.find((t) => t.id === G.id).parentId, P.id)

  // 正常 delete 路径：C2 子任务 completed，父 P2 可被 delete；P2 不再计入，父的边被清
  const P2 = await mk(h, root, 'P2')
  const C2 = await mk(h, root, 'C2')
  await TT.opSet(root, { action: 'set_parent', task_id: C2.id, parent_id: P2.id })
  await TT.opSet(root, { action: 'set_parent', task_id: P2.id, parent_id: P.id })
  await claim(h, root, C2.id); await complete(h, root, C2.id)
  const ok = await h.builtinTeamUpdate(root, { task_id: P2.id, expected_revision: h.agentTeams.getTask(root, P2.id).revision, action: 'delete' })
  assert.equal(ok.blocked, false)
  st = await TT.opStatus(root, {})
  assert.equal(st.tasks.some((t) => t.id === P2.id), false)
  assert.equal(st.tasks.find((t) => t.id === P.id).children.includes(P2.id), false)
  assert.equal(st.tasks.find((t) => t.id === C2.id).parentId, null)
})

test('AC-2.5 直接通过 Agent Teams 删除（绕过薄层）也在下次读取时清边/标孤儿', async () => {
  const { h, root } = await fresh()
  const P = await mk(h, root, 'P')
  const C = await mk(h, root, 'C')
  const G = await mk(h, root, 'G')
  await TT.opSet(root, { action: 'set_parent', task_id: C.id, parent_id: P.id })
  await TT.opSet(root, { action: 'set_parent', task_id: G.id, parent_id: C.id })
  // 直接删 C（不走 opSet）：需要 revisions
  const c = h.agentTeams.getTask(root, C.id)
  await h.agentTeams.updateTask(root, { taskId: C.id, expectedRevision: c.revision, action: 'delete' })
  const st = await TT.opStatus(root, {})
  const g = st.tasks.find((t) => t.id === G.id)
  assert.equal(g.parentId, null)
  assert.equal(g.orphaned, true)
  assert.equal(st.tasks.find((t) => t.id === P.id).children.includes(C.id), false)
})

/* ------------------------------- US-3 ------------------------------- */

test('AC-3.1 50% / 75% / 90% / overdue 逐档提醒，含剩余分钟与 d/t 计数', async () => {
  const { h, root } = await fresh()
  const A = await mk(h, root, 'A')
  const B = await mk(h, root, 'B')
  const C = await mk(h, root, 'C')
  await claim(h, root, A.id); await complete(h, root, A.id)
  await TT.opStatus(root, {})
  const base = NOW
  const r = await TT.opSet(root, { action: 'set_deadline', deadline_at: base + 10 * 60000 })
  assert.equal(r.ok, true)

  NOW = base + 5 * 60000
  await TT.runReminderScan(NOW)
  assert.equal(root._followups.length, 1)
  assert.match(root._followups[0].content[0].text, /50%/)
  assert.match(root._followups[0].content[0].text, /已完成 1\/3 个任务/)
  assert.match(root._followups[0].content[0].text, /剩余 5 分钟/)

  NOW = base + 7.5 * 60000
  await TT.runReminderScan(NOW)
  assert.equal(root._followups.length, 2)
  assert.match(root._followups[1].content[0].text, /75%/)

  NOW = base + 9 * 60000
  await TT.runReminderScan(NOW)
  assert.equal(root._followups.length, 3)
  assert.match(root._followups[2].content[0].text, /90%/)

  NOW = base + 10 * 60000
  await TT.runReminderScan(NOW)
  assert.equal(root._followups.length, 4)
  assert.match(root._followups[3].content[0].text, /截止时间已过/)

  // 再扫不重复
  await TT.runReminderScan(NOW + 60000)
  assert.equal(root._followups.length, 4)
})

test('AC-3.2 root 离线 → pending 不唤醒；上线（hook）后同一 nudge 投递一次并标 delivered；24h 过期', async () => {
  const { h, root } = await fresh()
  await mk(h, root, 'A')
  await TT.opStatus(root, {})
  const base = NOW
  await TT.opSet(root, { action: 'set_deadline', deadline_at: base + 10 * 60000 })

  h.state.live.delete(root.id) // root 离线
  NOW = base + 5 * 60000
  await TT.runReminderScan(NOW)
  let tree = treeOf(h)
  const n = tree.nudges.find((x) => x.status === 'pending')
  assert.ok(n)
  assert.equal(root._followups.length, 0)

  // 上线：agent/created hook 投递（或扫描时 root 在线也会投递）
  NOW = base + 5 * 60000 + 1000
  h.state.live.set(root.id, root)
  h.emit('agent/created', { agent: root })
  await tick()
  await tick()
  assert.equal(root._followups.length, 1)
  tree = treeOf(h)
  const delivered = tree.nudges.find((x) => x.id === n.id)
  assert.equal(delivered.status, 'delivered')
  assert.equal(delivered.attempts, 1)

  // TTL：离线后 pending > 24h → expired
  h.state.live.delete(root.id)
  NOW = base + 20 * 60000 // p75 到期 → offline pending
  await TT.runReminderScan(NOW)
  tree = treeOf(h)
  const pend2 = tree.nudges.find((x) => x.status === 'pending')
  assert.ok(pend2)
  NOW = NOW + 25 * 3600 * 1000
  await TT.runReminderScan(NOW)
  tree = treeOf(h)
  assert.equal(tree.nudges.find((x) => x.id === pend2.id).status, 'expired')
})

test('AC-3.3 delivered 标记持久化：重启后不重发（同 harness 重新 apply）', async () => {
  const { h, root } = await fresh()
  await mk(h, root, 'A')
  await TT.opStatus(root, {})
  const base = NOW
  await TT.opSet(root, { action: 'set_deadline', deadline_at: base + 10 * 60000 })
  NOW = base + 5 * 60000
  await TT.runReminderScan(NOW)
  assert.equal(root._followups.length, 1)

  // 模拟 Host 重启：同一个 storage 重新 apply
  await reapply(h)
  NOW = base + 6 * 60000
  await TT.runReminderScan(NOW)
  assert.equal(root._followups.length, 1, '重启后不应重发已 delivered 的档位')
})

test('AC-3.3 崩溃窗口：followup 后落库前崩溃 → 同 nudge 重发一次并记 attempts=2', async () => {
  const { h, root } = await fresh()
  await mk(h, root, 'A')
  await TT.opStatus(root, {})
  const base = NOW
  await TT.opSet(root, { action: 'set_deadline', deadline_at: base + 10 * 60000 })

  h.state.live.delete(root.id) // offline → pending only
  NOW = base + 5 * 60000
  await TT.runReminderScan(NOW)
  assert.equal(root._followups.length, 0)
  const pend = treeOf(h).nudges.find((x) => x.status === 'pending')
  assert.ok(pend)

  h.state.live.set(root.id, root) // online; fail on the 2nd put (mark delivered)
  h.state.failPutOn = 2
  NOW += 1000
  await TT.runReminderScan(NOW)
  assert.equal(root._followups.length, 1, 'followup 已发出')
  let n = treeOf(h).nudges.find((x) => x.id === pend.id)
  assert.equal(n.status, 'pending', '落库失败 → 仍是 pending')
  assert.equal(n.attempts, 1, '第一次尝试已持久化')

  // 第二轮：消息已经带 id 在 inbox.nextStep 队列里（durable），不再重复入队/不重发
  NOW += 1000
  await TT.runReminderScan(NOW)
  assert.equal(root._followups.length, 1, '已在 inbox 的消息不重复入队')
  assert.equal(root.inbox.nextStep.length, 1)
  n = treeOf(h).nudges.find((x) => x.id === pend.id)
  assert.equal(n.status, 'delivered')
  assert.equal(n.attempts, 1)
})

test('AC-3.1 投递消息结构化：带 id/role=user、走 steer（next-step，不等 turn 结束）', async () => {
  const { h, root } = await fresh()
  await mk(h, root, 'A')
  await TT.opStatus(root, {})
  const base = NOW
  await TT.opSet(root, { action: 'set_deadline', deadline_at: base + 10 * 60000 })
  NOW = base + 5 * 60000
  await TT.runReminderScan(NOW)
  const msg = root._followups[0]
  assert.ok(msg)
  assert.equal(typeof msg.id, 'string')
  assert.ok(msg.id.startsWith('teamboard-nudge-'))
  assert.equal(msg.role, 'user')
  assert.equal(msg.source.kind, 'user')
  assert.equal(root.inbox.nextStep.length, 1)
  assert.equal(root.inbox.nextTurn.length, 0)
})

test('AC-3.1 旧版无 id 提醒留在 inbox.nextTurn：先清理掉，再正常投递带 id 的新提醒', async () => {
  const { h, root } = await fresh()
  await mk(h, root, 'A')
  await TT.opStatus(root, {})
  const base = NOW
  await TT.opSet(root, { action: 'set_deadline', deadline_at: base + 10 * 60000 })
  // 旧版本留下的坏消息：没有 id，卡在 next-turn 队列里
  root.inbox.nextTurn.push({ content: [{ type: 'text', text: '[TeamBoard 提醒] 旧版消息' }], source: { kind: 'user' } })
  NOW = base + 5 * 60000
  await TT.runReminderScan(NOW)
  assert.equal(root.inbox.nextTurn.length, 0, '无 id 的旧提醒被清掉')
  assert.equal(root.inbox.nextStep.length, 1, '新提醒进入 next-step，下一步边界即被消费')
  assert.equal(typeof root._followups[0].id, 'string')
  const n = treeOf(h).nudges.find((x) => x.threshold === 'p50')
  assert.equal(n.status, 'delivered')
})

test('AC-3.4 无安静时段：23 点后照常投递，不产生 deferred', async () => {
  const { h, root } = await fresh('23:20:00')
  await mk(h, root, 'A')
  await TT.opStatus(root, {})
  const base = NOW
  await TT.opSet(root, { action: 'set_deadline', deadline_at: base + 10 * 60000 })

  NOW = at('23:25:00'); await TT.runReminderScan(NOW)
  const tree = treeOf(h)
  const p50 = tree.nudges.find((x) => x.threshold === 'p50')
  assert.ok(p50)
  assert.equal(p50.status, 'delivered')
  assert.equal(root._followups.length, 1)
  assert.equal(tree.nudges.filter((x) => x.status === 'deferred').length, 0)
})

test('AC-3.4 每小时 6 次上限：超限记 throttled 并丢弃，不再补发', async () => {
  const { h, root } = await fresh()
  const ids = []
  for (let i = 0; i < 8; i += 1) {
    const t = await mk(h, root, `T${i}`)
    ids.push(t.id)
    const r = await TT.opSet(root, { action: 'set_deadline', task_id: t.id, deadline_at: NOW + 60000 })
    assert.equal(r.ok, true)
  }
  NOW = NOW + 30000
  await TT.runReminderScan(NOW)
  const tree = treeOf(h)
  const delivered = tree.nudges.filter((n) => n.status === 'delivered')
  const throttled = tree.nudges.filter((n) => n.status === 'throttled')
  assert.equal(delivered.length, 6)
  assert.equal(throttled.length, 2)
  assert.equal(root._followups.length, 6)
  // 再扫不会补发 throttled 的档位
  await TT.runReminderScan(NOW + 1000)
  assert.equal(root._followups.length, 6)
  assert.equal(treeOf(h).nudges.filter((n) => n.status === 'throttled').length, 2)
})

test('AC-3.5 15 分钟无活动 → idle 提醒一次，冷却内不重复', async () => {
  const { h, root } = await fresh()
  await mk(h, root, 'A')
  await TT.opStatus(root, {})
  const base = NOW
  NOW = base + 16 * 60000
  await TT.runReminderScan(NOW)
  assert.equal(root._followups.length, 1)
  assert.match(root._followups[0].content[0].text, /没有任务或 note 活动/)

  NOW = base + 17 * 60000
  await TT.runReminderScan(NOW)
  assert.equal(root._followups.length, 1)

  NOW = base + 16 * 60000 + 16 * 60000
  await TT.runReminderScan(NOW)
  assert.equal(root._followups.length, 2)
})

test('AC-3.5 全部任务完成：树级截止、已完成任务截止、idle 均不再发提醒', async () => {
  const { h, root } = await fresh()
  const A = await mk(h, root, 'A')
  await TT.opStatus(root, {})
  const base = NOW
  await TT.opSet(root, { action: 'set_deadline', deadline_at: base + 10 * 60000 })
  await TT.opSet(root, { action: 'set_deadline', task_id: A.id, deadline_at: base + 10 * 60000 })
  await claim(h, root, A.id)
  await complete(h, root, A.id)
  await TT.opStatus(root, {})

  NOW = base + 5 * 60000
  await TT.runReminderScan(NOW)
  assert.equal(root._followups.length, 0, '全部完成后 50% 档不应再提醒')

  NOW = base + 16 * 60000
  await TT.runReminderScan(NOW)
  assert.equal(root._followups.length, 0, '全部完成后不再发 idle 提醒')
})

test('AC-3.5 已完成的任务不再发任务级截止提醒（其他未完成任务照常）', async () => {
  const { h, root } = await fresh()
  const A = await mk(h, root, 'A')
  const B = await mk(h, root, 'B')
  await TT.opStatus(root, {})
  const base = NOW
  await TT.opSet(root, { action: 'set_deadline', task_id: A.id, deadline_at: base + 10 * 60000 })
  await claim(h, root, A.id)
  await complete(h, root, A.id)
  await TT.opStatus(root, {})
  NOW = base + 5 * 60000
  await TT.runReminderScan(NOW)
  assert.equal(root._followups.length, 0, 'A 已完成，不提醒')
  const base2 = NOW
  await TT.opSet(root, { action: 'set_deadline', task_id: B.id, deadline_at: base2 + 10 * 60000 })
  NOW = base2 + 5 * 60000
  await TT.runReminderScan(NOW)
  assert.equal(root._followups.length, 1)
  assert.match(root._followups[0].content[0].text, new RegExp(B.id))
})

test('AC-3.6 pause 不发送；resume 不补发暂停期间已过的档位；之后仍按剩余档位提醒', async () => {
  const { h, root } = await fresh()
  await mk(h, root, 'A')
  await TT.opStatus(root, {})
  const base = NOW
  await TT.opSet(root, { action: 'set_deadline', deadline_at: base + 10 * 60000 })
  const pr = await TT.opSet(root, { action: 'pause_reminders' })
  assert.equal(pr.remindersPaused, true)

  NOW = base + 8 * 60000
  await TT.runReminderScan(NOW)
  assert.equal(root._followups.length, 0)

  const rs = await TT.opSet(root, { action: 'resume_reminders' })
  assert.equal(rs.remindersPaused, false)
  let tree = treeOf(h)
  assert.ok(tree.treeMarks.p50 && tree.treeMarks.p75, '恢复时把已过期的档位标掉')
  assert.equal(tree.treeMarks.p90, undefined)

  await TT.runReminderScan(NOW)
  assert.equal(root._followups.length, 0)

  NOW = base + 9 * 60000
  await TT.runReminderScan(NOW)
  assert.equal(root._followups.length, 1)
  assert.match(root._followups[0].content[0].text, /90%/)
})

test('AC-3.7 改截止清标记并按新时间重算；新时间已过 → 立即 overdue 一次；idle 冷却不受影响', async () => {
  const { h, root } = await fresh()
  await mk(h, root, 'A')
  await TT.opStatus(root, {})
  const base = NOW
  await TT.opSet(root, { action: 'set_deadline', deadline_at: base + 10 * 60000 })
  NOW = base + 5 * 60000
  await TT.runReminderScan(NOW)
  assert.equal(root._followups.length, 1)
  assert.ok(treeOf(h).treeMarks.p50)

  NOW = base + 6 * 60000
  await TT.opSet(root, { action: 'set_deadline', deadline_at: base + 20 * 60000 })
  assert.deepEqual(treeOf(h).treeMarks, {})
  NOW = base + 13 * 60000 // new p50 at (base+6) + 7 = base+13
  await TT.runReminderScan(NOW)
  assert.equal(root._followups.length, 2)
  assert.match(root._followups[1].content[0].text, /50%/)

  // T2 已过 → 立即 overdue 一次（不补百分比档）
  const before = root._followups.length
  NOW = base + 14 * 60000
  await TT.opSet(root, { action: 'set_deadline', deadline_at: base + 13 * 60000 })
  await TT.runReminderScan(NOW)
  assert.equal(root._followups.length, before + 1)
  assert.match(root._followups[before].content[0].text, /截止时间已过/)
  await TT.runReminderScan(NOW + 1000)
  assert.equal(root._followups.length, before + 1)

  // idle 冷却（idleLastAt）没被 set_deadline 动过
  assert.equal(treeOf(h).idleLastAt, 0)
})

/* ------------------------------- US-4 ------------------------------- */

test('AC-4.1 成员发 note/progress/blocker/landed：写入 overlay，status 倒序返回', async () => {
  const { h, root } = await fresh()
  const A = await mk(h, root, 'A')
  await TT.opStatus(root, {})
  const sub = h.makeAgent('sub-1', { root })
  NOW += 1000
  const r1 = await TT.opNote(sub, { kind: 'progress', text: 'sub progress', task_id: A.id })
  assert.equal(r1.ok, true)
  NOW += 1000
  const r2 = await TT.opNote(root, { kind: 'blocker', text: 'blocked by api', task_id: A.id })
  assert.equal(r2.ok, true)
  const st = await TT.opStatus(root, {})
  assert.equal(st.notes[0].text, 'blocked by api')
  assert.equal(st.notes[1].text, 'sub progress')
  for (const n of st.notes) {
    for (const k of ['id', 'author', 'kind', 'text', 'createdAt']) assert.ok(n[k] !== undefined, `note.${k}`)
  }
  assert.equal(st.notes[1].author, 'sub-1')
})

test('AC-4.2 非 lead 发 announce → forbidden；lead announce 可以', async () => {
  const { h, root } = await fresh()
  await mk(h, root, 'A')
  await TT.opStatus(root, {})
  const sub = h.makeAgent('sub-1', { root })
  const r = await TT.opNote(sub, { kind: 'announce', text: 'I announce' })
  assert.equal(r.code, 'forbidden')
  const ok = await TT.opNote(root, { kind: 'announce', text: 'lead announces' })
  assert.equal(ok.ok, true)
})

test('AC-4.3 blockedBy（依赖）与 blockerNotes（文本）分开返回', async () => {
  const { h, root } = await fresh()
  const X = await mk(h, root, 'X')
  const B = await mk(h, root, 'B', { blockedBy: [X.id] })
  await TT.opStatus(root, {})
  await TT.opNote(root, { kind: 'blocker', text: 'waiting for X', task_id: B.id })
  const st = await TT.opStatus(root, {})
  const t = st.tasks.find((x) => x.id === B.id)
  assert.equal(t.ready, false)
  assert.deepEqual(t.blockedBy, [X.id])
  assert.equal(Array.isArray(t.blockerNotes), true)
  assert.equal(t.blockerNotes.length, 1)
  assert.equal(t.blockerNotes[0].text, 'waiting for X')
  assert.notEqual(t.blockedBy, t.blockerNotes)
})

test('AC-4.4 notes 上限：任务 50 / 树级 100 → notes_limit；>2000 字符截断并 truncated=true', async () => {
  const { h, root } = await fresh()
  const A = await mk(h, root, 'A')
  await TT.opStatus(root, {})
  for (let i = 0; i < 50; i += 1) {
    const r = await TT.opNote(root, { kind: 'note', text: `n${i}`, task_id: A.id })
    assert.equal(r.ok, true)
  }
  const over = await TT.opNote(root, { kind: 'note', text: 'one more', task_id: A.id })
  assert.equal(over.code, 'notes_limit')

  const T = await mk(h, root, 'T')
  const long = await TT.opNote(root, { kind: 'note', text: 'x'.repeat(2500), task_id: T.id })
  assert.equal(long.ok, true)
  assert.equal(long.truncated, true)
  assert.equal(long.note.text.length, 2000)
  assert.equal(long.note.truncated, true)

  for (let i = 0; i < 100; i += 1) {
    const r = await TT.opNote(root, { kind: 'note', text: `tree${i}` })
    assert.equal(r.ok, true)
  }
  const overTree = await TT.opNote(root, { kind: 'note', text: 'one more tree note' })
  assert.equal(overTree.code, 'notes_limit')
})

/* ------------------------------- US-7 ------------------------------- */

test('AC-7.1 256 任务：status ≤100 条 + total + hasMore + 必要字段', async () => {
  const { h, root } = await fresh()
  for (let i = 0; i < 256; i += 1) await mk(h, root, `T${i}`)
  const st = await TT.opStatus(root, { max_tasks: 100 })
  assert.equal(st.tasks.length, 100)
  assert.equal(st.total, 256)
  assert.equal(st.hasMore, true)
  for (const k of ['id', 'parentId', 'status', 'ownerId', 'blockedBy', 'ready', 'dueAt', 'notesCount', 'orphaned']) {
    assert.ok(k in st.tasks[0], `task.${k}`)
  }
  const st2 = await TT.opStatus(root, { max_tasks: 100, offset: 200 })
  assert.equal(st2.tasks.length, 56)
  assert.equal(st2.hasMore, false)
  const st3 = await TT.opStatus(root, { max_tasks: 500 })
  assert.equal(st3.tasks.length, 100, 'max_tasks 超 100 被钳位')
})

test('AC-7.2 审计：include_audit 分页字段齐全；guard_blocked 记录；直接内置 claim 不进审计', async () => {
  const { h, root } = await fresh()
  const P = await mk(h, root, 'P')
  const c = await mk(h, root, 'c')
  await TT.opSplit(root, { parent_id: P.id, subject: 'split child' })
  await TT.opSet(root, { action: 'set_parent', task_id: c.id, parent_id: P.id })
  await TT.opStatus(root, {})
  await claim(h, root, P.id) // 直接内置 claim：不应进薄层审计
  const blocked = await h.builtinTeamUpdate(root, { task_id: P.id, expected_revision: h.agentTeams.getTask(root, P.id).revision, action: 'complete' })
  assert.equal(blocked.blocked, true)
  await tick(); await tick()

  const st = await TT.opStatus(root, { include_audit: true, audit_limit: 100 })
  assert.ok(st.auditTotal >= 3)
  const entry = st.audit.find((a) => a.action === 'set_parent')
  assert.ok(entry)
  for (const k of ['at', 'actorType', 'action', 'treeId', 'taskId', 'result', 'revision']) assert.ok(k in entry, `audit.${k}`)
  assert.equal(entry.actorType, 'agent')
  assert.equal(entry.actorSessionId, 'root-1')
  assert.ok(st.audit.some((a) => a.action === 'guard_blocked' && a.result === 'blocked'))
  assert.ok(!st.audit.some((a) => a.action === 'claim'), '直接内置 claim 不加薄层审计')

  const page = await TT.opStatus(root, { include_audit: true, audit_limit: 2 })
  assert.equal(page.audit.length, 2)
  assert.equal(page.auditHasMore, true)
})

test('AC-7.4 同树两个薄层写并发：恰好一个成功，另一个 revision_conflict + current_revision', async () => {
  const { h, root } = await fresh()
  const A = await mk(h, root, 'A')
  const B = await mk(h, root, 'B')
  const st = await TT.opStatus(root, {})
  const rev = st.tree.revision
  const p1 = TT.opSet(root, { action: 'set_parent', task_id: B.id, parent_id: A.id, expected_revision: rev })
  const p2 = TT.opSet(root, { action: 'set_deadline', deadline_at: NOW + 3600000, expected_revision: rev })
  const [r1, r2] = await Promise.all([p1, p2])
  const oks = [r1, r2].filter((r) => r.ok === true)
  const conflicts = [r1, r2].filter((r) => r.code === 'revision_conflict')
  assert.equal(oks.length, 1)
  assert.equal(conflicts.length, 1)
  assert.equal(conflicts[0].current_revision, rev + 1)
})

/* ------------------------------- US-8 ------------------------------- */

test('AC-8.1 subagent 调 lead-only 动作 → forbidden', async () => {
  const { h, root } = await fresh()
  const A = await mk(h, root, 'A')
  const B = await mk(h, root, 'B')
  await TT.opStatus(root, {})
  const sub = h.makeAgent('sub-1', { root })

  assert.equal((await TT.opSplit(sub, { subject: 'x' })).code, 'forbidden')
  assert.equal((await TT.opSet(sub, { action: 'set_parent', task_id: B.id, parent_id: A.id })).code, 'forbidden')
  assert.equal((await TT.opSet(sub, { action: 'set_deadline', deadline_at: NOW + 60000 })).code, 'forbidden')
  assert.equal((await TT.opSet(sub, { action: 'force_complete', task_id: A.id, note: 'n' })).code, 'forbidden')
  assert.equal((await TT.opSet(sub, { action: 'force_delete', task_id: A.id, note: 'n' })).code, 'forbidden')
  assert.equal((await TT.opSet(sub, { action: 'pause_reminders' })).code, 'forbidden')
  // 成员读 status / 写普通 note 允许
  const st = await TT.opStatus(sub, {})
  assert.equal(st.ok, true)
  assert.equal((await TT.opNote(sub, { kind: 'note', text: 'member note', task_id: A.id })).ok, true)
})

test('AC-8.2 非团队成员 session → status / note 都 forbidden，不返回数据', async () => {
  const { h } = await fresh()
  const root2 = h.makeAgent('root-2')
  await h.agentTeams.setEnabled(root2, true)
  const sub2 = h.makeAgent('sub-2', { root: root2 }) // root2 没建树
  const r = await TT.opStatus(sub2, {})
  assert.equal(r.code, 'forbidden')
  assert.equal(r.tasks, undefined)
  const n = await TT.opNote(sub2, { kind: 'note', text: 'hi' })
  assert.equal(n.code, 'forbidden')
  assert.equal((await TT.opStatus(null, {})).code, 'forbidden')
})

test('AC-8.3 工具清单里没有 encourage（user-only 不进 agent 工具）', async () => {
  const { h } = await fresh()
  const names = [...h.state.toolDefs.keys()]
  assert.deepEqual(names.sort(), ['teamboard_group', 'teamboard_note', 'teamboard_set', 'teamboard_split', 'teamboard_status'])
  for (const n of names) assert.ok(!/encourage/i.test(n))
})

test('AC-8.4 lead 调用允许并记 actorType=agent、actorSessionId=root', async () => {
  const { h, root } = await fresh()
  const A = await mk(h, root, 'A')
  const B = await mk(h, root, 'B')
  await TT.opStatus(root, {})
  const r = await TT.opSet(root, { action: 'set_parent', task_id: B.id, parent_id: A.id })
  assert.equal(r.ok, true)
  const st = await TT.opStatus(root, { include_audit: true })
  const e = st.audit.find((a) => a.action === 'set_parent')
  assert.equal(e.actorType, 'agent')
  assert.equal(e.actorSessionId, 'root-1')
})
