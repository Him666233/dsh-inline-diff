/**
 * 官方插件更新渠道的浏览器端适配器（1.5.0）。
 *
 * 唯一更新入口是官方 `ctx.remote.pluginManager` 的 `listVersions` 与
 * `updateBundle`：桌面端由 Desktop shell 的包管理器事实驱动、Web 端由官方
 * plugin-manager 的 pnpm 流程驱动，两者都不需要本插件再 spawn `dsh plugin`
 * 或自己读 npm registry。本模块维护一个可注入、可订阅的渠道句柄：
 *   - index.jsx 在 `remote:pluginManager` 可用时安装；
 *   - 设置页用 useSyncExternalStore 订阅并在渠道不可用时给出降级文案；
 *   - 单元测试可以直接注入 mock Remote，不触碰网络或窗口。
 *
 * 失败与回退：
 *   - Remote 抛出 / 返回非 ok 信封 → 归一为 `{ok:false, code:'transport'}`，
 *     设置页显示“官方渠道不可用”，不抛出到渲染层；
 *   - 官方返回的 list/update 结构异常 → 交给 updates.js 的纯函数按 invalid/失败处理。
 */
import { describeVersionList, summarizeUpdateResult } from './updates.js'

/** 当前生效的渠道句柄（由 index.jsx 安装）。 */
let channel = null
/** 订阅者集合：安装/卸载渠道时通知设置页重渲染。 */
const listeners = new Set()

/** 通知所有订阅者；单个订阅者抛错不影响其它订阅者。 */
function emit() {
  for (const listener of [...listeners]) {
    try {
      listener()
    } catch {
      // 订阅者异常不能破坏渠道生命周期。
    }
  }
}

/**
 * 把一个官方 pluginManager Remote 表包装成稳定渠道对象。
 *
 * @param {{ listVersions: Function, updateBundle: Function }} table
 * @returns {{ check: Function, update: Function } | null}
 */
export function createOfficialUpdateChannel(table) {
  if (table === null || typeof table !== 'object') return null
  if (typeof table.listVersions !== 'function' || typeof table.updateBundle !== 'function') return null
  return {
    /**
     * 查询指定包在官方渠道中的可更新版本。
     * @param {string} packageName
     * @param {string} [fallbackInstalled]
     * @returns {Promise<object>} describeVersionList 的结果；传输失败为 refused/transport。
     */
    async check(packageName, fallbackInstalled) {
      if (typeof packageName !== 'string' || packageName === '') return { status: 'invalid' }
      try {
        const answer = await table.listVersions(packageName, {})
        if (answer !== null && typeof answer === 'object' && answer.ok === true) {
          return describeVersionList(answer.value, fallbackInstalled)
        }
        return { status: 'refused', problem: 'transport', reason: '', attempts: [] }
      } catch (error) {
        return { status: 'refused', problem: 'transport', reason: String(error?.message ?? ''), attempts: [] }
      }
    },
    /**
     * 通过官方 updateBundle 更新到指定版本（官方只接受比已装版本新的版本）。
     * @param {string} packageName
     * @param {string} version
     * @param {{registry?: any}} [options]
     * @returns {Promise<object>} summarizeUpdateResult 的结果。
     */
    async update(packageName, version, options = {}) {
      if (typeof packageName !== 'string' || packageName === '' || typeof version !== 'string' || version === '') {
        return { ok: false, code: 'invalid-request', to: typeof version === 'string' ? version : '' }
      }
      try {
        const request = {}
        if (options !== null && typeof options === 'object' && options.registry !== undefined && options.registry !== null) {
          request.registry = options.registry
        }
        const answer = await table.updateBundle(packageName, version, request)
        if (answer !== null && typeof answer === 'object' && answer.ok === true) {
          return summarizeUpdateResult(answer.value, version)
        }
        return {
          ok: false,
          code: 'transport',
          to: version,
          diagnostic: answer !== null && typeof answer === 'object' && answer.error !== null && typeof answer.error === 'object' && typeof answer.error.message === 'string'
            ? answer.error.message
            : '',
        }
      } catch (error) {
        return { ok: false, code: 'transport', to: version, diagnostic: String(error?.message ?? '') }
      }
    },
  }
}

/**
 * 安装（或替换）官方更新渠道句柄；返回只清理自己这次安装的 disposer。
 * @param {object|null} table - `ctx.remote.pluginManager` 命名空间。
 * @returns {() => void}
 */
export function installOfficialUpdateChannel(table) {
  const next = createOfficialUpdateChannel(table)
  if (next === null) return () => {}
  channel = next
  emit()
  return () => {
    if (channel !== next) return
    channel = null
    emit()
  }
}

/** 读取当前渠道句柄（无渠道时为 null）。 */
export function getOfficialUpdateChannel() {
  return channel
}

/** 订阅渠道句柄变化；返回取消订阅函数。 */
export function subscribeOfficialUpdateChannel(listener) {
  if (typeof listener !== 'function') return () => {}
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** 官方插件页导航句柄（可选；由官方 ui-plugin-manager 提供）。 */
let navigatorFace = null

/** 安装官方插件页导航句柄；返回清理函数。 */
export function installOfficialPluginNavigation(face) {
  if (face === null || typeof face !== 'object' || typeof face.openBundle !== 'function') return () => {}
  navigatorFace = face
  emit()
  return () => {
    if (navigatorFace !== face) return
    navigatorFace = null
    emit()
  }
}

/** 读取官方插件页导航句柄；不可用时返回 null。 */
export function getOfficialPluginNavigation() {
  return navigatorFace && typeof navigatorFace.openBundle === 'function' ? navigatorFace : null
}
