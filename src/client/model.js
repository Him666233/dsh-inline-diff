/**
 * 卡片模型推导：把一次工具调用 block（加上 Host 执行快照，或回退到 Host 记录的
 * 展示差异块）归一成内联卡片与放大弹窗共享的展示模型。
 *
 * 职责：这是“原始会话数据 → 渲染模型”的唯一入口，负责：
 *   - 两种 block 形状（运行中 `StartedToolCall` / `PreparingToolCall`、已落定
 *     `ToolResultNode`）的归一（deriveCall）；
 *   - 工具名、标题 key、操作类型（新建/更新/覆盖）的判定；
 *   - 三类数据源的选择与降级：精确执行快照 → 元数据差异块 → 调用参数预览；
 *   - 预算判断（物化/对齐）与对应 notice（超大文件、粗对齐、历史回放、
 *     无快照工具、行号待定等），供卡片与弹窗给出可读说明。
 *
 * 依赖：./diff.js（内容切分、预算测量、LCS 对齐、差异块定位、行号挂接）、
 * 以及宿主提供的 block 形状。本模块不访问网络/DOM，可在 Node 单测中直接调用。
 *
 * 输入输出：
 *   - 输入：buildCardModel({ block, toolName, cwd, home, snapshot, fileText,
 *     loading })；snapshot 来自 Host API（可能为 null），fileText 为当前文件
 *     文本（历史回放定位行号用，可能为 null）。
 *   - 输出：统一形状的模型 { toolName, titleKey, callId, filePath,
 *     absolutePath, operation, status, source, diff, notice, errorMessage,
 *     loading, parentCallId }；status 取值 preparing / running / ok / nochange /
 *     error / empty，source 取值 snapshot / located / meta / args / preview。
 *
 * 失败与回退（README「多级回退与容错」）：
 *   1. 修改前全文：Host 执行快照（精确）→ 元数据差异块 + 当前文件定位行号 →
 *      差异块 + “行号待定/不保存执行快照”说明；
 *   2. 超大文件：完整 diff → 差异块模式（notice huge/lines）→ 退化模型
 *      （notice truncated，不渲染逐行内容，页面不冻结）；
 *   3. 任何字段形状异常（argsRaw 不是 JSON、meta.diffs 残缺、快照缺 after）
 *      都按“不可用”跳过，绝不抛错——卡片最坏只显示“没有可展示的差异”。
 */
import {
  ALIGN_MAX_CELLS,
  ALIGN_MAX_SIDE_LINES,
  contentLines,
  diffFromMeta,
  diffText,
  displayPath,
  exceedsMaterializationBudget,
  fragmentDiff,
  joinPath,
  measureTextBudget,
  narrowDiffs,
} from './diff.js'

/** 本插件以差异卡片形式接管的文件修改工具（index.jsx 用它注册 keyed 视图）。 */
export const MUTATION_TOOLS = ['edit', 'write', 'str_replace_editor', 'apply_patch']

/**
 * 把工具调用的原始参数解析成对象；不是合法 JSON 对象时返回 null。
 *
 * 边界：空串 / 非字符串 / 数组 / null / 标量 / 坏 JSON 一律 null。参数解析失败
 * 不算异常：运行中预览只是不显示，失败归因交给 tool-status.js 的后备规则。
 *
 * @param {unknown} raw - `call.argsRaw`
 * @returns {object|null}
 */
export function parseArgs(raw) {
  if (typeof raw !== 'string' || raw === '') return null
  try {
    const parsed = JSON.parse(raw)
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null
  } catch {
    return null
  }
}

/**
 * 把 DSH 0.4.0 工具 block 上的惰性参数视图（PartialArguments）物化成普通对象。
 *
 * 0.4.0 起 ToolResultNode / StartedToolCall / PreparingToolCall 都带 `args`
 * 惰性读取器：`keys()` 列出已出现的顶层字段，`value(key)` 取该字段的值（未完成
 * 或非法时返回 undefined）。流式准备阶段可能只有部分字段，这里尽力而为，
 * 不调用任何会抛错的方法；读不到/形状不符返回 null，由调用方回退 argsRaw。
 *
 * @param {unknown} view
 * @returns {object|null}
 */
