/**
 * TeamBoard v1 — DSH Host 插件（P0 核心）
 *
 * 只用 DSH 原语：ctx.storageDomain / ctx.tools.register / ctx.tools.guard /
 * ctx.agentTeams / ctx.agents / ctx.subagents / ctx.on('agent/created') /
 * ctx.on('tools/pre-execute') / agent.followup。
 * 任务本体（status/owner/blockedBy/writeScopes/revision）永远读 Agent Teams；
 * 薄层只存 overlay：树边、孤儿、截止/提醒标记、notes、nudges、audit。
 */
import { z } from 'zod'
import * as M from './src/model.js'

export const name = 'teamboard'
export const inject = ['tools', 'agents', 'agentTeams', 'storageDomain', 'connection']

const DOMAIN_NAME = 'tasktree'   // 存储域沿用旧名：~/.dsh/storages/tasktree.json 里已有树数据，改名会丢
const SCAN_MS = 30 * 1000

const S = {
  ctx: null,
  domain: null,
  domainError: null,
  timer: null,
  queues: new Map(),
  scanned: 0,
  lastScanAt: 0,
}

function log(level, msg) {
  try {
    const logger = S.ctx?.logger
    if (logger && typeof logger[level] === 'function') logger[level](`[teamboard] ${msg}`)
  } catch { /* ignore */ }
}

function errText(e) {
  try { return String(e && e.stack ? e.stack : e) } catch { return 'unprintable error' }
}

function getSvc(key) {
  try { const v = S.ctx.get(key); if (v) return v } catch { /* ignore */ }
  try { return S.ctx[key] } catch { return undefined }
}

/* ------------------------------------------------------------------ *
 * Errors
 * ------------------------------------------------------------------ */

class TTError extends Error {
  constructor(code, message, extra) {
    super(message)
    this.name = 'TeamBoardError'
    this.code = code
    this.extra = extra
  }
}

function fail(code, message, extra) {
  return { ok: false, code, message, ...(extra || {}) }
}

function teamErr(e) {
  const raw = String((e && (e.code || (e.info && e.info.code))) || '')
  const map = {
    TEAM_DISABLED: 'team_mode_disabled',
    TEAM_STATE_CORRUPT: 'team_state_unavailable',
    TEAM_TASK_PERSISTENCE_UNCONFIRMED: 'team_state_unavailable',
    TEAM_TASK_NOT_FOUND: 'task_not_found',
    TEAM_TASK_STALE_REVISION: 'revision_conflict',
    TEAM_TASK_ALREADY_CLAIMED: 'task_already_claimed',
    TEAM_TASK_BLOCKED: 'task_blocked',
    TEAM_TASK_UNAUTHORIZED: 'forbidden',
    TEAM_LEAD_REQUIRED: 'forbidden',
    TEAM_TASK_LIMIT: 'task_limit',
    TEAM_TASK_DELETED: 'task_deleted',
    TEAM_INVALID_ARGUMENT: 'invalid_argument',
  }
  const code = map[raw] || 'team_error'
  const extra = code === 'revision_conflict' ? {} : {}
  return fail(code, String((e && e.message) || e), { ...extra, teamCode: raw || undefined })
}

function ttErr(e) {
  if (e instanceof TTError) {
    return fail(e.code, e.message, { ...(e.extra || {}) })
  }
  if (e && e.code === 'notes_limit') return fail('notes_limit', String(e.message || e))
  return null
}

/* ------------------------------------------------------------------ *
 * Storage schema (zod) — inline spec (no @deepseek-ai/dsh-storage-domain import)
 * ------------------------------------------------------------------ */

const NoteSchema = z.object({
  id: z.string(),
  taskId: z.string().nullable(),
  author: z.string(),
  authorKind: z.string(),
  kind: z.string(),
  text: z.string(),
  createdAt: z.number(),
  truncated: z.boolean(),
})

const AuditSchema = z.object({
  at: z.number(),
  actorType: z.string(),
  actorSessionId: z.string().optional(),
  action: z.string(),
  treeId: z.string(),
  taskId: z.string().optional(),
  result: z.string(),
  revision: z.number(),
})

const NudgeSchema = z.object({
  id: z.string(),
  kind: z.string(),
  channel: z.string(),
  at: z.number(),
  status: z.string(),
  text: z.string(),
  deliveredAt: z.number().nullable().optional(),
  attempts: z.number().optional(),
  expiresAt: z.number().optional(),
  threshold: z.string().optional(),
  taskId: z.string().optional(),
  reason: z.string().optional(),
})

const CountsSchema = z.object({
  total: z.number(),
  completed: z.number(),
  in_progress: z.number(),
  pending: z.number(),
})

const TaskSnapSchema = z.object({
  id: z.string(), revision: z.number(), subject: z.string(), description: z.string(),
  status: z.string(), blockedBy: z.array(z.string()), writeScopes: z.array(z.string()),
  ownerId: z.string().nullable(), ownerName: z.string().nullable(),
  writeScopeWarnings: z.array(z.string()), ready: z.boolean(),
})

const TreeSchema = z.object({
  rootId: z.string(),
  revision: z.number(),
  createdAt: z.number(),
  updatedAt: z.number(),
  newRootPending: z.boolean(),
  deadlineAt: z.number().nullable(),
  deadlineSetAt: z.number().nullable(),
  taskDeadlines: z.record(z.string(), z.object({ dueAt: z.number(), setAt: z.number() })),
  taskMarks: z.record(z.string(), z.record(z.string(), z.number())),
  treeMarks: z.record(z.string(), z.number()),
  remindersPaused: z.boolean(),
  pausedAt: z.number().nullable(),
  parentByChild: z.record(z.string(), z.string()),
  orphaned: z.record(z.string(), z.boolean()),
  notes: z.array(NoteSchema),
  nudges: z.array(NudgeSchema),
  audit: z.array(AuditSchema),
  lastActivityAt: z.number(),
  idleLastAt: z.number(),
  lastCounts: CountsSchema.nullable(),
  lastSig: z.string().nullable(),
  lastTeamEnabled: z.boolean().nullable(),
  projection: z.object({ at: z.number(), tasks: z.array(TaskSnapSchema) }).nullable(),
})

const GroupMetaSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  createdAt: z.number(),
  updatedAt: z.number(),
  stopped: z.boolean().optional(),
  stoppedAt: z.number().nullable().optional(),
})

const RootMetaSchema = z.object({
  rootId: z.string(),
  activeGroupId: z.string(),
  groups: z.record(z.string(), GroupMetaSchema),
  taskGroup: z.record(z.string(), z.string()),
  lastTeamEnabled: z.boolean().nullable(),
  createdAt: z.number(),
  updatedAt: z.number(),
})

function treeTable() {
  return S.domain.table('trees')
}

function rootsTable() {
  return S.domain.table('roots')
}

const GROUP_SEP = '::'
const DEFAULT_GROUP = 'default'
const DEFAULT_GROUP_TITLE = '默认任务组'

function gkey(rootId, gid) {
  return (!gid || gid === DEFAULT_GROUP) ? rootId : rootId + GROUP_SEP + gid
}

function newGroupId(now) {
  return 'group-' + now.toString(36) + '-' + Math.random().toString(36).slice(2, 6)
}

/** In-memory legacy meta for a root that has only the old single tree (not persisted until first write). */
function synthesizeMeta(rootId, defTree, now) {
  return {
    rootId,
    activeGroupId: DEFAULT_GROUP,
    groups: {},
    taskGroup: {},
    lastTeamEnabled: defTree && defTree.lastTeamEnabled === true ? true : null,
    createdAt: (defTree && defTree.createdAt) || now,
    updatedAt: (defTree && defTree.updatedAt) || now,
  }
}

/** Fill group registry defaults + map legacy tasks of the default tree to the default group. */
function normalizeMeta(meta, defTree, now) {
  if (!meta.groups) meta.groups = {}
  if (!meta.taskGroup) meta.taskGroup = {}
  if (!meta.groups[DEFAULT_GROUP]) {
    meta.groups[DEFAULT_GROUP] = {
      id: DEFAULT_GROUP, title: DEFAULT_GROUP_TITLE, description: '',
      createdAt: (defTree && defTree.createdAt) || meta.createdAt || now,
      updatedAt: (defTree && defTree.updatedAt) || meta.updatedAt || now,
      stopped: false, stoppedAt: null,
    }
  }
  for (const gid of Object.keys(meta.groups)) {
    if (meta.groups[gid].stopped === undefined) meta.groups[gid].stopped = false
    if (meta.groups[gid].stoppedAt === undefined) meta.groups[gid].stoppedAt = null
  }
  if (!meta.activeGroupId || !meta.groups[meta.activeGroupId]) meta.activeGroupId = DEFAULT_GROUP
  if (defTree) {
    for (const t of (defTree.projection && defTree.projection.tasks) || []) {
      if (t && t.id && !meta.taskGroup[t.id]) meta.taskGroup[t.id] = DEFAULT_GROUP
    }
    for (const k of [...Object.keys(defTree.parentByChild || {}), ...Object.values(defTree.parentByChild || {}), ...Object.keys(defTree.taskDeadlines || {})]) {
      if (k && !meta.taskGroup[k]) meta.taskGroup[k] = DEFAULT_GROUP
    }
  }
  if (!meta.rootId) meta.rootId = ''
  if (!meta.createdAt) meta.createdAt = now
  if (!meta.updatedAt) meta.updatedAt = now
  return meta
}

/** Read root meta (synthesized clone for legacy roots without a meta record). Read-only. */
function readRootMeta(rootId) {
  let meta = null
  try { meta = rootsTable().get(rootId) || null } catch { meta = null }
  const now = Date.now()
  if (meta) return normalizeMeta(structuredClone(meta), null, now)
  let defTree = null
  try { defTree = treeTable().get(rootId) || null } catch { defTree = null }
  if (!defTree) return null
  return normalizeMeta(synthesizeMeta(rootId, defTree, now), defTree, now)
}

/** Read a group's tree record; gid omitted = active group. Returns the raw tree object (or null). */
function readGroupTree(rootId, gid) {
  const meta = readRootMeta(rootId)
  const g = gid || (meta && meta.activeGroupId) || DEFAULT_GROUP
  if (gid && meta && !meta.groups[g]) return null
  try { return treeTable().get(gkey(rootId, g)) || null } catch { return null }
}

function readTree(rootId) {
  return readGroupTree(rootId, null)
}

function rootExists(rootId) {
  try { return Boolean(treeTable().get(rootId)) } catch { return false }
}

/* ------------------------------------------------------------------ *
 * Serialized per-root mutations
 * ------------------------------------------------------------------ */

function enqueue(rootId, job) {
  const prev = S.queues.get(rootId) || Promise.resolve()
  const run = prev.then(job, job)
  S.queues.set(rootId, run.then(() => undefined, () => undefined))
  return run
}

/**
 * 串行化的一棵树读改写。fn(draft) 可以改 draft；返回 {value, revision, tree}。
 * expectedRevision 不匹配 → revision_conflict（带 current_revision）。
 */
/** Serialized mutation of ONE group's tree record (default group shares key with rootId). Returns {value, revision, tree}. */
async function mutateGroup(rootId, gid, fn, opts = {}) {
  return enqueue(rootId, async () => {
    const trees = treeTable()
    const roots = rootsTable()
    const now = Date.now()
    const metaCur = roots.get(rootId) || null
    const defTree = trees.get(rootId) || null
    const meta = metaCur ? structuredClone(metaCur) : synthesizeMeta(rootId, defTree, now)
    normalizeMeta(meta, defTree, now)
    const g = gid || meta.activeGroupId || DEFAULT_GROUP
    if (gid && !meta.groups[g]) throw new TTError('group_not_found', `group ${gid} not found`)
    const key = gkey(rootId, g)
    const cur = trees.get(key) ?? M.newTree(rootId, now)
    if (opts.expectedRevision !== undefined && opts.expectedRevision !== null && opts.expectedRevision !== cur.revision) {
      throw new TTError('revision_conflict', `tree revision is ${cur.revision}, expected ${opts.expectedRevision}`, { current_revision: cur.revision })
    }
    const draft = structuredClone(cur)
    const auditFrom = draft.audit.length
    const metaBefore = JSON.stringify(meta)
    const value = await fn(draft, meta, g)
    draft.revision = cur.revision + 1
    draft.updatedAt = now
    for (let i = auditFrom; i < draft.audit.length; i += 1) {
      if (draft.audit[i] && !draft.audit[i].revision) draft.audit[i].revision = draft.revision
    }
    await trees.put(key, draft)
    if (!metaCur && draft.lastTeamEnabled !== null && draft.lastTeamEnabled !== undefined) meta.lastTeamEnabled = draft.lastTeamEnabled
    // 写 roots 元数据仅在确有变化（新 root 首次落盘或 taskGroup/activeGroup 等改动）时；普通组内写只写 trees 一条
    if (!metaCur || JSON.stringify(meta) !== metaBefore) {
      meta.updatedAt = now
      await roots.put(rootId, meta)
    }
    return { value, revision: draft.revision, tree: draft, groupId: g }
  })
}

