import test from 'node:test'
import assert from 'node:assert/strict'
import { buildCardModel, deriveCall } from '../src/client/model.js'

/** A settled edit result block as the conversation renderer supplies it. */
function editResult({ name = 'edit', args, diffs, content = [], isError = false } = {}) {
  return {
    kind: 'tool-result',
    callId: 'call-1',
    parentCallId: undefined,
    call: { name, argsRaw: JSON.stringify(args ?? {}) },
    meta: { path: 'D:/workspace/file.md', diffs },
    content,
    isError,
  }
}

const metaDiff = {
  path: 'D:/workspace/file.md',
  oldText: 'alpha\n### change\n\nexisting\n',
  newText: 'alpha\n### change\n\n- added line\nexisting\n',
}

test('a pure-addition edit stays an update, not a new file', () => {
  const model = buildCardModel({
    block: editResult({ args: { file_path: 'D:/workspace/file.md' }, diffs: [metaDiff] }),
    toolName: 'edit',
    cwd: 'D:/workspace',
    snapshot: null,
    fileText: 'alpha\r\n### change\r\n\r\n- added line\r\nexisting\r\n',
    loading: false,
  })
  assert.equal(model.status, 'ok')
  assert.equal(model.operation, 'update')
  assert.equal(model.source, 'located')
  assert.deepEqual(model.notice, { kind: 'history' })
  assert.equal(model.diff.hasNumbers, true)
})

test('a creation is recognized from an oldText:null meta diff', () => {
  const model = buildCardModel({
    block: editResult({
      name: 'write',
      args: { file_path: 'D:/workspace/new.md', content: 'hello\n' },
      diffs: [{ path: 'D:/workspace/new.md', oldText: null, newText: 'hello\n' }],
    }),
    toolName: 'write',
    cwd: 'D:/workspace',
    snapshot: null,
    fileText: 'hello\r\n',
    loading: false,
  })
  assert.equal(model.status, 'ok')
  assert.equal(model.operation, 'create')
  assert.equal(model.diff.hasNumbers, true)
})

test('when the current file no longer matches, numbers are pending with an explicit notice', () => {
  const model = buildCardModel({
    block: editResult({ args: { file_path: 'D:/workspace/file.md' }, diffs: [metaDiff] }),
    toolName: 'edit',
    cwd: 'D:/workspace',
    snapshot: null,
    fileText: 'unrelated\ncontent\n',
    loading: false,
  })
  assert.equal(model.status, 'ok')
  assert.equal(model.operation, 'update')
  assert.equal(model.source, 'meta')
  assert.deepEqual(model.notice, { kind: 'locate' })
  assert.equal(model.diff.hasNumbers, false)
})

test('an LF/CRLF-only rewrite is nochange instead of a zero-change diff', () => {
  const model = buildCardModel({
    block: editResult({ args: { file_path: 'D:/workspace/file.md' } }),
    toolName: 'edit',
    cwd: 'D:/workspace',
    // Diff 引擎逐行比较时会剥掉行尾 \r：纯换行符改写实际是 0 增删，卡片应显示
    // “无实际变化”，而不是一张 0 变更的差异卡片。
    snapshot: {
      path: 'D:/workspace/file.md',
      before: 'alpha\nbeta\n',
      after: 'alpha\r\nbeta\r\n',
      operation: 'update',
    },
    loading: false,
  })
  assert.equal(model.status, 'nochange')
  assert.equal(model.source, 'snapshot')
  assert.equal(model.diff.added, 0)
  assert.equal(model.diff.removed, 0)
})

test('the normalized nochange check does not hide real content changes', () => {
  const model = buildCardModel({
    block: editResult({ args: { file_path: 'D:/workspace/file.md' } }),
    toolName: 'edit',
    cwd: 'D:/workspace',
    snapshot: {
      path: 'D:/workspace/file.md',
      before: 'alpha\r\nbeta\r\n',
      after: 'alpha\r\ngamma\r\n',
      operation: 'update',
    },
    loading: false,
  })
  assert.equal(model.status, 'ok')
  assert.equal(model.diff.added, 1)
  assert.equal(model.diff.removed, 1)
})

/** 0.4.0 的惰性参数视图（PartialArguments 的真实字符串语义：value() 对字符串返回 undefined，需用 text()）。 */
function lazyArgs(values) {
  const keys = Object.keys(values)
  return {
    keys: () => keys,
    value: key => (typeof values[key] === 'string' ? undefined : values[key]),
    text: key => (typeof values[key] === 'string' ? values[key] : undefined),
  }
}

test('0.4.0 result block with lazy args and block.name (call head outside window) is derived', () => {
  const block = {
    kind: 'tool-result',
    callId: 'call-lazy',
    name: 'edit',
    args: lazyArgs({ file_path: 'D:/workspace/file.md', old_string: 'a', new_string: 'b' }),
    call: null,
    meta: { path: 'D:/workspace/file.md', diffs: [metaDiff] },
    content: [],
    isError: false,
  }
  const call = deriveCall(block)
  assert.equal(call.settled, true)
  assert.equal(call.name, 'edit')
  assert.equal(call.args.file_path, 'D:/workspace/file.md')
  assert.equal(call.args.new_string, 'b')
  const model = buildCardModel({ block, toolName: 'edit', cwd: 'D:/workspace', snapshot: null, fileText: null, loading: false })
  assert.equal(model.status, 'ok')
  assert.equal(model.filePath, 'file.md')
  assert.equal(model.diff.hunks.length, 1)
})