function materializeLazyArgs(view) {
  if (view === null || typeof view !== 'object') return null
  if (typeof view.keys !== 'function' || typeof view.value !== 'function') return null
  try {
    const keys = view.keys()
    if (!Array.isArray(keys)) return null
    const out = {}
    let count = 0
    for (const key of keys) {
      if (typeof key !== 'string') continue
      let value
      try {
        value = view.value(key)
      } catch {
        value = undefined
      }
      // PartialArguments.value(key) 按设计只返回非字符串的 JSON 值（字符串字段
      // 返回 undefined，避免为展示摘要物化整个字符串）；字符串必须经 text(key)
      // 读取，否则 write 的 content、edit 的 old_string/new_string、apply_patch
      // 的 patch 全部会丢失。
      if (value === undefined && typeof view.text === 'function') {
        try {
          const text = view.text(key)
          if (typeof text === 'string') value = text
        } catch {
          // 单个字段读取失败只跳过该字段，不影响其它参数。
        }
      }
      if (value === undefined) continue
      out[key] = value
      count += 1
      if (count >= 1000) break
    }
    return out
  } catch {
    return null
  }
}

/**
 * 从已解析参数里取一个字符串字段。
 * @param {object|null} args
 * @param {string} key
 * @returns {string|undefined} 非字符串时 undefined（调用方用 ?? 走下一候选）。
 */
function stringArg(args, key) {
  if (args === null) return undefined
  const value = args[key]
  return typeof value === 'string' ? value : undefined
}

/* =========================================================================
 * 一、共享文本小工具（从 JSX 层收敛上来的纯函数）
 * ====================================================================== */

/**
 * 第一行文本（不含换行符本身）。
 *
 * 为什么共享：卡片摘要（命令/描述的首行）、错误摘要、参数摘要都要“只取第一行”，
 * 之前三处各写了一遍（model.js 的 errorMessage、enhanced-shell.jsx 的
 * firstLine、enhanced-tools.jsx 的 clampSummary）。这里统一成不 trim 的纯函数，
 * 需要 trim 的调用方自己 trim，保持各处原有输出（有的要保留行内空格）。
 *
 * @param {unknown} text
 * @returns {string} 非字符串返回空串；无换行时原样返回。
 */
export function firstLine(text) {
  if (typeof text !== 'string' || text === '') return ''
  const newline = text.indexOf('\n')
  return newline === -1 ? text : text.slice(0, newline)
}

/**
 * 从工具错误的 `error` 信息里取一条可读原因。
 *
 * 优先级 reason（最具体）→ code（稳定错误码）→ name（错误类型名）；都取不到
 * 时返回空串。为什么共享：enhanced-shell / enhanced-tools 的 OUT 文本与
 * model.js 的错误摘要用的是同一套规则，集中一处避免三份实现漂移。
 *
 * @param {unknown} info - `call.error`，允许 null / 非对象。
 * @returns {string} 可读原因，或空串。
 */
export function errorReason(info) {
  if (info === null || typeof info !== 'object') return ''
  if (typeof info.reason === 'string') return info.reason
  if (typeof info.code === 'string') return info.code
  if (typeof info.name === 'string') return info.name
  return ''
}

/**
 * 把一次工具调用的 content 块拼成展示文本（OUT 段/结果摘要用）。
 *
 * 规则（与 1.2.x 的 resultText / outputText 保持一致）：
 *   - `{ type:'text', text }` → 原文；
 *   - `{ type:'image' }` → 传入的占位标记（图片没有可展示的文本）；
 *   - 其它带 type 的块 → JSON 美化字符串（未知结果类型也尽量让用户看到内容）；
 *   - 没有文本块且调用失败时 → 错误原因（不吞错，至少显示失败原因）。
 *
 * 为什么共享：enhanced-shell.jsx 与 enhanced-tools.jsx 各有一份几乎相同的实现，
 * 唯一区别是图片占位（命令行的图片结果不需要 IN/OUT 标记，通用工具需要按插件
 * 语言显示 `[图片]`）。用可选参数表达这一差异，其余行为逐字保持。
 *
 * @param {object} call - deriveCall(block) 的结果。
 * @param {string} [imageMarker] - 图片块的占位文本；不传时按未知块 JSON 展示。
 * @returns {string} 以换行连接的展示文本；永不为 null。
 */
export function contentText(call, imageMarker) {
  const parts = []
  const blocks = call !== null && typeof call === 'object' && Array.isArray(call.content) ? call.content : []
  for (const part of blocks) {
    if (part === null || typeof part !== 'object') continue
    if (part.type === 'text' && typeof part.text === 'string') parts.push(part.text)
    else if (part.type === 'image' && typeof imageMarker === 'string') parts.push(imageMarker)
    else if (part.type !== undefined) parts.push(JSON.stringify(part, null, 2))
  }
  if (parts.length === 0) {
    const reason = errorReason(call !== null && typeof call === 'object' ? call.error : undefined)
    if (reason !== '') parts.push(reason)
  }
  return parts.join('\n')
}

