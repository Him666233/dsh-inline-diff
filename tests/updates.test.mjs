/**
 * 版本与更新纯逻辑测试（1.5.0 官方渠道版）：semver 比较、官方 PluginVersionList
 * 行转换、官方 PluginUpdateResult 归一、日期格式，以及 official-updates.js 的
 * Remote 适配器（mock，不触碰网络 / DOM）。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildOfficialVersionRows,
  compareSemver,
  describeVersionList,
  formatPublishedAt,
  parseSemver,
  summarizeUpdateResult,
} from '../src/client/updates.js'
import {
  createOfficialUpdateChannel,
  getOfficialPluginNavigation,
  getOfficialUpdateChannel,
  installOfficialPluginNavigation,
  installOfficialUpdateChannel,
  subscribeOfficialUpdateChannel,
} from '../src/client/official-updates.js'

test('compareSemver orders releases and prereleases correctly', () => {
  const ordered = ['0.1.0', '0.2.0-alpha.1', '0.2.0-alpha.2', '0.2.0-rc.1', '0.2.0', '1.0.0', '1.10.0']
  for (let index = 1; index < ordered.length; index += 1) {
    assert.ok(compareSemver(ordered[index - 1], ordered[index]) < 0, `${ordered[index - 1]} should be < ${ordered[index]}`)
    assert.ok(compareSemver(ordered[index], ordered[index - 1]) > 0)
    assert.equal(compareSemver(ordered[index], ordered[index]), 0)
  }
  assert.equal(parseSemver('not-a-version'), null)
  assert.equal(parseSemver('1.2'), null)
  assert.deepEqual(parseSemver('v1.2.3-beta.1'), { major: 1, minor: 2, patch: 3, pre: ['beta', '1'] })
})

const officialList = () => ({
  status: 'listed',
  installed: '1.4.1',
  registry: 'https://registry.npmjs.org/',
  attempts: [{ registry: 'https://registry.npmjs.org/', status: 'ok' }],
  omitted: 2,
  versions: [
    {
      version: '1.5.0', publishedAt: '2026-12-30T03:04:05Z', tags: ['latest'], prerelease: false, bundle: true,
    },
    {
      version: '1.6.0-beta.1', publishedAt: '2027-01-02T03:04:05Z', tags: [], prerelease: true, bundle: true, deprecated: 'use 1.5.x',
    },
    {
      version: '1.7.0', publishedAt: '2027-01-03T03:04:05Z', tags: [], prerelease: false, bundle: true,
      incompatible: { name: '@him666233/dsh-inline-diff', version: '1.7.0', runtimeVersion: '0.4.0-rc.2', requirements: { 'engines.dsh': '>=0.5.0' } },
    },
    { version: '1.8.0', publishedAt: null, tags: [], prerelease: false, bundle: false },
    { version: 'bogus', tags: [], bundle: true },
    null,
  ],
})

test('buildOfficialVersionRows mirrors official installability and sorts newest first', () => {
  const rows = buildOfficialVersionRows(officialList(), '1.4.1')
  assert.deepEqual(rows.map(row => row.version), ['1.8.0', '1.7.0', '1.6.0-beta.1', '1.5.0'])
  const byVersion = Object.fromEntries(rows.map(row => [row.version, row]))
  assert.equal(byVersion['1.5.0'].latest, true)
  assert.equal(byVersion['1.5.0'].installable, true)
  assert.equal(byVersion['1.5.0'].current, false)
  assert.equal(byVersion['1.6.0-beta.1'].prerelease, true)
  assert.equal(byVersion['1.6.0-beta.1'].deprecated, 'use 1.5.x')
  assert.equal(byVersion['1.6.0-beta.1'].installable, true, 'deprecated/prerelease stay installable, as in the official page')
  assert.equal(byVersion['1.7.0'].installable, false)
  assert.equal(byVersion['1.7.0'].reason, 'incompatible')
  assert.equal(byVersion['1.7.0'].enginesDsh, '>=0.5.0')
  assert.equal(byVersion['1.8.0'].installable, false)
  assert.equal(byVersion['1.8.0'].reason, 'not-bundle')
  // 当前版本若出现在列表中会被过滤（官方只列更新版本，这里防御异常输入）。
  const withCurrent = buildOfficialVersionRows({ status: 'listed', installed: '1.5.0', versions: [{ version: '1.5.0', bundle: true, tags: [] }] }, '1.5.0')
  assert.equal(withCurrent.length, 0)
  assert.deepEqual(buildOfficialVersionRows({ status: 'refused' }, '1.4.1'), [])
  assert.deepEqual(buildOfficialVersionRows(null, '1.4.1'), [])
})

test('describeVersionList narrows listed / refused / invalid payloads', () => {
  const listed = describeVersionList(officialList(), '1.0.0')
  assert.equal(listed.status, 'listed')
  assert.equal(listed.installed, '1.4.1')
  assert.equal(listed.registry, 'https://registry.npmjs.org/')
  assert.equal(listed.omitted, 2)
  assert.equal(listed.hasUpdate, true)
  assert.equal(listed.rows.length, 4)

  const refused = describeVersionList({ status: 'refused', problem: 'not-updatable', reason: 'link install', attempts: [] }, '1.4.1')
  assert.deepEqual(refused, { status: 'refused', problem: 'not-updatable', reason: 'link install', attempts: [] })
  assert.equal(describeVersionList(null).status, 'invalid')
  assert.equal(describeVersionList({ status: 'weird' }).status, 'invalid')

  const upToDate = describeVersionList({ status: 'listed', installed: '1.5.0', registry: 'r', versions: [], omitted: 0 }, '1.4.1')
  assert.equal(upToDate.hasUpdate, false)
  assert.equal(upToDate.rows.length, 0)
})

test('summarizeUpdateResult maps official success, restart, failure and restore', () => {
  const applied = summarizeUpdateResult({ from: '1.4.1', to: '1.5.0', step: 'install', result: { changed: true, application: 'applied', stage: 'install', target: '@him666233/dsh-inline-diff@1.5.0', version: '1.5.0' } }, '1.5.0')
  assert.equal(applied.ok, true)
  assert.equal(applied.installedVersion, '1.5.0')
  assert.equal(applied.restartRequired, false)

  const restart = summarizeUpdateResult({ from: '1.4.1', to: '1.5.0', step: 'install', result: { changed: true, application: 'restart-required', restartReason: 'no-hmr', stage: 'install', target: 'x' } }, '1.5.0')
  assert.equal(restart.ok, true)
  assert.equal(restart.restartRequired, true)
  assert.equal(restart.restartReason, 'no-hmr')

  const failed = summarizeUpdateResult({
    from: '1.4.1', to: '1.5.0', step: 'install',
    result: { changed: false, application: 'failed', stage: 'install', target: 'x', error: { code: 'network', diagnostic: 'registry unreachable' } },
    restore: { changed: true, application: 'applied', stage: 'install', target: 'x', version: '1.4.1' },
  }, '1.5.0')
  assert.equal(failed.ok, false)
  assert.equal(failed.code, 'network')
  assert.equal(failed.diagnostic, 'registry unreachable')
  assert.deepEqual(failed.restore, { application: 'applied', version: '1.4.1' })

  const refusedBefore = summarizeUpdateResult({ from: '1.4.1', to: '1.5.0', step: 'check', result: { changed: false, application: 'failed', stage: 'install', target: 'x', error: { code: 'incompatible-version', diagnostic: 'needs newer DSH' } } }, '1.5.0')
  assert.equal(refusedBefore.ok, false)
  assert.equal(refusedBefore.code, 'incompatible-version')
  assert.equal(refusedBefore.restore, null)

  const cancelled = summarizeUpdateResult({ from: '1.4.1', to: '1.5.0', step: 'install', result: { changed: false, application: 'cancelled', stage: 'install', target: 'x' } }, '1.5.0')
  assert.equal(cancelled.ok, false)
  assert.equal(cancelled.code, 'cancelled')
  assert.equal(summarizeUpdateResult(null).ok, false)
})

test('official update channel adapts the pluginManager Remote and degrades on transport errors', async () => {
  const calls = { list: [], update: [] }
  const table = {
    async listVersions(name, options) {
      calls.list.push([name, options])
      return { ok: true, value: officialList() }
    },
    async updateBundle(name, version, options) {
      calls.update.push([name, version, options])
      return { ok: true, value: { from: '1.4.1', to: version, step: 'install', result: { changed: true, application: 'applied', stage: 'install', target: `${name}@${version}`, version } } }
    },
  }
  const channel = createOfficialUpdateChannel(table)
  assert.ok(channel)
  const check = await channel.check('@him666233/dsh-inline-diff', '1.4.1')
  assert.equal(check.status, 'listed')
  assert.deepEqual(calls.list, [['@him666233/dsh-inline-diff', {}]])
  const update = await channel.update('@him666233/dsh-inline-diff', '1.5.0', { registry: 'https://registry.npmjs.org/' })
  assert.equal(update.ok, true)
  assert.deepEqual(calls.update, [['@him666233/dsh-inline-diff', '1.5.0', { registry: 'https://registry.npmjs.org/' }]])

  const notOk = createOfficialUpdateChannel({
    listVersions: async () => ({ ok: false, error: { message: 'denied' } }),
    updateBundle: async () => ({ ok: false, error: { message: 'denied' } }),
  })
  assert.deepEqual(await notOk.check('pkg', '1.0.0'), { status: 'refused', problem: 'transport', reason: '', attempts: [] })
  const denied = await notOk.update('pkg', '1.1.0')
  assert.equal(denied.ok, false)
  assert.equal(denied.code, 'transport')
  assert.equal(denied.diagnostic, 'denied')

  const throwing = createOfficialUpdateChannel({
    listVersions: async () => { throw new Error('offline') },
    updateBundle: async () => { throw new Error('offline') },
  })
  const offline = await throwing.check('pkg', '1.0.0')
  assert.equal(offline.status, 'refused')
  assert.equal(offline.problem, 'transport')
  assert.equal((await throwing.update('pkg', '1.1.0')).code, 'transport')
  assert.equal(createOfficialUpdateChannel(null), null)
  assert.equal(createOfficialUpdateChannel({ listVersions: () => {} }), null)
  assert.equal((await channel.update('', '1.0.0')).code, 'invalid-request')
})

test('installed channel and navigation handles notify subscribers and dispose cleanly', async () => {
  let notified = 0
  const unsubscribe = subscribeOfficialUpdateChannel(() => { notified += 1 })
  const fakeTable = { listVersions: async () => ({ ok: true, value: { status: 'listed', installed: '1.0.0', versions: [] } }), updateBundle: async () => ({ ok: true, value: {} }) }
  const dispose = installOfficialUpdateChannel(fakeTable)
  assert.notEqual(getOfficialUpdateChannel(), null)
  assert.ok(notified >= 1)
  dispose()
  assert.equal(getOfficialUpdateChannel(), null)
  unsubscribe()

  const disposeNav = installOfficialPluginNavigation({ openBundle() {} })
  assert.notEqual(getOfficialPluginNavigation(), null)
  disposeNav()
  assert.equal(getOfficialPluginNavigation(), null)
  assert.equal(installOfficialPluginNavigation(null)(), undefined)
  assert.deepEqual(await createOfficialUpdateChannel(fakeTable).check(''), { status: 'invalid' })
})

test('formatPublishedAt prints local YYYY-MM-DD and tolerates bad input', () => {
  assert.match(formatPublishedAt('2026-02-02T03:04:05Z'), /^2026-02-0[12]$/)
  assert.equal(formatPublishedAt(null), '')
  assert.equal(formatPublishedAt('not-a-date'), '')
})