/** Backwards-compatible: mutate the active group of this root. */
async function mutateTree(rootId, fn, opts = {}) {
  const meta = readRootMeta(rootId)
  return mutateGroup(rootId, (meta && meta.activeGroupId) || DEFAULT_GROUP, fn, opts)
}

/** Normalize persisted root meta after external writes; used by saveSync inside its own enqueue. */
function persistMetaDraft(meta, now) {
  meta.updatedAt = now
  return rootsTable().put(meta.rootId, meta)
}

/* ------------------------------------------------------------------ *
 * Caller / root resolution
 * ------------------------------------------------------------------ */

function callerInfo(agent) {
  if (!agent) return null
  const id = String(agent.id ?? agent.session?.id ?? '')
  if (!id) return null
  let root = null
  const subs = getSvc('subagents')
  if (subs && typeof subs.rootOf === 'function') {
    try { root = subs.rootOf(agent) } catch { root = null }
  }
  if (!root) {
    try {
      let cur = agent
      const seen = new Set()
      while (cur && !seen.has(String(cur.id))) {
        seen.add(String(cur.id))
        const pid = cur.session?.header?.parentSession
        if (!pid) break
        const up = S.ctx.agents.get(pid)
        if (!up) break
        cur = up
      }
      root = cur || agent
    } catch { root = agent }
  }
  return { id, root, rootId: String(root.id), isRoot: String(root.id) === id }
}

function teamEnabled(ci) {
  try { return S.ctx.agentTeams.isEnabled(ci.root) === true } catch (e) { throw e }
}

/**
 * 统一的访问检查：返回 { error } 或 { tree }（tree 可能为 null）。
 * requireLead: 只有 root 能做。为 false 时 subagent（成员）也可；但非成员（没有树的 subagent）→ forbidden。
 */
function access(ci, { requireLead = false, mustExist = false } = {}) {
  if (!ci) return { error: fail('forbidden', 'no caller identity') }
  if (requireLead && !ci.isRoot) return { error: fail('forbidden', 'only the team lead (root) can do this') }
  try {
    if (!teamEnabled(ci)) return { error: fail('team_mode_disabled', 'enable Agent Teams for this Session before using TeamBoard') }
  } catch (e) {
    return { error: teamErr(e) }
  }
  const tree = readTree(ci.rootId)
  if (!tree && !ci.isRoot) return { error: fail('forbidden', 'not a member of this TeamBoard team') }
  if (mustExist && !tree) return { error: fail('new_root_no_tree', 'no TeamBoard overlay for this root yet') }
  return { tree }
}

/* ------------------------------------------------------------------ *
 * Syncing Agent Teams views into the overlay (reconcile + activity)
 * ------------------------------------------------------------------ */

function liveTasks(ci) {
  const v = S.ctx.agentTeams.listTasks(ci.root)
  return Array.isArray(v) ? v : []
}

/** 只读方式算同步后的树；不写盘。 */
function snapTasks(views) {
  return views.map((v) => ({
    id: v.id, revision: v.revision, subject: v.subject, description: v.description ?? '',
    status: v.status, blockedBy: Array.isArray(v.blockedBy) ? v.blockedBy : [],
    writeScopes: Array.isArray(v.writeScopes) ? v.writeScopes : [],
    ownerId: v.ownerId ?? null, ownerName: v.ownerName ?? null,
    writeScopeWarnings: Array.isArray(v.writeScopeWarnings) ? v.writeScopeWarnings : [],
    ready: v.ready === true,
  }))
}

function previewSync(tree, views, now, enabled) {
  const draft = structuredClone(tree)
  M.reconcile(draft, views, now)
  M.observeTasks(draft, views, now)
  const snap = snapTasks(views)
  const prevTasks = tree.projection ? tree.projection.tasks : null
  if (!prevTasks || JSON.stringify(prevTasks) !== JSON.stringify(snap)) draft.projection = { at: now, tasks: snap }
  if (enabled !== undefined && enabled !== null && draft.lastTeamEnabled !== enabled) draft.lastTeamEnabled = enabled
  const changed = JSON.stringify(draft) !== JSON.stringify(tree)
  return { draft, changed }
}

/** 同步一个 root 的 Agent Teams 视图到各组：未知任务归 active 组、消失任务删除归属；逐组 reconcile/observe/projection。 */
async function saveSync(rootId, views, now, enabled) {
  return enqueue(rootId, async () => {
    const trees = treeTable()
    const roots = rootsTable()
    const defTree = trees.get(rootId) || null
    const metaCur = roots.get(rootId) || null
    const meta = metaCur ? structuredClone(metaCur) : synthesizeMeta(rootId, defTree, now)
    normalizeMeta(meta, defTree, now)
    let metaChanged = !metaCur
    const known = new Set(views.map((v) => v.id))
    for (const id of Object.keys(meta.taskGroup)) {
      if (!known.has(id)) { delete meta.taskGroup[id]; metaChanged = true }
    }
    for (const v of views) {
      const g = meta.taskGroup[v.id]
      if (!g || !meta.groups[g]) { meta.taskGroup[v.id] = meta.activeGroupId; metaChanged = true }
    }
    if (enabled !== undefined && enabled !== null && meta.lastTeamEnabled !== enabled) { meta.lastTeamEnabled = enabled; metaChanged = true }
    let anyTreeChanged = false
    for (const gid of Object.keys(meta.groups)) {
      const key = gkey(rootId, gid)
      const cur = trees.get(key) || null
      if (!cur) continue
      const gviews = views.filter((v) => meta.taskGroup[v.id] === gid)
      const { draft, changed } = previewSync(cur, gviews, now, enabled)
      if (!changed) continue
      draft.revision = cur.revision + 1
      draft.updatedAt = now
      draft.lastTeamEnabled = enabled === undefined || enabled === null ? cur.lastTeamEnabled : enabled
      await trees.put(key, draft)
      meta.groups[gid].updatedAt = now
      anyTreeChanged = true
    }
    if (metaChanged || anyTreeChanged) await persistMetaDraft(meta, now)
    return readGroupTree(rootId, null)
  })
}

/* ------------------------------------------------------------------ *
 * Audit helpers
 * ------------------------------------------------------------------ */

function pushAudit(draft, { at, actorType, actorSessionId, action, treeId, taskId, result }) {
  M.pushAudit(draft, M.auditEntry({ at, actorType, actorSessionId, action, treeId, taskId, result, revision: 0 }))
}

function auditFireAndForget(rootId, entry) {
  const gid = entry && entry.taskId ? groupOfTask(rootId, entry.taskId) : null
  void mutateGroup(rootId, gid, (draft) => {
    if (!draft.audit) draft.audit = []
    M.pushAudit(draft, M.auditEntry({ ...entry, treeId: rootId, revision: 0 }))
  }).catch((e) => log('warn', 'audit write failed: ' + errText(e)))
}

/* ------------------------------------------------------------------ *
 * Tool: teamboard_status
 * ------------------------------------------------------------------ */

function summarizeGroups(rootId, meta) {
  const out = []
  if (!meta) return out
  for (const gid of Object.keys(meta.groups)) {
    let t = null
    try { t = treeTable().get(gkey(rootId, gid)) || null } catch { t = null }
    out.push({
      id: gid,
      title: meta.groups[gid].title,
      description: meta.groups[gid].description || '',
      active: gid === meta.activeGroupId,
      counts: (t && t.lastCounts) || { total: 0, completed: 0, in_progress: 0, pending: 0 },
      total: (t && t.lastCounts && t.lastCounts.total) || 0,
      deadlineAt: t ? t.deadlineAt : null,
      remindersPaused: !!(t && t.remindersPaused),
      stopped: meta.groups[gid].stopped === true,
      stoppedAt: meta.groups[gid].stoppedAt ?? null,
      allDone: !!((t && t.lastCounts && t.lastCounts.total > 0) && (t.lastCounts.completed || 0) >= t.lastCounts.total),
      createdAt: meta.groups[gid].createdAt,
      updatedAt: meta.groups[gid].updatedAt,
    })
  }
  return out
}

function groupSummary(rootId, meta, gid) {
  const list = summarizeGroups(rootId, meta)
  return list.find((g) => g.id === gid) || null
}

function buildStatusReply(tree, views, args, notice, now, meta, gid) {
  const limitReq = Number(args.max_tasks ?? args.maxTasks ?? 100)
  const limit = Math.max(1, Math.min(Number.isFinite(limitReq) ? Math.trunc(limitReq) : 100, M.LIMITS.maxTasksReadHard))
  const offsetReq = Number(args.offset ?? 0)
  const offset = Math.max(0, Number.isFinite(offsetReq) ? Math.trunc(offsetReq) : 0)
  const page = views.slice(offset, offset + limit).map((v) => M.decorateTask(tree, v))
  const total = views.length
  const hasMore = offset + page.length < total
  const notes = args.task_id
    ? tree.notes.filter((n) => n.taskId === String(args.task_id))
    : tree.notes
  const sortedNotes = [...notes].sort((a, b) => b.createdAt - a.createdAt)
  const notesPage = sortedNotes.slice(0, Math.max(1, Math.min(Number(args.notes_limit ?? 100), 100)))

  const out = {
    ok: true,
    tree: {
      rootId: tree.rootId,
      revision: tree.revision,
      deadlineAt: tree.deadlineAt,
      deadlineSetAt: tree.deadlineSetAt,
      remindersPaused: tree.remindersPaused,
      pausedAt: tree.pausedAt,
      createdAt: tree.createdAt,
      updatedAt: tree.updatedAt,
      lastActivityAt: tree.lastActivityAt,
    },
    counts: M.countTasks(views),
    total,
    offset,
    limit,
    hasMore,
    nextOffset: hasMore ? offset + page.length : null,
    tasks: page,
    notes: notesPage,
    notesTotal: sortedNotes.length,
    notices: notice ? [notice] : [],
    ...(meta ? {
      activeGroupId: meta.activeGroupId,
      groupId: gid || meta.activeGroupId,
      group: groupSummary(tree && tree.rootId ? tree.rootId : '', meta, gid || meta.activeGroupId),
      groups: summarizeGroups(tree && tree.rootId ? tree.rootId : '', meta),
    } : {}),
  }
  if (args.include_audit) {
    const alimit = Math.max(1, Math.min(Number(args.audit_limit ?? 100), 100))
    const aoffset = Math.max(0, Number(args.audit_offset ?? 0))
    const all = [...tree.audit].reverse()
    out.audit = all.slice(aoffset, aoffset + alimit)
    out.auditTotal = all.length
    out.auditHasMore = aoffset + alimit < all.length
  }
  return out
}

async function opStatus(agent, args) {
  const ci = callerInfo(agent)
  const acc = access(ci)
  if (acc.error) return acc.error
  let views
  try { views = liveTasks(ci) } catch (e) { return teamErr(e) }
  const now = Date.now()
  let meta = readRootMeta(ci.rootId)
  const requestedGid = args.group_id !== undefined && args.group_id !== null && String(args.group_id) !== '' ? String(args.group_id) : null
  if (requestedGid && (!meta || !meta.groups[requestedGid])) return fail('group_not_found', `group ${requestedGid} not found`)
  let notice = null
  let tree = readTree(ci.rootId)
  if (!tree) {
    // lead 的第一次读取：建立空树 overlay + new_root_no_tree 提示
    let made
    try {
      made = await mutateTree(ci.rootId, (draft) => { draft.newRootPending = false; notice = 'new_root_no_tree' })
      tree = made.tree
    } catch (e) { return ttErr(e) || fail('internal_error', errText(e)) }
  }
  try { tree = (await saveSync(ci.rootId, views, now, true)) || readTree(ci.rootId) || tree } catch (e) { return ttErr(e) || fail('internal_error', errText(e)) }
  meta = readRootMeta(ci.rootId)
  const gid = requestedGid || (meta && meta.activeGroupId) || DEFAULT_GROUP
  const gtree = readGroupTree(ci.rootId, gid) || tree
  const gviews = views.filter((v) => ((meta && meta.taskGroup[v.id]) || (meta && meta.activeGroupId) || DEFAULT_GROUP) === gid)
  return buildStatusReply(gtree, gviews, args, notice, now, meta, gid)
}