/**
 * 运行状态 → i18n key。
 *
 * components.jsx 的 stateKeyOf 与 enhanced-tools.jsx 的 statusKey 完全相同，
 * 合并到这里；未知状态返回 null（调用方不渲染状态标签）。
 *
 * @param {string} status - 'preparing' | 'running' | 'error' | 'stopped' | 其它。
 * @returns {string | null}
 */
export function stateKeyOf(status) {
  if (status === 'preparing') return 'state.preparing'
  if (status === 'running') return 'state.running'
  if (status === 'error') return 'state.error'
  if (status === 'stopped') return 'state.stopped'
  return null
}

/* =========================================================================
 * 二、block 归一化与基础判定
 * ====================================================================== */

/**
 * 归一化宿主给出的两种 block 形状。
 *
 *   - 运行中：`StartedToolCall` / `PreparingToolCall` 本身（有 phase/name/argsRaw）；
 *   - 已落定：`ToolResultNode`（有 kind 字段，真正的调用在其 `.call` 上，结果
 *     字段分别挂在 node 的 meta/content/error/isError 上）。
 *
 * 判定“已落定”用 `'kind' in block`：ToolResultNode 一定带 kind，而运行中 block
 * 没有；不依赖具体 kind 值，避免宿主新增结果类型时误判。
 *
 * 所有字段都做了形状收窄（非字符串 name → ''、坏 JSON argsRaw → args null、
 * content 非数组 → []），保证下游可以无条件读取。
 *
 * @param {object} block
 * @returns {object} { settled, phase, name, argsRaw, args, meta, callId,
 *   parentCallId, isError, error, content, raw }
 */
export function deriveCall(block) {
  const isObject = block !== null && typeof block === 'object'
  const settled = isObject && 'kind' in block
  const call = settled ? block.call : block
  const phase = settled ? 'result' : (block?.phase === 'preparing' ? 'preparing' : 'start')
  // 0.4.0：结果节点的权威工具名在 block.name（block.call 只回填窗口内的调用头，
  // 窗口截断时可能为 null）；旧版/旧测试仍可能只有 block.call.name。
  const name = settled
    ? (typeof block.name === 'string' && block.name !== '' ? block.name : (typeof call?.name === 'string' ? call.name : ''))
    : (typeof block?.name === 'string' ? block.name : '')
  // 参数优先级：0.4.0 惰性 args 视图（流式准备阶段也能读到已到达的字段）→
  // 旧版 call.argsRaw / 0.4.0 StartedToolCall.argsRaw → null。
  const lazyArgs = isObject && block.args !== undefined ? materializeLazyArgs(block.args) : null
  const rawFromCall = typeof call?.argsRaw === 'string' ? call.argsRaw : null
  const rawFromBlock = typeof block?.argsRaw === 'string' ? block.argsRaw : null
  const argsRaw = rawFromCall ?? rawFromBlock
  let args = lazyArgs
  if (args === null && argsRaw !== null) args = parseArgs(argsRaw)
  // 0.4.0 的惰性视图在流式阶段可能只含部分字段；已有完整 argsRaw 时用它补齐
  //（以惰性视图为准，保证准备阶段的已到达字段仍可展示）。
  if (args !== null && argsRaw !== null) {
    const parsed = parseArgs(argsRaw)
    if (parsed !== null) args = { ...parsed, ...args }
  }
  return {
    settled,
    phase,
    name,
    argsRaw: argsRaw ?? (args !== null && Object.keys(args).length > 0 ? safeStringify(args) : null),
    args,
    meta: settled ? block.meta : undefined,
    callId: settled ? block.callId : call?.callId,
    parentCallId: settled ? block.parentCallId : call?.parentCallId,
    isError: settled && block.isError === true,
    error: settled ? block.error : undefined,
    content: settled && Array.isArray(block.content) ? block.content : [],
    raw: block,
  }
}

/** 安全地把参数对象序列化为字符串；循环/异常值返回 null。 */
function safeStringify(value) {
  try {
    return JSON.stringify(value)
  } catch {
    return null
  }
}

/**
 * 行上显示的工具名：优先用 block 自己带的名字（运行中阶段 keyed 分发名可能还
 * 没同步进来），没有时退回 keyed 注册时传入的 fallback。
 *
 * @param {object} call - deriveCall 结果。
 * @param {string} [fallback]
 * @returns {string}
 */
