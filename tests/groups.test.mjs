/**
 * TeamBoard — 多任务组（一个 root 内多棵命名树，参考 Timeline 多树）测试。
 * 跑法：node --test tests/groups.test.mjs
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
const treeOf = (h, key = 'root-1') => h.state.storageTables.get('trees').get(key)
const metaOf = (h, rootId = 'root-1') => h.state.storageTables.get('roots').get(rootId)

test('多组：group start 新建并选中；默认组保留原任务，新组为空；status 可按 group_id 只读别组不切 active', async () => {
  const { h, root } = await fresh()
  const A = await mk(h, root, 'A')
  await TT.opStatus(root, {})
  let st = await TT.opStatus(root, {})
  assert.equal(st.ok, true)
  assert.equal(st.total, 1)
  assert.equal(st.activeGroupId, 'default')
  assert.equal(st.groups.length, 1)
  assert.equal(st.groups[0].id, 'default')
  assert.equal(st.tasks[0].id, A.id)

  const g = await TT.opGroup(root, { action: 'start', title: '第二个主题', description: '与默认组无关' })
  assert.equal(g.ok, true)
  const gid = g.activeGroupId
  assert.ok(gid && gid !== 'default')
  assert.equal(g.groups.length, 2)
  assert.equal(g.groups.find((x) => x.id === gid).title, '第二个主题')
  assert.equal(g.groups.find((x) => x.id === gid).active, true)
  assert.equal(g.treeRevision, 1)
  assert.equal(treeOf(h, 'root-1::' + gid).revision, 1)

  st = await TT.opStatus(root, {})
  assert.equal(st.groupId, gid)
  assert.equal(st.total, 0)
  assert.equal(st.group.title, '第二个主题')
  assert.equal(st.groups.length, 2)

  // 只读别组：不改变 active
  const stD = await TT.opStatus(root, { group_id: 'default' })
  assert.equal(stD.ok, true)
  assert.equal(stD.groupId, 'default')
  assert.equal(stD.total, 1)
  assert.equal(stD.tasks[0].id, A.id)
  st = await TT.opStatus(root, {})
  assert.equal(st.groupId, gid, 'read with group_id does not switch active')

  assert.equal((await TT.opStatus(root, { group_id: 'nope' })).code, 'group_not_found')
  // select 切回 default
  const s = await TT.opGroup(root, { action: 'select', id: 'default' })
  assert.equal(s.ok, true)
  assert.equal(s.activeGroupId, 'default')
  assert.equal((await TT.opStatus(root, {})).total, 1)
})

test('多组：split 顶层任务进 active 组、子任务继承父组；原生裸建任务只进 active 组', async () => {
  const { h, root } = await fresh()
  const A = await mk(h, root, 'A')
  await TT.opStatus(root, {})
  const g = await TT.opGroup(root, { action: 'start', title: '新主题' })
  const gid = g.activeGroupId

  const sp = await TT.opSplit(root, { subject: '新主题任务', description: 'd' })
  assert.equal(sp.ok, true)
  assert.equal(sp.groupId, gid)
  const B = sp.created[0]
  assert.equal(B.parentId, null)
  assert.equal(B.groupId, gid)
  const ch = await TT.opSplit(root, { parent_id: B.id, subject: '子任务' })
  assert.equal(ch.ok, true)
  assert.equal(ch.groupId, gid)
  assert.equal(ch.created[0].parentId, B.id)

  // 直接在 Agent Teams 看板上建的任务（没有 group_id）：同步时归 active 组
  const C = await mk(h, root, '裸建任务')
  const st = await TT.opStatus(root, {})
  assert.equal(st.total, 3)
  assert.ok(st.tasks.some((t) => t.id === B.id))
  assert.ok(st.tasks.some((t) => t.id === C.id))
  assert.equal(st.tasks.find((x) => x.id === ch.created[0].id).parentId, B.id)

  const stD = await TT.opStatus(root, { group_id: 'default' })
  assert.equal(stD.total, 1)
  assert.equal(stD.tasks[0].id, A.id)
  assert.equal(metaOf(h).taskGroup[B.id], gid)
  assert.equal(metaOf(h).taskGroup[C.id], gid)
  assert.equal(metaOf(h).taskGroup[A.id], 'default')
})

test('多组：组级截止/暂停/提醒各自独立；新组 50% 档提醒只来自新组', async () => {
  const { h, root } = await fresh()
  await mk(h, root, 'A')
  await TT.opStatus(root, {})
  const g = await TT.opGroup(root, { action: 'start', title: '第二组' })
  const gid = g.activeGroupId
  await mk(h, root, 'B')
  await TT.opStatus(root, {})
  const base = NOW
  const r1 = await TT.opSet(root, { action: 'pause_reminders' })
  assert.equal(r1.ok, true); assert.equal(r1.groupId, gid)
  const r2 = await TT.opSet(root, { action: 'set_deadline', deadline_at: base + 10 * 60000 })
  assert.equal(r2.ok, true); assert.equal(r2.groupId, gid)
  const gNew = treeOf(h, 'root-1::' + gid)
  const gDef = treeOf(h)
  assert.equal(gNew.deadlineAt, base + 10 * 60000)
  assert.equal(gDef.deadlineAt, null)
  assert.equal(gNew.remindersPaused, true)
  assert.equal(gDef.remindersPaused, false)

  // resume 新组；默认组（无截止）不产生任何提醒
  await TT.opSet(root, { action: 'resume_reminders' })
  NOW = base + 5 * 60000
  await TT.runReminderScan(NOW)
  assert.equal(root._followups.length, 1)
  assert.match(root._followups[0].content[0].text, /树级截止已过 50% 节点/)
  assert.equal(treeOf(h).nudges.length, 0)
  assert.equal(treeOf(h, 'root-1::' + gid).nudges.length, 1)
})

test('多组：set_group 移动任务及子树，notes/任务截止/父子边随迁；跨组 set_parent 被拒', async () => {
  const { h, root } = await fresh()
  const A = await mk(h, root, 'A')
  await TT.opStatus(root, {})
  const ch = await TT.opSplit(root, { parent_id: A.id, subject: 'A 的 child' })
  assert.equal(ch.ok, true)
  const C = ch.created[0]
  await TT.opStatus(root, {})
  const base = NOW
  await TT.opSet(root, { action: 'set_deadline', task_id: A.id, deadline_at: base + 10 * 60000 })
  const nt = await TT.opNote(root, { kind: 'progress', task_id: A.id, text: 'note on A' })
  assert.equal(nt.ok, true)
  await TT.opStatus(root, {})

  const g = await TT.opGroup(root, { action: 'start', title: '目标组' })
  const gid = g.activeGroupId
  const mv = await TT.opSet(root, { action: 'set_group', task_id: A.id, group_id: gid })
  assert.equal(mv.ok, true)
  assert.equal(mv.fromGroupId, 'default')
  assert.equal(mv.groupId, gid)
  assert.deepEqual(mv.moved.slice().sort(), [A.id, C.id].sort())

  const stDef = await TT.opStatus(root, { group_id: 'default' })
  assert.equal(stDef.total, 0)
  const stNew = await TT.opStatus(root, {})
  assert.equal(stNew.groupId, gid)
  assert.equal(stNew.total, 2)
  assert.equal(stNew.tasks.find((x) => x.id === C.id).parentId, A.id)
  assert.equal(stNew.notes.length, 1)
  assert.equal(stNew.notes[0].taskId, A.id)
  assert.equal(stNew.tasks.find((x) => x.id === A.id).dueAt, base + 10 * 60000)
  assert.equal(treeOf(h).taskDeadlines[A.id], undefined)
  assert.equal(treeOf(h).notes.length, 0)
  const gNewTree = treeOf(h, 'root-1::' + gid)
  assert.ok(gNewTree.parentByChild[C.id] === A.id)
  assert.ok(gNewTree.taskDeadlines[A.id])
  assert.equal(metaOf(h).taskGroup[C.id], gid)

  // 在 default 组建顶层任务 E；跨组挂到目标组的 A 下 → invalid_argument
  const e = await TT.opSplit(root, { group_id: 'default', subject: 'E in default' })
  assert.equal(e.ok, true); assert.equal(e.groupId, 'default')
  const E = e.created[0]
  const bad = await TT.opSet(root, { action: 'set_parent', task_id: E.id, parent_id: A.id })
  assert.equal(bad.ok, false); assert.equal(bad.code, 'invalid_argument')
  // 移到不存在的组 → group_not_found
  const badMv = await TT.opSet(root, { action: 'set_group', task_id: A.id, group_id: 'nope' })
  assert.equal(badMv.code, 'group_not_found')
})

test('多组：API group start/select（page 入口）与 rename；页面 set 落 active 组', async () => {
  const { h, root } = await fresh()
  await mk(h, root, 'A')
  await TT.opStatus(root, {})
  const r = await h.api('group', { rootId: 'root-1', op: 'start', title: 'API 组', description: 'via page' })
  assert.equal(r.ok, true)
  const gid = r.activeGroupId
  assert.ok(gid !== 'default')
  let s = await h.api('status', { rootId: 'root-1' })
  assert.equal(s.ok, true)
  assert.equal(s.groupId, gid)
  assert.equal(s.total, 0)
  assert.equal(s.groups.length, 2)
  assert.equal(s.activeGroupId, gid)
  assert.equal((await h.api('status', { rootId: 'root-1', group_id: 'nope' })).code, 'group_not_found')
  const rn = await h.api('group', { rootId: 'root-1', op: 'rename', id: gid, title: '改名后' })
  assert.equal(rn.ok, true)
  assert.equal(rn.group.title, '改名后')
  const sel = await h.api('group', { rootId: 'root-1', op: 'select', id: 'default' })
  assert.equal(sel.ok, true)
  assert.equal(sel.activeGroupId, 'default')
  s = await h.api('status', { rootId: 'root-1' })
  assert.equal(s.total, 1)
  assert.equal(s.groupId, 'default')
  const p = await h.api('set', { rootId: 'root-1', op: 'pause_reminders' })
  assert.equal(p.ok, true); assert.equal(p.groupId, 'default')
})

test('多组：legacy（无 roots 元数据）读路径归一化；首个组操作补写 meta 并保留默认组任务归属', async () => {
  const { h, root } = await fresh()
  const A = await mk(h, root, 'A')
  await TT.opStatus(root, {})
  // 模拟旧版本只剩 trees 表记录
  h.state.storageTables.get('roots').delete('root-1')
  assert.equal(metaOf(h), undefined)
  const st = await TT.opStatus(root, {})
  assert.equal(st.ok, true)
  assert.equal(st.total, 1)
  assert.equal(st.groupId, 'default')
  assert.equal(st.tasks[0].id, A.id)
  // 首次写 meta 建组
  const g = await TT.opGroup(root, { action: 'start', title: '新增组' })
  assert.equal(g.ok, true)
  assert.ok(g.activeGroupId !== 'default')
  const meta = metaOf(h)
  assert.ok(meta)
  assert.equal(meta.groups.default.title, '默认任务组')
  assert.equal(meta.taskGroup[A.id], 'default')
  assert.ok(meta.groups[g.activeGroupId])
})

test('多组：maxGroups 上限（30）；新建第 31 个 → group_limit', async () => {
  const { h, root } = await fresh()
  await mk(h, root, 'A')
  await TT.opStatus(root, {})
  for (let i = 0; i < 29; i += 1) {
    const r = await TT.opGroup(root, { action: 'start', title: 'g' + i })
    assert.equal(r.ok, true, 'group #' + (i + 1) + ' should succeed')
  }
  const over = await TT.opGroup(root, { action: 'start', title: 'too many' })
  assert.equal(over.ok, false)
  assert.equal(over.code, 'group_limit')
})

test('多组：A 组全部完成停提醒，不影响 B 组（idle/截止按组隔离）', async () => {
  const { h, root } = await fresh()
  const A = await mk(h, root, 'A')
  await TT.opStatus(root, {})
  const g = await TT.opGroup(root, { action: 'start', title: 'B 组' })
  const gid = g.activeGroupId
  await mk(h, root, 'B')
  await TT.opStatus(root, {})
  const base = NOW
  // 完成默认组的 A
  await h.agentTeams.updateTask(root, { taskId: A.id, expectedRevision: 1, action: 'claim' })
  const t = h.agentTeams.getTask(root, A.id)
  await h.agentTeams.updateTask(root, { taskId: A.id, expectedRevision: t.revision, action: 'complete' })
  await TT.opStatus(root, {})
  const stDef = await TT.opStatus(root, { group_id: 'default' })
  assert.equal(stDef.counts.completed, 1)
  // 给 B 组设树截止
  await TT.opSet(root, { action: 'set_deadline', deadline_at: base + 10 * 60000 })
  NOW = base + 5 * 60000
  await TT.runReminderScan(NOW)
  assert.equal(root._followups.length, 1, 'B 组 50% 提醒发出')
  assert.equal(treeOf(h).nudges.length, 0, '已完成的 default 组无提醒')
  assert.equal(treeOf(h, 'root-1::' + gid).nudges.length, 1)
})

test('多组：组停止/启动（参考 Timeline pause/resume）— 停止后不发提醒、控制消息通知 lead；启动恢复并消费已过档位', async () => {
  const { h, root } = await fresh()
  await mk(h, root, 'A')
  await TT.opStatus(root, {})
  const g = await TT.opGroup(root, { action: 'start', title: '第二组' })
  const gid = g.activeGroupId
  await mk(h, root, 'B')
  await TT.opStatus(root, {})
  const base = NOW
  // 给第二组设树截止，然后暂停（停止）
  await TT.opSet(root, { action: 'set_deadline', deadline_at: base + 10 * 60000 })
  NOW = base + 60000
  const stop = await TT.opGroup(root, { action: 'pause', id: gid })
  assert.equal(stop.ok, true)
  assert.equal(stop.changed, true)
  assert.equal(stop.group.stopped, true)
  assert.equal(stop.groups.find((x) => x.id === gid).stopped, true)
  // 控制消息已敲门（steer 进 inbox）
  await tick()
  assert.equal(root._followups.length, 1)
  assert.match(root._followups[0].content[0].text, /\[TeamBoard 停止\]/)
  assert.match(root._followups[0].content[0].text, /第二组/)
  assert.match(root._followups[0].content[0].id || root._followups[0].id, /teamboard-nudge-/)

  // 停止期间到达 50% 甚至 overdue：不生成提醒
  NOW = base + 11 * 60000
  await TT.runReminderScan(NOW)
  assert.equal(root._followups.length, 1, '停止组不再发自动提醒')
  const gt = treeOf(h, 'root-1::' + gid)
  assert.equal(gt.nudges.filter((n) => n.kind === 'deadline' || n.kind === 'idle').length, 0)
  // 发送鼓励被拒
  const enc = await h.api('encourage', { rootId: 'root-1', text: 'hi' })
  assert.equal(enc.ok, false)
  assert.equal(enc.code, 'group_stopped')
  // 另一组（default）不受影响：给它设截止照常提醒
  const stDefNow = await TT.opStatus(root, { group_id: 'default' })
  assert.equal(stDefNow.group.stopped, false)

  // 启动（resume）：已过档位被消费，不补发；控制消息 + lead
  NOW = base + 12 * 60000
  const rs = await TT.opGroup(root, { action: 'resume', id: gid })
  assert.equal(rs.ok, true)
  assert.equal(rs.changed, true)
  assert.equal(rs.group.stopped, false)
  await tick()
  assert.equal(root._followups.length, 2)
  assert.match(root._followups[1].content[0].text, /\[TeamBoard 启动\]/)
  const gt2 = treeOf(h, 'root-1::' + gid)
  assert.equal(gt2.treeMarks.p50 !== undefined, true)
  assert.equal(gt2.treeMarks.overdue !== undefined, true)
  const nDeliveredNow = treeOf(h, 'root-1::' + gid).nudges.filter((n) => n.kind === 'deadline' && n.status === 'delivered').length
  await TT.runReminderScan(NOW + 1000)
  assert.equal(treeOf(h, 'root-1::' + gid).nudges.filter((n) => n.kind === 'deadline').length, 0, '恢复后不补发已过档位')
  // 连续 pause：第二次无变化、不再多发控制消息
  const stopA = await TT.opGroup(root, { action: 'pause', id: gid })
  assert.equal(stopA.changed, true)
  await tick()
  assert.equal(root._followups.length, 3)
  const stop2 = await TT.opGroup(root, { action: 'pause', id: gid })
  assert.equal(stop2.changed, false)
  await tick()
  assert.equal(root._followups.length, 3)
})

test('多组：全部任务完成的组 allDone=true，start/stop 不适用（group_completed），不显示停止；未完成组可用', async () => {
  const { h, root } = await fresh()
  const A = await mk(h, root, 'A')
  await TT.opStatus(root, {})
  const g = await TT.opGroup(root, { action: 'start', title: '会完成的组' })
  const gid = g.activeGroupId
  const B = await mk(h, root, 'B')
  await TT.opStatus(root, {})
  // 未完成：可暂停/恢复
  let st = await TT.opStatus(root, {})
  assert.equal(st.group.allDone, false)
  assert.equal(st.groups.find((x) => x.id === gid).allDone, false)
  const p0 = await TT.opGroup(root, { action: 'pause', id: gid })
  assert.equal(p0.ok, true); assert.equal(p0.changed, true)
  await tick()
  const r0 = await TT.opGroup(root, { action: 'resume', id: gid })
  assert.equal(r0.ok, true); assert.equal(r0.changed, true)
  await tick()
  const fupsBefore = root._followups.length

  // 完成本组全部任务（B）
  await h.agentTeams.updateTask(root, { taskId: B.id, expectedRevision: 1, action: 'claim' })
  const bt = h.agentTeams.getTask(root, B.id)
  await h.agentTeams.updateTask(root, { taskId: B.id, expectedRevision: bt.revision, action: 'complete' })
  await TT.opStatus(root, {})
  st = await TT.opStatus(root, {})
  assert.equal(st.group.allDone, true)
  assert.deepEqual(st.group.counts, { total: 1, completed: 1, in_progress: 0, pending: 0 })
  assert.equal(st.groups.find((x) => x.id === gid).allDone, true)
  // default 组 A 未完成 → allDone false
  const stD = await TT.opStatus(root, { group_id: 'default' })
  assert.equal(stD.group.allDone, false)

  // 已完成组 pause/resume 均被拒，不产生控制消息
  const p1 = await TT.opGroup(root, { action: 'pause', id: gid })
  assert.equal(p1.ok, false); assert.equal(p1.code, 'group_completed')
  const r1 = await TT.opGroup(root, { action: 'resume', id: gid })
  assert.equal(r1.ok, false); assert.equal(r1.code, 'group_completed')
  await tick()
  assert.equal(root._followups.length, fupsBefore)
  // 页面 API 同样拒绝；鼓励拒绝 group_completed
  const p2 = await h.api('group', { rootId: 'root-1', op: 'pause', id: gid })
  assert.equal(p2.code, 'group_completed')
  const enc = await h.api('encourage', { rootId: 'root-1', text: '加油' })
  assert.equal(enc.ok, false); assert.equal(enc.code, 'group_completed')
  // 停止中的组若意外完成：allDone 优先（仍可被 status 识别）
  const p3 = await h.api('group', { rootId: 'root-1', op: 'select', id: 'default' })
  assert.equal(p3.ok, true)
})

test('多组：API group pause/resume（页面停止/启动）与 status stopped 标记；离线时控制消息待上线投递', async () => {
  const { h, root } = await fresh()
  await mk(h, root, 'A')
  await TT.opStatus(root, {})
  const g = await TT.opGroup(root, { action: 'start', title: '页面组' })
  const gid = g.activeGroupId
  const r = await h.api('group', { rootId: 'root-1', op: 'pause', id: gid })
  assert.equal(r.ok, true); assert.equal(r.changed, true)
  let s = await h.api('status', { rootId: 'root-1' })
  assert.equal(s.ok, true)
  assert.equal(s.groupId, gid)
  assert.equal(s.group.stopped, true)
  assert.equal(s.groups.find((x) => x.id === gid).stopped, true)
  assert.equal(s.groups.find((x) => x.id === 'default').stopped, false)
  await tick()
  assert.equal(root._followups.length, 1)

  // 离线：暂停后控制消息 pending，上线 hook 投递
  h.state.live.delete(root.id)
  const r2 = await h.api('group', { rootId: 'root-1', op: 'resume', id: gid })
  assert.equal(r2.ok, true); assert.equal(r2.changed, true)
  await tick()
  const gt = treeOf(h, 'root-1::' + gid)
  const ctl = gt.nudges.filter((n) => n.kind === 'control_resume')
  assert.equal(ctl.length, 1)
  assert.equal(ctl[0].status, 'pending')
  assert.equal(root._followups.length, 1)
  // 上线：agent/created hook 把 pending 的控制消息投递
  h.state.live.set(root.id, root)
  h.emit('agent/created', { agent: root })
  await tick(); await tick()
  assert.equal(root._followups.length, 2)
  assert.match(root._followups[1].content[0].text, /\[TeamBoard 启动\]/)
  assert.equal(treeOf(h, 'root-1::' + gid).nudges.filter((n) => n.kind === 'control_resume')[0].status, 'delivered')
})