/* ------------------------------------------------------------------ *
 * Tool: teamboard_split
 * ------------------------------------------------------------------ */

function normalizeChildSpecs(args) {
  const out = []
  if (Array.isArray(args.children)) {
    for (const c of args.children) {
      if (!c || typeof c !== 'object') continue
      const subject = String(c.subject ?? '').trim()
      if (!subject) continue
      out.push({ subject, description: String(c.description ?? c.subject ?? '').trim() || subject })
    }
  }
  if (out.length === 0 && args.subject !== undefined) {
    const subject = String(args.subject ?? '').trim()
    if (subject) out.push({ subject, description: String(args.description ?? args.subject ?? '').trim() || subject })
  }
  return out
}

async function opSplit(agent, args, opts = {}) {
  const actorType = opts.actorType || 'agent'
  const ci = callerInfo(agent)
  const acc = access(ci, { requireLead: true })
  if (acc.error) return acc.error
  const parentId = args.parent_id !== undefined && args.parent_id !== null && String(args.parent_id) !== '' ? String(args.parent_id) : null
  const specs = normalizeChildSpecs(args || {})
  if (specs.length === 0) return fail('invalid_argument', 'teamboard_split needs subject/description or a non-empty children array')
  let views
  try { views = liveTasks(ci) } catch (e) { return teamErr(e) }
  if (parentId && !views.some((v) => v.id === parentId)) return fail('task_not_found', `parent task ${parentId} not found`)
  const meta0 = readRootMeta(ci.rootId)
  let gid = args.group_id !== undefined && args.group_id !== null && String(args.group_id) !== '' ? String(args.group_id) : null
  if (gid && (!meta0 || !meta0.groups[gid])) return fail('group_not_found', `group ${gid} not found`)
  if (!gid) gid = parentId && meta0 && meta0.taskGroup[parentId] && meta0.groups[meta0.taskGroup[parentId]] ? meta0.taskGroup[parentId] : ((meta0 && meta0.activeGroupId) || DEFAULT_GROUP)
  const created = []
  try {
    for (const spec of specs) {
      const t = await S.ctx.agentTeams.createTask(ci.root, {
        subject: spec.subject.slice(0, 200),
        description: spec.description.slice(0, 16384),
        writeScopes: [],
      })
      created.push(t)
    }
  } catch (e) { return teamErr(e) }

  try {
    const now = Date.now()
    const res = await mutateGroup(ci.rootId, gid, (draft, meta) => {
      for (const t of created) {
        if (parentId) { draft.parentByChild[t.id] = parentId; delete draft.orphaned[t.id] }
        pushAudit(draft, { at: now, actorType, actorSessionId: ci.id, action: 'split', treeId: ci.rootId, taskId: t.id, result: 'ok' })
        if (meta && meta.groups[gid]) meta.taskGroup[t.id] = gid
      }
      draft.lastActivityAt = now
    }, {})
    return {
      ok: true,
      treeRevision: res.revision,
      groupId: gid,
      activeGroupId: readRootMeta(ci.rootId)?.activeGroupId || DEFAULT_GROUP,
      created: created.map((t) => ({ id: t.id, subject: t.subject, status: t.status, revision: t.revision, parentId, groupId: gid })),
    }
  } catch (e) { return ttErr(e) || fail('internal_error', errText(e)) }
}

/* ------------------------------------------------------------------ *
 * Tool: teamboard_set
 * ------------------------------------------------------------------ */

function parseTime(v) {
  if (v === null || v === undefined) return null
  if (typeof v === 'number' && Number.isFinite(v)) return Math.trunc(v)
  const n = Number(v)
  if (Number.isFinite(n) && String(v).trim() !== '') return Math.trunc(n)
  const t = Date.parse(String(v))
  if (Number.isFinite(t)) return t
  return null
}

/** Group that owns a task; unknown tasks follow the active group; falls back to default. */
function groupOfTask(rootId, taskId, meta) {
  const m = meta || readRootMeta(rootId)
  const g = m && taskId ? m.taskGroup[taskId] : null
  if (g && m.groups[g]) return g
  return (m && m.activeGroupId) || DEFAULT_GROUP
}

function groupArg(args, meta) {
  const g = args.group_id !== undefined && args.group_id !== null && String(args.group_id) !== '' ? String(args.group_id) : null
  if (g && (!meta || !meta.groups[g])) return { error: fail('group_not_found', `group ${g} not found`) }
  return { gid: g || (meta && meta.activeGroupId) || DEFAULT_GROUP }
}

/** Move a task and its whole subtree to another group (overlay membership + per-task overlay state). Runs inside enqueue. */
async function moveTaskToGroup(rootId, taskId, targetGid, now, actorType, actorSessionId) {
  return enqueue(rootId, async () => {
    const trees = treeTable()
    const roots = rootsTable()
    const defTree = trees.get(rootId) || null
    const metaCur = roots.get(rootId) || null
    const meta = metaCur ? structuredClone(metaCur) : synthesizeMeta(rootId, defTree, now)
    normalizeMeta(meta, defTree, now)
    if (!meta.groups[targetGid]) throw new TTError('group_not_found', `group ${targetGid} not found`)
    const sourceGid = groupOfTask(rootId, taskId, meta)
    if (sourceGid === targetGid) return { moved: [taskId], fromGroupId: sourceGid, groupId: targetGid, noop: true }
    const skey = gkey(rootId, sourceGid)
    const tkey = gkey(rootId, targetGid)
    const scur = trees.get(skey)
    const tcur = trees.get(tkey)
    if (!scur) throw new TTError('task_not_found', `task ${taskId} not found in any group`)
    const sdraft = structuredClone(scur)
    const tdraft = tcur ? structuredClone(tcur) : M.newTree(rootId, now)
    // collect subtree in source group's hierarchy
    const moved = []
    const seen = new Set()
    const stack = [taskId]
    while (stack.length) {
      const id = stack.pop()
      if (seen.has(id)) continue
      seen.add(id)
      moved.push(id)
      for (const [child, parent] of Object.entries(sdraft.parentByChild || {})) {
        if (parent === id) stack.push(child)
      }
    }
    const movedSet = new Set(moved)
    // parent edges: detach moved root from a parent left behind; internal edges travel with the subtree
    for (const [child, parent] of Object.entries({ ...(sdraft.parentByChild || {}) })) {
      if (!movedSet.has(child)) continue
      delete sdraft.parentByChild[child]
      if (movedSet.has(parent)) tdraft.parentByChild[child] = parent
    }
    for (const id of moved) {
      meta.taskGroup[id] = targetGid
      delete sdraft.orphaned[id]
      delete tdraft.orphaned[id]
      if (sdraft.taskDeadlines && sdraft.taskDeadlines[id] !== undefined) {
        tdraft.taskDeadlines[id] = sdraft.taskDeadlines[id]
        delete sdraft.taskDeadlines[id]
      }
      if (sdraft.taskMarks && sdraft.taskMarks[id] !== undefined) {
        tdraft.taskMarks[id] = sdraft.taskMarks[id]
        delete sdraft.taskMarks[id]
      }
    }
    // notes / nudges attached to moved tasks follow them
    const movedNotes = (sdraft.notes || []).filter((n) => n && movedSet.has(n.taskId))
    if (movedNotes.length) {
      sdraft.notes = sdraft.notes.filter((n) => !(n && movedSet.has(n.taskId)))
      tdraft.notes.push(...movedNotes)
      if (tdraft.notes.length > M.LIMITS.notesTree) tdraft.notes.splice(0, tdraft.notes.length - M.LIMITS.notesTree)
    }
    const movedNudges = (sdraft.nudges || []).filter((n) => n && movedSet.has(n.taskId))
    if (movedNudges.length) {
      sdraft.nudges = sdraft.nudges.filter((n) => !(n && movedSet.has(n.taskId)))
      tdraft.nudges.push(...movedNudges)
      if (tdraft.nudges.length > M.LIMITS.nudgesMax) tdraft.nudges.splice(0, tdraft.nudges.length - M.LIMITS.nudgesMax)
    }
    // audit: source records the move; target records it too
    M.pushAudit(sdraft, M.auditEntry({ at: now, actorType, actorSessionId, action: 'move_group_out', treeId: rootId, taskId, result: `to:${targetGid}`, revision: 0 }))
    M.pushAudit(tdraft, M.auditEntry({ at: now, actorType, actorSessionId, action: 'move_group_in', treeId: rootId, taskId, result: `from:${sourceGid}`, revision: 0 }))
    sdraft.lastActivityAt = now
    tdraft.lastActivityAt = now
    // revisions bump; audit revision backfill
    sdraft.revision = scur.revision + 1
    sdraft.updatedAt = now
    tdraft.revision = (tcur ? tcur.revision : 1) + 1
    tdraft.updatedAt = now
    for (const d of [sdraft, tdraft]) {
      for (const a of d.audit || []) if (a && !a.revision) a.revision = d.revision
    }
    await trees.put(skey, sdraft)
    await trees.put(tkey, tdraft)
    meta.groups[sourceGid].updatedAt = now
    meta.groups[targetGid].updatedAt = now
    await persistMetaDraft(meta, now)
    return { moved, fromGroupId: sourceGid, groupId: targetGid, treeRevision: tdraft.revision, sourceTreeRevision: sdraft.revision }
  })
}