export function resolveToolName(call, fallback) {
  if (call.name !== '') return call.name
  return typeof fallback === 'string' ? fallback : ''
}

/**
 * 已落定失败的简短错误摘要（卡片头的失败原因）。
 *
 * 取值顺序：结果文本块 → error.reason/code/name；然后 trim、只保留第一行，
 * 避免把整段堆栈塞进卡片头。
 *
 * @param {object} call - deriveCall 结果（已确认 isError）。
 * @returns {string} 空串表示没有可用摘要（UI 显示通用失败文案）。
 */
function errorMessage(call) {
  if (call.isError !== true) return ''
  const parts = []
  for (const part of call.content) {
    if (part?.type === 'text' && typeof part.text === 'string') parts.push(part.text)
  }
  if (parts.length === 0) {
    // 结果里没有文本块时退回 error 结构中的可读原因（reason/code/name）。
    const reason = errorReason(call.error)
    if (reason !== '') parts.push(reason)
  }
  const text = parts.join('\n').trim()
  return text === '' ? '' : firstLine(text)
}

/**
 * 工具名 → 卡片标题的 i18n key。
 * 三种被接管的工具各有标题；未知工具按 edit 处理（理论上不会发生）。
 */
export function titleKeyOf(toolName) {
  if (toolName === 'write') return 'title.write'
  if (toolName === 'str_replace_editor') return 'title.strReplace'
  if (toolName === 'apply_patch') return 'title.applyPatch'
  return 'title.edit'
}

/**
 * 解析 `apply_patch` 的参数文本里的文件操作头（`*** Add/Update/Delete File: p`
 * 与 `*** Move to: p`），只用于卡片标题/路径与新建文件预览，不做补丁合法性校验
 * （合法性由官方工具负责）。畸形输入返回空数组，绝不抛错。
 *
 * @param {unknown} patchText - call.args.patch
 * @returns {Array<{kind:'add'|'update'|'delete', path:string, moveTo?:string}>}
 */
export function parseApplyPatchOps(patchText) {
  if (typeof patchText !== 'string' || patchText === '') return []
  const ops = []
  const lines = patchText.split(/\r?\n/)
  for (const line of lines) {
    const file = /^\*\*\* (Add|Update|Delete) File: (.+)$/.exec(line)
    if (file !== null) {
      const path = file[2].trim()
      if (path !== '') ops.push({ kind: file[1].toLowerCase(), path })
      continue
    }
    const move = /^\*\*\* Move to: (.+)$/.exec(line)
    if (move !== null && ops.length > 0 && move[1].trim() !== '') ops[ops.length - 1].moveTo = move[1].trim()
  }
  return ops
}

/**
 * `apply_patch` 参数里列出的文件路径（去重、保持补丁顺序）。
 * 组件层用它决定历史回放时该读哪个当前文件来定位行号（仅单文件补丁读取）。
 *
 * @param {object|null} args - deriveCall 的 args。
 * @returns {string[]}
 */
export function applyPatchFileList(args) {
  const text = stringArg(args, 'patch')
  const paths = []
  for (const op of parseApplyPatchOps(text)) {
    if (!paths.includes(op.path)) paths.push(op.path)
    if (typeof op.moveTo === 'string' && op.moveTo !== '' && !paths.includes(op.moveTo)) paths.push(op.moveTo)
  }
  return paths
}

/**
 * 从 apply_patch 的 patch 文本重建「新增文件」的差异块（官方 meta.diffs 有意
 * 不包含新建文件，因为结果值里没有旧文本）；update/delete/move 的差异来自
 * meta.diffs（见 applyPatchDiffs）。
 *
 * @param {unknown} patchText
 * @returns {Array<{path:string, oldText:null, newText:string}>}
 */
function addedFilesFromPatch(patchText) {
  if (typeof patchText !== 'string' || patchText === '') return []
  const files = []
  const lines = patchText.split(/\r?\n/)
  let current = null
  const flush = () => {
    if (current === null) return
    files.push({ path: current.path, oldText: null, newText: current.lines.length > 0 ? `${current.lines.join('\n')}\n` : '' })
    current = null
  }
  for (const line of lines) {
    const add = /^\*\*\* Add File: (.+)$/.exec(line)
    if (add !== null) {
      flush()
      const path = add[1].trim()
      current = path !== '' ? { path, lines: [] } : null
      continue
    }
    if (line.startsWith('*** ')) {
      flush()
      continue
    }
    if (current !== null && line.startsWith('+')) current.lines.push(line.slice(1))
  }
  flush()
  return files
}

