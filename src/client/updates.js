/**
 * 版本与更新功能的前端纯逻辑（可单测，不访问 DOM / 网络）。
 *
 * 1.5.0 起插件不再自建 npm registry 查询与 CLI 安装通道：更新统一走 DSH 官方
 * `pluginManager` Remote 的 `listVersions` / `updateBundle`（与官方「插件」页
 * 的 Versions 区域完全同一条渠道，桌面端与 Web 端行为一致）。本模块只做两件
 * 纯展示转换：
 *   - 把官方 `PluginVersionList` 转成版本行（保留 incompatible / bundle /
 *     deprecated / prerelease / tags 等官方字段语义）；
 *   - 把官方 `PluginUpdateResult` 归一成成功 / 失败 / 是否需重启 / 回滚结果。
 *
 * 依赖：无。
 * 失败与回退：
 *   - 响应缺字段 / 版本号非法：跳过该行，绝不抛错；
 *   - 任意未知状态：按“不可安装”或失败处理；
 *   - 日期非法：返回空串（不显示发布时间）。
 */

/**
 * 解析 semver（仅前端用于排序/比较，不参与安装校验）。
 *
 * @param {unknown} text
 * @returns {{major:number,minor:number,patch:number,pre:string[]}|null}
 */
export function parseSemver(text) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(String(text ?? '').trim())
  if (match === null) return null
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    pre: match[4] === undefined ? [] : match[4].split('.'),
  }
}

/**
 * semver 比较：a<b 返回负数，a==b 返回 0，a>b 返回正数（含 prerelease 规则）。
 *
 * @param {unknown} left
 * @param {unknown} right
 * @returns {number}
 */
export function compareSemver(left, right) {
  const a = parseSemver(left)
  const b = parseSemver(right)
  if (a === null || b === null) return 0
  for (const key of ['major', 'minor', 'patch']) {
    if (a[key] !== b[key]) return a[key] - b[key]
  }
  if (a.pre.length === 0 && b.pre.length === 0) return 0
  if (a.pre.length === 0) return 1
  if (b.pre.length === 0) return -1
  const length = Math.max(a.pre.length, b.pre.length)
  for (let index = 0; index < length; index += 1) {
    const x = a.pre[index]
    const y = b.pre[index]
    if (x === undefined) return -1
    if (y === undefined) return 1
    const xn = /^\d+$/.test(x) ? Number(x) : null
    const yn = /^\d+$/.test(y) ? Number(y) : null
    if (xn !== null && yn !== null) {
      if (xn !== yn) return xn - yn
      continue
    }
    if (xn !== null) return -1
    if (yn !== null) return 1
    if (x !== y) return x < y ? -1 : 1
  }
  return 0
}

/**
 * 把官方 `PluginVersionList` 的版本项转成 UI 行数据（官方只返回比已装版本新的版本）。
 * 语义与官方 Plugins 页一致：只有 `bundle === true` 且没有 `incompatible` 的版本可安装；
 * deprecated / prerelease 只做提示，不阻止安装（由用户显式点击 Update）。
 *
 * @param {unknown} list 官方 listVersions 返回值。
 * @param {string} [fallbackInstalled] 备用当前版本（list.installed 缺失时使用）。
 * @returns {Array<object>}
 */
export function buildOfficialVersionRows(list, fallbackInstalled) {
  const rows = []
  if (list === null || typeof list !== 'object' || list.status !== 'listed') return rows
  const installed = typeof list.installed === 'string' ? list.installed : (typeof fallbackInstalled === 'string' ? fallbackInstalled : '')
  const versions = Array.isArray(list.versions) ? list.versions : []
  for (const item of versions) {
    if (item === null || typeof item !== 'object') continue
    if (typeof item.version !== 'string' || parseSemver(item.version) === null) continue
    if (item.version === installed) continue
    const tags = Array.isArray(item.tags) ? item.tags.filter(tag => typeof tag === 'string') : []
    const incompatible = item.incompatible !== null && typeof item.incompatible === 'object' ? item.incompatible : null
    const bundle = item.bundle !== false
    const installable = bundle && incompatible === null
    const reason = installable ? null : incompatible !== null ? 'incompatible' : 'not-bundle'
    rows.push({
      version: item.version,
      latest: tags.includes('latest'),
      current: false,
      publishedAt: typeof item.publishedAt === 'string' ? item.publishedAt : null,
      deprecated: typeof item.deprecated === 'string' ? item.deprecated : null,
      prerelease: item.prerelease === true || (parseSemver(item.version)?.pre.length ?? 0) > 0,
      tags,
      bundle,
      incompatible,
      enginesDsh: incompatible !== null && typeof incompatible.requirements === 'object' && incompatible.requirements !== null
        ? (typeof incompatible.requirements['engines.dsh'] === 'string' ? incompatible.requirements['engines.dsh'] : null)
        : null,
      installable,
      reason,
    })
  }
  rows.sort((a, b) => compareSemver(b.version, a.version))
  return rows
}