async function opSet(agent, args, opts = {}) {
  const actorType = opts.actorType || 'agent'
  const ci = callerInfo(agent)
  const action = String(args.action || '')
  const leadOnly = ['set_parent', 'set_deadline', 'clear_deadline', 'force_complete', 'force_delete', 'pause_reminders', 'resume_reminders', 'set_group']
  if (!leadOnly.includes(action)) return fail('invalid_argument', `unknown teamboard_set action: ${action}`)
  const acc = access(ci, { requireLead: true })
  if (acc.error) return acc.error
  const expectedRevision = args.expected_revision !== undefined ? Number(args.expected_revision) : undefined
  const now = Date.now()

  if (action === 'set_group') {
    const taskId = String(args.task_id ?? args.taskId ?? '')
    const targetGid = args.group_id !== undefined && args.group_id !== null ? String(args.group_id) : ''
    if (!taskId || !targetGid) return fail('invalid_argument', 'set_group needs task_id and group_id')
    try {
      const r = await moveTaskToGroup(ci.rootId, taskId, targetGid, now, actorType, ci.id)
      return { ok: true, action, taskId, fromGroupId: r.fromGroupId, groupId: r.groupId, moved: r.moved, treeRevision: r.treeRevision, sourceTreeRevision: r.sourceTreeRevision }
    } catch (e) { return ttErr(e) || fail('internal_error', errText(e)) }
  }

  if (action === 'set_parent') {
    const taskId = String(args.task_id ?? args.taskId ?? '')
    const parentRaw = args.parent_id !== undefined ? args.parent_id : args.parentId
    const parentId = parentRaw === null || parentRaw === undefined || String(parentRaw) === '' ? null : String(parentRaw)
    if (!taskId) return fail('invalid_argument', 'set_parent needs task_id')
    let views
    try { views = liveTasks(ci) } catch (e) { return teamErr(e) }
    if (!views.some((v) => v.id === taskId)) return fail('task_not_found', `task ${taskId} not found`)
    if (parentId && !views.some((v) => v.id === parentId)) return fail('task_not_found', `parent task ${parentId} not found`)
    const metaS = readRootMeta(ci.rootId)
    const gidS = groupOfTask(ci.rootId, taskId, metaS)
    if (parentId && groupOfTask(ci.rootId, parentId, metaS) !== gidS) return fail('invalid_argument', `parent task ${parentId} is in another group; set_parent only links tasks inside the same group`)
    try {
      const res = await mutateGroup(ci.rootId, gidS, (draft) => {
        if (parentId) {
          if (M.wouldCycle(draft, taskId, parentId)) throw new TTError('cycle', `setting parent ${parentId} on ${taskId} would create a cycle`)
          draft.parentByChild[taskId] = parentId
          delete draft.orphaned[taskId]
        } else {
          delete draft.parentByChild[taskId]
        }
        draft.lastActivityAt = now
        pushAudit(draft, { at: now, actorType, actorSessionId: ci.id, action: 'set_parent', treeId: ci.rootId, taskId, result: 'ok' })
      }, { expectedRevision })
      return { ok: true, taskId, parentId, groupId: gidS, treeRevision: res.revision }
    } catch (e) { return ttErr(e) || fail('internal_error', errText(e)) }
  }

  if (action === 'set_deadline' || action === 'clear_deadline') {
    const raw = action === 'clear_deadline' ? null : (args.deadline_at ?? args.deadlineAt ?? args.due_at ?? args.dueAt)
    const at = action === 'clear_deadline' ? null : parseTime(raw)
    if (action !== 'clear_deadline' && at === null) return fail('invalid_argument', 'set_deadline needs deadline_at (epoch ms or ISO time)')
    const taskId = args.task_id !== undefined && args.task_id !== null && String(args.task_id) !== '' ? String(args.task_id) : null
    if (taskId) {
      let views
      try { views = liveTasks(ci) } catch (e) { return teamErr(e) }
      if (!views.some((v) => v.id === taskId)) return fail('task_not_found', `task ${taskId} not found`)
    }
    const metaD = readRootMeta(ci.rootId)
    const gArg = taskId ? { gid: groupOfTask(ci.rootId, taskId, metaD) } : groupArg(args, metaD)
    if (gArg.error) return gArg.error
    const gidD = gArg.gid
    try {
      const res = await mutateGroup(ci.rootId, gidD, (draft) => {
        if (taskId) M.setTaskDeadline(draft, taskId, at, now)
        else M.setTreeDeadline(draft, at, now)
        M.pushAudit(draft, M.auditEntry({ at: now, actorType, actorSessionId: ci.id, action: 'set_deadline', treeId: ci.rootId, taskId, result: 'ok', revision: 0 }))
        draft.lastActivityAt = now
      }, { expectedRevision })
      return { ok: true, taskId, groupId: gidD, deadlineAt: at, treeRevision: res.revision }
    } catch (e) { return ttErr(e) || fail('internal_error', errText(e)) }
  }

  if (action === 'force_complete' || action === 'force_delete') {
    const taskId = String(args.task_id ?? args.taskId ?? '')
    if (!taskId) return fail('invalid_argument', `${action} needs task_id`)
    const note = typeof args.note === 'string' ? args.note.trim() : ''
    if (!note) return fail('note_required', `${action} requires a note`)
    let t
    try { t = S.ctx.agentTeams.getTask(ci.root, taskId) } catch (e) { return teamErr(e) }
    let cur = t
    let resultTask = null
    try {
      if (action === 'force_complete') {
        if (cur.status === 'pending') {
          cur = await S.ctx.agentTeams.updateTask(ci.root, { taskId, expectedRevision: cur.revision, action: 'claim' })
        }
        if (cur.status !== 'completed') {
          cur = await S.ctx.agentTeams.updateTask(ci.root, { taskId, expectedRevision: cur.revision, action: 'complete' })
        }
        resultTask = { id: cur.id, status: cur.status, revision: cur.revision }
      } else {
        await S.ctx.agentTeams.updateTask(ci.root, { taskId, expectedRevision: cur.revision, action: 'delete' })
        resultTask = { id: taskId, status: 'deleted' }
      }
    } catch (e) { return teamErr(e) }

    // after mutation: note + audit (+ reconcile for delete)
    try {
      let views = null
      try { views = liveTasks(ci) } catch { views = null }
      const gidF = groupOfTask(ci.rootId, taskId)
      const viewsF = views ? views.filter((v) => groupOfTask(ci.rootId, v.id) === gidF) : null
      const res = await mutateGroup(ci.rootId, gidF, (draft) => {
        if (action === 'force_delete' && viewsF) M.reconcile(draft, viewsF, now)
        else if (action === 'force_delete') {
          for (const [child, parent] of Object.entries({ ...draft.parentByChild })) {
            if (parent === taskId) { delete draft.parentByChild[child]; draft.orphaned[child] = true }
          }
          delete draft.parentByChild[taskId]
          delete draft.orphaned[taskId]
          delete draft.taskDeadlines[taskId]
          delete draft.taskMarks[taskId]
        }
        try { M.addNote(draft, { taskId, author: ci.id, authorKind: 'agent', kind: 'note', text: note, now }) } catch (e) { if (!(e && e.code === 'notes_limit')) throw e }
        pushAudit(draft, { at: now, actorType, actorSessionId: ci.id, action, treeId: ci.rootId, taskId, result: 'ok' })
        draft.lastActivityAt = now
      })
      return { ok: true, action, task: resultTask, treeRevision: res.revision }
    } catch (e) { return ttErr(e) || fail('internal_error', errText(e)) }
  }

  if (action === 'pause_reminders' || action === 'resume_reminders') {
    const metaP = readRootMeta(ci.rootId)
    const gArg = groupArg(args, metaP)
    if (gArg.error) return gArg.error
    const gidP = gArg.gid
    try {
      const res = await mutateGroup(ci.rootId, gidP, (draft) => {
        if (action === 'pause_reminders') M.pauseReminders(draft, now)
        else M.resumeReminders(draft, now)
        pushAudit(draft, { at: now, actorType, actorSessionId: ci.id, action, treeId: ci.rootId, result: 'ok' })
        draft.lastActivityAt = now
      }, { expectedRevision })
      return { ok: true, action, groupId: gidP, remindersPaused: action === 'pause_reminders', treeRevision: res.revision }
    } catch (e) { return ttErr(e) || fail('internal_error', errText(e)) }
  }

  return fail('invalid_argument', `unknown action: ${action}`)
}

/* ------------------------------------------------------------------ *
 * Tool: teamboard_note
 * ------------------------------------------------------------------ */

const NOTE_KINDS = ['note', 'progress', 'blocker', 'landed', 'announce']

async function opNote(agent, args, opts = {}) {
  const actorType = opts.actorType || 'agent'
  const ci = callerInfo(agent)
  const kind = String(args.kind ?? args.note_kind ?? 'note')
  if (!NOTE_KINDS.includes(kind)) return fail('invalid_argument', `unknown note kind: ${kind}`)
  const text = typeof args.text === 'string' ? args.text : ''
  if (!text.trim()) return fail('invalid_argument', 'note text is required')
  // announce 只有 lead 能发（AC-4.2）；其余成员都能发
  const acc = access(ci, { requireLead: kind === 'announce' })
  if (acc.error) return acc.error
  const taskId = args.task_id !== undefined && args.task_id !== null && String(args.task_id) !== '' ? String(args.task_id) : null
  let views = null
  try { views = liveTasks(ci) } catch (e) { return teamErr(e) }
  if (taskId && !views.some((v) => v.id === taskId)) return fail('task_not_found', `task ${taskId} not found`)
  const now = Date.now()
  const metaN = readRootMeta(ci.rootId)
  let gidN
  if (taskId) gidN = groupOfTask(ci.rootId, taskId, metaN)
  else {
    const gArg = groupArg(args, metaN)
    if (gArg.error) return gArg.error
    gidN = gArg.gid
  }
  try {
    const res = await mutateGroup(ci.rootId, gidN, (draft) => {
      const { note, truncated } = M.addNote(draft, { taskId, author: ci.id, authorKind: 'agent', kind, text, now })
      pushAudit(draft, { at: now, actorType, actorSessionId: ci.id, action: 'note', treeId: ci.rootId, taskId: taskId ?? undefined, result: 'ok' })
      draft.lastActivityAt = now
      return { note, truncated }
    })
    return { ok: true, groupId: gidN, note: res.value.note, truncated: res.value.truncated, treeRevision: res.revision }
  } catch (e) {
    return ttErr(e) || fail('internal_error', errText(e))
  }
}

/* ------------------------------------------------------------------ *
 * Guard: 内置 team_task_update 的 complete / delete
 * ------------------------------------------------------------------ */

function guardCheck(exec) {
  if (!exec || exec.name !== 'team_task_update') return undefined
  let args = exec.arguments
  if (typeof args === 'string') { try { args = JSON.parse(args) } catch { return undefined } }
  if (!args || typeof args !== 'object') return undefined
  if (args.action !== 'complete' && args.action !== 'delete') return undefined
  const caller = exec.agent
  if (!caller) return undefined
  const ci = callerInfo(caller)
  if (!ci) return undefined
  const taskId = String(args.task_id ?? args.taskId ?? '')
  const gid = groupOfTask(ci.rootId, taskId)
  const tree = readGroupTree(ci.rootId, gid)
  if (!tree) return undefined
  const kids = M.childrenOf(tree, taskId)
  if (kids.length === 0) return undefined

  const pending = []
  for (const childId of kids) {
    try {
      const t = S.ctx.agentTeams.getTask(ci.root, childId)
      if (t && t.status !== 'completed' && t.status !== 'deleted') pending.push(childId)
    } catch { /* unknown child: don't block on stale edge */ }
  }

  const at = Date.now()
  if (pending.length > 0) {
    const listed = pending.slice(0, 10).join(', ')
    const reason = 'children_pending: ' + pending.length + ' 个未完成子任务（' + listed + '）'
    auditFireAndForget(ci.rootId, { at, actorType: 'agent', actorSessionId: ci.id, action: 'guard_blocked', taskId, result: 'blocked' })
    return { reason, info: { name: 'TeamTaskError', code: 'children_pending', reason, pendingCount: pending.length, pending: pending.slice(0, 10) } }
  }
  auditFireAndForget(ci.rootId, { at, actorType: 'agent', actorSessionId: ci.id, action: 'guard_allowed', taskId, result: 'allowed' })
  return undefined
}

/* ------------------------------------------------------------------ *
 * Reminders
 * ------------------------------------------------------------------ */

function fmtMinutes(ms) {
  return Math.max(0, Math.round(ms / 60000))
}

function buildTreeNudgeText(tree, key, now) {
  const c = tree.lastCounts || { total: 0, completed: 0 }
  const remain = tree.deadlineAt !== null ? fmtMinutes(tree.deadlineAt - now) : 0
  if (key === 'overdue') {
    return `[TeamBoard 提醒] 树截止时间已过（完成 ${c.completed}/${c.total} 个任务）。`
  }
  const pct = key === 'p50' ? '50%' : key === 'p75' ? '75%' : '90%'
  return `[TeamBoard 提醒] 树级截止已过 ${pct} 节点：剩余 ${remain} 分钟，已完成 ${c.completed}/${c.total} 个任务。`
}

function buildTaskNudgeText(tree, taskId, key, now) {
  const c = tree.lastCounts || { total: 0, completed: 0 }
  const d = tree.taskDeadlines[taskId]
  const remain = d ? fmtMinutes(d.dueAt - now) : 0
  if (key === 'overdue') return `[TeamBoard 提醒] 任务 ${taskId} 的截止时间已过（整树完成 ${c.completed}/${c.total}）。`
  const pct = key === 'p50' ? '50%' : key === 'p75' ? '75%' : '90%'
  return `[TeamBoard 提醒] 任务 ${taskId} 的截止已过 ${pct} 节点：剩余 ${remain} 分钟。`
}

function buildIdleText(tree, now) {
  const c = tree.lastCounts || { total: 0, completed: 0 }
  const idleMin = Math.round((now - tree.lastActivityAt) / 60000)
  return `[TeamBoard 提醒] 已经 ${idleMin} 分钟没有任务或 note 活动了（完成 ${c.completed}/${c.total} 个任务）。`
}

function collectDue(tree, now) {
  const out = []
  for (const key of M.dueTreeThresholds(tree, now)) out.push({ level: 'tree', key })
  for (const taskId of Object.keys(tree.taskDeadlines)) {
    for (const key of M.dueTaskThresholds(tree, taskId, now)) out.push({ level: 'task', taskId, key })
  }
  if (M.idleDue(tree, now)) out.push({ level: 'idle', key: 'idle' })
  return out
}