/**
 * apply_patch 的展示差异块：优先使用官方持久化的 meta.diffs（update/delete/move
 * 的上下文 hunk），再补上由 patch 参数重建的新建文件内容。meta 畸形时只保留
 * 可重建的新建内容；两者都没有返回 null（卡片走空模型）。
 *
 * @param {object|null} meta - deriveCall 的 meta。
 * @param {object|null} args - deriveCall 的 args。
 * @returns {Array<{path:string, oldText:string|null, newText:string}>|null}
 */
function applyPatchDiffs(meta, args) {
  const recorded = narrowDiffs(meta?.diffs) ?? []
  const added = addedFilesFromPatch(stringArg(args, 'patch'))
  const known = new Set(recorded.map(diff => diff.path))
  const combined = [...recorded]
  for (const file of added) {
    if (known.has(file.path)) continue
    combined.push(file)
    known.add(file.path)
  }
  return combined.length > 0 ? combined : null
}

/**
 * 操作类型 → 徽标 i18n key。
 * 'create'（新建）、'overwrite'（覆盖写入）、其它一律按 'update'（更新）。
 */
export function operationKey(operation) {
  if (operation === 'create') return 'op.create'
  if (operation === 'overwrite') return 'op.overwrite'
  return 'op.update'
}

/**
 * 判定一次修改的操作类型（新建 / 更新）。
 *
 * 优先级：
 *   1. 有执行快照：快照 operation='create' 或 before===null（没有旧文本）→ 新建；
 *   2. 元数据 operation 明确给出 create/update → 采用；
 *   3. str_replace_editor 的 `command: 'create'` → 新建；
 *   4. 元数据差异块里所有 oldText 都是 null（纯新增）→ 新建；
 *   5. 其余 → 更新。
 *
 * 为什么需要第 3/4 步：纯新增的 edit（往已有文件里加行）不该被误判成新建文件；
 * 真正的“新建”信号只有 oldText:null / command:create 这类明确证据。
 *
 * @param {object|null} snapshot - Host 执行快照或 null。
 * @param {object} call - deriveCall 结果。
 * @param {string} toolName - 已解析的工具名。
 * @returns {'create'|'update'}
 */
function resolveOperation(snapshot, call, toolName) {
  if (snapshot !== null && snapshot !== undefined) {
    if (snapshot.operation === 'create' || snapshot.before === null) return 'create'
    return 'update'
  }
  const metaOperation = call.meta !== null && typeof call.meta === 'object' ? call.meta.operation : undefined
  if (metaOperation === 'create') return 'create'
  if (metaOperation === 'update') return 'update'
  if (toolName === 'apply_patch') {
    const ops = parseApplyPatchOps(stringArg(call.args, 'patch'))
    if (ops.length > 0 && ops.every(op => op.kind === 'add')) return 'create'
  }
  // 纯新增 edit 只是往已有文件加行，不能当成新建文件；真正的创建在 meta.diffs
  // 里带 oldText:null，str_replace_editor create 则把操作写在参数里。
  if (toolName === 'str_replace_editor' && stringArg(call.args, 'command') === 'create') return 'create'
  const diffs = call.meta !== null && typeof call.meta === 'object' && Array.isArray(call.meta.diffs) ? call.meta.diffs : []
  if (diffs.length > 0 && diffs.every(diff => diff !== null && typeof diff === 'object' && diff.oldText === null)) return 'create'
  return 'update'
}

/**
 * 判断两侧文本是否超出浏览器 LCS 对齐预算（或物化预算）。
 *
 * 先用无分配的 measureTextBudget 取行数，避免为了判断预算而 split 出数百万行；
 * 物化预算（总行数/单行长度）与对齐预算一起决定是否走“超大文件”降级路径。
 *
 * @param {string} beforeText
 * @param {string} afterText
 * @returns {boolean}
 */
function exceedsAlignBudget(beforeText, afterText) {
  const oldMetric = measureTextBudget(beforeText)
  const newMetric = measureTextBudget(afterText)
  return oldMetric.lines > ALIGN_MAX_SIDE_LINES
    || newMetric.lines > ALIGN_MAX_SIDE_LINES
    || oldMetric.lines * newMetric.lines > ALIGN_MAX_CELLS
    || exceedsMaterializationBudget([oldMetric, newMetric])
}

