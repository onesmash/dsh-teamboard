/**
 * TeamBoard v1 — 测试用 Fake DSH 环境。
 * 复刻最小语义：agentTeams（任务板/Team mode/CAS/权限）、storageDomain、tools.guard、agents、subagents、ctx.on。
 * 只用于自动化验收；不是产品代码。
 */
import { apply } from '../index.js'

export function makeHarness() {
  const state = {
    enabled: new Set(), // rootId
    tasks: new Map(), // rootId -> Map(taskId -> task)
    next: new Map(), // rootId -> number
    live: new Map(), // id -> agent
    allAgents: new Map(), // id -> agent (kept even when not live)
    timers: [],
    handlers: {},
    disposers: [],
    storageTables: new Map(),
    toolDefs: new Map(),
    guards: [],
    routes: new Map(),
  }

  function rootOf(agent) {
    return agent && agent._root ? agent._root : agent
  }

  function makeAgent(id, opts = {}) {
    const root = opts.root || null
    const agent = {
      id,
      _root: root,
      _followups: [],
      session: {
        header: { id, ...(root ? { parentSession: root.id } : {}) },
      },
      // 模拟 DSH ReactLoopInbox：nextTurn / nextStep 两个队列，消息必须带字符串 id，
      // 同一 id 不能同时在队列里出现（重复入队抛 already pending）。
      inbox: {
        nextTurn: [], nextStep: [],
        splice(target, start, deleteCount, inserted) {
          const q = target === 'next-turn' ? this.nextTurn : this.nextStep
          q.splice(start, deleteCount, ...(inserted || []))
        },
      },
      _enqueue(qname, msg) {
        if (typeof msg.id !== 'string' || !msg.id) throw new Error('message id must be a string')
        const all = [...this.inbox.nextTurn, ...this.inbox.nextStep]
        if (all.some((m) => m.id === msg.id)) throw new Error(`message "${msg.id}" is already pending`)
        this.inbox[qname].push(msg)
        this._followups.push(msg)
        return true
      },
      followup(msg) { return this._enqueue('nextTurn', msg) },
      steer(msg) { return this._enqueue('nextStep', msg) },
    }
    state.live.set(id, agent)
    state.allAgents.set(id, agent)
    return agent
  }

  function taskView(t) {
    const board = state.tasks.get(t.rootId)
    const ready = t.status === 'pending' && (t.blockedBy || []).every((b) => {
      const dep = board.get(b)
      return !dep || dep.status === 'completed' || dep.status === 'deleted'
    })
    return JSON.parse(JSON.stringify({
      id: t.id,
      revision: t.revision,
      subject: t.subject,
      description: t.description,
      status: t.status,
      blockedBy: t.blockedBy || [],
      writeScopes: t.writeScopes || [],
      writeScopeWarnings: [],
      ...(t.ownerId ? { ownerId: t.ownerId } : {}),
      ...(t.ownerName ? { ownerName: t.ownerName } : {}),
      ready,
    }))
  }

  const agentTeams = {
    isEnabled(caller) {
      const r = rootOf(caller)
      return state.enabled.has(r.id)
    },
    async setEnabled(agent, enabled) {
      const r = rootOf(agent)
      if (r !== agent) { const e = new Error('change Team mode from the root Session'); e.code = 'TEAM_LEAD_REQUIRED'; throw e }
      if (enabled) state.enabled.add(r.id); else state.enabled.delete(r.id)
    },
    async createTask(caller, req) {
      const r = rootOf(caller)
      if (!state.enabled.has(r.id)) { const e = new Error('enable Agent Teams'); e.code = 'TEAM_DISABLED'; throw e }
      const board = state.tasks.get(r.id) || new Map()
      state.tasks.set(r.id, board)
      const n = (state.next.get(r.id) || 0) + 1
      state.next.set(r.id, n)
      if ([...board.values()].filter((t) => t.status !== 'deleted').length >= 256) {
        const e = new Error('Team task limit 256 reached'); e.code = 'TEAM_TASK_LIMIT'; throw e
      }
      const t = {
        rootId: r.id, id: `task-${n}`, revision: 1,
        subject: req.subject, description: req.description || '',
        status: 'pending', blockedBy: req.blockedBy || [], writeScopes: req.writeScopes || [],
      }
      board.set(t.id, t)
      return taskView(t)
    },
    getTask(caller, id) {
      const r = rootOf(caller)
      if (!state.enabled.has(r.id)) { const e = new Error('enable Agent Teams'); e.code = 'TEAM_DISABLED'; throw e }
      const board = state.tasks.get(r.id)
      const t = board && board.get(id)
      if (!t) { const e = new Error(`team task "${id}" not found`); e.code = 'TEAM_TASK_NOT_FOUND'; throw e }
      return taskView(t)
    },
    listTasks(caller) {
      const r = rootOf(caller)
      if (!state.enabled.has(r.id)) { const e = new Error('enable Agent Teams'); e.code = 'TEAM_DISABLED'; throw e }
      const board = state.tasks.get(r.id)
      if (!board) return []
      return [...board.values()].filter((t) => t.status !== 'deleted').sort((a, b) => Number(a.id.split('-')[1]) - Number(b.id.split('-')[1])).map(taskView)
    },
    async updateTask(caller, req) {
      const r = rootOf(caller)
      if (!state.enabled.has(r.id)) { const e = new Error('enable Agent Teams'); e.code = 'TEAM_DISABLED'; throw e }
      const board = state.tasks.get(r.id)
      const t = board && board.get(req.taskId)
      if (!t) { const e = new Error(`team task "${req.taskId}" not found`); e.code = 'TEAM_TASK_NOT_FOUND'; throw e }
      if (t.revision !== req.expectedRevision) { const e = new Error(`stale team task ${t.id}`); e.code = 'TEAM_TASK_STALE_REVISION'; throw e }
      if (t.status === 'deleted') { const e = new Error('deleted'); e.code = 'TEAM_TASK_DELETED'; throw e }
      const lead = caller === r
      const owner = t.ownerId === caller.id
      const authorize = () => { if (!lead && !owner) { const e = new Error('requires owner or Team Lead'); e.code = 'TEAM_TASK_UNAUTHORIZED'; throw e } }
      switch (req.action) {
        case 'claim': {
          if (t.ownerId && t.ownerId !== caller.id) { const e = new Error('already claimed'); e.code = 'TEAM_TASK_ALREADY_CLAIMED'; throw e }
          if (t.status !== 'pending') { const e = new Error('claim requires pending'); e.code = 'TEAM_TASK_BLOCKED'; throw e }
          const ready = (t.blockedBy || []).every((b) => { const d = board.get(b); return !d || d.status === 'completed' || d.status === 'deleted' })
          if (!ready) { const e = new Error('has unfinished dependencies'); e.code = 'TEAM_TASK_BLOCKED'; throw e }
          t.status = 'in_progress'; t.ownerId = caller.id; t.ownerName = undefined; t.revision += 1
          break
        }
        case 'release': {
          authorize()
          if (t.status !== 'in_progress') { const e = new Error('only in-progress can release'); e.code = 'TEAM_TASK_INVALID_TRANSITION'; throw e }
          t.status = 'pending'; t.ownerId = undefined; t.revision += 1
          break
        }
        case 'complete': {
          authorize()
          if (t.status !== 'in_progress') { const e = new Error('only an in-progress task can complete'); e.code = 'TEAM_TASK_INVALID_TRANSITION'; throw e }
          t.status = 'completed'; t.revision += 1
          break
        }
        case 'reopen': {
          authorize()
          if (t.status !== 'completed') { const e = new Error('only completed can reopen'); e.code = 'TEAM_TASK_INVALID_TRANSITION'; throw e }
          t.status = 'pending'; t.ownerId = undefined; t.revision += 1
          break
        }
        case 'delete': {
          authorize()
          t.status = 'deleted'; t.revision += 1
          break
        }
        case 'reassign': {
          if (!lead) { const e = new Error('only lead can reassign'); e.code = 'TEAM_LEAD_REQUIRED'; throw e }
          t.ownerId = req.ownerId ?? req.assigneeId ?? req.owner
          t.revision += 1
          break
        }
        default: {
          const e = new Error('unsupported action ' + req.action); e.code = 'TEAM_INVALID_ARGUMENT'; throw e
        }
      }
      return taskView(t)
    },
  }

  const agents = { get(id) { return state.live.get(id) || undefined } }

  const subagents = { rootOf(agent) { return rootOf(agent) } }

  const sessionQuery = {
    async readSession(id) {
      const a = state.allAgents.get(id)
      return { session: { id, parentSession: a && a._root ? a._root.id : undefined } }
    },
    async observeSession(id) {
      const a = state.allAgents.get(id)
      if (!a) throw new Error('no such session ' + id)
      const rootId = rootOf(a).id
      const board = state.tasks.get(rootId) || new Map()
      const tasks = [...board.values()].filter((t) => t.status !== 'deleted')
        .sort((x, y) => Number(x.id.split('-')[1]) - Number(y.id.split('-')[1])).map(taskView)
      const team = { enabled: state.enabled.has(rootId), tasks }
      return { projections: { values: { agentTeam: team } }, dispose() {} }
    },
  }

  const storageDomain = {
    async open(spec) {
      for (const [name] of Object.entries(spec.tables)) if (!state.storageTables.has(name)) state.storageTables.set(name, new Map())
      state.spec = spec
      return {
        table(name) {
          const map = state.storageTables.get(name)
          const schema = spec.tables[name].valueSchema
          return {
            get: (k) => map.get(k),
            entries: () => [...map.entries()][Symbol.iterator](),
            keys: () => [...map.keys()][Symbol.iterator](),
            get size() { return map.size },
            async put(k, v) { if (state.failPutOn && state.failPutOn > 0) { state.failPutOn -= 1; if (state.failPutOn === 0) throw new Error('simulated crash before persist') } const parsed = schema.parse(v); map.set(k, parsed) },
            async delete(k) { return map.delete(k) },
          }
        },
        async close() {},
      }
    },
  }

  const tools = {
    register(def) { state.toolDefs.set(def.name, def); return () => state.toolDefs.delete(def.name) },
    guard(fn) { state.guards.push(fn); return () => { const i = state.guards.indexOf(fn); if (i >= 0) state.guards.splice(i, 1) } },
    get(name) { return state.toolDefs.get(name) },
    async execute(name, args, agent) {
      const def = state.toolDefs.get(name)
      if (!def) throw new Error('unknown tool ' + name)
      return await def.execute(args, { agent })
    },
  }

  const connection = {
    fetch: {
      register(route) { state.routes.set(route.path, route); return () => state.routes.delete(route.path) },
    },
  }
  const ctx = {
    logger: { info() {}, warn() {}, error() {} },
    tools, agents, agentTeams, storageDomain, subagents, sessionQuery,
    connection,
    get(name) { return this[name] },
    effect(fn) { const d = fn(); if (typeof d === 'function') state.disposers.push(d) },
    on(name, fn) { (state.handlers[name] ||= []).push(fn); return () => { const a = state.handlers[name]; const i = a.indexOf(fn); if (i >= 0) a.splice(i, 1) } },
    async dispose() { for (const d of state.disposers.reverse()) { try { await d() } catch { /* ignore */ } } state.disposers = [] },
  }

  /** 测试期间把 30s 定时器换掉：提醒扫描由用例显式调用 runReminderScan。 */
  async function boot() {
    const realSetInterval = globalThis.setInterval
    globalThis.setInterval = () => ({ unref() {} })
    try { await apply(ctx, {}) } finally { globalThis.setInterval = realSetInterval }
    return ctx
  }

  /** 模拟内置 team_task_update：先过 tools.guard，再调 agentTeams.updateTask。 */
  async function builtinTeamUpdate(agent, args) {
    const exec = { name: 'team_task_update', arguments: JSON.stringify(args), agent }
    for (const g of state.guards) {
      const d = g(exec)
      if (d) return { blocked: true, reason: d.reason, info: d.info }
    }
    try {
      const out = await agentTeams.updateTask(agent, {
        taskId: args.task_id, expectedRevision: args.expected_revision, action: args.action,
        ...(args.owner !== undefined ? { ownerId: args.owner } : {}),
      })
      return { blocked: false, task: out }
    } catch (e) {
      return { blocked: false, error: { code: e.code, message: e.message } }
    }
  }

  function emit(name, payload) {
    for (const fn of state.handlers[name] || []) {
      try { fn(payload) } catch { /* ignore */ }
    }
  }

  async function api(action, payload = {}) {
    const route = state.routes.get('/api/teamboard')
    if (!route) throw new Error('no /api/teamboard route registered')
    const req = { url: 'http://localhost/api/teamboard', method: 'POST', json: async () => ({ action, ...payload }) }
    const res = await route.fetch(req)
    return await res.json()
  }

  return { state, agentTeams, agents, subagents, storageDomain, tools, ctx, makeAgent, boot, builtinTeamUpdate, emit, rootOf, api }
}

/** 本地时间（+08:00）构造时间戳，方便安静时段测试。 */
export function atLocal(isoLocal) {
  // isoLocal 例：'2026-12-23T10:00:00+08:00'
  return Date.parse(isoLocal)
}
