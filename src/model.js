/**
 * TaskTree v1 — 纯数据模型（不依赖 DSH / Cordis，可直接单测）。
 *
 * 一个 root 会话一棵树：overlay 记录以 rootSessionId 为 key 落在 storageDomain 的 trees 表。
 * 任务本体（subject/status/owner/blockedBy/writeScopes/revision）永远读 Agent Teams，
 * 这里只保存薄层数据：树边、孤儿标记、截止与提醒标记、notes、nudges、audit。
 */

export const LIMITS = {
  noteMaxLen: 2000,
  notesPerTask: 50,
  notesTree: 100,
  maxGroups: 30,
  maxTasksRead: 100,
  maxTasksReadHard: 100,
  idleMs: 15 * 60 * 1000,
  pendingTtlMs: 24 * 60 * 60 * 1000,
  hourMs: 60 * 60 * 1000,
  autoPerHour: 6,
  auditMax: 1000,
  nudgesMax: 400,
}

export const THRESHOLDS = [
  ['p50', 0.5],
  ['p75', 0.75],
  ['p90', 0.9],
]

let counter = 0
function newId(prefix, now) {
  counter += 1
  return `${prefix}-${now.toString(36)}-${counter.toString(36)}-${Math.random().toString(36).slice(2, 6)}`
}

export function newTree(rootId, now) {
  return {
    rootId,
    revision: 1,
    createdAt: now,
    updatedAt: now,
    newRootPending: true,
    deadlineAt: null,
    deadlineSetAt: null,
    taskDeadlines: {},
    taskMarks: {},
    treeMarks: {},
    remindersPaused: false,
    pausedAt: null,
    parentByChild: {},
    orphaned: {},
    notes: [],
    nudges: [],
    audit: [],
    lastActivityAt: now,
    idleLastAt: 0,
    lastCounts: null,
    lastSig: null,
    lastTeamEnabled: null,
    projection: null,
  }
}

export function childrenOf(tree, taskId) {
  const out = []
  for (const [child, parent] of Object.entries(tree.parentByChild || {})) {
    if (parent === taskId) out.push(child)
  }
  return out
}

/** 把 taskId 挂到 parentId 下会不会成环（含自指）。 */
export function wouldCycle(tree, taskId, parentId) {
  if (taskId === parentId) return true
  let cur = parentId
  const seen = new Set()
  while (cur) {
    if (cur === taskId) return true
    if (seen.has(cur)) return true
    seen.add(cur)
    cur = tree.parentByChild[cur] ?? null
  }
  return false
}

export function notesOf(tree, taskId) {
  if (taskId === undefined || taskId === null) return tree.notes.filter((n) => n.taskId === null)
  return tree.notes.filter((n) => n.taskId === taskId)
}

/** 加一条 note；返回 {note, truncated}。超限抛 err.code = notes_limit。 */
export function addNote(tree, { taskId = null, author, authorKind = 'agent', kind = 'note', text, now }) {
  const raw = String(text ?? '')
  const truncated = raw.length > LIMITS.noteMaxLen
  const body = truncated ? raw.slice(0, LIMITS.noteMaxLen) : raw
  const existing = taskId === null ? notesOf(tree, null).length : notesOf(tree, taskId).length
  const cap = taskId === null ? LIMITS.notesTree : LIMITS.notesPerTask
  if (existing >= cap) {
    const err = new Error(`notes limit reached (${existing}/${cap})`)
    err.code = 'notes_limit'
    throw err
  }
  const note = { id: newId('note', now), taskId, author: String(author), authorKind, kind, text: body, createdAt: now, truncated }
  tree.notes.push(note)
  tree.lastActivityAt = now
  return { note, truncated }
}

/** 把 Agent Teams 的实时任务视图和 overlay 合成 tasktree_status 的一项。 */
export function decorateTask(tree, view) {
  return {
    id: view.id,
    revision: view.revision,
    subject: view.subject,
    description: view.description,
    status: view.status,
    ownerId: view.ownerId ?? null,
    ownerName: view.ownerName ?? null,
    blockedBy: Array.isArray(view.blockedBy) ? view.blockedBy : [],
    writeScopes: Array.isArray(view.writeScopes) ? view.writeScopes : [],
    writeScopeWarnings: Array.isArray(view.writeScopeWarnings) ? view.writeScopeWarnings : [],
    ready: view.ready === true,
    parentId: tree.parentByChild[view.id] ?? null,
    orphaned: tree.orphaned[view.id] === true,
    dueAt: tree.taskDeadlines[view.id]?.dueAt ?? null,
    notesCount: tree.notes.filter((n) => n.taskId === view.id).length,
    blockerNotes: tree.notes.filter((n) => n.taskId === view.id && n.kind === 'blocker').map((n) => ({ id: n.id, author: n.author, text: n.text, createdAt: n.createdAt })),
    children: childrenOf(tree, view.id),
  }
}

