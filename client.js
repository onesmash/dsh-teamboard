window.__ModuleLoader__.load({
  id: '@local/teamboard',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'teamboard-v1'

    const zh = {
      panel: 'TeamBoard',
      tabLabel: 'TeamBoard',
      title: 'TeamBoard',
      tagline: 'Agent Teams 上的层级任务 · 截止提醒 · notes',
      hint: '与 Timeline 并存，两套独立',
      criteria: '候选口径：最近活跃 root（薄层已建任务板）',
      refresh: '刷新',
      loading: '加载中…',
      emptyTitle: '还没有 TeamBoard 任务板',
      empty: '在已开启 Agent Teams 的会话里，让 lead 调用 teamboard_status 就可以开始。',
      roots: 'Root',
      openRoot: '打开',
      rootIdPlaceholder: '输入 root 会话 id',
      completedOf: '个任务已完成',
      progress: '进度',
      statActive: '进行中',
      statPending: '待办',
      deadline: '截止',
      none: '无截止',
      lastSync: '最后同步',
      justNow: '刚刚',
      secondsAgo: '秒前',
      remindersPaused: '提醒已暂停',
      remindersOn: '提醒进行中',
      pause: '暂停提醒',
      resume: '恢复提醒',
      encourage: '发送鼓励',
      encouragePlaceholder: '写一句鼓励给团队…',
      setDeadline: '设截止',
      newTask: '新建任务',
      newTaskPlaceholder: '新任务标题…',
      add: '添加',
      cancel: '取消',
      parentPlaceholder: '父任务 id（可选）',
      chooseDeadline: '选择截止时间',
      tasks: '任务',
      notes: 'Notes',
      nudges: '提醒记录',
      noTasks: '还没有任务',
      noNotes: '还没有 notes',
      noNudges: '还没有提醒记录',
      offlineBanner: 'root 离线 — 任务板写操作已禁用（lead_offline）；仍可设截止、暂停/恢复提醒、鼓励。',
      teamOffBanner: 'Agent Teams 未开启（team_mode_disabled）— 页面只读。',
      enableTeam: '一键开启 Team mode',
      errorBanner: '出错',
      more: '还有更多任务未显示',
      claim: '认领',
      complete: '完成',
      del: '删除',
      fcomplete: '强制完成',
      fdel: '强制删除',
      assign: '指派',
      moreActions: '更多操作',
      notesCount: '条 notes',
      children: '个子任务',
      subtree: '子任务',
      orphaned: '孤儿（待重新挂载）',
      blocked: '阻塞',
      done: '已完成',
      openAnother: '按 root id 打开',
      openDetail: '查看详情',
      backToTree: '← 返回列表',
      props: '属性',
      description: '描述',
      noDescription: '没有描述。',
      subtasks: '子任务',
      dependencies: '依赖（blockedBy）',
      status: '状态',
      ready: '就绪',
      readyYes: '可认领',
      readyBlocked: '阻塞（依赖未清）',
      parentTask: '父任务',
      due: '截止时间',
      clearDeadline: '清除截止',
      writeScopes: '写范围',
      writeScopeWarnings: '范围警告',
      revision: '版本',
      noTaskNotes: '这个任务还没有 notes。',
      notFoundTitle: '找不到这个任务',
      notFoundBody: '它可能已被删除，或不在当前任务板里。',
      taskNudges: '提醒记录',
      groups: '任务组',
      newGroup: '新建任务组',
      groupTitlePlaceholder: '任务组名称…',
      groupLabel: '任务组',
      moveToGroup: '移到分组',
      groupMoved: '移到：',
      stopped: '已停止',
      stoppedShort: '已停',
      stopShort: '停止',
      startShort: '启动',
      stopGroup: '停止本组',
      startGroup: '启动本组',
      stopGroupTip: '停止本组（不再发提醒，通知 lead 暂停这一组）',
      startGroupTip: '启动本组（恢复提醒并通知 lead 继续这一组）',
      encourageStopped: '本组已停止，启动后可继续发送鼓励…',
      allDone: '已完成',
      encourageDone: '全部任务已完成',
    }
    const en = {
      panel: 'TeamBoard',
      tabLabel: 'TeamBoard',
      title: 'TeamBoard',
      tagline: 'A hierarchy over Agent Teams tasks · deadlines · notes',
      hint: 'Coexists with Timeline — the two are independent',
      criteria: 'recent roots (with a TeamBoard overlay)',
      refresh: 'Refresh',
      loading: 'Loading…',
      emptyTitle: 'No TeamBoard yet',
      empty: 'In a session with Agent Teams enabled, have the lead call teamboard_status to start.',
      roots: 'Root',
      openRoot: 'Open',
      rootIdPlaceholder: 'root session id',
      completedOf: 'tasks completed',
      progress: 'Progress',
      statActive: 'in progress',
      statPending: 'pending',
      deadline: 'Deadline',
      none: 'No deadline',
      lastSync: 'Last sync',
      justNow: 'just now',
      secondsAgo: 's ago',
      remindersPaused: 'Paused',
      remindersOn: 'On',
      pause: 'Pause reminders',
      resume: 'Resume reminders',
      encourage: 'Encourage',
      encouragePlaceholder: 'Send a word of encouragement…',
      setDeadline: 'Set deadline',
      newTask: 'New task',
      newTaskPlaceholder: 'New task title…',
      add: 'Add',
      cancel: 'Cancel',
      parentPlaceholder: 'Parent task id (optional)',
      chooseDeadline: 'Pick a deadline',
      tasks: 'Tasks',
      notes: 'Notes',
      nudges: 'Reminder log',
      noTasks: 'No tasks yet',
      noNotes: 'No notes yet',
      noNudges: 'No reminders yet',
      offlineBanner: 'root is offline — task board writes are disabled (lead_offline). Deadlines, pause/resume and encouragement still work.',
      teamOffBanner: 'Agent Teams is not enabled (team_mode_disabled) — read-only.',
      enableTeam: 'Enable Team mode',
      errorBanner: 'Error',
      more: 'more tasks not shown',
      claim: 'Claim',
      complete: 'Complete',
      del: 'Delete',
      fcomplete: 'Force complete',
      fdel: 'Force delete',
      assign: 'Assign',
      moreActions: 'More actions',
      notesCount: 'notes',
      children: 'subtasks',
      subtree: 'subtree',
      orphaned: 'orphaned — needs re-attach',
      blocked: 'blocked',
      done: 'done',
      openAnother: 'Open by root id',
      openDetail: 'Open details',
      backToTree: '← Back to tasks',
      props: 'Properties',
      description: 'Description',
      noDescription: 'No description.',
      subtasks: 'Subtasks',
      dependencies: 'Blocked by',
      status: 'Status',
      ready: 'Ready',
      readyYes: 'Ready to claim',
      readyBlocked: 'Blocked (dependencies unfinished)',
      parentTask: 'Parent',
      due: 'Deadline',
      clearDeadline: 'Clear deadline',
      writeScopes: 'Write scopes',
      writeScopeWarnings: 'Scope warnings',
      revision: 'Revision',
      noTaskNotes: 'No notes for this task yet.',
      notFoundTitle: 'Task not found',
      notFoundBody: 'It may have been deleted or is not on this board.',
      taskNudges: 'Reminder log',
      groups: 'Groups',
      newGroup: 'New group',
      groupTitlePlaceholder: 'Group name…',
      groupLabel: 'Group',
      moveToGroup: 'Move to group',
      groupMoved: 'Move to: ',
      stopped: 'Stopped',
      stoppedShort: 'stopped',
      stopShort: 'Stop',
      startShort: 'Start',
      stopGroup: 'Stop group',
      startGroup: 'Start group',
      stopGroupTip: 'Stop this group (no reminders; lead is asked to pause it)',
      startGroupTip: 'Start this group (reminders resume; lead is asked to continue)',
      encourageStopped: 'This group is stopped — start it to send encouragement…',
      allDone: 'All done',
      encourageDone: 'All tasks in this group are completed',
    }

    const i18n = { t: (k) => (zh[k] || k), lang: 'zh' }

    async function api(action, payload) {
      const res = await fetch('/api/teamboard?action=' + encodeURIComponent(action), {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action, ...(payload || {}) }),
      })
      let data = null
      try { data = await res.json() } catch (e) { data = { ok: false, code: 'http_' + res.status, message: String(e) } }
      if (!data || typeof data !== 'object') data = { ok: false, code: 'bad_response' }
      return data
    }

    function Icon(props) {
      const size = props && props.size ? props.size : 18
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, 'aria-hidden': true },
        h('path', { d: 'M12 3v6M12 15v6M3 12h6M15 12h6' }),
        h('circle', { cx: 12, cy: 12, r: 3 }))
    }

    function fmtTime(ts) {
      if (!ts) return '—'
      try { return new Date(ts).toLocaleString() } catch (e) { return String(ts) }
    }

    function fmtRemain(deadlineAt, now) {
      if (!deadlineAt) return i18n.t('none')
      const ms = deadlineAt - now
      if (ms <= 0) return '已过期'
      const m = Math.round(ms / 60000)
      const d = Math.floor(m / 1440), hh = Math.floor((m % 1440) / 60), mm = m % 60
      return (d > 0 ? d + 'd ' : '') + (hh > 0 ? hh + 'h ' : '') + mm + 'm'
    }

    const CSS = `
.tt-page{height:100%;display:flex;flex-direction:column;min-height:0;overflow-y:auto;overflow-x:hidden;scrollbar-gutter:stable;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:13px;line-height:1.55;}
[data-conversation-scroll]:has(.tt-page){position:relative;overflow:hidden;}
[data-conversation-scroll] .tt-page{position:absolute;inset:0;height:auto;overscroll-behavior:contain;}
.tt-page *{box-sizing:border-box;}
.tt-scroll{flex:1 0 auto;min-height:0;overflow:visible;}
.tt-inner{max-width:1120px;margin:0 auto;padding:20px 28px calc(48px + var(--dsh-composer-height,0px));}
.tt-bar{display:flex;align-items:center;justify-content:space-between;gap:14px;margin-bottom:12px;flex-wrap:wrap;}
.tt-brand{display:flex;align-items:center;gap:10px;}
.tt-logo{width:34px;height:34px;border-radius:10px;display:flex;align-items:center;justify-content:center;flex:none;color:var(--dsw-alias-button-info-fill,#3b82f6);background:color-mix(in srgb,var(--dsw-alias-button-info-fill,#3b82f6) 14%,transparent);}
.tt-name{font-size:16px;font-weight:650;letter-spacing:.2px;line-height:1.2;}
.tt-name small{font-size:11px;font-weight:500;color:var(--dsw-alias-label-tertiary);margin-left:5px;}
.tt-tagline{font-size:11.5px;color:var(--dsw-alias-label-tertiary);margin-top:1px;}
.tt-bar-right{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
.tt-rootpick{display:flex;align-items:center;gap:6px;height:32px;padding:0 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-1);}
.tt-rootpick>span{font-size:11.5px;color:var(--dsw-alias-label-tertiary);white-space:nowrap;}
.tt-select{border:0;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;outline:none;max-width:250px;cursor:pointer;}
.tt-iconbtn{width:30px;height:30px;display:inline-flex;align-items:center;justify-content:center;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);font-size:15px;cursor:pointer;}
.tt-iconbtn:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent);}
.tt-btn{height:30px;padding:0 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;cursor:pointer;white-space:nowrap;transition:background .15s,border-color .15s,opacity .15s;}
.tt-btn:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent);}
.tt-btn:disabled{opacity:.4;cursor:not-allowed;}
.tt-btn-primary{background:var(--dsw-alias-button-primary-fill,var(--dsw-alias-brand-primary));border-color:transparent;color:var(--dsw-alias-label-primary-foreground,#fff);font-weight:550;}
.tt-btn-primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover,var(--dsw-alias-brand-primary));color:var(--dsw-alias-label-primary-foreground,#fff);}
.tt-btn-sm{height:26px;padding:0 9px;font-size:12px;border-radius:7px;}
.tt-banner{border:1px solid var(--dsw-alias-border-l1);border-radius:10px;padding:8px 12px;margin-bottom:10px;font-size:12.5px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;background:var(--dsw-alias-bg-layer-1);}
.tt-banner-warn{border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#b45309) 45%,transparent);color:var(--dsw-alias-state-warn-primary,#b45309);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#b45309) 8%,var(--dsw-alias-bg-layer-1));}
.tt-banner-err{border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary,#b91c1c) 45%,transparent);color:var(--dsw-alias-state-error-primary,#b91c1c);background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#b91c1c) 8%,var(--dsw-alias-bg-layer-1));}
.tt-hero{border:1px solid var(--dsw-alias-border-l1);border-radius:16px;background:var(--dsw-alias-bg-layer-1);padding:18px 20px 14px;margin-bottom:14px;}
.tt-hero-main{display:flex;align-items:center;gap:18px;}
.tt-pct{font-size:34px;font-weight:650;letter-spacing:-1px;line-height:1;min-width:74px;}
.tt-pct small{font-size:15px;font-weight:500;opacity:.55;margin-left:2px;}
.tt-hero-progress{flex:1;min-width:0;}
.tt-hero-lbl{display:flex;justify-content:space-between;align-items:baseline;font-size:11.5px;color:var(--dsw-alias-label-secondary);margin-bottom:7px;}
.tt-hero-lbl b{font-weight:550;}
.tt-bar-track{height:8px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent);overflow:hidden;}
.tt-bar-fill{height:100%;border-radius:999px;background:var(--dsw-alias-button-info-fill,#3b82f6);transition:width .35s ease;}
.tt-hero-sub{font-size:11.5px;color:var(--dsw-alias-label-tertiary);margin-top:6px;}
.tt-hero-side{display:flex;gap:22px;margin-left:20px;padding-left:20px;border-left:1px solid var(--dsw-alias-border-l1);flex:none;}
.tt-stat{display:flex;flex-direction:column;gap:2px;}
.tt-stat .k{font-size:10.5px;color:var(--dsw-alias-label-tertiary);letter-spacing:.4px;text-transform:uppercase;}
.tt-stat .v{font-size:13px;font-weight:550;white-space:nowrap;}
.tt-stat .v.warn{color:var(--dsw-alias-state-warn-primary,#b45309);}
.tt-stat .v.good{color:var(--dsw-alias-state-success-primary,#15803d);}
.tt-actrow{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:14px;padding-top:12px;border-top:1px solid var(--dsw-alias-border-l1);}
.tt-actrow .tt-grow{flex:1 1 200px;min-width:160px;}
.tt-input{height:30px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;padding:0 10px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;outline:none;transition:border-color .15s;}
.tt-input:focus{border-color:var(--dsw-alias-button-info-fill,#3b82f6);}
.tt-input::placeholder{color:var(--dsw-alias-label-tertiary);}
.tt-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(250px,300px);gap:14px;align-items:start;}
@media (max-width:900px){.tt-grid{grid-template-columns:1fr;}}
.tt-card{border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-alias-bg-layer-1);margin-bottom:14px;overflow:hidden;}
.tt-card-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 16px 6px;}
.tt-card-head h2{margin:0;font-size:12px;font-weight:650;letter-spacing:.5px;text-transform:uppercase;color:var(--dsw-alias-label-secondary);display:flex;align-items:center;gap:8px;}
.tt-count{font-size:11px;font-weight:500;color:var(--dsw-alias-label-tertiary);}
.tt-head-actions{display:flex;gap:6px;}
.tt-composer{padding:2px 16px 10px;display:flex;gap:6px;flex-wrap:wrap;}
.tt-composer .tt-input{flex:1 1 150px;min-width:110px;}
.tt-composer .tt-w120{flex:0 1 140px;}
.tt-tasks{padding:2px 6px 8px;overflow:visible;}
.tt-tree{list-style:none;margin:0;padding:0;}
.tt-tree ul{list-style:none;}
.tt-children{margin:2px 0 4px 8px;padding:2px 0 2px 22px;border-left:2px solid color-mix(in srgb,var(--dsw-alias-button-info-fill,#3b82f6) 60%,transparent);border-radius:0 10px 10px 0;background:color-mix(in srgb,var(--dsw-alias-button-info-fill,#3b82f6) 5%,transparent);}
.tt-children > .tt-node{position:relative;}
.tt-children > .tt-node::before{content:'';position:absolute;left:-22px;top:21px;width:15px;height:1px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 26%,transparent);pointer-events:none;}
.tt-task{display:flex;align-items:flex-start;gap:8px;padding:6px 10px;border-radius:9px;}
.tt-task:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);}
.tt-task-lead{display:flex;align-items:center;gap:5px;margin-top:2px;flex:none;}
.tt-caret{width:24px;height:24px;line-height:1;padding:0;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);font-size:15px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;}
.tt-caret:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-label-primary);}
.tt-caret-empty{display:inline-block;width:24px;height:24px;}
.tt-dot{width:8px;height:8px;border-radius:50%;flex:none;background:var(--dsw-alias-state-idle-primary,#9ca3af);}
.tt-dot.in_progress{background:var(--dsw-alias-button-info-fill,#3b82f6);}
.tt-dot.completed{background:var(--dsw-alias-state-success-primary,#15803d);}
.tt-task-main{flex:1;min-width:0;}
.tt-task-line{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
.tt-task-title{font-size:13px;font-weight:550;}
.tt-task-title.done{color:var(--dsw-alias-label-secondary);}
.tt-id{font-family:ui-monospace,SFMono-Regular,monospace;font-size:11px;color:var(--dsw-alias-label-tertiary);}
.tt-badge{display:inline-flex;align-items:center;font-size:11px;line-height:16px;padding:0 6px;border-radius:5px;border:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);}
.tt-badge.warn{color:var(--dsw-alias-state-warn-primary,#b45309);border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#b45309) 40%,transparent);}
.tt-meta{display:flex;gap:10px;flex-wrap:wrap;font-size:11px;color:var(--dsw-alias-label-tertiary);margin-top:1px;}
.tt-task-actions{display:flex;align-items:center;gap:4px;flex-shrink:0;}
.tt-more{position:relative;}
.tt-more summary{list-style:none;cursor:pointer;width:26px;height:26px;border-radius:7px;display:flex;align-items:center;justify-content:center;color:var(--dsw-alias-label-tertiary);border:1px solid transparent;}
.tt-more summary::-webkit-details-marker{display:none;}
.tt-more summary:hover{border-color:var(--dsw-alias-border-l1);color:var(--dsw-alias-label-primary);}
.tt-more[open] summary{border-color:var(--dsw-alias-border-l2);color:var(--dsw-alias-label-primary);}
.tt-more-labeled summary{width:auto;height:30px;padding:0 10px;gap:4px;border:1px solid var(--dsw-alias-border-l2);font-size:12.5px;color:var(--dsw-alias-label-primary);white-space:nowrap;}
.tt-more-labeled summary:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent);}
.tt-more-labeled .tt-menu{top:34px;}
.tt-menu{position:absolute;right:0;top:30px;z-index:8;min-width:128px;padding:4px;border-radius:10px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-overlay,var(--dsw-alias-bg-layer-1));box-shadow:0 8px 28px rgba(0,0,0,.22);display:flex;flex-direction:column;gap:2px;}
.tt-menu button{display:block;width:100%;text-align:left;padding:5px 9px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;cursor:pointer;}
.tt-menu button:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);}
.tt-menu button.danger{color:var(--dsw-alias-state-error-primary,#b91c1c);}
.tt-empty{font-size:12px;color:var(--dsw-alias-label-tertiary);padding:8px 16px 14px;}
.tt-list{padding:2px 8px 12px;}
.tt-item{display:flex;gap:8px;padding:6px 8px;border-radius:8px;}
.tt-item:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);}
.tt-pill{flex:none;font-size:10px;line-height:17px;height:17px;padding:0 5px;border-radius:4px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-label-secondary);margin-top:1px;}
.tt-pill.progress{color:var(--dsw-alias-button-info-fill,#3b82f6);}
.tt-pill.blocker{color:var(--dsw-alias-state-error-primary,#b91c1c);}
.tt-pill.landed{color:var(--dsw-alias-state-success-primary,#15803d);}
.tt-pill.human_encourage{color:var(--dsw-alias-button-info-fill,#3b82f6);}
.tt-item-main{min-width:0;flex:1;}
.tt-item-text{font-size:12px;word-break:break-word;}
.tt-item-meta{font-size:10.5px;color:var(--dsw-alias-label-tertiary);margin-top:1px;}
.tt-foot{font-size:11px;color:var(--dsw-alias-label-tertiary);margin-top:10px;display:flex;gap:10px;flex-wrap:wrap;}
.tt-empty-state{padding:22px 4px;}
.tt-empty-state h2{font-size:14px;margin:0 0 4px;font-weight:600;}
.tt-empty-state p{font-size:12.5px;color:var(--dsw-alias-label-secondary);margin:0;}
.tt-quick{display:flex;gap:6px;align-items:center;margin:0 0 10px;flex-wrap:wrap;}
.tt-quick .tt-input{flex:1 1 180px;max-width:300px;}
.tt-side .tt-inner{padding:12px 14px calc(32px + var(--dsh-composer-height,0px));max-width:none;}
.tt-side .tt-bar{margin-bottom:8px;}
.tt-side .tt-hero{padding:12px 14px 10px;margin-bottom:10px;}
.tt-side .tt-hero-main{flex-wrap:wrap;gap:10px 14px;}
.tt-side .tt-pct{font-size:26px;min-width:52px;}
.tt-side .tt-hero-side{gap:14px;margin-left:0;padding-left:0;border-left:0;}
.tt-side .tt-actrow{margin-top:10px;padding-top:10px;}
.tt-side .tt-grid{grid-template-columns:1fr;gap:0;}
.tt-sid{font-family:ui-monospace,SFMono-Regular,monospace;font-size:11px;color:var(--dsw-alias-label-secondary);max-width:190px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.tt-task{cursor:pointer;}
.tt-task-link{border:0;background:transparent;padding:0;margin:0;font:inherit;font-size:13px;font-weight:550;color:inherit;cursor:pointer;text-align:left;border-radius:3px;}
.tt-task-link:hover{color:var(--dsw-alias-button-info-fill,#3b82f6);text-decoration:underline;text-underline-offset:2px;}
.tt-task-link:focus-visible{outline:2px solid var(--dsw-alias-button-info-fill,#3b82f6);outline-offset:2px;}
.tt-task-link.done{color:var(--dsw-alias-label-secondary);}
.tt-backrow{margin:0 0 10px;}
.tt-back{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 10px 0 6px;border:1px solid transparent;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;cursor:pointer;}
.tt-back:hover{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);}
.tt-back:focus-visible{outline:2px solid var(--dsw-alias-button-info-fill,#3b82f6);outline-offset:1px;}
.tt-detail{padding:16px 18px 16px;overflow:visible;}
.tt-detail-top{display:flex;flex-direction:column;gap:6px;}
.tt-detail-crumbs{display:flex;align-items:center;gap:2px;flex-wrap:wrap;font-size:11.5px;color:var(--dsw-alias-label-tertiary);}
.tt-crumb{border:0;background:transparent;padding:1px 4px;border-radius:4px;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11.5px;cursor:pointer;max-width:280px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left;}
.tt-crumb:hover{color:var(--dsw-alias-button-info-fill,#3b82f6);text-decoration:underline;}
.tt-crumb:focus-visible{outline:2px solid var(--dsw-alias-button-info-fill,#3b82f6);outline-offset:1px;}
.tt-crumb-sep{color:var(--dsw-alias-label-tertiary);font-size:12px;}
.tt-detail-title{margin:0;font-size:22px;line-height:1.3;font-weight:650;letter-spacing:-.2px;word-break:break-word;}
.tt-detail-title.done{color:var(--dsw-alias-label-secondary);}
.tt-detail-meta{display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:12px;color:var(--dsw-alias-label-tertiary);}
.tt-status{display:inline-flex;align-items:center;gap:6px;height:22px;padding:0 9px;border-radius:999px;border:1px solid var(--dsw-alias-border-l1);background:color-mix(in srgb,var(--dsw-alias-label-primary) 3%,transparent);font-size:11.5px;font-weight:550;color:var(--dsw-alias-label-secondary);}
.tt-status.in_progress{color:var(--dsw-alias-button-info-fill,#3b82f6);border-color:color-mix(in srgb,var(--dsw-alias-button-info-fill,#3b82f6) 40%,transparent);}
.tt-status.completed{color:var(--dsw-alias-state-success-primary,#15803d);border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary,#15803d) 35%,transparent);}
.tt-detail-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:8px;}
.tt-detail-desc{margin:0;padding:0 16px 14px;font-size:13px;line-height:1.65;color:var(--dsw-alias-label-primary);white-space:pre-wrap;word-break:break-word;}
.tt-detail-empty{padding:0 16px 12px;font-size:12px;color:var(--dsw-alias-label-tertiary);}
.tt-detail-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(260px,320px);gap:14px;align-items:start;}
@media (max-width:900px){.tt-detail-grid{grid-template-columns:1fr;}}
.tt-childlist{display:flex;flex-direction:column;gap:2px;padding:2px 8px 10px;}
.tt-childrow{display:flex;align-items:center;gap:8px;width:100%;padding:6px 8px;border:0;border-radius:8px;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer;}
.tt-childrow:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);}
.tt-childrow:focus-visible{outline:2px solid var(--dsw-alias-button-info-fill,#3b82f6);outline-offset:-2px;}
.tt-childrow .tt-child-title{flex:1;min-width:0;font-size:12.5px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.tt-childrow .tt-child-status{font-size:11px;color:var(--dsw-alias-label-tertiary);white-space:nowrap;}
.tt-props{margin:0;padding:2px 16px 10px;display:flex;flex-direction:column;}
.tt-prop{display:flex;justify-content:space-between;align-items:baseline;gap:12px;padding:6px 0;border-bottom:1px solid color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent);font-size:12px;}
.tt-prop:last-child{border-bottom:0;}
.tt-prop dt{margin:0;color:var(--dsw-alias-label-tertiary);flex:none;}
.tt-prop dd{margin:0;text-align:right;color:var(--dsw-alias-label-primary);word-break:break-word;min-width:0;}
.tt-prop dd.warn{color:var(--dsw-alias-state-warn-primary,#b45309);}
.tt-prop dd.mono{font-family:ui-monospace,SFMono-Regular,monospace;font-size:11.5px;}
.tt-proplink{border:0;background:transparent;padding:0;color:var(--dsw-alias-button-info-fill,#3b82f6);font:inherit;font-size:12px;cursor:pointer;text-align:right;}
.tt-proplink:hover{text-decoration:underline;}
.tt-proplink:focus-visible{outline:2px solid var(--dsw-alias-button-info-fill,#3b82f6);outline-offset:1px;}
.tt-prop-actions{display:flex;gap:6px;flex-wrap:wrap;padding:0 16px 12px;}
.tt-composer-col{flex-direction:column;align-items:stretch;padding:0 16px 12px;}
.tt-composer-col .tt-input{width:100%;}
.tt-composer-row{display:flex;gap:6px;align-items:center;}
.tt-groups{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:0 0 12px;padding:2px 0;}
.tt-group-tab{display:inline-flex;align-items:center;height:32px;max-width:340px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary);transition:background .15s,border-color .15s,color .15s;overflow:hidden;}
.tt-group-tab:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);color:var(--dsw-alias-label-primary);}
.tt-group-tab.active{border-color:color-mix(in srgb,var(--dsw-alias-button-info-fill,#3b82f6) 55%,transparent);background:color-mix(in srgb,var(--dsw-alias-button-info-fill,#3b82f6) 14%,transparent);color:var(--dsw-alias-label-primary);}
.tt-g-select{display:inline-flex;align-items:center;gap:8px;height:100%;min-width:0;padding:0 4px 0 12px;border:0;border-radius:999px 0 0 999px;background:transparent;color:inherit;font:inherit;font-size:12.5px;cursor:pointer;}
.tt-g-select:focus-visible{outline:2px solid var(--dsw-alias-button-info-fill,#3b82f6);outline-offset:-2px;}
.tt-group-tab .tt-group-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:550;}
.tt-group-tab .tt-group-cnt{font-size:11px;color:var(--dsw-alias-label-tertiary);flex:none;font-variant-numeric:tabular-nums;}
.tt-group-tab.active .tt-group-cnt{color:var(--dsw-alias-button-info-fill,#3b82f6);}
.tt-group-off{flex:none;font-size:10px;line-height:16px;height:16px;padding:0 5px;border-radius:4px;background:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#b45309) 16%,transparent);color:var(--dsw-alias-state-warn-primary,#b45309);}
.tt-group-done{flex:none;font-size:10px;line-height:16px;height:16px;padding:0 5px;border-radius:4px;background:color-mix(in srgb,var(--dsw-alias-state-success-primary,#15803d) 14%,transparent);color:var(--dsw-alias-state-success-primary,#15803d);}
.tt-group-tab.stopped .tt-g-select{color:var(--dsw-alias-label-tertiary);}
.tt-g-toggle{display:inline-flex;align-items:center;justify-content:center;flex:none;height:22px;margin:0 5px 0 3px;padding:0 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;cursor:pointer;white-space:nowrap;}
.tt-g-toggle:hover:not(:disabled){color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);}
.tt-g-toggle:focus-visible{outline:2px solid var(--dsw-alias-button-info-fill,#3b82f6);outline-offset:1px;}
.tt-g-toggle:disabled{opacity:.4;cursor:not-allowed;}
.tt-group-tab.stopped .tt-g-toggle{border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary,#15803d) 45%,transparent);color:var(--dsw-alias-state-success-primary,#15803d);}
.tt-group-add{display:inline-flex;align-items:center;height:32px;padding:0 12px;border:1px dashed var(--dsw-alias-border-l2);border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12.5px;cursor:pointer;}
.tt-group-add:hover{color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-label-tertiary);}
.tt-group-add:focus-visible{outline:2px solid var(--dsw-alias-button-info-fill,#3b82f6);outline-offset:1px;}
.tt-group-new{display:flex;align-items:center;gap:6px;flex:1 1 100%;padding-top:2px;}
.tt-group-new .tt-input{flex:1 1 220px;max-width:360px;}

`

    function Btn(props) {
      const cls = 'tt-btn' + (props.sm ? ' tt-btn-sm' : '') + (props.primary ? ' tt-btn-primary' : '')
      return h('button', { type: 'button', className: cls, disabled: !!props.disabled, onClick: props.onClick, title: props.title }, props.children)
    }

    function Page(props) {
      const sessionId = props && props.sessionId ? String(props.sessionId) : null
      const side = !!sessionId
      const [roots, setRoots] = React.useState([])
      const [rootId, setRootId] = React.useState(null)
      const [data, setData] = React.useState(null)
      const [flash, setFlash] = React.useState(null)
      const [busy, setBusy] = React.useState(false)
      const [encourageText, setEncourageText] = React.useState('')
      const [deadlineInput, setDeadlineInput] = React.useState('')
      const [newSubject, setNewSubject] = React.useState('')
      const [newParent, setNewParent] = React.useState('')
      const [rootInput, setRootInput] = React.useState('')
      const [collapsed, setCollapsed] = React.useState({})
      const [panel, setPanel] = React.useState(null)
      const [detailId, setDetailId] = React.useState(null)
      const [detailDeadline, setDetailDeadline] = React.useState('')
      const [groupDraft, setGroupDraft] = React.useState('')
      const [groupOpen, setGroupOpen] = React.useState(false)
      const scrollRef = React.useRef(null)

      React.useEffect(() => { setDetailId(null); setDetailDeadline(''); setPanel(null); setGroupOpen(false); setGroupDraft('') }, [sessionId])
      React.useEffect(() => { const el = scrollRef.current; if (el && typeof el.scrollTo === 'function') el.scrollTo(0, 0) }, [detailId])

      const loadRoots = React.useCallback(async () => {
        try {
          const r = await api('roots', {})
          if (r.ok) setRoots(r.roots || [])
          else setFlash(r.code + ': ' + (r.message || ''))
        } catch (e) { setFlash(String(e)) }
      }, [])

      const loadStatus = React.useCallback(async (rid, sid) => {
        if (!rid && !sid) return
        try { const r = await api('status', sid ? { sessionId: sid } : { rootId: rid }); setData(r) } catch (e) { setData({ ok: false, code: 'network', message: String(e) }) }
      }, [])

      React.useEffect(() => { if (!side) loadRoots() }, [loadRoots, side])
      React.useEffect(() => { if (!side && !rootId && roots.length > 0) setRootId(roots[0].rootId) }, [roots, rootId, side])
      React.useEffect(() => {
        if (!rootId && !sessionId) return undefined
        const tickLoad = () => { if (sessionId) loadStatus(null, sessionId); else loadStatus(rootId) }
        tickLoad()
        const id = setInterval(tickLoad, 5000)
        return () => clearInterval(id)
      }, [rootId, sessionId, loadStatus])

      async function act(action, payload) {
        if (!rootId && !sessionId) return null
        setBusy(true)
        setFlash(null)
        try {
          const r = await api(action, { ...(sessionId ? { sessionId } : { rootId }), ...(payload || {}) })
          if (r && r.ok === false) setFlash((r.code || 'error') + ' — ' + (r.message || ''))
          else setFlash(null)
          await loadStatus(rootId, sessionId)
          return r
        } catch (e) { setFlash(String(e)); return null } finally { setBusy(false) }
      }

      async function groupCall(op, payload) {
        setBusy(true); setFlash(null)
        try {
          const r = await api('group', { ...(sessionId ? { sessionId } : { rootId }), op, ...(payload || {}) })
          if (r && r.ok === false) setFlash((r.code || 'error') + ' — ' + (r.message || ''))
          else setFlash(null)
          await loadStatus(rootId, sessionId)
          return r
        } catch (e) { setFlash(String(e)); return null } finally { setBusy(false) }
      }

      const t = i18n.t
      const now = Date.now()
      const d = data && typeof data === 'object' ? data : null
      const ok = d && d.ok !== false
      const tasks = ok && Array.isArray(d.tasks) ? d.tasks : []
      const counts = ok && d.counts ? d.counts : { total: 0, completed: 0, in_progress: 0, pending: 0 }
      const total = ok ? (d.total || 0) : 0
      const completed = counts.completed || 0
      const pct = total > 0 ? Math.round((completed / total) * 100) : 0
      const canWriteBoard = ok && d.teamEnabled !== false && d.rootOnline === true && !busy
      const canOverlay = ok && d.teamEnabled !== false && !busy

      const byId = {}
      tasks.forEach((x) => { byId[x.id] = x })
      const childrenMap = {}
      const topNodes = []
      for (const x of tasks) {
        const pid = x.parentId && byId[x.parentId] ? x.parentId : null
        if (pid) { (childrenMap[pid] = childrenMap[pid] || []).push(x) } else topNodes.push(x)
      }
      const byNumericId = (a, b) => String(a.id).localeCompare(String(b.id), undefined, { numeric: true })
      topNodes.sort(byNumericId)
      Object.keys(childrenMap).forEach((k) => { childrenMap[k] = childrenMap[k].slice().sort(byNumericId) })
      const statCache = {}
      function subStats(id) {
        if (statCache[id]) return statCache[id]
        const self = byId[id]
        let tot = self ? 1 : 0
        let done = self && self.status === 'completed' ? 1 : 0
        for (const c of (childrenMap[id] || [])) { const s2 = subStats(c.id); tot += s2.total; done += s2.completed }
        const r = { total: tot, completed: done }
        statCache[id] = r
        return r
      }
      const toggleNode = (id) => setCollapsed((prev) => { const n = { ...prev }; if (n[id]) delete n[id]; else n[id] = true; return n })
      const statusClass = (s) => (s === 'in_progress' ? 'in_progress' : s === 'completed' ? 'completed' : 'pending')
      const statusLabel = (s) => (s === 'in_progress' ? t('statActive') : s === 'completed' ? t('done') : s === 'pending' ? t('statPending') : String(s || '—'))
      const openDetail = (id) => { if (!id) return; setDetailId(id); setDetailDeadline(''); setPanel(null) }
      const closeDetail = () => { setDetailId(null); setDetailDeadline(''); setPanel(null) }

      const moreMenu = (x, opts) => {
        const afterDelete = () => { if (opts && opts.fromDetail) closeDetail() }
        const labeled = !!(opts && opts.labeled)
        return h('details', { className: 'tt-more' + (labeled ? ' tt-more-labeled' : ''), onClick: (e) => { if (e && e.stopPropagation) e.stopPropagation() } },
          h('summary', { title: t('moreActions') }, labeled ? (t('moreActions') + ' ▾') : '⋯'),
          h('div', { className: 'tt-menu' },
            ...((opts && Array.isArray(opts.moveGroups) && opts.moveGroups.length > 0) ? opts.moveGroups.map((g) => h('button', { key: 'mv-' + g.id, type: 'button', onClick: async () => { const r = await act('set', { op: 'set_group', task_id: x.id, group_id: g.id }); if (r && r.ok) { if (opts.fromDetail) closeDetail() } } }, t('groupMoved') + g.title)) : []),
            h('button', { type: 'button', disabled: !canWriteBoard, onClick: () => { const o = (typeof window !== 'undefined' && window.prompt) ? window.prompt('owner session id') : null; if (o) act('board', { op: 'reassign', taskId: x.id, ownerId: o.trim() }) } }, t('assign')),
            h('button', { type: 'button', disabled: !canWriteBoard, onClick: () => { const n = (typeof window !== 'undefined' && window.prompt) ? window.prompt('note (required)') : null; if (n && n.trim()) act('set', { op: 'force_complete', taskId: x.id, note: n.trim() }) } }, t('fcomplete')),
            h('button', { type: 'button', disabled: !canWriteBoard, onClick: async () => { const n = (typeof window !== 'undefined' && window.prompt) ? window.prompt('note (required)') : null; if (n && n.trim()) { const r = await act('set', { op: 'force_delete', taskId: x.id, note: n.trim() }); if (r && r.ok) afterDelete() } } }, t('fdel')),
            h('button', { type: 'button', className: 'danger', disabled: !canWriteBoard, onClick: async () => { const r = await act('board', { op: 'delete', taskId: x.id }); if (r && r.ok) afterDelete() } }, t('del')),
          ),
        )
      }

      const rootsSelect = h('div', { className: 'tt-rootpick' },
        h('span', null, t('roots')),
        h('select', { className: 'tt-select', value: rootId || '', onChange: (e) => setRootId(e.target.value) },
          roots.length === 0 ? h('option', { value: '' }, '—') : null,
          roots.map((r) => h('option', { key: r.rootId, value: r.rootId }, r.rootId)),
        ),
      )

      const header = h('header', { className: 'tt-bar' },
        h('div', { className: 'tt-brand' },
          h('div', { className: 'tt-logo' }, h(Icon, { size: 18 })),
          h('div', null,
            h('div', { className: 'tt-name' }, t('title'), h('small', null, 'v1')),
            h('div', { className: 'tt-tagline' }, t('tagline')),
          ),
        ),
        h('div', { className: 'tt-bar-right' },
          side
            ? h('div', { className: 'tt-rootpick' }, h('span', null, t('roots')), h('span', { className: 'tt-sid' }, (d && d.rootId) || sessionId || ''))
            : rootsSelect,
          h('button', { type: 'button', className: 'tt-iconbtn', title: t('refresh'), onClick: () => { if (!side) loadRoots(); if (side) loadStatus(null, sessionId); else loadStatus(rootId) } }, '↻'),
        ),
      )

      const quickOpen = h('div', { className: 'tt-quick' },
        h('input', { className: 'tt-input', value: rootInput, onChange: (e) => setRootInput(e.target.value), placeholder: t('rootIdPlaceholder') }),
        h(Btn, { sm: true, disabled: !rootInput.trim(), onClick: () => { const v = rootInput.trim(); if (v) setRootId(v) } }, t('openRoot')),
        h('span', { className: 'tt-tagline' }, t('criteria')),
      )

      const banners = []
      if (d && d.ok === false) banners.push(h('div', { key: 'err', className: 'tt-banner tt-banner-err' }, t('errorBanner') + ' · ' + (d.code || '') + ' ' + (d.message || '')))
      if (ok && d.teamEnabled === false) banners.push(h('div', { key: 'off', className: 'tt-banner tt-banner-warn' },
        t('teamOffBanner') + ' ',
        h(Btn, { sm: true, disabled: busy || !d.rootOnline, onClick: () => act('enable_team', {}) }, t('enableTeam'))))
      if (ok && d.rootOnline === false) banners.push(h('div', { key: 'offline', className: 'tt-banner tt-banner-warn' }, t('offlineBanner')))
      if (flash) banners.push(h('div', { key: 'flash', className: 'tt-banner tt-banner-err' }, flash))

      const groupsList = ok && Array.isArray(d.groups) ? d.groups : []
      const activeGid = (ok && d.activeGroupId) || null
      const submitNewGroup = async () => {
        const title = groupDraft.trim()
        if (!title) return
        const r = await groupCall('start', { title })
        if (r && r.ok) { setGroupDraft(''); setGroupOpen(false); setDetailId(null); setPanel(null) }
      }
      const activeGroupObj = ok && groupsList.length > 0 ? (groupsList.find((g) => g.id === (d.groupId || activeGid)) || {}) : {}
      const groupAllDone = !!activeGroupObj.allDone
      const groupStopped = !!activeGroupObj.stopped && !groupAllDone
      const toggleGroup = (g) => { if (!busy) groupCall(g.stopped ? 'resume' : 'pause', { id: g.id }) }
      const groupsBar = ok && groupsList.length > 0 ? h('nav', { className: 'tt-groups', 'aria-label': t('groups') },
        groupsList.map((g) => h('div', { key: g.id, className: 'tt-group-tab' + (g.active ? ' active' : '') + (g.stopped ? ' stopped' : '') },
          h('button', {
            type: 'button', className: 'tt-g-select', title: (g.description ? g.description + ' · ' : '') + g.id,
            'aria-pressed': g.active ? 'true' : 'false',
            onClick: () => { if (!g.active && !busy) { setDetailId(null); setPanel(null); groupCall('select', { id: g.id }) } },
          },
            h('span', { className: 'tt-group-name' }, g.title),
            g.allDone ? h('span', { className: 'tt-group-done' }, t('allDone')) : (g.stopped ? h('span', { className: 'tt-group-off' }, t('stoppedShort')) : null),
            h('span', { className: 'tt-group-cnt' }, (g.counts ? g.counts.completed : 0) + '/' + (g.total || 0)),
          ),
          g.allDone ? null : h('button', {
            type: 'button', className: 'tt-g-toggle', disabled: busy,
            title: g.stopped ? t('startGroupTip') : t('stopGroupTip'),
            'aria-label': (g.stopped ? t('startGroup') : t('stopGroup')) + ': ' + g.title,
            onClick: (e) => { if (e && e.stopPropagation) e.stopPropagation(); toggleGroup(g) },
          }, g.stopped ? t('startShort') : t('stopShort')),
        )),
        h('button', { type: 'button', className: 'tt-group-add', disabled: busy, onClick: () => setGroupOpen((v) => !v) }, '＋ ' + t('newGroup')),
        groupOpen ? h('div', { className: 'tt-group-new' },
          h('input', { className: 'tt-input', value: groupDraft, autoFocus: true, maxLength: 120, placeholder: t('groupTitlePlaceholder'), 'aria-label': t('groupTitlePlaceholder'), onChange: (e) => setGroupDraft(e.target.value), onKeyDown: (e) => { if (e && e.key === 'Enter') submitNewGroup(); if (e && e.key === 'Escape') setGroupOpen(false) } }),
          h(Btn, { sm: true, primary: true, disabled: busy || !groupDraft.trim(), onClick: submitNewGroup }, '＋ ' + t('newGroup')),
          h(Btn, { sm: true, onClick: () => { setGroupOpen(false); setGroupDraft('') } }, t('cancel')),
        ) : null,
      ) : null

      const hero = ok ? h('section', { className: 'tt-hero' },
        h('div', { className: 'tt-hero-main' },
          h('div', { className: 'tt-pct' }, String(pct), h('small', null, '%')),
          h('div', { className: 'tt-hero-progress' },
            h('div', { className: 'tt-hero-lbl' },
              h('span', null, t('progress')),
              h('b', null, completed + ' / ' + total + ' ' + t('completedOf')),
            ),
            h('div', { className: 'tt-bar-track' }, h('div', { className: 'tt-bar-fill', style: { width: pct + '%' } })),
            h('div', { className: 'tt-hero-sub' },
              total + ' ' + t('tasks') + ' · ' + (counts.in_progress || 0) + ' ' + t('statActive') + ' · ' + (counts.pending || 0) + ' ' + t('statPending')),
          ),
          h('div', { className: 'tt-hero-side' },
            h('div', { className: 'tt-stat' },
              h('span', { className: 'k' }, t('deadline')),
              h('span', { className: 'v' }, d.tree && d.tree.deadlineAt ? fmtRemain(d.tree.deadlineAt, now) : t('none')),
            ),
            h('div', { className: 'tt-stat' },
              h('span', { className: 'k' }, t('lastSync')),
              h('span', { className: 'v' }, (d.staleSeconds === 0 || d.staleSeconds === undefined) ? t('justNow') : d.staleSeconds + ' ' + t('secondsAgo')),
            ),
            h('div', { className: 'tt-stat' },
              h('span', { className: 'k' }, ' '),
              h('span', { className: 'v ' + (groupStopped || (d.remindersPaused && !groupAllDone) ? 'warn' : 'good') }, groupAllDone ? t('allDone') : groupStopped ? t('stopped') : d.remindersPaused ? t('remindersPaused') : t('remindersOn')),
            ),
          ),
        ),
        h('div', { className: 'tt-actrow' },
          h('input', { className: 'tt-input tt-grow', value: encourageText, disabled: groupStopped || groupAllDone, onChange: (e) => setEncourageText(e.target.value), placeholder: groupAllDone ? t('encourageDone') : groupStopped ? t('encourageStopped') : t('encouragePlaceholder') }),
          h(Btn, { primary: true, disabled: busy || groupStopped || groupAllDone, onClick: async () => { await act('encourage', { text: encourageText }); setEncourageText('') } }, t('encourage')),
          groupAllDone ? null : h(Btn, { disabled: !canOverlay || groupStopped, title: groupStopped ? t('stopped') : '', onClick: () => act('set', { op: d.remindersPaused ? 'resume_reminders' : 'pause_reminders', expected_revision: d.tree.revision }) }, d.remindersPaused ? t('resume') : t('pause')),
          groupAllDone ? null : h(Btn, { primary: groupStopped, disabled: busy, title: groupStopped ? t('startGroupTip') : t('stopGroupTip'), onClick: () => { if (!busy) groupCall(groupStopped ? 'resume' : 'pause', { id: d.groupId || d.activeGroupId }) } }, groupStopped ? t('startGroup') : t('stopGroup')),
        ),
      ) : null

      const renderNode = (x) => {
        const kids = childrenMap[x.id] || []
        const open = !collapsed[x.id]
        const st = kids.length ? subStats(x.id) : null
        return h('li', { key: x.id, className: 'tt-node' },
          h('div', { className: 'tt-task', onClick: () => openDetail(x.id) },
            h('span', { className: 'tt-task-lead' },
              kids.length
                ? h('button', { type: 'button', className: 'tt-caret', 'aria-label': (open ? 'collapse ' : 'expand ') + x.id, onClick: (e) => { if (e && e.stopPropagation) e.stopPropagation(); toggleNode(x.id) } }, open ? '▾' : '▸')
                : h('span', { className: 'tt-caret tt-caret-empty' }),
              h('span', { className: 'tt-dot ' + statusClass(x.status) }),
            ),
            h('div', { className: 'tt-task-main' },
              h('div', { className: 'tt-task-line' },
                h('button', { type: 'button', className: 'tt-task-link' + (x.status === 'completed' ? ' done' : ''), title: t('openDetail'), onClick: (e) => { if (e && e.stopPropagation) e.stopPropagation(); openDetail(x.id) } }, x.subject),
                h('code', { className: 'tt-id' }, x.id),
                x.orphaned ? h('span', { className: 'tt-badge warn' }, t('orphaned')) : null,
                x.status === 'pending' && x.ready === false && !x.orphaned ? h('span', { className: 'tt-badge' }, t('blocked')) : null,
                kids.length ? h('span', { className: 'tt-badge' }, t('subtree') + ' ' + st.completed + '/' + st.total) : null,
              ),
              h('div', { className: 'tt-meta' },
                h('span', null, x.status + (x.status === 'completed' ? ' · ' + t('done') : '')),
                x.dueAt ? h('span', null, '⏱ ' + fmtTime(x.dueAt)) : null,
                x.notesCount ? h('span', null, x.notesCount + ' ' + t('notesCount')) : null,
                kids.length ? h('span', null, kids.length + ' ' + t('children')) : null,
              ),
            ),
            h('div', { className: 'tt-task-actions', onClick: (e) => { if (e && e.stopPropagation) e.stopPropagation() } },
              x.status === 'pending' ? h(Btn, { sm: true, disabled: !canWriteBoard, onClick: () => act('board', { op: 'claim', taskId: x.id }) }, t('claim')) : null,
              x.status === 'in_progress' ? h(Btn, { sm: true, primary: true, disabled: !canWriteBoard, onClick: () => act('board', { op: 'complete', taskId: x.id }) }, t('complete')) : null,
              moreMenu(x),
            ),
          ),
          kids.length && open ? h('ul', { className: 'tt-children' }, kids.map(renderNode)) : null,
        )
      }

      const taskPanel = ok ? h('section', { className: 'tt-card tt-tasks' },
        h('div', { className: 'tt-card-head' },
          h('h2', null, t('tasks'), h('span', { className: 'tt-count' }, String(total))),
          h('div', { className: 'tt-head-actions' },
            h(Btn, { sm: true, disabled: !canWriteBoard, onClick: () => setPanel(panel === 'task' ? null : 'task') }, '＋ ' + t('newTask')),
            h(Btn, { sm: true, disabled: !canOverlay, onClick: () => setPanel(panel === 'deadline' ? null : 'deadline') }, t('setDeadline')),
          ),
        ),
        panel === 'task' ? h('div', { className: 'tt-composer' },
          h('input', { className: 'tt-input', value: newSubject, onChange: (e) => setNewSubject(e.target.value), placeholder: t('newTaskPlaceholder') }),
          h('input', { className: 'tt-input tt-w120', value: newParent, onChange: (e) => setNewParent(e.target.value), placeholder: t('parentPlaceholder') }),
          h(Btn, { sm: true, primary: true, disabled: !canWriteBoard || !newSubject.trim(), onClick: async () => { const r = await act('board', { op: 'create', subject: newSubject, parent_id: newParent.trim() || undefined }); if (r && r.ok) { setNewSubject(''); setNewParent(''); setPanel(null) } } }, t('add')),
          h(Btn, { sm: true, onClick: () => setPanel(null) }, t('cancel')),
        ) : null,
        panel === 'deadline' ? h('div', { className: 'tt-composer' },
          h('input', { className: 'tt-input', type: 'datetime-local', value: deadlineInput, onChange: (e) => setDeadlineInput(e.target.value), 'aria-label': t('chooseDeadline') }),
          h(Btn, { sm: true, primary: true, disabled: !canOverlay || !deadlineInput, onClick: async () => { const ms = Date.parse(deadlineInput); if (Number.isFinite(ms)) { const r = await act('set', { op: 'set_deadline', deadline_at: ms, expected_revision: d.tree.revision }); if (r && r.ok) setPanel(null) } } }, t('setDeadline')),
          h(Btn, { sm: true, onClick: () => setPanel(null) }, t('cancel')),
        ) : null,
        tasks.length === 0 ? h('div', { className: 'tt-empty' }, t('noTasks')) :
          h('ul', { className: 'tt-tree' }, topNodes.map(renderNode)),
        d.hasMore ? h('div', { className: 'tt-empty' }, t('more') + ' (+' + Math.max(0, total - tasks.length) + ')') : null,
      ) : null

      const notesCard = ok ? h('section', { className: 'tt-card' },
        h('div', { className: 'tt-card-head' }, h('h2', null, t('notes'), h('span', { className: 'tt-count' }, String(d.notesTotal || 0)))),
        (!d.notes || d.notes.length === 0) ? h('div', { className: 'tt-empty' }, t('noNotes')) :
          h('div', { className: 'tt-list' }, d.notes.slice(0, 30).map((n) => h('div', { key: n.id, className: 'tt-item' },
            h('span', { className: 'tt-pill ' + (n.kind || '') }, n.kind || 'note'),
            h('div', { className: 'tt-item-main' },
              h('div', { className: 'tt-item-text' }, n.text),
              h('div', { className: 'tt-item-meta' }, (n.taskId ? n.taskId + ' · ' : '') + String(n.author || '').slice(-10) + ' · ' + fmtTime(n.createdAt)),
            ),
          ))),
      ) : null

      const nudgesCard = ok ? h('section', { className: 'tt-card' },
        h('div', { className: 'tt-card-head' }, h('h2', null, t('nudges'), h('span', { className: 'tt-count' }, String((d.nudges || []).length)))),
        (!d.nudges || d.nudges.length === 0) ? h('div', { className: 'tt-empty' }, t('noNudges')) :
          h('div', { className: 'tt-list' }, d.nudges.slice(0, 16).map((n) => h('div', { key: n.id, className: 'tt-item' },
            h('span', { className: 'tt-pill ' + (n.kind || '') }, n.kind === 'human_encourage' ? 'encourage' : (n.kind || 'nudge')),
            h('div', { className: 'tt-item-main' },
              h('div', { className: 'tt-item-text' }, String(n.text || '').slice(0, 300)),
              h('div', { className: 'tt-item-meta' }, n.status + ' · ' + fmtTime(n.at) + (n.attempts > 1 ? ' · attempts ' + n.attempts : '')),
            ),
          ))),
      ) : null

      const renderNotFound = () => h('section', { className: 'tt-card tt-empty-state' },
        h('div', { style: { padding: '0 18px' } },
          h('h2', null, t('notFoundTitle')),
          h('p', null, t('notFoundBody')),
          h('div', { style: { marginTop: '10px' } }, h(Btn, { sm: true, onClick: closeDetail }, t('backToTree'))),
        ),
      )

      const renderDetail = (x) => {
        const otherGroups = (d.groups || []).filter((g) => g.id !== d.groupId && g.id !== activeGid)
        const curGroup = (d.groups || []).find((g) => g.id === d.groupId) || null
        const kids = childrenMap[x.id] || []
        const st = kids.length ? subStats(x.id) : null
        const anc = []
        const seen = {}
        let cur = byId[x.parentId]
        while (cur && !seen[cur.id]) { seen[cur.id] = true; anc.unshift(cur); cur = byId[cur.parentId] }
        const deps = (x.blockedBy || []).map((id) => ({ id, task: byId[id] || null }))
        const xnotes = (d.notes || []).filter((n) => n.taskId === x.id)
        const xnudges = (d.nudges || []).filter((n) => n.taskId === x.id)
        const canClaim = x.status === 'pending'
        const canComplete = x.status === 'in_progress'
        const deadlineOpen = panel === 'taskdeadline'

        const meta = [
          h('span', { key: 'st', className: 'tt-status ' + statusClass(x.status) }, h('span', { className: 'tt-dot ' + statusClass(x.status) }), statusLabel(x.status)),
          h('code', { key: 'id', className: 'tt-id' }, x.id),
          x.orphaned ? h('span', { key: 'orph', className: 'tt-badge warn' }, t('orphaned')) : null,
          canClaim && x.ready === false && !x.orphaned ? h('span', { key: 'blk', className: 'tt-badge' }, t('blocked')) : null,
          kids.length ? h('span', { key: 'sub', className: 'tt-badge' }, t('subtree') + ' ' + st.completed + '/' + st.total) : null,
          x.dueAt ? h('span', { key: 'due' }, '⏱ ' + fmtTime(x.dueAt)) : null,
          x.notesCount ? h('span', { key: 'nt' }, x.notesCount + ' ' + t('notesCount')) : null,
        ]

        const head = h('section', { className: 'tt-card tt-detail' },
          h('div', { className: 'tt-detail-top' },
            anc.length ? h('div', { className: 'tt-detail-crumbs' }, anc.map((a, i) => h(React.Fragment, { key: a.id },
              i > 0 ? h('span', { key: 'sep', className: 'tt-crumb-sep' }, '›') : null,
              h('button', { type: 'button', className: 'tt-crumb', title: t('openDetail'), onClick: () => openDetail(a.id) }, a.subject),
            ))) : null,
            h('h1', { className: 'tt-detail-title' + (x.status === 'completed' ? ' done' : '') }, x.subject),
            h('div', { className: 'tt-detail-meta' }, meta),
            h('div', { className: 'tt-detail-actions' },
              canClaim ? h(Btn, { primary: true, disabled: !canWriteBoard, onClick: () => act('board', { op: 'claim', taskId: x.id }) }, t('claim')) : null,
              canComplete ? h(Btn, { primary: true, disabled: !canWriteBoard, onClick: () => act('board', { op: 'complete', taskId: x.id }) }, t('complete')) : null,
              moreMenu(x, { fromDetail: true, labeled: true, moveGroups: otherGroups }),
            ),
          ),
        )

        const descCard = h('section', { className: 'tt-card' },
          h('div', { className: 'tt-card-head' }, h('h2', null, t('description'))),
          (x.description && String(x.description).trim())
            ? h('p', { className: 'tt-detail-desc' }, x.description)
            : h('div', { className: 'tt-detail-empty' }, t('noDescription')),
        )

        const kidsCard = kids.length ? h('section', { className: 'tt-card' },
          h('div', { className: 'tt-card-head' }, h('h2', null, t('subtasks'), h('span', { className: 'tt-count' }, String(kids.length)))),
          h('div', { className: 'tt-childlist' }, kids.map((c) => h('button', { key: c.id, type: 'button', className: 'tt-childrow', onClick: () => openDetail(c.id) },
            h('span', { className: 'tt-dot ' + statusClass(c.status) }),
            h('span', { className: 'tt-child-title' }, c.subject),
            h('code', { className: 'tt-id' }, c.id),
            h('span', { className: 'tt-child-status' }, statusLabel(c.status)),
          ))),
        ) : null

        const depsCard = deps.length ? h('section', { className: 'tt-card' },
          h('div', { className: 'tt-card-head' }, h('h2', null, t('dependencies'), h('span', { className: 'tt-count' }, String(deps.length)))),
          h('div', { className: 'tt-childlist' }, deps.map(({ id, task: dt }) => dt
            ? h('button', { key: id, type: 'button', className: 'tt-childrow', onClick: () => openDetail(dt.id) },
                h('span', { className: 'tt-dot ' + statusClass(dt.status) }),
                h('span', { className: 'tt-child-title' }, dt.subject),
                h('code', { className: 'tt-id' }, dt.id),
                h('span', { className: 'tt-child-status' }, statusLabel(dt.status)),
              )
            : h('div', { key: id, className: 'tt-childrow', style: { cursor: 'default' } },
                h('span', { className: 'tt-dot' }),
                h('span', { className: 'tt-child-title' }, id),
              ),
          )),
        ) : null

        const notesTaskCard = h('section', { className: 'tt-card' },
          h('div', { className: 'tt-card-head' }, h('h2', null, t('notes'), h('span', { className: 'tt-count' }, String(x.notesCount || xnotes.length)))),
          xnotes.length === 0 ? h('div', { className: 'tt-empty' }, t('noTaskNotes')) :
            h('div', { className: 'tt-list' }, xnotes.map((n) => h('div', { key: n.id, className: 'tt-item' },
              h('span', { className: 'tt-pill ' + (n.kind || '') }, n.kind || 'note'),
              h('div', { className: 'tt-item-main' },
                h('div', { className: 'tt-item-text' }, n.text),
                h('div', { className: 'tt-item-meta' }, String(n.author || '').slice(-10) + ' · ' + fmtTime(n.createdAt)),
              ),
            ))),
        )

        const nudgesTaskCard = xnudges.length ? h('section', { className: 'tt-card' },
          h('div', { className: 'tt-card-head' }, h('h2', null, t('taskNudges'), h('span', { className: 'tt-count' }, String(xnudges.length)))),
          h('div', { className: 'tt-list' }, xnudges.map((n) => h('div', { key: n.id, className: 'tt-item' },
            h('span', { className: 'tt-pill ' + (n.kind || '') }, n.kind === 'human_encourage' ? 'encourage' : (n.kind || 'nudge')),
            h('div', { className: 'tt-item-main' },
              h('div', { className: 'tt-item-text' }, String(n.text || '').slice(0, 300)),
              h('div', { className: 'tt-item-meta' }, n.status + ' · ' + fmtTime(n.at) + (n.attempts > 1 ? ' · attempts ' + n.attempts : '')),
            ),
          ))),
        ) : null

        const propRow = (label, value, cls) => h('div', { className: 'tt-prop' }, h('dt', null, label), h('dd', { className: cls || '' }, value))
        const propsCard = h('section', { className: 'tt-card' },
          h('div', { className: 'tt-card-head' }, h('h2', null, t('props'))),
          h('dl', { className: 'tt-props' },
            propRow(t('groupLabel'), curGroup ? curGroup.title : (d.groupId || '—')),
            propRow(t('status'), statusLabel(x.status)),
            propRow(t('due'), x.dueAt ? fmtTime(x.dueAt) : '—'),
            propRow(t('ready'), canClaim ? (x.ready === false && !x.orphaned ? t('readyBlocked') : t('readyYes')) : '—', canClaim && x.ready === false ? 'warn' : ''),
            propRow(t('parentTask'), x.parentId && byId[x.parentId]
              ? h('button', { type: 'button', className: 'tt-proplink', onClick: () => openDetail(x.parentId) }, byId[x.parentId].subject)
              : (x.parentId ? x.parentId : '—')),
            propRow(t('subtree'), kids.length ? st.completed + ' / ' + st.total : '—'),
            propRow(t('writeScopes'), (x.writeScopes || []).length ? (x.writeScopes || []).join(', ') : '—', (x.writeScopes || []).length ? 'mono' : ''),
            (x.writeScopeWarnings || []).length ? propRow(t('writeScopeWarnings'), (x.writeScopeWarnings || []).join('; '), 'warn') : null,
            propRow(t('revision'), String(x.revision ?? '—')),
          ),
          (canOverlay || x.dueAt) ? h('div', { className: 'tt-prop-actions' },
            canOverlay ? h(Btn, { sm: true, disabled: busy, onClick: () => setPanel(deadlineOpen ? null : 'taskdeadline') }, t('setDeadline')) : null,
            canOverlay && x.dueAt ? h(Btn, { sm: true, disabled: busy, onClick: async () => { const r = await act('set', { op: 'clear_deadline', task_id: x.id, expected_revision: d.tree.revision }); if (r && r.ok) setPanel(null) } }, t('clearDeadline')) : null,
          ) : null,
          deadlineOpen ? h('div', { className: 'tt-composer tt-composer-col' },
            h('input', { className: 'tt-input', type: 'datetime-local', value: detailDeadline, onChange: (e) => setDetailDeadline(e.target.value), 'aria-label': t('chooseDeadline') + ' · ' + x.id }),
            h('div', { className: 'tt-composer-row' },
              h(Btn, { sm: true, primary: true, disabled: !canOverlay || !detailDeadline, onClick: async () => { const ms = Date.parse(detailDeadline); if (Number.isFinite(ms)) { const r = await act('set', { op: 'set_deadline', task_id: x.id, deadline_at: ms, expected_revision: d.tree.revision }); if (r && r.ok) { setPanel(null); setDetailDeadline('') } } } }, t('setDeadline')),
              h(Btn, { sm: true, onClick: () => setPanel(null) }, t('cancel')),
            ),
          ) : null,
        )

        return h(React.Fragment, null,
          h('div', { className: 'tt-backrow' }, h('button', { type: 'button', className: 'tt-back', onClick: closeDetail }, t('backToTree'))),
          head,
          h('div', { className: 'tt-detail-grid' },
            h('div', null, descCard, kidsCard, depsCard, notesTaskCard, nudgesTaskCard),
            h('div', null, propsCard),
          ),
        )
      }

      const foot = h('div', { className: 'tt-foot' },
        h('span', null, 'TeamBoard v1'),
        h('span', null, rootId || ''),
        h('span', null, '/api/teamboard'),
      )

      const emptyState = (!side) && (!d || d.ok === false) && roots.length === 0
        ? h('section', { className: 'tt-card tt-empty-state' },
          h('div', { style: { padding: '0 18px' } },
            h('h2', null, t('emptyTitle')),
            h('p', null, t('empty')),
          ))
        : null

      const detailTask = detailId ? (byId[detailId] || null) : null
      const body = !d ? h('div', { className: 'tt-empty' }, t('loading'))
        : h(React.Fragment, null,
          groupsBar,
          detailId
            ? h(React.Fragment, null, detailTask ? renderDetail(detailTask) : renderNotFound())
            : h(React.Fragment, null,
              hero,
              h('div', { className: 'tt-grid' },
                h('div', null, taskPanel),
                h('div', null, notesCard, nudgesCard),
              ),
            ),
          foot,
        )

      return h('div', { className: 'tt-page' + (side ? ' tt-side' : ''), 'data-conversation-composer-overlay': '' },
        h('style', null, CSS),
        h('div', { className: 'tt-scroll', ref: scrollRef },
          h('div', { className: 'tt-inner' },
            header,
            side ? null : quickOpen,
            banners,
            emptyState,
            body,
          ),
        ),
      )
    }

    return {
      name: 'teamboard-client',
      inject: ['slots', 'locale'],
      apply(ctx) {
        let label = 'TeamBoard'
        try {
          if (ctx.locale && typeof ctx.locale.register === 'function') {
            for (const [lang, dict] of [['zh', zh], ['en', en]]) {
              try { ctx.locale.register(NS, lang, dict) } catch (e) {}
            }
            const tt = ctx.locale.bind(NS)
            i18n.t = tt
            label = tt('panel') || label
          }
        } catch (e) {}
        try {
          const loc = ctx.locale && ctx.locale.current ? (ctx.locale.current() || 'zh') : 'zh'
          i18n.lang = String(loc).toLowerCase().startsWith('en') ? 'en' : 'zh'
        } catch (e) {}

        try {
          ctx.slots.inject('conversation.view', () => ctx.slots.register({
            name: 'conversation.view',
            id: 'teamboard',
            order: 20,
            label: () => i18n.t('tabLabel'),
            locale: NS,
          }, Page))
        } catch (e) {}
      },
    }
  },
})