/**
 * 一轮扫描（可注入 now 供假时钟测试）。
 * 返回本轮产生的 nudge 摘要数组（测试用）。
 */
async function runReminderScan(now = Date.now()) {
  S.scanned += 1
  S.lastScanAt = now
  const out = []
  if (!S.domain) return out
  let entries
  try { entries = [...treeTable().entries()].map(([k]) => k).filter((k) => !String(k).includes(GROUP_SEP)) } catch { return out }
  for (const rootId of entries) {
    try {
      const got = await scanOneTree(rootId, now)
      if (got.length) out.push(...got)
    } catch (e) {
      log('warn', `reminder scan failed for ${rootId}: ${errText(e)}`)
    }
  }
  return out
}

async function scanOneTree(rootId, now) {
  const produced = []
  let meta = readRootMeta(rootId)
  if (!meta) return produced

  let agent = null
  try { agent = S.ctx.agents.get(rootId) || null } catch { agent = null }
  if (agent) purgeLegacyNudgeMessages(agent)

  let teamOn = null
  if (agent) {
    try { teamOn = S.ctx.agentTeams.isEnabled(agent) === true } catch { teamOn = null }
    let views = null
    try { views = liveTasks({ root: agent, rootId }) } catch { views = null }
    if (views) {
      try { await saveSync(rootId, views, now, teamOn === null ? undefined : teamOn) } catch { /* ignore */ }
    }
    if (teamOn === false) {
      // Team mode 中途关闭：提醒暂停（不排队），不生成新 nudge
      return produced
    }
  }
  meta = readRootMeta(rootId)
  if (!meta) return produced
  // 逐个任务组独立扫描：每组有自己的截止、提醒暂停、idle/完成状态
  for (const gid of Object.keys(meta.groups)) {
    try {
      const got = await scanOneGroup(rootId, gid, agent, now)
      if (got.length) produced.push(...got)
    } catch (e) {
      log('warn', `reminder scan failed for ${rootId}#${gid}: ${errText(e)}`)
    }
  }
  return produced
}

async function scanOneGroup(rootId, gid, agent, now) {
  const produced = []
  let tree = readGroupTree(rootId, gid)
  if (!tree) return produced
  const metaS = readRootMeta(rootId)
  const gmetaS = metaS && metaS.groups ? metaS.groups[gid] : null
  if (gmetaS && gmetaS.stopped === true) {
    // 已停止的组：不生成也不自动投递提醒（人工/控制消息仍可投）
    if (agent && tree.nudges.some((n) => n.status === 'pending')) await deliverPending(rootId, agent, now, gid)
    return produced
  }

  // 1) expire pending/deferred older than TTL
  const expired = tree.nudges.filter((n) => (n.status === 'pending' || n.status === 'deferred') && now - n.at > M.LIMITS.pendingTtlMs)
  if (expired.length > 0) {
    const mr = await mutateGroup(rootId, gid, (draft) => {
      for (const n of draft.nudges) {
        if ((n.status === 'pending' || n.status === 'deferred') && now - n.at > M.LIMITS.pendingTtlMs) n.status = 'expired'
      }
    })
    tree = mr.tree
    for (const n of expired) produced.push({ id: n.id, status: 'expired', groupId: gid })
  }

  if (tree.remindersPaused) return produced

  // 2) residual deferred -> pending (no quiet hours)
  const deferred = tree.nudges.filter((n) => n.status === 'deferred')
  if (deferred.length > 0) {
    const mr = await mutateGroup(rootId, gid, (draft) => {
      for (const n of draft.nudges) {
        if (n.status === 'deferred') n.status = 'pending'
      }
    })
    tree = mr.tree
  }

  // 3) newly due thresholds
  if (M.allTasksDone(tree)) {
    const stale = tree.nudges.some((n) => n.channel !== 'human' && (n.status === 'pending' || n.status === 'deferred'))
    if (stale) {
      const mr = await mutateGroup(rootId, gid, (draft) => {
        for (const n of draft.nudges) {
          if (n.channel !== 'human' && (n.status === 'pending' || n.status === 'deferred')) {
            n.status = 'expired'
            n.reason = 'all_done'
          }
        }
      })
      tree = mr.tree
    }
  }
  const due = collectDue(tree, now)
  for (const item of due) {
    const hourCount = M.autoInLastHour(tree, now)
    if (hourCount >= M.LIMITS.autoPerHour) {
      const res = await mutateGroup(rootId, gid, (draft) => {
        if (item.level === 'tree') M.markTree(draft, item.key, now)
        else if (item.level === 'task') M.markTask(draft, item.taskId, item.key, now)
        else draft.idleLastAt = now
        const n = M.pushNudge(draft, {
          id: M.newNudgeId(now), kind: item.level === 'idle' ? 'idle' : 'deadline',
          channel: 'auto', at: now, status: 'throttled', text: '', attempts: 0,
          ...(item.key ? { threshold: item.key } : {}),
          ...(item.taskId ? { taskId: item.taskId } : {}),
        })
        return { nudge: n }
      })
      produced.push({ id: res.value.nudge.id, status: 'throttled', threshold: item.key, groupId: gid })
      tree = res.tree
      continue
    }

    const text = item.level === 'idle'
      ? buildIdleText(tree, now)
      : item.level === 'tree'
        ? buildTreeNudgeText(tree, item.key, now)
        : buildTaskNudgeText(tree, item.taskId, item.key, now)

    const res = await mutateGroup(rootId, gid, (draft) => {
      if (item.level === 'tree') M.markTree(draft, item.key, now)
      else if (item.level === 'task') M.markTask(draft, item.taskId, item.key, now)
      else draft.idleLastAt = now
      const n = M.pushNudge(draft, {
        id: M.newNudgeId(now),
        kind: item.level === 'idle' ? 'idle' : 'deadline',
        channel: 'auto',
        at: now,
        status: 'pending',
        text,
        attempts: 0,
        ...(item.key ? { threshold: item.key } : {}),
        ...(item.taskId ? { taskId: item.taskId } : {}),
      })
      return { nudge: n }
    })
    tree = res.tree
    produced.push({ id: res.value.nudge.id, status: 'pending', threshold: item.key, groupId: gid })

    if (agent) {
      await deliverPending(rootId, agent, now, gid)
      tree = readGroupTree(rootId, gid) || tree
    }
  }

  if (agent && tree.nudges.some((n) => n.status === 'pending')) {
    await deliverPending(rootId, agent, now, gid)
  }
  return produced
}

/** DSH inbox 要求每条消息有字符串 id 和 role；同一 id 在队列里只能出现一次。 */
function nudgeMessage(n) {
  return {
    id: `teamboard-nudge-${n.id}`,
    role: 'user',
    content: [{ type: 'text', text: n.text }],
    source: { kind: 'user' },
  }
}

/** 清掉旧版本留下的无 id 提醒消息：它们待在 next-turn 里不显示、还会让后续同 id(undefined) 投递全部报 already pending。 */
function purgeLegacyNudgeMessages(agent) {
  try {
    const inbox = agent && agent.inbox
    if (!inbox || typeof inbox.splice !== 'function') return
    for (const [prop, target] of [['nextTurn', 'next-turn'], ['nextStep', 'next-step']]) {
      const q = Array.isArray(inbox[prop]) ? inbox[prop] : []
      for (let i = q.length - 1; i >= 0; i -= 1) {
        const m = q[i]
        if (!m || typeof m.id === 'string') continue
        const text = Array.isArray(m.content)
          ? m.content.map((c) => (c && typeof c.text === 'string' ? c.text : '')).join('')
          : ''
        if (text.startsWith('[TeamBoard 提醒]') || text.startsWith('[TaskTree 提醒]') || text.startsWith('[TeamBoard 鼓励]') || text.startsWith('[TaskTree 鼓励]')) {
          inbox.splice(target, i, 1, [])
        }
      }
    }
  } catch (e) { log('warn', 'purge legacy nudge messages failed: ' + errText(e)) }
}

function nudgeQueued(agent, msgId) {
  try {
    const inbox = agent && agent.inbox
    if (!inbox) return false
    const q1 = Array.isArray(inbox.nextTurn) ? inbox.nextTurn : []
    const q2 = Array.isArray(inbox.nextStep) ? inbox.nextStep : []
    return q1.some((m) => m && m.id === msgId) || q2.some((m) => m && m.id === msgId)
  } catch { return false }
}

async function deliverPending(rootId, agent, now = Date.now(), onlyGid = null) {
  if (!agent) return
  purgeLegacyNudgeMessages(agent)
  const meta = readRootMeta(rootId)
  if (!meta) return
  const gids = onlyGid ? [onlyGid] : Object.keys(meta.groups)
  for (const gid of gids) {
    const tree = readGroupTree(rootId, gid)
    if (!tree) continue
    const pending = tree.nudges.filter((n) => n.status === 'pending')
    for (const n of pending) {
      const msg = nudgeMessage(n)
      const queued = nudgeQueued(agent, msg.id)
      if (!queued) {
        let attempt = 0
        try {
          const r = await mutateGroup(rootId, gid, (draft) => {
            const t = draft.nudges.find((x) => x.id === n.id)
            if (!t || t.status !== 'pending') return 0
            t.attempts = (t.attempts || 0) + 1
            return t.attempts
          })
          attempt = r.value || 0
        } catch (e) { log('warn', 'nudge attempt bookkeeping failed: ' + errText(e)); continue }
        if (!attempt) continue
        try {
          if (typeof agent.steer === 'function') agent.steer(msg)
          else agent.followup(msg)
        } catch (e) {
          const msgErr = errText(e)
          if (!/already pending/.test(msgErr)) {
            log('warn', 'nudge delivery failed: ' + msgErr)
            return
          }
        }
      }
      try {
        await mutateGroup(rootId, gid, (draft) => {
          const t = draft.nudges.find((x) => x.id === n.id)
          if (t && t.status === 'pending') {
            t.status = 'delivered'
            t.deliveredAt = now
          }
        })
      } catch (e) { log('warn', 'nudge mark delivered failed: ' + errText(e)) }
    }
  }
}

/* ------------------------------------------------------------------ *
 * P1: Client page API (/api/teamboard)
 * ------------------------------------------------------------------ */