export function countTasks(views) {
  const counts = { total: 0, completed: 0, in_progress: 0, pending: 0 }
  for (const t of views) {
    if (!t || t.status === 'deleted') continue
    counts.total += 1
    if (t.status === 'completed') counts.completed += 1
    else if (t.status === 'in_progress') counts.in_progress += 1
    else if (t.status === 'pending') counts.pending += 1
  }
  return counts
}

export function taskSig(views) {
  return views
    .filter((t) => t && t.status !== 'deleted')
    .map((t) => `${t.id}:${t.revision}:${t.status}:${t.ownerId ?? ''}`)
    .join('|')
}

/** 某时刻已到点、且还没打过标记的树级提醒档位（按阈值顺序）。 */
export function allTasksDone(tree) {
  const c = tree && tree.lastCounts
  return !!(c && c.total > 0 && (c.completed || 0) >= c.total)
}

/** projection 里某任务的状态（无快照返回 null）。 */
export function taskStatusOf(tree, taskId) {
  const tasks = tree && tree.projection && Array.isArray(tree.projection.tasks) ? tree.projection.tasks : null
  if (!tasks) return null
  const t = tasks.find((x) => x && x.id === taskId)
  return t ? t.status : null
}

export function dueTreeThresholds(tree, now) {
  if (tree.deadlineAt === null || tree.deadlineAt === undefined) return []
  if (allTasksDone(tree)) return []   // 全部完成 = 树已结束，不再按截止催
  const at = tree.deadlineAt
  const base = tree.deadlineSetAt ?? tree.createdAt
  const span = at - base
  const out = []
  for (const [key, ratio] of THRESHOLDS) {
    if (tree.treeMarks[key]) continue
    const due = span > 0 ? base + span * ratio : at
    if (now >= due) out.push(key)
  }
  if (!tree.treeMarks.overdue && now >= at) out.push('overdue')
  return out
}

export function dueTaskThresholds(tree, taskId, now) {
  const d = tree.taskDeadlines[taskId]
  if (!d) return []
  if (taskStatusOf(tree, taskId) === 'completed') return []   // 任务已完成：该任务的截止提醒作废
  const marks = tree.taskMarks[taskId] || {}
  const span = d.dueAt - d.setAt
  const out = []
  for (const [key, ratio] of THRESHOLDS) {
    if (marks[key]) continue
    const due = span > 0 ? d.setAt + span * ratio : d.dueAt
    if (now >= due) out.push(key)
  }
  if (!marks.overdue && now >= d.dueAt) out.push('overdue')
  return out
}

export function markTree(tree, key, at) {
  tree.treeMarks[key] = at
}

export function markTask(tree, taskId, key, at) {
  if (!tree.taskMarks[taskId]) tree.taskMarks[taskId] = {}
  tree.taskMarks[taskId][key] = at
}

/** 把「此刻已经过期」的树级/任务级档位标成已消费（恢复提醒或恢复已停止的组时用，不补发）。 */
export function consumeDueThresholds(tree, now) {
  for (const key of dueTreeThresholds(tree, now)) tree.treeMarks[key] = now
  for (const taskId of Object.keys(tree.taskDeadlines)) {
    for (const key of dueTaskThresholds(tree, taskId, now)) markTask(tree, taskId, key, now)
  }
  // idle 冷却从恢复时刻重新起算
  tree.idleLastAt = now
}

/** 暂停/恢复。恢复时把恢复时刻已过期的档位直接标掉（不补发暂停期间的档位）。 */
export function pauseReminders(tree, now) {
  tree.remindersPaused = true
  tree.pausedAt = now
}

export function resumeReminders(tree, now) {
  tree.remindersPaused = false
  tree.pausedAt = null
  consumeDueThresholds(tree, now)
}