/**
 * 纯换行符改写（LF ↔ CRLF）是否“内容没变”。
 *
 * diff 引擎按行比较时 `contentLines()` 会剥掉行尾 `\r`（并忽略最后一个换行），
 * 因此 CRLF → LF / LF → CRLF 的改写最终渲染为 0 增删；如果卡片仍按原始字符串
 * 判等，就会显示一张“0 变更”的差异卡片。这里用与 diff 完全相同的归一化后逐行
 * 比较，在进入 diff 之前就把它标为 nochange。
 *
 * 只在物化预算内调用（避免为超大文本 split 出百万行数组）；预算外的纯换行改写
 * 仍走“超大文件”降级路径，行为与 1.4.1 之前一致。
 *
 * @param {string} left
 * @param {string} right
 * @returns {boolean}
 */
function sameContentAfterEolNormalization(left, right) {
  if (left === right) return true
  const leftLines = contentLines(left)
  const rightLines = contentLines(right)
  if (leftLines.length !== rightLines.length) return false
  for (let index = 0; index < leftLines.length; index += 1) {
    if (leftLines[index] !== rightLines[index]) return false
  }
  return true
}

/* =========================================================================
 * 三、展示模型推导
 * ====================================================================== */

/**
 * 推导一张卡片的展示模型。
 *
 * 决策顺序（也是回退顺序）：
 *   A. 运行中 / 准备中 → 参数预览（write 的 content、edit 的 old/new 片段、
 *      str_replace_editor 的 file_text/old_str/new_str）；被落定快照取代。
 *   B. 已落定且失败 → 错误模型（错误摘要）。
 *   C. 已落定成功：
 *      1. 有执行快照 → 精确 diffText；超过对齐/物化预算时退到
 *         “差异块 + 当前文件定位行号”，再退到粗对齐/截断的退化模型；
 *      2. 无快照但有 meta.diffs → 差异块模型；能读到当前文件就用它定位行号，
 *         读不到则行号待定；str_replace_editor 用“不保存执行快照”的专用提示；
 *      3. write 且没有 diff 元数据 → 按参数 content 重建新建模型；
 *      4. 其余 → 空模型（卡片显示“没有可展示的差异”）。
 *
 * @param {object} input
 * @param {object} input.block - 宿主提供的调用/结果 block。
 * @param {string} [input.toolName] - keyed 分发名（运行中阶段的名字回退）。
 * @param {string} [input.cwd] - 会话工作区根目录。
 * @param {string} [input.home] - 宿主 home（用于 `~` 缩写展示）。
 * @param {object|null} [input.snapshot] - Host 捕获的
 *   `{ before, after, path, operation }`。
 * @param {string|null} [input.fileText] - 当前文件全文（历史回放定位行号用）。
 * @param {boolean} [input.loading] - 文件/快照仍在读取中（避免过早显示“行号待定”）。
 * @returns {object} 卡片/弹窗共享的展示模型。
 */