/** 页面/工具共用的任务组变更：start 新建并选中 / select 切换 / rename 改名。串行在 root 队列里。 */
async function changeGroup(rootId, action, args, actorType = 'user', actorSessionId = null) {
  return enqueue(rootId, async () => {
    const trees = treeTable()
    const roots = rootsTable()
    const now = Date.now()
    let defTree = trees.get(rootId) || null
    const metaCur = roots.get(rootId) || null
    const meta = metaCur ? structuredClone(metaCur) : synthesizeMeta(rootId, defTree, now)
    normalizeMeta(meta, defTree, now)
    const result = { ok: true, action }
    if (action === 'start') {
      const title = String(args.title ?? '').trim()
      if (!title) throw new TTError('invalid_argument', 'group title is required')
      if (title.length > 120) throw new TTError('invalid_argument', 'group title is at most 120 characters')
      const description = String(args.description ?? '').trim()
      if (description.length > 320) throw new TTError('invalid_argument', 'group description is at most 320 characters')
      if (Object.keys(meta.groups).length >= M.LIMITS.maxGroups) throw new TTError('group_limit', `at most ${M.LIMITS.maxGroups} groups per root`)
      if (!defTree) {
        defTree = M.newTree(rootId, now)
        defTree.newRootPending = false
        await trees.put(rootId, defTree)
      }
      let gid = newGroupId(now)
      while (meta.groups[gid]) gid = newGroupId(now)
      meta.groups[gid] = { id: gid, title, description, createdAt: now, updatedAt: now, stopped: false, stoppedAt: null }
      meta.activeGroupId = gid
      const t = M.newTree(rootId, now)
      t.newRootPending = false
      t.lastTeamEnabled = meta.lastTeamEnabled
      await trees.put(gkey(rootId, gid), t)
      result.groupId = gid
    } else if (action === 'select') {
      const gid = String(args.id ?? args.group_id ?? '')
      if (!gid) throw new TTError('invalid_argument', 'select needs id')
      if (!meta.groups[gid]) throw new TTError('group_not_found', `group ${gid} not found`)
      meta.activeGroupId = gid
      result.groupId = gid
    } else if (action === 'rename') {
      const gid = String(args.id ?? args.group_id ?? meta.activeGroupId)
      if (!meta.groups[gid]) throw new TTError('group_not_found', `group ${gid} not found`)
      if (args.title !== undefined) {
        const title = String(args.title ?? '').trim()
        if (!title) throw new TTError('invalid_argument', 'group title is required')
        if (title.length > 120) throw new TTError('invalid_argument', 'group title is at most 120 characters')
        meta.groups[gid].title = title
      }
      if (args.description !== undefined) {
        const description = String(args.description ?? '').trim()
        if (description.length > 320) throw new TTError('invalid_argument', 'group description is at most 320 characters')
        meta.groups[gid].description = description
      }
      meta.groups[gid].updatedAt = now
      result.groupId = gid
    } else if (action === 'pause' || action === 'resume') {
      const gid = String(args.id ?? args.group_id ?? meta.activeGroupId)
      if (!meta.groups[gid]) throw new TTError('group_not_found', `group ${gid} not found`)
      const gmeta = meta.groups[gid]
      const gtreeChk = trees.get(gkey(rootId, gid))
      if (gtreeChk && gtreeChk.lastCounts && gtreeChk.lastCounts.total > 0 && (gtreeChk.lastCounts.completed || 0) >= gtreeChk.lastCounts.total) {
        throw new TTError('group_completed', 'all tasks in this group are completed; start/stop is not applicable')
      }
      const wasStopped = gmeta.stopped === true
      const wantStopped = action === 'pause'
      result.groupId = gid
      result.changed = wasStopped !== wantStopped
      if (wasStopped !== wantStopped) {
        gmeta.stopped = wantStopped
        gmeta.stoppedAt = wantStopped ? now : null
        gmeta.updatedAt = now
        // 同时改该组 tree：停止时作废未投的自动提醒；恢复时消费已过档位（不补发）
        const key = gkey(rootId, gid)
        const gtreeCur = trees.get(key)
        if (gtreeCur) {
          const gd = structuredClone(gtreeCur)
          const title = gmeta.title
          if (wantStopped) {
            for (const n of gd.nudges || []) {
              if (n.channel !== 'human' && (n.status === 'pending' || n.status === 'deferred')) {
                n.status = 'expired'
                n.reason = 'group_stopped'
              }
            }
            const msg = `[TeamBoard 停止] 用户要求停止任务组「${title}」（${gid}）：这一组停止推进，请保留当前进度与 notes，不要继续该组的未完成任务；其他任务组不受影响。`
            M.pushNudge(gd, { id: M.newNudgeId(now), kind: 'control_stop', channel: 'human', at: now, status: 'pending', text: msg, attempts: 0 })
          } else {
            M.consumeDueThresholds(gd, now)
            const msg = `[TeamBoard 启动] 用户要求启动任务组「${title}」（${gid}）：请从保存的进度继续这一组的未完成工作。`
            M.pushNudge(gd, { id: M.newNudgeId(now), kind: 'control_resume', channel: 'human', at: now, status: 'pending', text: msg, attempts: 0 })
          }
          M.pushAudit(gd, M.auditEntry({ at: now, actorType, ...(typeof actorSessionId === 'string' ? { actorSessionId } : {}), action: wantStopped ? 'group_stop' : 'group_resume', treeId: rootId, result: 'ok', revision: 0 }))
          gd.revision = gtreeCur.revision + 1
          gd.updatedAt = now
          for (const a of gd.audit || []) if (a && !a.revision) a.revision = gd.revision
          await trees.put(key, gd)
        }
      }
    } else {
      throw new TTError('invalid_argument', `unknown group action: ${action}`)
    }
    meta.updatedAt = now
    await persistMetaDraft(meta, now)
    const gshow = meta.activeGroupId
    const gtree = trees.get(gkey(rootId, gshow)) || null
    return {
      ...result,
      activeGroupId: meta.activeGroupId,
      groups: summarizeGroups(rootId, meta),
      group: groupSummary(rootId, meta, gshow),
      treeRevision: gtree ? gtree.revision : null,
    }
  })
}

async function opGroup(agent, args, opts = {}) {
  const ci = callerInfo(agent)
  const acc = access(ci, { requireLead: true })
  if (acc.error) return acc.error
  const action = String(args.action ?? args.op ?? '')
  try {
    const r = await changeGroup(ci.rootId, action, args, opts.actorType || 'agent', ci.id)
    if (r && r.ok && (action === 'pause' || action === 'resume') && r.changed) {
      try { await deliverPending(ci.rootId, agent, Date.now(), r.groupId) } catch (e) { log('warn', 'group control delivery failed: ' + errText(e)) }
    }
    return r
  } catch (e) { return ttErr(e) || fail('internal_error', errText(e)) }
}

async function apiGroup(args) {
  const rootId = String(args.rootId || '')
  if (!rootId) return fail('invalid_argument', 'rootId is required')
  const action = String(args.op ?? args.action ?? '')
  let agent = null
  try { agent = S.ctx.agents.get(rootId) || null } catch { agent = null }
  if (agent) {
    try { if (S.ctx.agentTeams.isEnabled(agent) !== true) return fail('team_mode_disabled', 'enable Agent Teams for this Session before using TeamBoard') } catch (e) { return teamErr(e) }
  }
  try {
    const r = await changeGroup(rootId, action, args, 'user', null)
    if (r && r.ok && (action === 'pause' || action === 'resume') && r.changed && agent) {
      try { await deliverPending(rootId, agent, Date.now(), r.groupId) } catch (e) { log('warn', 'group control delivery failed: ' + errText(e)) }
    }
    return r
  } catch (e) { return ttErr(e) || fail('internal_error', errText(e)) }
}

/** Any group of this root has pending nudges? */
function anyPendingNudge(rootId) {
  try {
    const meta = readRootMeta(rootId)
    if (!meta) return false
    for (const gid of Object.keys(meta.groups)) {
      const t = readGroupTree(rootId, gid)
      if (t && t.nudges.some((n) => n.status === 'pending')) return true
    }
  } catch { /* ignore */ }
  return false
}

function rootCandidates() {
  const out = []
  try {
    for (const [rootId] of treeTable().entries()) {
      if (String(rootId).includes(GROUP_SEP)) continue
      let online = false
      try { online = Boolean(S.ctx.agents.get(rootId)) } catch { online = false }
      const meta = readRootMeta(rootId)
      const gid = (meta && meta.activeGroupId) || DEFAULT_GROUP
      const tree = readGroupTree(rootId, gid) || readGroupTree(rootId, DEFAULT_GROUP)
      const def = treeTable().get(rootId) || null
      out.push({
        rootId,
        updatedAt: meta ? meta.updatedAt : (def ? def.updatedAt : Date.now()),
        createdAt: meta ? meta.createdAt : (def ? def.createdAt : Date.now()),
        lastTeamEnabled: (meta ? meta.lastTeamEnabled === true : (def ? def.lastTeamEnabled === true : false)),
        counts: tree ? tree.lastCounts : null,
        deadlineAt: tree ? tree.deadlineAt : null,
        remindersPaused: !!(tree && tree.remindersPaused),
        rootOnline: online,
        groups: meta ? Object.keys(meta.groups).length : 1,
        activeGroupId: gid,
      })
    }
  } catch { /* ignore */ }
  out.sort((a, b) => b.updatedAt - a.updatedAt)
  return out
}

async function apiStatus(rootId, args = {}) {
  const now = Date.now()
  const sid = args.sessionId ? String(args.sessionId) : null
  let agent = null
  try { agent = S.ctx.agents.get(rootId) || null } catch { agent = null }
  let teamOn = null
  if (agent) {
    try { teamOn = S.ctx.agentTeams.isEnabled(agent) === true } catch (e) { return teamErr(e) }
  }
  if (agent && teamOn === true) {
    const r = await opStatus(agent, args)
    if (!r.ok) return r
    const meta = readRootMeta(rootId)
    const gid = r.groupId || (meta && meta.activeGroupId) || DEFAULT_GROUP
    const tree = readGroupTree(rootId, gid) || readTree(rootId)
    return {
      ...r,
      rootId,
      rootOnline: true,
      teamEnabled: true,
      projectionAt: now,
      staleSeconds: 0,
      remindersPaused: tree ? tree.remindersPaused : false,
      lastActivityAt: tree ? tree.lastActivityAt : now,
      nudges: tree ? [...tree.nudges].reverse().slice(0, 100) : [],
      activeGroupId: meta ? meta.activeGroupId : gid,
      groupId: gid,
      group: r.group || groupSummary(rootId, meta, gid),
      groups: r.groups || summarizeGroups(rootId, meta),
    }
  }

  // No live Agent for this root (idle / restored session): read Agent Teams state from the session log projection.
  let logViews = null
  if (!agent && rootId) {
    const pj = await readTeamProjection(rootId)
    if (pj) {
      teamOn = pj.enabled === true
      logViews = pj.tasks
    }
  }

  let meta = readRootMeta(rootId)
  const requestedGid = args.group_id !== undefined && args.group_id !== null && String(args.group_id) !== '' ? String(args.group_id) : null
  // The log says Team mode is on but no overlay exists yet (first look at TeamBoard): create it and seed from the projection.
  if (!meta && teamOn === true) {
    try {
      await mutateGroup(rootId, DEFAULT_GROUP, (draft) => { draft.newRootPending = false })
      meta = readRootMeta(rootId)
      if (logViews) await saveSync(rootId, logViews, now, true)
      meta = readRootMeta(rootId)
    } catch { /* fall through */ }
  }
  if (requestedGid && (!meta || !meta.groups[requestedGid])) return fail('group_not_found', `group ${requestedGid} not found`)
  const activeGid = (meta && meta.activeGroupId) || DEFAULT_GROUP
  const gid = requestedGid || activeGid
  let baseTree = readGroupTree(rootId, gid)
  if (!baseTree && meta && gid !== DEFAULT_GROUP) baseTree = readGroupTree(rootId, DEFAULT_GROUP)
  if (!baseTree && !meta && teamOn === null) return fail('new_root_no_tree', 'no TeamBoard overlay for this root yet')
  if (!baseTree && !meta && teamOn === null) return fail('new_root_no_tree', 'no TeamBoard overlay for this root yet')
  const allViews = logViews || (baseTree && baseTree.projection ? baseTree.projection.tasks : [])
  const views = (meta ? allViews.filter((v) => ((meta.taskGroup[v.id]) || activeGid) === gid) : allViews)
  const limitReq = Number(args.max_tasks ?? 100)
  const limit = Math.max(1, Math.min(Number.isFinite(limitReq) ? Math.trunc(limitReq) : 100, M.LIMITS.maxTasksReadHard))
  const offset = Math.max(0, Number(args.offset ?? 0) || 0)
  const page = views.slice(offset, offset + limit).map((v) => M.decorateTask(baseTree || M.newTree(rootId, now), v))
  const sortedNotes = baseTree ? [...baseTree.notes].sort((a, b) => b.createdAt - a.createdAt).slice(0, 100) : []
  const notices = []
  if (teamOn === false) notices.push('team_mode_disabled')
  if (!agent) notices.push('lead_offline')
  const hasMore = offset + page.length < views.length
  return {
    ok: true,
    rootId,
    rootOnline: Boolean(agent),
    teamEnabled: teamOn === null ? (meta && meta.lastTeamEnabled === true) : teamOn === true,
    tree: baseTree ? {
      rootId, revision: baseTree.revision, deadlineAt: baseTree.deadlineAt, deadlineSetAt: baseTree.deadlineSetAt,
      remindersPaused: baseTree.remindersPaused, pausedAt: baseTree.pausedAt,
      createdAt: baseTree.createdAt, updatedAt: baseTree.updatedAt, lastActivityAt: baseTree.lastActivityAt,
    } : {
      rootId, revision: 0, deadlineAt: null, deadlineSetAt: null, remindersPaused: false, pausedAt: null,
      createdAt: now, updatedAt: now, lastActivityAt: now,
    },
    counts: M.countTasks(views),
    total: views.length,
    offset,
    limit,
    hasMore,
    nextOffset: hasMore ? offset + page.length : null,
    tasks: page,
    notes: sortedNotes,
    notesTotal: baseTree ? baseTree.notes.length : 0,
    nudges: baseTree ? [...baseTree.nudges].reverse().slice(0, 100) : [],
    projectionAt: baseTree && baseTree.projection ? baseTree.projection.at : null,
    staleSeconds: baseTree && baseTree.projection ? Math.max(0, now - baseTree.projection.at) : null,
    notices,
    activeGroupId: meta ? meta.activeGroupId : gid,
    groupId: gid,
    group: meta ? groupSummary(rootId, meta, gid) : null,
    groups: meta ? summarizeGroups(rootId, meta) : [],
  }
}