/**
 * 把官方 `PluginVersionList` 收窄成设置页可直接渲染的摘要。
 *
 * @param {unknown} list 官方 listVersions 返回值。
 * @param {string} [fallbackInstalled] 备用当前版本。
 * @returns {{status:'listed',installed:string,registry:any,rows:Array<object>,omitted:number,hasUpdate:boolean} |
 *   {status:'refused',problem:string,reason:string,attempts:Array<object>} |
 *   {status:'invalid'}}
 */
export function describeVersionList(list, fallbackInstalled) {
  if (list === null || typeof list !== 'object') return { status: 'invalid' }
  if (list.status === 'refused') {
    return {
      status: 'refused',
      problem: typeof list.problem === 'string' ? list.problem : 'unknown',
      reason: typeof list.reason === 'string' ? list.reason : '',
      attempts: Array.isArray(list.attempts) ? list.attempts.filter(item => item !== null && typeof item === 'object') : [],
    }
  }
  if (list.status !== 'listed') return { status: 'invalid' }
  const installed = typeof list.installed === 'string' ? list.installed : (typeof fallbackInstalled === 'string' ? fallbackInstalled : '')
  const rows = buildOfficialVersionRows(list, installed)
  return {
    status: 'listed',
    installed,
    registry: list.registry ?? null,
    rows,
    omitted: Number.isInteger(list.omitted) && list.omitted > 0 ? list.omitted : 0,
    hasUpdate: rows.some(row => row.installable),
  }
}

/**
 * 把官方 `PluginUpdateResult` 归一成设置页展示所需的结果。
 * 官方语义：`step === 'install'` 且 `result.application` 不是 failed/cancelled
 * 即成功（applied / restart-required / overridden）；失败时 `restore` 表示官方
 * 已自动把被移除的旧版本装回。
 *
 * @param {unknown} result 官方 updateBundle 返回值。
 * @param {string} [requestedVersion] 本次请求的目标版本（result.to 缺失时兜底）。
 * @returns {object}
 */
export function summarizeUpdateResult(result, requestedVersion = '') {
  const fallbackTo = typeof requestedVersion === 'string' ? requestedVersion : ''
  if (result === null || typeof result !== 'object') return { ok: false, code: 'invalid-result', to: fallbackTo }
  const to = typeof result.to === 'string' ? result.to : fallbackTo
  const from = typeof result.from === 'string' ? result.from : ''
  const step = typeof result.step === 'string' ? result.step : ''
  const change = result.result !== null && typeof result.result === 'object' ? result.result : null
  const restore = result.restore !== null && typeof result.restore === 'object' ? result.restore : null
  const restoreSummary = restore === null
    ? null
    : {
        application: typeof restore.application === 'string' ? restore.application : 'failed',
        version: typeof restore.version === 'string' ? restore.version : from,
      }
  if (change === null) return { ok: false, code: 'invalid-result', from, to, step, restore: restoreSummary }
  const application = typeof change.application === 'string' ? change.application : 'failed'
  const succeeded = step === 'install' && application !== 'failed' && application !== 'cancelled' && change.error === undefined
  if (succeeded) {
    return {
      ok: true,
      from,
      to,
      installedVersion: typeof change.version === 'string' && change.version !== '' ? change.version : to,
      application,
      restartRequired: application === 'restart-required' || application === 'overridden',
      restartReason: typeof change.restartReason === 'string' ? change.restartReason : null,
    }
  }
  const error = change.error !== null && typeof change.error === 'object' ? change.error : {}
  return {
    ok: false,
    from,
    to,
    step,
    application,
    code: typeof error.code === 'string' ? error.code : (application === 'cancelled' ? 'cancelled' : 'update-failed'),
    diagnostic: typeof error.diagnostic === 'string' ? error.diagnostic : '',
    restore: restoreSummary,
  }
}

/**
 * 把 ISO 发布时间格式化成 `YYYY-MM-DD`（本地时区）；非法输入返回空串。
 *
 * @param {string|null|undefined} iso
 * @returns {string}
 */
export function formatPublishedAt(iso) {
  if (typeof iso !== 'string' || iso === '') return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}