export function buildCardModel({ block, toolName, cwd, home, snapshot, fileText, loading }) {
  const call = deriveCall(block)
  const resolvedToolName = resolveToolName(call, toolName)
  const isApplyPatch = resolvedToolName === 'apply_patch'
  // apply_patch 的展示差异：meta.diffs（update/delete/move 的 hunk）+ 由 patch
  // 参数重建的新建文件（官方 meta 有意不包含 add）。
  const applyAnnotatedDiffs = isApplyPatch ? applyPatchDiffs(call.meta, call.args) : null
  /** 单文件/多文件补丁涉及的全部路径（按操作顺序去重）。 */
  const patchPaths = isApplyPatch
    ? [...new Set([...applyPatchFileList(call.args), ...(applyAnnotatedDiffs ?? []).map(diff => diff.path)])]
    : []
  // 路径优先用元数据里的绝对路径（最准确），否则用参数路径拼工作区根。
  const argsPath = isApplyPatch
    ? (patchPaths[0] ?? '')
    : (stringArg(call.args, 'file_path') ?? stringArg(call.args, 'path'))
  const metaPath = call.meta !== null && typeof call.meta === 'object' && typeof call.meta.path === 'string' ? call.meta.path : null
  const multiFile = isApplyPatch && patchPaths.length > 1
  const singlePath = isApplyPatch
    ? (patchPaths.length === 1 ? patchPaths[0] : '')
    : (metaPath !== null && metaPath !== '' ? metaPath : (argsPath ?? ''))
  const absolutePath = multiFile ? '' : (isApplyPatch && singlePath !== '' ? joinPath(cwd, singlePath) : (metaPath !== null && metaPath !== '' ? metaPath : joinPath(cwd, argsPath ?? '')))
  const shownPath = multiFile
    ? `${displayPath(patchPaths[0], cwd, home)} +${patchPaths.length - 1}`
    : displayPath(singlePath, cwd, home)
  const base = {
    toolName: resolvedToolName,
    titleKey: titleKeyOf(resolvedToolName),
    callId: call.callId,
    filePath: shownPath,
    absolutePath: absolutePath !== '' ? absolutePath : null,
    // 语言识别用的单文件路径：多文件补丁的 filePath 是 "a +N" 展示串，不能
    // 拿来猜扩展名；这里保留第一个真实路径（单文件工具即其元数据/参数路径）。
    languagePath: multiFile ? (patchPaths[0] ?? '') : singlePath,
    multiFile,
    operation: 'update',
    status: 'running',
    source: null,
    diff: null,
    notice: null,
    errorMessage: '',
    loading: loading === true,
    parentCallId: call.parentCallId,
  }

  // A. 准备中：模型还没拿到参数，只显示“准备中”状态。
  if (call.phase === 'preparing') {
    return { ...base, status: 'preparing' }
  }

  // B. 已落定失败：展示错误摘要（取不到摘要时 UI 用通用失败文案）。
  if (call.settled && call.isError) {
    return { ...base, status: 'error', errorMessage: errorMessage(call) }
  }

  if (call.settled) {
    // C1. 精确 Host 执行快照（实时会话主路径）。
    if (snapshot !== null && snapshot !== undefined && typeof snapshot.after === 'string') {
      const before = typeof snapshot.before === 'string' ? snapshot.before : null
      const after = snapshot.after
      const operation = resolveOperation(snapshot, call, resolvedToolName)
      // 行数只测一次，供预算判断、标签与弹窗页脚共用（避免为计数反复 split）。
      const oldMetric = measureTextBudget(before ?? '')
      const newMetric = measureTextBudget(after)
      const overMaterialization = exceedsMaterializationBudget([oldMetric, newMetric])
      if (before !== null && before === after) {
        return { ...base, status: 'nochange', operation, source: 'snapshot', diff: diffText(before, after) }
      }
      // 纯 LF ↔ CRLF 改写：原始字符串不等，但按行归一化后完全一致。
      // 先判 nochange，避免卡片显示成“0 变更”的差异卡片。
      if (before !== null && !overMaterialization && sameContentAfterEolNormalization(before, after)) {
        return { ...base, status: 'nochange', operation, source: 'snapshot', diff: diffText(before, after) }
      }
      // 创建（before === null）同样可能命中物化预算：一个巨大的新建文件不能
      // 因为没有“旧侧”就跳过降级判断。
      if (overMaterialization || (before !== null && exceedsAlignBudget(before, after))) {
        const oldCount = oldMetric.lines
        const newCount = newMetric.lines
        const diffs = narrowDiffs(call.meta?.diffs)
        if (diffs !== null) {
          // 超预算时不再为定位行号切分完整新文件，行号保持待定。
          const fileLines = overMaterialization ? null : contentLines(after)
          const located = diffFromMeta(diffs, fileLines)
          // 即使浏览器跳过了完整对齐，两侧真实行数仍然已知：保留给弹窗页脚。
          located.oldLineCount = oldCount
          located.newLineCount = newCount
          return {
            ...base,
            status: 'ok',
            operation,
            source: 'located',
            notice: { kind: 'huge', old: oldCount, new: newCount },
            diff: located,
          }
        }
        // 没有差异块元数据：退到粗对齐/截断后的退化模型（可能没有逐行内容）。
        const coarse = diffText(before ?? '', after)
        return {
          ...base,
          status: 'ok',
          operation,
          source: 'snapshot',
          notice: coarse.truncated === true
            ? { kind: 'huge', old: oldCount, new: newCount }
            : coarse.coarse
              ? { kind: 'coarse', old: oldCount, new: newCount }
              : { kind: 'huge', old: oldCount, new: newCount },
          diff: coarse,
        }
      }
      return {
        ...base,
        status: 'ok',
        operation,
        source: 'snapshot',
        diff: diffText(before ?? '', after),
      }
    }
    // C2. 无执行快照，回退到 Host 记录的展示差异块（历史回放主路径）。
    const diffs = isApplyPatch ? applyAnnotatedDiffs : narrowDiffs(call.meta?.diffs)
    if (diffs !== null) {
      // 当前文件同样先过物化预算：超过预算时不做 contentLines 全量切分，
      // 行号保持待定（卡片显示“行号待定”提示）。
      const lines = typeof fileText === 'string' && !exceedsMaterializationBudget([measureTextBudget(fileText)])
        ? contentLines(fileText)
        : null
      const located = diffFromMeta(diffs, lines)
      if (multiFile) {
        for (const hunk of located.hunks) {
          if (typeof hunk.path === 'string' && hunk.path !== '') hunk.displayPath = displayPath(hunk.path, cwd, home)
        }
      }
      const hasNumbers = located.hasNumbers === true
      // str_replace_editor 不会产生 Host 执行快照（Host 只捕获 edit/write），
      // 因此它的卡片不是“历史回放”——只是无法提供全文对照。这里用专用提示，
      // 而不是“快照丢失”的历史回放措辞。
      const snapshotlessTool = resolvedToolName === 'str_replace_editor' || isApplyPatch
      return {
        ...base,
        status: 'ok',
        operation: resolveOperation(null, call, resolvedToolName),
        source: lines === null || !hasNumbers ? 'meta' : 'located',
        notice: lines === null
          ? (loading === true ? null : { kind: 'lines' })
          : snapshotlessTool
            ? { kind: hasNumbers ? 'tool' : 'toolLocate' }
            : hasNumbers ? { kind: 'history' } : { kind: 'locate' },
        diff: located,
      }
    }
    // C3. 没有差异块的 write：按参数内容重建（新建，或一次内容相同的重写）。
    if (resolvedToolName === 'write') {
      const content = stringArg(call.args, 'content')
      const metaOperation = call.meta !== null && typeof call.meta === 'object' ? call.meta.operation : undefined
      if (typeof content === 'string' && metaOperation !== 'update') {
        const created = diffText('', content)
        // 新建文件也可能超大：给出“文件过大”提示，而不是一张没有任何解释的空卡片。
        if (created.truncated === true) {
          return {
            ...base,
            status: 'ok',
            operation: 'create',
            source: 'args',
            notice: { kind: 'huge', old: 0, new: created.newLineCount },
            diff: created,
          }
        }
        return { ...base, status: 'ok', operation: 'create', source: 'args', diff: created }
      }
      return { ...base, status: 'nochange', operation: metaOperation === 'create' ? 'create' : 'update', source: null }
    }
    // C4. 已落定但没有可展示的数据：空模型（卡片显示“没有可展示的差异”）。
    return { ...base, status: 'empty' }
  }

  // A（续）. 运行中/准备中：只用参数生成预览，落定后会被精确快照取代。
  // 预览的所有文本同样经过 diff.js 的物化预算，超长参数不会展开成巨大模型。
  const args = call.args
  if (resolvedToolName === 'write') {
    const content = stringArg(args, 'content')
    if (typeof content === 'string') {
      const preview = diffText('', content)
      return { ...base, status: 'running', operation: 'create', source: 'preview', diff: preview }
    }
  } else if (resolvedToolName === 'edit') {
    const oldString = stringArg(args, 'old_string')
    const newString = stringArg(args, 'new_string')
    if (typeof oldString === 'string' && typeof newString === 'string') {
      const preview = fragmentDiff(oldString, newString)
      return { ...base, status: 'running', operation: 'update', source: 'preview', diff: preview }
    }
  } else if (resolvedToolName === 'str_replace_editor') {
    const oldString = stringArg(args, 'old_str')
    const newString = stringArg(args, 'new_str')
    const fileTextArg = stringArg(args, 'file_text')
    if (typeof fileTextArg === 'string') {
      return { ...base, status: 'running', operation: 'create', source: 'preview', diff: diffText('', fileTextArg) }
    }
    if (typeof oldString === 'string' && typeof newString === 'string') {
      return { ...base, status: 'running', operation: 'update', source: 'preview', diff: fragmentDiff(oldString, newString) }
    }
  } else if (resolvedToolName === 'apply_patch') {
    if (applyAnnotatedDiffs !== null) {
      const preview = diffFromMeta(applyAnnotatedDiffs, null)
      if (multiFile) {
        for (const hunk of preview.hunks) {
          if (typeof hunk.path === 'string' && hunk.path !== '') hunk.displayPath = displayPath(hunk.path, cwd, home)
        }
      }
      return { ...base, status: 'running', operation: resolveOperation(null, call, 'apply_patch'), source: 'preview', diff: preview }
    }
  }
  return { ...base, status: 'running' }
}