async function offlineOverlayOp(rootId, op, args) {
  const now = Date.now()
  const expectedRevision = args.expected_revision !== undefined && args.expected_revision !== null ? Number(args.expected_revision) : undefined
  const meta = readRootMeta(rootId)
  if (!meta) return fail('new_root_no_tree', 'no TeamBoard overlay for this root yet')
  if (op === 'set_deadline' || op === 'clear_deadline') {
    const at = op === 'clear_deadline' ? null : parseTime(args.deadline_at ?? args.deadlineAt ?? args.due_at ?? args.dueAt)
    if (op !== 'clear_deadline' && at === null) return fail('invalid_argument', 'set_deadline needs deadline_at')
    const taskId = args.task_id !== undefined && args.task_id !== null && String(args.task_id) !== '' ? String(args.task_id) : null
    const gArg = taskId ? { gid: groupOfTask(rootId, taskId, meta) } : groupArg(args, meta)
    if (gArg.error) return gArg.error
    const gid = gArg.gid
    try {
      const res = await mutateGroup(rootId, gid, (draft) => {
        if (taskId) M.setTaskDeadline(draft, taskId, at, now)
        else M.setTreeDeadline(draft, at, now)
        M.pushAudit(draft, M.auditEntry({ at: now, actorType: 'user', action: 'set_deadline', treeId: rootId, taskId: taskId ?? undefined, result: 'ok', revision: 0 }))
        draft.lastActivityAt = now
      }, { expectedRevision })
      return { ok: true, taskId, groupId: gid, deadlineAt: at, treeRevision: res.revision }
    } catch (e) { return ttErr(e) || fail('internal_error', errText(e)) }
  }
  if (op === 'pause_reminders' || op === 'resume_reminders') {
    const gArg = groupArg(args, meta)
    if (gArg.error) return gArg.error
    const gid = gArg.gid
    try {
      const res = await mutateGroup(rootId, gid, (draft) => {
        if (op === 'pause_reminders') M.pauseReminders(draft, now)
        else M.resumeReminders(draft, now)
        pushAudit(draft, { at: now, actorType: 'user', action: op, treeId: rootId, result: 'ok' })
        draft.lastActivityAt = now
      }, { expectedRevision })
      return { ok: true, action: op, groupId: gid, remindersPaused: op === 'pause_reminders', treeRevision: res.revision }
    } catch (e) { return ttErr(e) || fail('internal_error', errText(e)) }
  }
  return fail('lead_offline', 'root is offline; only overlay writes (deadline, pause/resume, encourage) are allowed')
}

async function apiSet(args) {
  const rootId = String(args.rootId || '')
  const op = String(args.op || '')
  if (!rootId || !op) return fail('invalid_argument', 'rootId and op are required')
  const tree = readTree(rootId)
  if (!tree) return fail('new_root_no_tree', 'no TeamBoard overlay for this root yet')
  let agent = null
  try { agent = S.ctx.agents.get(rootId) || null } catch { agent = null }
  if (agent) return await opSet(agent, { ...args, action: op }, { actorType: 'user' })
  return await offlineOverlayOp(rootId, op, args)
}

function pendingChildrenOf(rootId, agent, taskId) {
  const tree = readGroupTree(rootId, groupOfTask(rootId, taskId))
  if (!tree) return []
  const out = []
  for (const childId of M.childrenOf(tree, taskId)) {
    try {
      const t = S.ctx.agentTeams.getTask(agent, childId)
      if (t && t.status !== 'completed' && t.status !== 'deleted') out.push(childId)
    } catch { /* ignore */ }
  }
  return out
}

async function apiBoard(args) {
  const rootId = String(args.rootId || '')
  const op = String(args.op || '')
  if (!rootId || !op) return fail('invalid_argument', 'rootId and op are required')
  let agent = null
  try { agent = S.ctx.agents.get(rootId) || null } catch { agent = null }
  if (!agent) return fail('lead_offline', 'root is offline; task board writes are disabled')
  try {
    if (!S.ctx.agentTeams.isEnabled(agent)) return fail('team_mode_disabled', 'Agent Teams is not enabled for this root')
  } catch (e) { return teamErr(e) }
  const now = Date.now()
  try {
    if (op === 'create') {
      const subject = String(args.subject ?? '').trim()
      if (!subject) return fail('invalid_argument', 'subject is required')
      const parentId = args.parent_id !== undefined && args.parent_id !== null && String(args.parent_id) !== '' ? String(args.parent_id) : null
      const meta0 = readRootMeta(rootId)
      let gArg
      if (parentId) gArg = { gid: groupOfTask(rootId, parentId, meta0) }
      else gArg = groupArg(args, meta0)
      if (gArg.error) return gArg.error
      const gid = gArg.gid
      const t = await S.ctx.agentTeams.createTask(agent, { subject: subject.slice(0, 200), description: String(args.description ?? subject).slice(0, 16384), writeScopes: Array.isArray(args.writeScopes) ? args.writeScopes : [] })
      const res = await mutateGroup(rootId, gid, (draft, meta) => {
        if (parentId) { draft.parentByChild[t.id] = parentId; delete draft.orphaned[t.id] }
        if (meta) meta.taskGroup[t.id] = gid
        M.pushAudit(draft, M.auditEntry({ at: now, actorType: 'user', action: 'ui_create_task', treeId: rootId, taskId: t.id, result: 'ok', revision: 0 }))
        draft.lastActivityAt = now
      })
      return { ok: true, groupId: gid, task: { id: t.id, subject: t.subject, revision: t.revision, status: t.status, parentId }, treeRevision: res.revision }
    }
    const taskId = String(args.taskId ?? args.task_id ?? '')
    if (!taskId) return fail('invalid_argument', 'taskId is required')
    const cur = S.ctx.agentTeams.getTask(agent, taskId)
    const metaB = readRootMeta(rootId)
    const gid = groupOfTask(rootId, taskId, metaB)
    if (op === 'claim' || op === 'complete' || op === 'delete') {
      if (op !== 'claim') {
        const pending = pendingChildrenOf(rootId, agent, taskId)
        if (pending.length > 0) {
          const listed = pending.slice(0, 10).join(', ')
          const reason = 'children_pending: ' + pending.length + ' 个未完成子任务（' + listed + '）'
          return { ok: false, code: 'children_pending', message: reason, pendingCount: pending.length, pending: pending.slice(0, 10) }
        }
      }
      await S.ctx.agentTeams.updateTask(agent, { taskId, expectedRevision: cur.revision, action: op })
      let views = null
      try { views = liveTasks({ root: agent, rootId }) } catch { views = null }
      if (views) await saveSync(rootId, views, now, true)
      else {
        await mutateGroup(rootId, gid, (draft) => {
          if (op === 'delete') {
            for (const [child, parent] of Object.entries({ ...draft.parentByChild })) {
              if (parent === taskId) { delete draft.parentByChild[child]; draft.orphaned[child] = true }
            }
            delete draft.parentByChild[taskId]
            delete draft.orphaned[taskId]
            delete draft.taskDeadlines[taskId]
            delete draft.taskMarks[taskId]
          }
        })
      }
      const actionName = op === 'claim' ? 'ui_claim_task' : op === 'complete' ? 'ui_complete_task' : 'ui_delete_task'
      const ar = await mutateGroup(rootId, gid, (draft) => {
        M.pushAudit(draft, M.auditEntry({ at: now, actorType: 'user', action: actionName, treeId: rootId, taskId, result: 'ok', revision: 0 }))
        draft.lastActivityAt = now
      })
      return { ok: true, op, taskId, groupId: gid, treeRevision: ar.revision }
    }
    if (op === 'reassign') {
      const owner = String(args.ownerId ?? args.owner ?? '')
      await S.ctx.agentTeams.updateTask(agent, { taskId, expectedRevision: cur.revision, action: 'reassign', ...(owner ? { owner } : {}) })
      const ar = await mutateGroup(rootId, gid, (draft) => {
        M.pushAudit(draft, M.auditEntry({ at: now, actorType: 'user', action: 'ui_assign_task', treeId: rootId, taskId, result: 'ok', revision: 0 }))
        draft.lastActivityAt = now
      })
      return { ok: true, op, taskId, groupId: gid, treeRevision: ar.revision }
    }
    return fail('invalid_argument', `unknown board op: ${op}`)
  } catch (e) { return teamErr(e) }
}

async function apiEncourage(args) {
  const rootId = String(args.rootId || '')
  const text = String(args.text ?? '').slice(0, 2000)
  if (!rootId) return fail('invalid_argument', 'rootId is required')
  const meta = readRootMeta(rootId)
  if (!meta) return fail('new_root_no_tree', 'no TeamBoard overlay for this root yet')
  const gArg = groupArg(args, meta)
  if (gArg.error) return gArg.error
  const gid = gArg.gid
  const tree0 = readGroupTree(rootId, gid)
  if (!tree0) return fail('new_root_no_tree', 'no TeamBoard overlay for this root yet')
  if (meta.groups[gid] && meta.groups[gid].stopped === true) return fail('group_stopped', 'this task group is stopped; start it before sending encouragement')
  if (M.allTasksDone(tree0)) return fail('group_completed', 'all tasks in this group are completed; encouragement is not needed')
  const now = Date.now()
  let agent = null
  try { agent = S.ctx.agents.get(rootId) || null } catch { agent = null }
  let counts = tree0.lastCounts || { total: 0, completed: 0 }
  if (agent) {
    try { counts = M.countTasks(liveTasks({ root: agent, rootId }).filter((v) => ((readRootMeta(rootId)?.taskGroup[v.id]) || meta.activeGroupId) === gid)) } catch { /* keep last */ }
  }
  const remain = tree0.deadlineAt !== null ? fmtMinutes(tree0.deadlineAt - now) : null
  const msg = `[TeamBoard 鼓励] ${text || '继续加油'}（进度 ${counts.completed}/${counts.total}` + (remain !== null ? `，剩余 ${remain} 分钟` : '') + '）'
  let nudge = null
  try {
    const res = await mutateGroup(rootId, gid, (draft) => {
      const recent = draft.nudges.some((n) => n.kind === 'human_encourage' && n.at > now - 60000)
      if (recent) throw new TTError('rate_limited', 'encourage is limited to once per minute per group')
      const n = M.pushNudge(draft, { id: M.newNudgeId(now), kind: 'human_encourage', channel: 'human', at: now, status: 'pending', text: msg, attempts: 0 })
      M.pushAudit(draft, M.auditEntry({ at: now, actorType: 'user', action: 'encourage', treeId: rootId, result: 'ok', revision: 0 }))
      return n
    })
    nudge = res.value
  } catch (e) { return ttErr(e) || fail('internal_error', errText(e)) }
  if (agent) {
    await deliverPending(rootId, agent, now, gid)
  }
  const after = readGroupTree(rootId, gid) || tree0
  const nn = after.nudges.find((x) => x.id === nudge.id)
  return { ok: true, groupId: gid, nudge: { id: nudge.id, status: nn ? nn.status : 'pending', text: msg } }
}

async function apiEnableTeam(args) {
  const rootId = String(args.rootId || '')
  let agent = null
  try { agent = S.ctx.agents.get(rootId) || null } catch { agent = null }
  if (!agent) return fail('lead_offline', 'root is offline; enable Team mode from the session')
  try { await S.ctx.agentTeams.setEnabled(agent, true) } catch (e) { return teamErr(e) }
  return { ok: true, rootId, teamEnabled: true }
}

async function resolveRootForSession(sessionId) {
  const id = String(sessionId || '')
  if (!id) return ''
  try {
    const agent = S.ctx.agents.get(id)
    if (agent) {
      const ci = callerInfo(agent)
      if (ci && ci.rootId) return ci.rootId
    }
  } catch { /* ignore */ }
  // idle (no live Agent) session: walk parentSession through the session log
  try {
    const q = getSvc('sessionQuery')
    if (q && typeof q.readSession === 'function') {
      let cur = id
      for (let i = 0; i < 8; i += 1) {
        const snap = await q.readSession(cur)
        const parent = snap && snap.session ? snap.session.parentSession : undefined
        if (!parent) break
        cur = String(parent)
      }
      return cur
    }
  } catch { /* ignore */ }
  return id
}