test('0.4.0 preparing block exposes partial lazy args without throwing', () => {
  const block = {
    phase: 'preparing',
    callId: 'call-prep',
    name: 'write',
    args: lazyArgs({ file_path: 'D:/workspace/partial.md' }),
  }
  const call = deriveCall(block)
  assert.equal(call.settled, false)
  assert.equal(call.phase, 'preparing')
  assert.equal(call.name, 'write')
  assert.equal(call.args.file_path, 'D:/workspace/partial.md')
  const model = buildCardModel({ block, toolName: 'write', cwd: 'D:/workspace', snapshot: null, fileText: null, loading: false })
  assert.equal(model.status, 'preparing')
  assert.equal(model.fileName ?? model.filePath, 'partial.md')
})

test('0.4.0 write result reads string content from the lazy args view and rebuilds the create diff', () => {
  const content = '# 新建文件\n第二行\n第三行\n'
  const block = {
    kind: 'tool-result',
    callId: 'call-write',
    name: 'write',
    args: lazyArgs({ file_path: 'D:/workspace/new.md', content }),
    call: null,
    meta: { path: 'D:/workspace/new.md', operation: 'create' },
    content: [],
    isError: false,
  }
  const call = deriveCall(block)
  assert.equal(call.name, 'write')
  assert.equal(call.args.content, content)
  assert.equal(call.args.file_path, 'D:/workspace/new.md')
  // 没有 Host 快照（例如页面重启后的历史回放）时，write 仍应按参数重建新建文件卡片。
  const model = buildCardModel({ block, toolName: 'write', cwd: 'D:/workspace', snapshot: null, fileText: null, loading: false })
  assert.equal(model.status, 'ok')
  assert.equal(model.operation, 'create')
  assert.equal(model.source, 'args')
  assert.equal(model.filePath, 'new.md')
  assert.equal(model.diff.added, 3)
  assert.equal(model.notice, null)
})

test('apply_patch renders multi-file hunks with their own paths and never throws on malformed patches', () => {
  const patch = '*** Begin Patch\n*** Update File: src/a.ts\n@@\n-const a = 1\n+const a = 2\n*** Update File: src/b.ts\n@@\n-x\n+z\n*** End Patch\n'
  const block = {
    kind: 'tool-result',
    callId: 'call-patch',
    name: 'apply_patch',
    args: lazyArgs({ patch }),
    call: { name: 'apply_patch', argsRaw: JSON.stringify({ patch }) },
    meta: {
      diffs: [
        { path: 'src/a.ts', oldText: 'const a = 1\n', newText: 'const a = 2\n' },
        { path: 'src/b.ts', oldText: 'x\n', newText: 'z\n' },
      ],
      stopped: false,
    },
    content: [],
    isError: false,
  }
  const model = buildCardModel({ block, toolName: 'apply_patch', cwd: 'D:/workspace', snapshot: null, fileText: null, loading: false })
  assert.equal(model.status, 'ok')
  assert.equal(model.toolName, 'apply_patch')
  assert.equal(model.titleKey, 'title.applyPatch')
  assert.equal(model.multiFile, true)
  assert.equal(model.filePath, 'src/a.ts +1')
  assert.equal(model.diff.hunks.length, 2)
  assert.deepEqual(model.diff.hunks.map(hunk => hunk.displayPath), ['src/a.ts', 'src/b.ts'])
  assert.equal(model.notice.kind, 'lines')
  assert.equal(model.operation, 'update')

  // 畸形 patch + 畸形 meta：不抛错，回退为空模型/空差异。
  const bad = buildCardModel({
    block: { kind: 'tool-result', callId: 'bad', name: 'apply_patch', args: lazyArgs({ patch: '*** Add File:\n+++\n*** Move to: x\n' }), call: null, meta: { diffs: 'nope' }, content: [], isError: false },
    toolName: 'apply_patch', cwd: 'D:/workspace', snapshot: null, fileText: null, loading: false,
  })
  assert.ok(['empty', 'ok'].includes(bad.status))
})

test('apply_patch add-only patch previews added files as a create diff', () => {
  const patch = '*** Begin Patch\n*** Add File: src/new.ts\n+export const x = 1\n+export const y = 2\n*** End Patch\n'
  const block = {
    kind: 'tool-result',
    callId: 'call-add',
    name: 'apply_patch',
    args: lazyArgs({ patch }),
    call: { name: 'apply_patch', argsRaw: JSON.stringify({ patch }) },
    meta: { diffs: [], stopped: false },
    content: [],
    isError: false,
  }
  const model = buildCardModel({ block, toolName: 'apply_patch', cwd: 'D:/workspace', snapshot: null, fileText: null, loading: false })
  assert.equal(model.status, 'ok')
  assert.equal(model.operation, 'create')
  assert.equal(model.filePath, 'src/new.ts')
  assert.equal(model.multiFile, false)
  assert.equal(model.diff.hunks.length, 1)
  assert.equal(model.diff.hunks[0].path, 'src/new.ts')
  assert.equal(model.diff.added, 2)
  assert.equal(model.source, 'meta')
})