/** 最近一小时内的自动提醒条数（不含 throttled）。 */
export function autoInLastHour(tree, now) {
  return tree.nudges.filter((n) => n.channel !== 'human' && n.at > now - LIMITS.hourMs && n.status !== 'throttled').length
}

/** 给树设/清树级截止；清掉树级提醒标记（idle 冷却不受影响）。 */
export function setTreeDeadline(tree, at, now) {
  tree.deadlineAt = at
  tree.deadlineSetAt = at === null ? null : now
  tree.treeMarks = {}
  // T2 已经过去：只立即 overdue 一次（不再补 50/75/90 的百分比档）
  if (at !== null && at <= now) {
    for (const [key] of THRESHOLDS) tree.treeMarks[key] = now
  }
}

export function setTaskDeadline(tree, taskId, at, now) {
  if (at === null) {
    delete tree.taskDeadlines[taskId]
    delete tree.taskMarks[taskId]
    return
  }
  tree.taskDeadlines[taskId] = { dueAt: at, setAt: now }
  tree.taskMarks[taskId] = {}
  if (at <= now) {
    for (const [key] of THRESHOLDS) tree.taskMarks[taskId][key] = now
  }
}

/**
 * 与 Agent Teams 的实时任务列表对账：
 * - 已不在 live 列表里的任务：删它的边/截止/标记；
 * - 它的子任务 parentId=null；未 completed 的标 orphaned=true（等 lead 重新挂载）。
 * 返回是否有变化。
 */
export function reconcile(tree, liveViews, now) {
  const live = new Map(liveViews.map((t) => [t.id, t]))
  const gone = new Set()
  for (const id of Object.keys(tree.parentByChild)) if (!live.has(id)) gone.add(id)
  for (const id of Object.keys(tree.orphaned)) if (!live.has(id)) gone.add(id)
  for (const id of Object.keys(tree.taskDeadlines)) if (!live.has(id)) gone.add(id)
  for (const id of Object.keys(tree.taskMarks)) if (!live.has(id)) gone.add(id)
  if (gone.size === 0) return false
  for (const id of gone) {
    for (const [child, parent] of Object.entries({ ...tree.parentByChild })) {
      if (parent !== id) continue
      delete tree.parentByChild[child]
      const st = live.get(child)?.status
      if (st !== 'completed' && st !== 'deleted') tree.orphaned[child] = true
    }
    delete tree.parentByChild[id]
    delete tree.orphaned[id]
    delete tree.taskDeadlines[id]
    delete tree.taskMarks[id]
  }
  return true
}

/** 记录活动：Agent Teams 侧任务变了（lastSig 变化）就算一次活动。 */
export function observeTasks(tree, liveViews, now) {
  const sig = taskSig(liveViews)
  let changed = false
  if (tree.lastSig === null || tree.lastSig === undefined) {
    tree.lastSig = sig
  } else if (tree.lastSig !== sig) {
    tree.lastSig = sig
    tree.lastActivityAt = now
    changed = true
  }
  const counts = countTasks(liveViews)
  tree.lastCounts = counts
  return changed
}

export function idleDue(tree, now) {
  if (tree.remindersPaused) return false
  if (!tree.lastCounts || tree.lastCounts.total === 0) return false
  if (allTasksDone(tree)) return false   // 全部完成 = 没有要推进的事，不再发「已经 N 分钟没活动」
  if (now - tree.lastActivityAt < LIMITS.idleMs) return false
  if (now - (tree.idleLastAt || 0) < LIMITS.idleMs) return false
  return true
}

export function auditEntry(fields) {
  return {
    at: fields.at,
    actorType: fields.actorType,
    ...(fields.actorSessionId === undefined ? {} : { actorSessionId: fields.actorSessionId }),
    action: fields.action,
    treeId: fields.treeId,
    ...(fields.taskId === undefined || fields.taskId === null ? {} : { taskId: fields.taskId }),
    result: fields.result,
    revision: fields.revision ?? 0,
  }
}

export function pushAudit(tree, entry) {
  tree.audit.push(entry)
  if (tree.audit.length > LIMITS.auditMax) tree.audit.splice(0, tree.audit.length - LIMITS.auditMax)
}

export function pushNudge(tree, nudge) {
  tree.nudges.push(nudge)
  if (tree.nudges.length > LIMITS.nudgesMax) tree.nudges.splice(0, tree.nudges.length - LIMITS.nudgesMax)
  return nudge
}

export function newNudgeId(now) {
  return newId('nudge', now)
}