/** Read the Agent Teams projection (enabled + tasks) from a session log without a live Agent. */
async function readTeamProjection(sessionId) {
  try {
    const q = getSvc('sessionQuery')
    if (!q || typeof q.observeSession !== 'function') return null
    const ob = await q.observeSession(sessionId, { projectionMode: 'all' })
    try {
      const values = ob && ob.projections ? ob.projections.values : null
      const team = values ? values.agentTeam : undefined
      if (team && typeof team === 'object') {
        return { enabled: team.enabled === true, tasks: Array.isArray(team.tasks) ? team.tasks : [], failure: team.failure }
      }
    } finally {
      try { if (ob && typeof ob.dispose === 'function') ob.dispose() } catch { /* ignore */ }
    }
  } catch { /* ignore */ }
  return null
}

async function apiDispatch(action, args) {
  if (args && !args.rootId && args.sessionId) {
    args = { ...args, rootId: await resolveRootForSession(String(args.sessionId)) }
  }
  switch (action) {
    case 'roots': return { ok: true, roots: rootCandidates(), criteria: 'recent_roots' }
    case 'status': return await apiStatus(String(args.rootId || ''), args)
    case 'set': return await apiSet(args)
    case 'board': return await apiBoard(args)
    case 'encourage': return await apiEncourage(args)
    case 'group': return await apiGroup(args)
    case 'enable_team': return await apiEnableTeam(args)
    default: return fail('invalid_argument', 'unknown action: ' + action)
  }
}

/* ------------------------------------------------------------------ *
 * apply()
 * ------------------------------------------------------------------ */

export async function apply(ctx, config = {}) {
  S.ctx = ctx
  S.domain = null
  S.domainError = null
  S.queues = new Map()

  const spec = {
    name: DOMAIN_NAME,
    version: 1,
    tables: {
      trees: { valueSchema: TreeSchema },
      roots: { valueSchema: RootMetaSchema },
    },
  }
  try {
    S.domain = await ctx.storageDomain.open(spec)
    log('info', 'storage domain tasktree opened (kept legacy domain name)')
  } catch (e) {
    S.domainError = errText(e)
    log('error', 'storage domain open failed: ' + S.domainError)
    return
  }
  ctx.effect(() => () => { try { S.domain?.close?.() } catch { /* ignore */ } })

  // --- tools ---
  ctx.effect(() => ctx.tools.register({
    name: 'teamboard_status',
    description: 'TeamBoard: read the current root team\'s task board with hierarchy (Agent Teams tasks + TeamBoard overlay: parent, orphaned, dueAt, notes, counts). Bounded: max 100 tasks per call; use offset/hasMore. Also returns recent notes and optionally the audit trail (include_audit). This tool is available to the root team lead and its subagents.',
    parameters: {
      type: 'object',
      properties: {
        max_tasks: { type: 'integer', description: 'page size, 1..100 (default 100)' },
        offset: { type: 'integer', description: 'pagination offset (default 0)' },
        task_id: { type: 'string', description: 'only notes for this task' },
        notes_limit: { type: 'integer', description: 'notes per page, 1..100 (default 100)' },
        include_audit: { type: 'boolean', description: 'include latest audit records' },
        audit_offset: { type: 'integer' },
        audit_limit: { type: 'integer', description: 'audit page size, 1..100' },
        group_id: { type: 'string', description: 'read this group instead of the active group (does not change the active group)' },
      },
      additionalProperties: true,
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
    },
    async execute(args, exec) {
      try { return await opStatus(exec && exec.agent, args || {}) } catch (e) { return fail('internal_error', errText(e)) }
    },
  }))

  ctx.effect(() => ctx.tools.register({
    name: 'teamboard_split',
    description: 'TeamBoard (team lead only): create child task(s) under a parent task in the Agent Teams task board and record their parent edge in TeamBoard. Use parent_id for an existing task, and either subject/description for one child or children:[{subject,description}]. Returns created task ids.',
    parameters: {
      type: 'object',
      properties: {
        parent_id: { type: 'string', description: 'parent task id (Agent Teams id like task-3)' },
        group_id: { type: 'string', description: 'target group for top-level tasks; children always inherit the parent task group' },
        subject: { type: 'string' },
        description: { type: 'string' },
        children: { type: 'array', items: { type: 'object', properties: { subject: { type: 'string' }, description: { type: 'string' } }, additionalProperties: true } },
      },
      additionalProperties: true,
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
    },
    async execute(args, exec) {
      try { return await opSplit(exec && exec.agent, args || {}) } catch (e) { return fail('internal_error', errText(e)) }
    },
  }))

  ctx.effect(() => ctx.tools.register({
    name: 'teamboard_set',
    description: 'TeamBoard (team lead only): set parent-child structure, deadlines, or force-complete/delete. Actions: set_parent {task_id, parent_id|null}; set_deadline {deadline_at(epoch ms or ISO), task_id?} (no task_id = whole-board deadline); clear_deadline {task_id?}; force_complete {task_id, note}; force_delete {task_id, note} (bypasses the children_pending guard; note required); pause_reminders; resume_reminders. Optional expected_revision (board revision) for compare-and-set.',
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string' },
        task_id: { type: 'string' },
        group_id: { type: 'string', description: 'group for group-level actions (set_deadline/clear_deadline without task_id, pause/resume); set_group needs task_id + group_id' },
        parent_id: { type: 'string' },
        deadline_at: { type: 'string', description: 'epoch ms or ISO date-time' },
        note: { type: 'string' },
        expected_revision: { type: 'integer' },
      },
      required: ['action'],
      additionalProperties: true,
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
    },
    async execute(args, exec) {
      try { return await opSet(exec && exec.agent, args || {}) } catch (e) { return fail('internal_error', errText(e)) }
    },
  }))

  ctx.effect(() => ctx.tools.register({
    name: 'teamboard_note',
    description: 'TeamBoard: leave a note on a task (or on the board when task_id is omitted). kind = note | progress | blocker | landed | announce. announce is only allowed for the team lead. Text over 2000 chars is truncated; limits: 50 notes per task, 100 board notes.',
    parameters: {
      type: 'object',
      properties: {
        kind: { type: 'string', description: 'note | progress | blocker | landed | announce' },
        text: { type: 'string' },
        task_id: { type: 'string' },
        group_id: { type: 'string', description: 'group for group-level notes (when task_id is omitted; default active group)' },
      },
      required: ['text'],
      additionalProperties: true,
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
    },
    async execute(args, exec) {
      try { return await opNote(exec && exec.agent, args || {}) } catch (e) { return fail('internal_error', errText(e)) }
    },
  }))

  ctx.effect(() => ctx.tools.register({
    name: 'teamboard_group',
    description: 'TeamBoard (team lead only): create, select and stop/start named task groups inside this root (one root can host several unrelated task groups, like multiple task trees in Timeline). Actions: start {title (required, at most 120 chars), description?} creates+selects; select {id}; rename {id?, title?, description?}; pause {id?} stops a group (no reminders; lead told to pause its work); resume {id?} starts it again (lead told to continue; passed deadline thresholds consumed, no burst); pause/resume are rejected with group_completed when every task in the group is completed. Returns activeGroupId and groups [{id,title,description,active,stopped,total,counts,deadlineAt}]. Other tools default to the active group; pass group_id where they accept it.',
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', description: 'start | select | rename | pause | resume' },
        id: { type: 'string', description: 'Existing group id (select / rename; defaults to active for rename)' },
        title: { type: 'string' },
        description: { type: 'string' },
      },
      required: ['action'],
      additionalProperties: true,
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
    },
    async execute(args, exec) {
      try { return await opGroup(exec && exec.agent, args || {}) } catch (e) { return fail('internal_error', errText(e)) }
    },
  }))

  // --- prompt disambiguation: Timeline's always-on guidance (dsh-timeline guidance.ts) tells every
  // agent to plan with timeline_tree/timeline_tasks, so a "TeamBoard" request otherwise routes to the
  // Timeline plugin. Add a short competing section that names the teamboard_* tools explicitly.
  try {
    const sp = getSvc('systemPrompt')
    if (sp && typeof sp.section === 'function') {
      ctx.effect(() => sp.section({
        name: 'teamboard:disambiguation',
        order: 119,
        interpolate: false,
        text: () => 'TeamBoard (the DSH plugin — separate from Timeline): when the user says TeamBoard or asks about the Agent Teams task board / a team\'s tasks (teamboard_* tools), use teamboard_status / teamboard_split / teamboard_set / teamboard_note / teamboard_group. Timeline (timeline_tree, timeline_tasks, timeline_pull, ...) is a different single-session planning plugin: do not use Timeline tools for TeamBoard requests, and do not create a Timeline tree because of a TeamBoard request.',
      }))
    }
  } catch (e) { log('warn', 'systemPrompt disambiguation section failed: ' + errText(e)) }

  // --- guard ---
  ctx.effect(() => ctx.tools.guard((exec) => {
    try { return guardCheck(exec) } catch (e) { log('warn', 'guard failed: ' + errText(e)); return undefined }
  }))

  // --- hooks ---
  ctx.effect(() => ctx.on('agent/created', (payload) => {
    try {
      const id = String(payload?.agent?.id ?? '')
      if (!id) return
      if (anyPendingNudge(id)) {
        void deliverPending(id, payload.agent).catch((e) => log('warn', errText(e)))
      }
    } catch (e) { log('warn', 'agent/created hook failed: ' + errText(e)) }
  }))

  ctx.effect(() => ctx.on('tools/pre-execute', (exec, next) => {
    try {
      const a = exec && exec.agent
      if (a) {
        const ci = callerInfo(a)
        if (ci && ci.isRoot) {
          if (anyPendingNudge(ci.rootId)) {
            void deliverPending(ci.rootId, ci.root).catch((e) => log('warn', errText(e)))
          }
        }
      }
    } catch (e) { log('warn', 'tools/pre-execute hook failed: ' + errText(e)) }
    return next()
  }))

  // --- P1 client API route ---
  ctx.effect(() => ctx.connection.fetch.register({
    path: '/api/teamboard',
    methods: ['GET', 'POST'],
    requestBody: 'buffered',
    fetch: async (request) => {
      try {
        const url = new URL(request.url)
        let body = {}
        if (request.method === 'POST') { try { body = await request.json() } catch { body = {} } }
        const action = String((body && body.action) || url.searchParams.get('action') || 'roots')
        const out = await apiDispatch(action, body && typeof body === 'object' ? body : {})
        return new Response(JSON.stringify(out), { status: 200, headers: { 'content-type': 'application/json; charset=utf-8' } })
      } catch (e) {
        return new Response(JSON.stringify({ ok: false, code: 'internal_error', message: errText(e) }), { status: 500, headers: { 'content-type': 'application/json; charset=utf-8' } })
      }
    },
  }))

  // --- reminder timer ---
  S.timer = setInterval(() => { void runReminderScan().catch((e) => log('warn', errText(e))) }, SCAN_MS)
  if (typeof S.timer.unref === 'function') S.timer.unref()
  ctx.effect(() => () => { try { clearInterval(S.timer) } catch { /* ignore */ } S.timer = null })

  log('info', 'teamboard plugin ready')
}

/** 测试/诊断用：暴露内部函数。不要在产品代码里依赖。 */
export const __internal = {
  S,
  opStatus,
  opSplit,
  opSet,
  opNote,
  guardCheck,
  runReminderScan,
  scanOneTree,
  deliverPending,
  callerInfo,
  access,
  apiDispatch,
  apiStatus,
  resolveRootForSession,
  readTeamProjection,
  apiSet,
  apiBoard,
  apiEncourage,
  offlineOverlayOp,
  rootCandidates,
  mutateTree,
  readTree,
  mutateGroup,
  readRootMeta,
  readGroupTree,
  changeGroup,
  opGroup,
  apiGroup,
  summarizeGroups,
  anyPendingNudge,
  moveTaskToGroup,
  previewSync,
  saveSync,
  buildStatusReply,
  collectDue,
  TreeSchema,
  teamErr,
}
