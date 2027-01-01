# Changelog

本项目遵循 [Semantic Versioning](https://semver.org/)。

每个版本条目均标注发布日期（Asia/Shanghai）。

| 版本 | 发布日期 | 摘要 |
| --- | --- | --- |
| [1.5.0] | 2027-01-02 | 适配 DSH 0.4.0-rc.2：Host `/tools` 改用 `ctx.tools.getAll()`（含 Agent 作用域与旧版回退），`/read` 支持 workspace environments 多目录，工具清单对齐 0.4.0 新增工具，新增 `apply_patch` 多文件内联差异卡片；更新面板整体改用 DSH 官方 `pluginManager.listVersions` / `updateBundle` 渠道（桌面端与 Web 端共用，移除自建 `/update/*`、npm registry 查询与 CLI spawn）；`engines.dsh` 升至 `>=0.4.1-alpha.2 <0.5.0`（下限提到 0.4.1-alpha.2，上界保持 `<0.5.0`；0.4.1-alpha.2 复验通过），204 项测试 |
| [1.4.1] | 2026-11-21 | 第三方工具自动兼容（Host `/tools` 工具清单 + 动态 keyed 视图补注册；dsh-ssh 的 `ssh_*`、MCP 桥接工具等无需逐个适配；官方富卡片与第三方自带视图让位）、额外可读目录设置（工作区外历史回放）、代码字体 / LF-CRLF / 反向代理前缀 / POSIX 进程组修复、三平台 CI、DSH 0.2.2-rc.5 实测、测试增至 195 项 |
| [1.4.0] | 2026-11-12 | 卡片/输出/弹窗动效（遵循减少动效偏好）、设置页自带版本检查与一键更新/回退、默认界面语言改为跟随 DSH（含旧存档迁移）、行内改动片段语法高亮与强制反色外壳可读性修复、DSH 0.2.2-rc.2 验证 |
| [1.3.0] | 2026-11-08 | 中英双语界面与设置页语言切换（默认中文）、英文文档与双语截图、原创声明、安全加固（2 HIGH + 3 MEDIUM）、详细中文注释与多级回退、首次发布 npm 包 |
| [1.2.6] | 2026-11-07 | 修复官方主题外壳配色、命令失败卡片底部多余外壳、行号图例对齐与单侧适配、徽章隐藏语义等 |
| [1.2.5] | 2026-11-07 | 行号「旧/新」图例、弹窗说明横幅与设置页标题固定、滚动条内缩 |
| [1.2.4] | 2026-11-07 | IN/OUT 滚动条贴边、放大弹窗「修改前/后」栏归入标题并修正横条层级 |
| [1.2.3] | 2026-11-06 | 恢复卡片底部圆角，IN/OUT 竖条改为跟随圆角曲线的左描边 |
| [1.2.2] | 2026-11-06 | IN/OUT 竖条顶格连通、行内高亮降噪与移动标注一致性 |
| [1.2.1] | 2026-11-06 | 移除与官方 Tool 层重复的 `conversation.chat.node` 槽声明 |
| [1.2.0] | 2026-11-06 | 命令执行 / 工具调用卡片 IN/OUT 分段状态与配色 |
| [1.1.1] | 2026-11-06 | 行内字符级高亮连续化 |
| [1.1.0] | 2026-11-06 | 文件卡片语言识别、语法高亮与可配置语言徽章 |
| [1.0.1] | 2026-11-05 | 搜索/网页工具行展开风格、统一轨迹按钮与文案 |
| [1.0.0] | 2026-11-05 | 首个公开开源版本 |
| [0.2.2] | 2026-11-03 | 行内高亮、移动范围、测试 |
| [0.2.1] | 2026-11-03 | 安装与样式修复 |
| [0.2.0] | 2026-11-03 | 展开风格与工具行配置 |
| [0.1.0] | 2026-11-02 | 内部原型 |

## [1.5.0] - 2027-01-02

### 适配 DSH 0.4.0-rc.2

- **对照源码**：官方仓库 `deepseek-ai/deepseek-harness` tag `dsh-v0.4.0-rc.2`（commit `29eacede0b60be1d4943f53ab40854d55a207ffd`），逐项核对 `docs/upgrade-guide/v0.2.2-rc.5 … v0.4.0-rc.2`、`packages/core/tools`、`packages/workspace/workspace`、`packages/client/ui-tool`、`packages/client/ui-slots`、`packages/boot/plugin-manager` 与 `packages/client/ui-plugin-manager` 的实现；审查用源码克隆已在收尾时移除，不进入交付物。
- **工具清单读取重写（第三方工具失效的根因）**：DSH 0.4.0 移除了 `tools.definitions()` / `tools.schemas()`，旧的 `/dsh-inline-diff/api/tools` 恒返回空数组，导致 dsh-ssh 的 `ssh_*`、MCP 等第三方工具的动态展开视图全部注册失败、只剩官方通用行。现在优先调用 `ctx.tools.getAll()`（并合并 `ctx.agents.list()` 中各活跃 Agent 作用域看到的条目），仍保留旧版 `definitions()` / `schemas()` 回退；`tools/change` 照常失效缓存。
- **工作区读取适配多目录 environment**：DSH 0.4.0 的 `Workspace` 不再带 `path`，目录挂在 `defaultEnvironmentId` 指向的 `environment.resources`。`/read` 的 workspace 白名单现在读取每个 workspace 默认 environment 的全部目录（并兼容旧版 `workspace.path` 与 `environments.mainDirectory()` 回退）；此前在 0.4.0 上 `/read` 恒 403，历史回放/Read 行号角标/全文对照全部降级，现已恢复。
- **内建工具清单对齐 0.4.0**：`ENHANCED_DETAILS_KEYS` 补齐官方 DetailsRow 的 `cordis_inspect`、`subagent_fork`、`session_send_message`、`terminal_*` 等全部 key，并加入 `terminal_send`、`user_terminal_list`、`user_terminal_read`；`ENHANCED_GENERIC_KEYS` 加入 `plugin_market`、`change_host`、`list_host`、`list_session`、`list_workspace`、`enter_worktree`、`exit_worktree`、`subagent_oar`、stagehand_*、MCP 资源工具与 im_* 等 0.4.0 新增工具；移除已不存在的 `workflow` / `ralph`。官方富结果卡片（read、read_image、todo_write、ask_user_question、Office/document_*、present、run_code/cua_run_code、cordis_define/run/stop/undefine、cua、timeline_tasks）继续让位保持原生。
- **`apply_patch` 多文件内联差异卡片（新功能）**：DSH 0.4.0 默认提供 `apply_patch` 文件修改工具。现在它由「文件修改卡片」选项接管（可切回 DSH 原生）：从 `meta.diffs` 读取 update/delete/move 的上下文差异，并从补丁参数重建 Add File 的新增内容；多文件补丁按文件分组显示各自路径、增删统计与 hunk，语言按第一个真实路径识别，放大弹窗同样按文件标注；单文件补丁会读取当前文件定位行号，多文件补丁提示行号待定；畸形补丁/元数据安全回退不抛错。
- **0.4.0 工具 block 形状兼容**：`deriveCall` 兼容新的惰性参数读取器 `block.args`（`keys()` / `value()`，流式准备阶段也能显示已到达的字段）与权威 `block.name`（`block.call` 在窗口截断时可能为 null）；旧版 `call.argsRaw` / 测试夹具继续可用。`title.applyPatch` 与相关提示补齐中英文。
- **版本范围**：`engines.dsh` 由 `>=0.2.2-rc.1 <0.3.0` 调整为 `>=0.4.1-alpha.2 <0.5.0`（最初定为 `>=0.4.0-rc.2 <0.5.0`，随后按 DSH 最新发布把下限提高到 `0.4.1-alpha.2`，上界保持 `<0.5.0` 封顶），在 0.4.1-alpha.2 上不再依赖 `compatibility.json` 版本豁免；`engines.dsh` 更新后旧宿主会拒绝加载（1.5.0 使用 0.4.0 的 `getAll()` 与官方更新渠道）。

### 实测反馈修复（DSH 0.4.0 真实会话）

- **写文件卡片误显示「内容无变化」**：0.4.0 的惰性参数视图 `PartialArguments.value(key)` 按设计只返回非字符串的 JSON 值，字符串字段（`write.content`、`edit.old_string/new_string`、`apply_patch.patch`）必须用 `text(key)` 读取。`materializeLazyArgs` 原先只调 `value()`，导致字符串参数全部丢失，`write` 新文件卡片在没有快照时退化成「内容无变化」。现已按 `value() → text()` 读取字符串，并在有 `argsRaw` 时用完整 JSON 补齐惰性视图；`write` 新文件卡片可按参数重建 `+N −0` 的新建差异。
- **快照请求被 effect 清理取消**：`InlineDiffCard` 的快照 effect 依赖了每次渲染可能换引用的 `call.args` / `call.meta` 对象，并且用 `requested` ref 阻止重试；流式更新或重渲染时 cleanup 把 `alive` 置为 false，快照 Promise 返回后被丢弃，`requested` 又让后续渲染不再请求，于是 `write`/`edit` 卡片只能走元数据兜底（新建文件因此显示无变化）。现在只依赖 `call.settled/isError/callId`、稳定的 `readTargetPath` 字符串、`cwd`、`sessionId`，移除 `requested` 守卫，并支持路径变化时重新读取。
- 真实会话复验（DSH 0.4.0-rc.2 Web profile）：根会话 10 次 write + 10 次 edit 均为 `ok`，write 新建文件卡片显示实际 `+N −0` 差异、edit 卡片显示精确旧/新行号；4 个子代理会话各 10 次 write + 10 次 edit 全部 `ok`，子会话继承同一套展示设置（Read 行号角标各 10 个、展开风格下 `ssh_list` / `ssh_cluster` / `win_bash` / `team_task_*` 行均正常）；`tests/model.test.mjs` 改为模拟真实 `PartialArguments` 字符串语义并新增 write 惰性参数回退用例，测试增至 **204 项**。

### 需求版本范围上移（DSH 0.4.1-alpha.2）

- **`engines.dsh`**：由 `>=0.4.0-rc.2 <0.5.0` 调整为 `>=0.4.1-alpha.2 <0.5.0`。下限提高到最新发布的 `0.4.1-alpha.2`（npm dist-tag `alpha`，2027-01-01 发布；`latest` 仍为 `0.4.0-rc.2`）；上界保持 `<0.5.0` 封顶：`0.5.0` 尚未发布，且 0.4.1-alpha.1 / alpha.2 的官方升级指南列出 29 项变更（含 Cordis fiber、组件、服务宿主等破坏性调整），没有依据宣称兼容 0.5.x，因此不放开上界。
- **兼容性验证（0.4.1-alpha.2）**：在独立临时 `DSH_HOME`（profile 仅含官方 bundles + 本插件）启动 DSH `0.4.1-alpha.2` Web profile：Host/Client 正常加载（控制台 `[dsh-inline-diff] client 1.5.0 · enhanced presentation`）、`/dsh-inline-diff/api/ping` 与 `/tools` 返回正常；打开真实历史会话（含第三轮文件测试）回放 20 张文件卡片全部 `ok`（10 张 write 新建差异如 `+4−0`，10 张 edit 行号正常）、10 个 Read 行号角标；展开模式下 24 个增强行全部 `ok`（`win_bash` 15、`job_output` 5、`job_list` 1、`list_agents` 1、`team_task_list` 2），`read` / `todo_write` 保持官方富卡片；0.4.1-alpha.2 升级指南的变更未影响本插件使用的公开 API。
- **影响**：按 DSH 的 `semver.satisfies(version, range, { includePrerelease: true })` 判定，`0.4.0-rc.2` 与更早 DSH 不再被 1.5.0 接受；运行 0.4.0-rc.2 的实例需要先把宿主升级到 `0.4.1-alpha.2`（或更高 0.4.x）才能加载本版本。

### 更新系统切换为 DSH 官方渠道

- **移除自建更新实现**：删除 Host 的 `GET /dsh-inline-diff/api/update/versions`、`POST /dsh-inline-diff/api/update/install`、npm registry 抓取与缓存、`spawn` 官方 CLI、profile 解析、桌面端手动命令等全部逻辑；Host 不再有更新安装路由，也不再导入 `node:child_process`。
- **设置页走官方 `pluginManager`**：新增 `src/client/official-updates.js`，通过可选 `ctx.inject(['remote', 'remote:pluginManager'])` 安装渠道句柄，设置页「版本与更新」调用官方 `listVersions(package, {})` 与 `updateBundle(package, version, { registry })`。桌面端与 Web 端使用同一官方 Remote 服务（桌面端由 Desktop shell 的官方包管理器事实驱动），共享官方的版本校验、安装、自动回滚、`restart-required`、构建脚本审批与 HMR 语义。
- **只呈现官方语义**：只列出比当前版本更新的 registry 版本；标记 latest / 预发布 / 已废弃 / 与当前 DSH 不兼容（含 `engines.dsh` 提示）；更新结果按官方 `application` 区分「已生效」与「重启 DSH 后生效」，失败显示错误码与官方诊断，并显示官方是否自动回滚成功；本地目录/link/Git 安装收到官方 `not-updatable` 时给出明确说明。不再提供回退旧版本/同版本重装/手动命令（官方 `updateBundle` 只接受更新版本）。
- **官方插件页入口**：可选 `ctx.inject(['pluginNavigation'])`，设置页提供「打开官方插件页」按钮，通过官方 `pluginNavigation.openBundle(packageName)` 跳到官方插件详情页（含官方 Versions 区域）。
- **包名同步**：`src/client/project.js` 新增 `PACKAGE_NAME` 常量，`scripts/set-package-name.mjs` 改名时同步更新；设置页调用官方渠道不再依赖写死的旧包名。

### 测试与验证

- 新增/重写测试：`tests/updates.test.mjs` 覆盖官方 `PluginVersionList` 行转换、`describeVersionList`、`summarizeUpdateResult`（applied / restart-required / 失败 / restore / cancelled / 无效结果）与 `official-updates.js` 的 Remote 适配/传输降级；`tests/security.test.mjs` 新增 0.4.0 `getAll()` 工具清单、Agent 作用域合并、旧版回退、移除的 `/update/*` 路由、workspace environments 多目录读取与 fail-closed；`tests/model.test.mjs` 新增惰性 args、`apply_patch` 多文件与 Add File、畸形输入回退。`npm test` 共 **204 项** 全通过；`npm run check` 通过。
- 在 DSH `0.4.0-rc.2` Web profile（Node 24.24.0，Windows 11）实机用独立浏览器 profile 验证：插件 1.5.0 加载无需版本豁免；`/dsh-inline-diff/api/tools` 返回 77 个工具，含全部 `ssh_*`；历史会话中 `ssh_list` / `ssh_exec` / `ssh_upload` 与 `win_bash` 渲染为插件展开风格 IN/OUT 行，`read` / `todo_write` 保持官方富卡片，Read 行号角标正常；`apply_patch` 13 张卡片渲染为多文件内联差异（`types.h +1`、按文件分组的 `types.h` / `security.cpp`、语言徽章与语法高亮），放大弹窗可用；设置页「展开风格 / DSH 原生」即时切换后卡片与官方行正确互换；设置页「检查更新」成功经官方 `pluginManager.listVersions` 返回并显示「已是最新版本」；「打开官方插件页」可跳转。
- 在 DSH `0.4.1-alpha.2` Web profile（Windows 11，Node 24.24.0；隔离临时 `DSH_HOME`，profile 仅含官方 bundles + 本插件）复验：Host/Client 加载成功、`/dsh-inline-diff/api/ping` 与 `/tools` 正常、历史会话回放 20 张文件卡片全部 `ok`、10 个 Read 行号角标、展开模式 24 个增强行全部 `ok`（`win_bash` 15、`job_output` 5、`job_list` 1、`list_agents` 1、`team_task_list` 2），`read` / `todo_write` 保持官方富卡片。
- 桌面端未重启当前的用户桌面进程复测；桌面端与 Web 端共用同一官方 `pluginManager` Remote 与同一份 Host/Client 代码，更新渠道由官方 Desktop shell 包管理器事实驱动。

### 文档

- 中英文 README、npm 包 README、`docs/publish.md` 与发行说明同步 1.5.0：版本号、`engines.dsh`、0.4.0 实测记录、`apply_patch` 支持、官方更新渠道说明与已知限制；移除旧「设置页自带更新与回退 / 手动命令 / 自建 `/update/*`」描述。

## [1.4.1] - 2026-11-21

### 新增

- **第三方工具自动兼容**：Host 半侧新增只读 `GET /dsh-inline-diff/api/tools`，从 DSH `tools` 服务导出当前全局可见的 wire 工具名（去重、排序、最多 500 条，`tools/change` 失效缓存；只回名字，不含 schema、参数或结果）。浏览器半侧新增 `tool-catalog.js`（纯函数筛选）与 `dynamic-tool-views.js`（可注入控制器），把**还没有自己视图**的第三方工具（dsh-ssh 的 `ssh_list` / `ssh_exec` / `ssh_upload` / `ssh_download` / `ssh_tunnel` / `ssh_cluster`、MCP 桥接工具等）自动纳入「其它工具调用」展开风格，不必逐个登记工具名。
- **让位与占用检查**：动态注册前用 `ctx.slots.entries('tool.call.toolview')` 检查 key 是否已被官方富结果卡片或第三方定制视图占用；占用则跳过，注册后若别的注册者后来出现同名视图，控制器释放自己的兜底注册。设置切回 DSH 原生时立即释放全部动态视图并停止轮询；清单每 30 秒或窗口 focus 刷新一次。
- **工具行摘要字段扩展**：通用工具行摘要新增 `alias` / `host` / `localPath` / `remotePath` 等常见字段，`ssh_upload` / `ssh_download` / `ssh_exec` 之类第三方工具即使没有 `description` 也能显示一行有意义的摘要。
- **外观与语言复用现有配置**：第三方工具行由同一个 `EnhancedExpandedTool` 组件渲染，界面语言（中/英/跟随 DSH）、「其它工具调用」的外壳/内部配色、浅色/深色/跟随外观、入场/输出动效与「过程折叠」全部照常生效；不新增设置项，也不新增 localStorage 键。
- **额外可读目录设置（工作区外，高级）**：设置页新增目录清单（最多 12 个），用于历史回放/`str_replace_editor` 读取工作区外文件的“当前文件”补齐行号与全文对照。Host 新增 `GET/POST /dsh-inline-diff/api/read-roots`：清单持久化在 `~/.dsh/dsh-inline-diff/read-roots.json`（0600、临时文件 + rename 原子写），校验绝对路径/存在性/目录类型、拒绝文件系统根、去重、限制条数；错误回稳定 code。`/read` 在 workspaceRegistry 白名单之外，按这份用户显式授权清单放行目录内文本（仍受 2MB/15s/8 并发限制）。

### 修复

- **代码/行号字体未生效（P1）**：`styles.js` 曾把宿主的 `--dsw-font-markdown-code-block-small`（font 简写，含字号/行高/字族）当作 `font-family` 使用，计算值非法，代码与行号会回退成宿主正文字体。改为 DSH 主题文档化的 `--ds-font-family-code`（body）与 `--dsh-font-family-code-default`（:root 内置字体栈）兜底，Windows/macOS 都能拿到真正的等宽代码字体。
- **纯 LF ↔ CRLF 改写显示为「0 变更」（P2）**：`model.js` 先按原始字符串判 nochange，纯换行符改写会判为不等，随后 diff 归一化后又是 0 增删，卡片显示一张“0 变更”的差异卡片。现在在物化预算内先按 `contentLines()` 同样的归一化逐行比较，命中时直接标为 `nochange`；真实内容改动不受影响。
- **带路径前缀的反向代理**：客户端 Host API 以前硬编码根绝对路径 `/dsh-inline-diff/api/*`，部署在 `https://host/prefix/` 后请求会绕过前缀。新增 `resolveApiPath()` 按 `document.baseURI` 的目录部分解析（`/prefix/dsh-inline-diff/api/*`），根路径与桌面 `dsh-app://app/` 行为不变；解析失败回退旧路径。
- **POSIX 安装超时只杀直接子进程**：`runPluginInstall()` 在 macOS/Linux 上用 `detached` 让 CLI 自成进程组，超时用 `process.kill(-pid, 'SIGKILL')` 整组清理（失败再退回单进程 kill）；Windows 仍用 `taskkill /T /F`。
- **旧版 DSH 无 `slots.entries()` 时不再猜占用**：动态兜底控制器在缺少占用查询 API 时整体失效，只保留内建清单，避免覆盖官方富卡片；这是对 `engines.dsh` 下限（0.2.2-rc.1）的防御性回退。
- **更新面板包名改为运行时读取**：Host 以前把 `@him666233/dsh-inline-diff` 写死在 registry 查询与安装命令里，用 `scripts/set-package-name.mjs` 改名后会继续查询/安装旧包；现在从本目录 `package.json` 读取包名（不可读时回退发布包名），改名脚本不再需要同步 Host 代码。
- **路径围栏 `..` 前缀误判**：`inside()` 以前用 `child.startsWith('..')`，会把根下名为 `..notes.txt` 的合法文件判为越界；改为按路径段判断（`..` 或 `.. + sep`）。
- **UTF-16 文本被误判二进制**：`/read` 以前见 NUL 就判 `binary`，记事本「Unicode」（UTF-16LE + BOM）文件无法展示；现在识别 UTF-8 / UTF-16 LE/BE BOM 后再判 NUL。
- **减少动效下常驻呼吸动画未关闭**：入场/输出动画已受 `prefers-reduced-motion: no-preference` 保护，但状态点与 IN/OUT 色条的常驻脉冲仍在播放；新增 `prefers-reduced-motion: reduce` 覆盖，全部静态化。
- **更新安装器健壮性**：CLI 路径增加存在性检查（不存在的 `lib/bin.js` 直接降级为手动命令）；Windows 超时只在 `child.pid` 有效时调用 `taskkill`；桌面端判定只匹配独立路径段，避免工作区路径误命中。
- **Windows 克隆的换行**：新增 `.gitattributes` 强制文本文件 LF（`* text=auto` + 关键扩展名 `eol=lf`），避免 `core.autocrlf` 转换后 `build.mjs --check` 误报 `plugin/client.js` 过期。
- **测试环境隔离**：`update install requires a known profile context` 测试临时清除 `DSH_PROFILE` / `DSH_HOME`，在 DSH 自己的终端里跑 `npm test` 不再因继承宿主环境而失败。
- **macOS 测试夹具**：`tests/security.test.mjs` 的临时目录先做 `realpath()`，避免 macOS `TMPDIR=/var → /private/var` 符号链接导致 realpath 期望值不一致（Windows 无此问题）。
- **CI 只有 ubuntu**：`.github/workflows/ci.yml` 改为 `ubuntu-latest` / `windows-latest` / `macos-latest` 三平台矩阵（`fail-fast: false`），覆盖 taskkill/SIGKILL、盘符/POSIX 路径、CRLF 归一化等平台分支。

### 安全加固（1.4.1 安全复核）

- **`/read` 任意根目录读取（HIGH）**：此前 `cwd` 完全由请求方给出，只要通过浏览器信任边界，同源第三方主题/插件就能把根设成盘符根或 `/`，读取宿主进程可读的任意小文件（≤2MB）。现在 Mount 了 DSH `workspaceRegistry` 的 profile 只允许读取**已注册 workspace 或其子目录**；registry 存在但读取/列表失败时 fail-closed 返回 403，卡片降级为差异块。registry 不存在的嵌入式/旧 profile 保持旧行为（见已知限制）。工作区外文件可通过设置页「额外可读目录」显式授权；清单由 Host 持久化、校验目录/拒绝文件系统根/最多 12 条，`/read` 只对授权目录内的文本放行。
- **回退围栏的 DNS rebinding（MEDIUM）**：`isTrustedHostRequest()` 在回退路径中新增 TCP 对端校验——`Host` 写成 loopback 但 `socket.remoteAddress` 不是本机时拒绝；明确绑定非 loopback 地址的 LAN/远程 profile 仍按设计放行。
- **复核确认的既有控制**：所有路由先过 `connection.admit`（无 connection 时回退 Host/Origin/跨站围栏）；`/read` 双层 realpath containment、符号链接/junction 围栏、2MB 上限、15s 超时、8 并发；POST 仅接受 JSON 且请求体 1MB/10s 上限；快照条数/单侧/总量三重预算；更新接口固定包名 + registry 版本白名单 + profile 名白名单 + argv 直传不经 shell + 240s 超时杀进程树；错误固定文案不回显路径/errno/堆栈；客户端无 `innerHTML` / `dangerouslySetInnerHTML` / `eval`。
- **剩余风险（未改代码，文末说明）**：更新面板信任 npm registry 与发布账号（无签名校验）；同源 XSS 仍可调用展示 API 与「额外可读目录」设置 API（读取范围由用户授权清单决定，但 XSS 可自行添加目录）；无 workspaceRegistry 的嵌入式 profile 保留旧的调用方根行为。

### 测试

- 新增 `tests/tool-catalog.test.mjs`（6 项：内建清单跳过、占用让位、去重/上限、异常输入）与 `tests/dynamic-tool-views.test.mjs`（8 项：动态注册、后来占用时让位、禁用释放、清单失败降级、旧版 DSH 无 entries 时禁用、单 key 注册失败不中断、并发刷新合并、定时器清理）。
- 新增 `tests/api-path.test.mjs`（6 项：根路径、反向代理前缀、`dsh-app://`、非法 base 回退、action 归一化）；`tests/model.test.mjs` 新增 2 项（LF/CRLF 改写判 nochange、真实改动不被吞）。
- `tests/security.test.mjs` 新增 `/tools` 路由 4 项、`/read` 只读已注册 workspace 1 项、缺失 cwd/path 1 项、回退围栏非 loopback 对端 1 项、额外可读目录授权/拒绝与非法目录校验 2 项；`npm test` 共 **195 项**。

### 兼容性

- 在 DSH `0.2.2-rc.5`（Web profile）实测：插件加载、Host `/tools` 返回 `ssh_*` 等第三方工具名、`ssh_list` / `ssh_exec`（不存在的 alias，立即失败，未连接远程）行渲染为展开风格 IN/OUT、同一会话中的 Read 行保持官方原生视图、设置页「其它工具调用 = 展开风格」即时生效；另实测第三方工具行沿用 English 语言切换与「外壳浅色 / 内部深色」配置。`engines.dsh` 保持 `>=0.2.2-rc.1 <0.3.0`。
- Windows 11（Node 24.22.1）实机：`npm run check` 与 195 项测试通过。macOS 无实机，本轮按代码级审计处理并修复了测试夹具（`realpath(tmpdir)`），CI 已配置 `windows-latest` / `macos-latest` 矩阵，推送后由 CI 实跑验证。桌面端 1.4.1 未重启复测，但第三方工具兼容与 Web 共用同一 `webServer` Host 路由、`tools` 服务与浏览器半侧代码路径。

### 其他

- 版本号升至 `1.4.1`（`package.json` / `package-lock.json` / `plugin/package.json` / `src/client/project.js` 四处一致）；`plugin/client.js`、`plugin/cordis.patch.yml` 重新构建。
- 修正 README「项目结构」中缺失的 `updates.js` 行，补充 `tool-catalog.js` / `dynamic-tool-views.js`；中英文 README 与 `docs/publish.md` 的版本号与测试数量同步更新。

## [1.4.0] - 2026-11-12

### 新增

- **卡片与弹窗动效**：运行中的命令/工具卡片从无到有时播放 200ms 淡入 + 4px 上浮；OUT 从「执行中…」占位切换到真实输出时播放 160ms 淡入；设置弹窗与放大弹窗打开时遮罩淡化、对话框 200ms 轻微上浮缩放。只对“从无到有”的瞬间生效，历史回放、已结算的快速调用和状态未变化的重渲染都不加动画；只用 opacity/transform（不触发重排）；缓动为强 ease-out 阻尼曲线，无回弹与夸张位移；`prefers-reduced-motion: reduce` 下全部关闭。新增 `motion.js` 的 `ENTRANCE_DURATION_MS` / `OUTPUT_REVEAL_DURATION_MS` / `isLiveToolState` / `prefersReducedMotion` 与对应单元测试。
- **设置页自带版本检查、更新与回退**：设置面板新增「版本与更新」：检查 npm 全部版本（最新/当前/已废弃/不可安装、发布时间、当前 DSH 版本），任意版本可更新、回退或重新安装。Web 端由 Host 调用官方 `dsh plugin --profile <name> add @him666233/dsh-inline-diff@<版本>` 一键安装（进程内串行、版本白名单、240 秒超时杀进程树；CLI 失败自动回滚并返回日志，成功后提示重启 DSH）；桌面端 v1 受官方「先退出桌面端再改 profile」约束，显示版本列表与可复制命令。
- **Host 更新 API**：`GET /dsh-inline-diff/api/update/versions`（registry packument、60 秒缓存、12 秒超时）与 `POST /dsh-inline-diff/api/update/install`（版本白名单 + 串行安装 + 安装后复核），沿用既有同源/loopback 准入与 JSON/请求体限制；新增客户端纯逻辑模块 `updates.js`（semver 比较、版本行标记、动作判定、发布时间格式化）与 4 项单元测试。
- **中英双语文案**：更新面板、动效相关提示新增 22 个 `update.*` 文案，中英字典各 242 键保持一致；新增字典键集合/占位符一致性与更新功能文案完整性测试。

### 改进

- **默认界面语言改为「跟随 DSH」**：设置默认值由固定中文改为 `auto`，选项显示「跟随 DSH（默认）」/「Follow DSH (default)」；DSH 中文时显示中文、其它宿主语言显示英文、宿主语言未知时中文兜底。新增内部字段 `languageChosen`：旧存档若从未明确选择过语言（旧默认中文）会一次性迁移为跟随 DSH，曾明确选择英文的保留英文并视为已选择，之后用户在设置页明确选择中文/英文/跟随 DSH 都永久保留；`resetSettings` 恢复为跟随 DSH。
- **可读性修复**：行内词级改动片段底色（增删色 30% 左右）上的语法高亮 token 在浅色/深色下对比度曾低至 3.0–3.4；现按上下文把 token 与前景色混合（浅色 50%、深色 55%、强制反色外壳 40%/35%），并新增“外壳色调与外观相反时切换对应调色板”的规则，使强制深/浅外壳下的代码高亮也可读；Read 范围徽标文字在浅色外观下提升到二级前景色。
- **兼容性验证**：在 DSH `0.2.2-rc.2`（Web profile）完成完整回归：插件加载、执行快照/只读文件 API、语法高亮与行内改动片段、官方/第三方主题、浅色/深色外观、强制外壳/内部色调、设置页与更新面板、动效与减少动效、i18n；`engines.dsh` 保持 `>=0.2.2-rc.1 <0.3.0` 不变。
- **测试**：`npm test` 共 **164 项**（新增 updates 4 项、i18n 完整性/默认值迁移与动效相关断言，以及更新路由准入/输入校验 4 项安全测试）。

### 安全加固（版本更新功能新增面）

- **更新 API 沿用既有同源/loopback 准入**：读版本与安装接口都在读取 body 前经过浏览器信任边界；安装接口只接受 `application/json`。
- **输入白名单**：版本号必须 ≤100 字符且符合 semver，且必须存在于 registry 版本列表并可安装；安装包名固定为 `@him666233/dsh-inline-diff`，客户端无法指定任意包或任意 pnpm spec。
- **命令执行安全**：安装通过 `spawn(process.execPath, argv)` 直传参数、不经 shell；profile 名做 `[A-Za-z0-9._-]` 白名单；installAnchor 必须是当前安装锚点的 `@deepseek-ai/dsh/package.json`，CLI 必须是绝对路径，否则降级为手动命令；进程内单任务互斥，240 秒超时用 `taskkill /T /F`（POSIX `SIGKILL`）清理进程树。
- **资源上限**：registry packument 响应按 Content-Length 与正文双重限制 2MB，版本列表最多保留 200 条，避免异常响应导致 Host 内存膨胀。
- **信息最小化**：更新接口只回传 profile 名称，不返回本机绝对 profile 路径。
- 复核 `npm audit`（含 devDependencies）0 漏洞；`glass-filters.js` 中唯一一处 `innerHTML` 写入的是模块内静态 SVG filter 常量，不含任何用户/网络输入。

### 变更

- 版本号升至 `1.4.0`（`package.json` / `package-lock.json` / `plugin/package.json` / `src/client/project.js` 四处一致）；`plugin/client.js`、`plugin/cordis.patch.yml` 重新构建。
- 文档：`README.md` / `README.en.md` / `plugin/README.md` / `plugin/README.en.md` 更新 1.4.0 功能、默认语言、更新面板与动效说明；`docs/publish.md` 更新目标版本与检查项；`docs/display-behavior.md` / `.en.md` 增加「动效」「版本与更新面板」章节并更新隐私说明。
- 数据与隐私说明更新：默认仍无网络请求；仅在用户主动「检查更新 / 安装」时访问 npm registry 并调用本机 `dsh` CLI，请求只含包名/版本号，不发送会话内容、文件内容、密钥或设备信息。

## [1.3.0] - 2026-11-08

### 新增

- **插件级界面语言（中文默认 / English / 跟随 DSH）**：设置页与设置弹窗顶部新增「界面语言」选择，切换立即生效、无需刷新；默认中文，不修改 DSH 全局语言。新增 `src/client/i18n.js`（语言解析、字典翻译、组件包装与回退链），全部插件界面文案（卡片、弹窗、工具行、Read 范围、设置、aria-label/title、空/错误状态）统一走双语字典。
- **完整英文文档与双语截图**：新增 `README.en.md`、`plugin/README.en.md`、`docs/display-behavior.en.md`；中文文档为默认主文档，三份文档顶部提供中/英切换；新增 `docs/en/` 英文界面截图（与中文截图同名一一对应）。
- **原创声明**：插件设置页醒目位置与各文档标题后新增原创声明，说明本项目完全原创、与 JanEickholt/dsh-inline-diff 及任何同名插件/仓库无关、功能相似纯属巧合、实现与代码效果完全不同、开发时未参考同类插件、不是衍生或复刻作品。
- **维护者文档**：新增维护者本地 GitHub 上传说明（放在工作区根目录，不进入仓库、不随发行包发布）；[docs/publish.md](docs/publish.md) 增加发布节奏（先 GitHub 源码 + Release，再 npm 发布）与 1.3.0 口径。
- **测试**：新增 `tests/locales.test.mjs`（i18n 语言解析/回退/占位符/迁移）与 `tests/security.test.mjs`（信任边界、路由、快照预算、高亮转义、物化预算等 31 项）。

### 安全加固（安全审计结论：无 CRITICAL；修复 2 HIGH + 3 MEDIUM）

- **Host 只读 API 的浏览器信任边界（HIGH）**：优先复用 DSH `connection.admit`（Host / Origin / 跨站围栏 + HttpOnly、SameSite=Strict 会话 Cookie），无 `connection` 服务时回退 loopback / 绑定地址 + 同 authority Origin 围栏；任何异常都不 fail-open，防止 DNS rebinding 与未认证远程读取。
- **快照内存总预算（HIGH）**：在条数与单侧上限之外新增 64MB 总字节预算与字节记账 LRU，避免异常输入把 Host 内存放大到 OOM。
- **路由与输入加固（MEDIUM）**：仅接受 JSON（415）、action 预检（404）、请求体 1MB + 流式上限 + 10 秒超时（413/408）、`/read` 15 秒超时与 8 并发（429/504）、统一安全响应头、错误改为语义状态码 + 固定文案（不回显绝对路径 / errno / 堆栈）。
- **客户端物化预算（MEDIUM）**：20 万行 / 单行 100 万字符预算在拆分逐行对象之前生效，超限降级为「文件过大」提示，避免 4MB 级输入冻结或撑爆渲染进程；`locateOnce` 与移动块候选对增加复杂度护栏。
- **其他**：`read-range-dom` 在 `document.body` 缺失 / 观察异常时安全回退；CI 增加最小权限 `permissions: contents: read`；`npm audit`（含 devDependencies）0 漏洞，客户端无 `innerHTML` / `dangerouslySetInnerHTML` / `eval`。

### 改进

- **代码结构与注释**：客户端模块按「一个文件只做一类事」重新梳理（i18n 独立成模块）；关键路径补充详细中文注释（职责、输入输出、边界与回退）；核心逻辑抽为纯函数以便测试。
- **多级回退**：修改前全文（快照 → 文件读取 → 差异块 → 说明）、全文对照、超大输入、语法高亮、界面语言（设置 → 中文 → key）、设置存储（localStorage → 内存默认值）、Host API 准入（connection → 本地围栏 → 403 降级）等均明确回退层级，最终给出可读说明而不是静默失败或抛错。
- **安装方式文档**：npm 为主推方式（自 1.3.0 起 `dsh plugin add @him666233/dsh-inline-diff`），同时保留本地目录 / 手动 link / GitHub Release 安装；补充升级、卸载与按 profile 安装说明。
- **仓库文件取舍**：明确构建产物 `plugin/client.js`、`plugin/cordis.patch.yml` 必须提交，`release/` 下的发行包作为 GitHub Release 资产而不进入源码历史等规则。

### 变更

- 版本号升至 `1.3.0`；`package-lock.json` 同步；`plugin/package.json` 的 `files` 增加 `README.en.md`；`build.mjs` 保持包名单一来源（`client.js` 模块 id 与 `cordis.patch.yml` 自动生成）。
- 新增 `scripts/build-release.mjs`：一键生成 GitHub Release 两个 zip 与 `SHA256SUMS.txt`，并在打包前校验版本号三处一致、bundle patch / 客户端入口存在、包名在 manifest / patch / `client.js` 三处一致、构建产物与源码一致。
- 文档截图：新增英文 `docs/en/` 12 张；中文设置页、放大弹窗截图按 1.3.0 新界面重拍（含语言选择与原创声明）。

## [1.2.6] - 2026-11-07

### 修复

- **外壳配色不跟随官方主题（切回原版皮肤后卡片与设置弹窗仍是蓝色）**：官方 DSH 主题把 `--dsw-alias-*` token 定义在 `body` 上，而皮肤插件把同样的 token 定义在 `:root` 上；插件此前把派生变量声明在 `:root`，var() 在根元素处解析时看不到 body 上的主题 token，只能一直使用硬编码兜底值（按第三方蓝色皮肤调的蓝），于是官方主题下卡片外壳、设置弹窗、下拉与分段控件仍然是蓝色。现在派生变量与浅色外观覆盖都声明在 `body`（与主题 token 同一层解析），官方主题、皮肤主题、第三方主题以及浅色/深色外观都能正确跟随；兜底色也改成中性灰，不再携带皮肤专属的蓝色调。
- **设置弹窗在官方深色主题下过亮（发白）**：官方深色主题的 `--dsw-alias-bg-overlay` 是用于遮罩的中间灰（约 `#61666b`），设置弹窗此前用它做弹层底色，深色外观下整块面板会发白、文字对比度变差；现在弹层表面改用主题分层 token `bg-layer-2`（官方深色下 `#2c2c2e`，与宿主设置弹窗的深灰一致；浅色外观下仍为浅色），标题、说明与控件文字保持浅色，观感与官方设置弹窗一致。
- **命令执行失败时底部多出一段外壳**：失败的命令卡片在 IN/OUT 面板下方又渲染了一条重复的错误文本（`.enhanced-error`），把卡片底部多撑出一块外壳底色，看起来像「最下面的外壳边没有去掉」。现在错误只保留在 OUT 段（红字），命令卡片与其它工具行一样在 IO 面板处结束，不再有额外的外壳带。
- **第三方主题下「放大」按钮与折叠冲突（先折叠、再点才打开）**：claude-style 等主题会在 `document` 捕获阶段拦截任何位于 `[aria-expanded]` 行内的真实点击——停止传播、播放折叠动画后再对该行重放一次合成 `.click()`。文件卡片头部本身就是 `[aria-expanded]` 折叠按钮，且「放大 / 轨迹 / 文件路径」按钮都在其中，于是点「放大」被主题替换成一次头部点击，表现为先折叠卡片、第二次点击才打开弹窗。修复：头部增加 `aria-haspopup="false"`（合法 ARIA、无弹层语义）作为主题点击拦截的豁免；头部与「放大」只响应真实用户手势（忽略程序合成的 `.click()` 重放）；无差异时「放大」改用 `aria-disabled` 而不是原生 `disabled`，避免点击穿透到折叠头部。
- **与主题插件的 slot 优先级冲突**：claude-style 等主题也注册 keyed `tool.call.toolview`（部分 key 使用 priority `-1`），与插件原来的 `-1` 相同会抛 `keyed slot "tool.call.toolview" already has an entry`，导致整组工具视图注册失败、卡片不显示。keyed 视图优先级改为 `-100`（最低者渲染），两类插件可共存，本插件的卡片与工具行正常显示。
- **行号「旧 / 新」图例错位与单侧适配**：图例条原本用 9px 字号声明 `2.2em` 列宽，而行号行用 12px 字号，`em` 基准不同导致两列宽度不一致，「旧 / 新」字样落在行号列的左上方、没有对齐；现在图例条与行号行共用同一字号基准（只有图例文字本身缩小到 9px），两列右边缘与行号列完全对齐。另外新建文件（`write` 新文件）与纯删除的修改点只有一侧行号，图例现在按修改点实际存在的行号只显示对应一侧（例如新建文件只显示「新」，整份文件被清空的纯删除只显示「旧」；带上下文行的修改点两列仍有行号，因此照常显示「旧 新」）。图例判定抽成纯函数 `gutterSides()` 并新增 3 项回归测试（纯删除 / 纯新增 / 含上下文 / 无行号），`npm test` 共 63 项。
- **明暗外观镜像**：外观属性同时写到 `html` 与 `body`，并监听 `body` 的 `data-ds-dark-theme` 与主题属性变化、系统外观媒体查询；官方主题下切换浅色/深色会立即重算外壳与语法配色。
- **语言徽章「隐藏」语义**：选择「隐藏」时现在隐藏全部语言徽章（包括纯文本标记与未知语言徽章），不再出现「设为隐藏后纯文本/未知语言徽章仍然显示」的矛盾；「未知语言」选项只在徽章可见时生效。
- **`str_replace_editor` 卡片措辞**：该工具本身不产生 Host 执行快照，实时卡片不再显示「这是历史回放」的说明；改用以「不保存执行快照」开头的专用说明，放大弹窗的「全文对照」置灰原因同步更新。真正的历史回放（edit / write 快照丢失）仍保留原有「历史回放」文案。
- **行内卡片未展开行数少计**：折叠预算耗尽后，「另有 N 行未展开」现在按整份 diff 的总行数计算，不再只统计预算耗尽前遍历到的修改点。
- **清理死代码**：移除已不再注册的 `EnhancedToolCallTree` / `ToolBranch` / `NativeCompactTool` 组件与 `.enhanced-native*` / `.enhanced-call-row` / `.enhanced-subcalls` 样式；`syntax-styles.js` 顶部注释的色相窗口更新为与实际测试一致的 180°–285°。

### 变更

- 版本号升至 `1.2.6`；同步更新 README、插件 README 与显示行为说明；12 张文档截图按当前「官方原版」外观（深色为主，另附浅色外观）全部重拍（旧截图是在第三方蓝色皮肤下生成的）；新增 `release/RELEASE_NOTES-1.2.6.md` 与 1.2.6 发行包。

## [1.2.5] - 2026-11-07

### 改进

- **行号栏可读性**：文件卡片每个修改点新增「旧 / 新」两列行号图例（放在修改点横条下方、与行号列对齐；该修改点有精确行号时显示）；删除行的旧行号、增加行的新行号分别用对应语义色轻微染色并加粗，换行/行号错位时一眼就能分辨哪个数字是修改前的行、哪个是修改后的行。
- **放大弹窗说明横幅固定**：历史回放、行号待定、全文对照不可用等说明横幅移出滚动区域，成为标题与「修改前/修改后」栏之间的常驻横幅；滚动条只属于对比内容区域，从横幅和「修改前/修改后」栏下方开始，不会再覆盖横幅。
- **设置弹窗标题改为固定横幅**：「内联差异 · 显示样式」标题、说明文字与关闭按钮组成固定横幅，内容在其下方独立滚动，滚动条不再覆盖横幅，也不会随内容滚走。
- **设置弹窗滚动条内缩**：滚动容器内缩并取消贴边，滚动条不再贴着（甚至有溢出感的）弹窗外缘；弹窗自身裁剪圆角，滚动到最顶/最底时不再有头部/尾部溢出。

### 变更

- 版本号升至 `1.2.5`；同步更新 README、插件 README 与显示行为说明。

## [1.2.4] - 2026-11-07

### 修复

- **IN/OUT 滚动条贴到卡片边框**：工具调用 / 命令执行卡片里，输入段和输出段各自是独立的滚动区域（互不影响）。原先两段的滚动容器都在段内留了右侧内边距，滚动条离卡片右边框约 10px，看起来偏内；现在滚动容器直接延伸到卡片右边缘，滚动条贴着边框显示（与文件修改卡片一致），代码文字的内边距由滚动容器自己保留，文字不会被滚动条压住。
- **放大弹窗「修改前 / 修改后」栏归入标题**：该栏原来位于弹窗滚动区内部并用 sticky 吸顶，导致右侧滚动条从弹窗最上方（越过该栏）一直拉到最底部。现在它被移出滚动区，作为弹窗标题区的一部分（在文件名标题行与对比内容之间），右侧滚动条自然从该栏下方才开始，滚动区域也相应下移。
- **修改点横条层级修正**：修改点横条（含文件名、旧→新行号范围、±统计）现在固定在滚动区域顶部（该区域本身就在「修改前/后」栏下方），不会再与标题栏、该栏或其下边框发生遮挡；滚动时横条只覆盖对比内容，不会盖到标题图层。

### 变更

- 版本号升至 `1.2.4`。

## [1.2.3] - 2026-11-06

### 修复

- **恢复卡片底部圆角**：1.2.2 为了消除 OUT 竖条底部的缺口，把有内容体的卡片底部改成了方角，圆角因此消失。现在恢复卡片原有圆角；IN/OUT 竖条不再用绝对定位的色块，而是改为每段的 **2.5px 左描边**，最后一段的左描边带底部左圆角，于是 OUT 竖条会**沿着卡片圆角曲线一直拐到卡片底边**——圆角和「无缺口贴底」同时成立，命令执行卡片与工具调用卡片一致。
- 运行/准备中状态的竖条脉动改为对描边颜色做明暗呼吸（`dsh-inline-diff-bar-pulse`），不再依赖伪元素透明度。
- 版本号升至 `1.2.3`。

## [1.2.2] - 2026-11-06

### 修复

- **IN/OUT 分段竖条顶格连通**：命令执行卡片与工具调用卡片的左侧竖条不再上下留空——IN 竖条从卡片标题栏下沿一直延伸到 IN/OUT 分隔细线，OUT 竖条从细线下沿一直延伸到卡片底边；两段之间只保留那根 0.5px 细线作为分隔，不再额外空出一段。标题栏与 IO 面板之间的弹性间距已移除（标题文字改用内边距留白），有内容体的卡片底部改为方角，避免底部圆角把 OUT 竖条的末端裁掉一圈看起来像留白。
- **文件编辑卡片行内高亮降噪**：token 对齐时，两侧共享的空白/标点（空格、逗号、连字符、括号等）偶尔会被误标成"改动"，导致整行替换的删除行出现零散深色碎片，看起来像有内容被"移动"了。现在：孤立的空白/标点改动不再单独高亮；只有两侧都是真正改动内容时才把中间的空白/标点并入同一条高亮带。删除行因此显示为干净的整行红底，新增行只高亮真实插入的片段。
- **移动标注一致性**：单行移动的显著性判定由 UTF-16 长度改为**显示宽度**（CJK/全角按 2 格计算）。中文短行（例如 6 个汉字 = 12 格）现在与同宽度的英文行一样会得到「移至 / 移自」标注，不再出现同类移动有的标注、有的没有标注的观感。
- **状态点行为核查**：命令执行与工具调用卡片的头部状态点均为——运行/准备中 = 主题品牌色 + 脉动闪烁；完成且输入与输出都成功 = 绿色；任一失败、非零退出码或信号中止 = 红色（用户主动中止 = 警告色）。本轮核查确认两种卡片逻辑一致，无需改代码。

### 变更

- 版本号升至 `1.2.2`；新增行内高亮与中文单行移动的回归测试（`npm test` 共 60 项）。

## [1.2.1] - 2026-11-06

### 修复

- **与 DSH 官方 Tool 层重复的 `conversation.chat.node` 槽声明**：插件过去会 shadow `conversation.chat.node` 的 `tool-call` 条目并再次声明 `tool.call.toolview` 子槽；在 dsh `0.2.2-rc.1` 中，官方 Tool 层（`@deepseek-ai/dsh-client-ui-tool`）已经拥有该条目并声明同一个子槽，重复声明会抛 `slot "tool.call.toolview" is already declared`，使该覆盖无法注册、并在客户端启动/热更新时产生槽声明错误。现已移除该 shadow 注册，改由官方 tool-call 树按工具名分发本插件的 keyed `tool.call.toolview` 视图；文件修改差异卡片、命令执行 / 工具调用的 IN/OUT 展开行、Read 范围与设置面板均不受影响，未登记的工具沿用官方通用行。
- 新增说明到 README「内部实现 / 已知限制」，并同步插件版本到 `1.2.1`。

## [1.2.0] - 2026-11-06

### 新增

- **IN/OUT 分段状态**：命令执行卡片与其它工具调用卡片不再共用一条整卡竖线，左侧色条拆成「输入段」与「输出段」两条独立竖条，各管各的状态：
  - IN：参数准备中 / 已提交、等待输出 = 主题品牌色（脉动）；输入侧完成 = 绿色；输入侧失败 = 红色；
  - OUT：执行中 = 品牌色（脉动）；输出成功 = 绿色；执行失败 / 非零退出码 / 被信号中止 = 红色；用户中止 = 警告色。
- **失败归因**：工具结果错误按错误码区分输入侧与输出侧——`INVALID_ARGS`（参数未通过 schema 校验）、`UNKNOWN_TOOL`（工具不存在/不可达）、`ABORTED_BEFORE_DISPATCH`（未派发即中止）归为输入侧；其余执行期错误（工具体抛错、超时、文件系统错误等）以及命令的非零退出码 / 信号中止归为输出侧。缺少错误码时，若原始参数不是合法 JSON 对象，同样判定为输入侧。输入侧失败时 OUT 段标记为「跳过」并保持中性色，错误文本照常展示。
- **分段文字颜色**：输入侧失败时 IN 代码为红字，输出侧失败时 OUT 代码为红字；正常内容使用跟随内部配色与浅色/深色外观的默认前景色（`--did-io-fg`，浅色内部深字、深色内部浅字）；标签与分隔线也改用内部配色 token，修复「内部配色=浅色」时浅底浅字的问题。
- **等待输出占位**：参数已提交、输出尚未返回时，OUT 段显示品牌色脉动竖条与「执行中…」占位，分段状态在输出返回前就可读。
- 新增 `tests/tool-status.test.mjs`（9 项）覆盖错误归因与分段状态规则；`npm test` 共 57 项。

### 变更

- 版本号升至 `1.2.0`；同步更新 README、插件 README 与插件包版本。

## [1.1.1] - 2026-11-06

### 修复

- **行内高亮不再被切成零散词块**：一个被替换的表达式里，两侧共享的空格、逗号、括号、运算符等「无内容 token」过去会被当成未改动而留白，导致同一处增删在视觉上被拆成一个个小色块。现在会把两个改动 token 之间夹着的空白与标点并入改动区，同一段替换显示为一条连续的高亮带；真正被双方共享的单词 / 标识符仍然留白，因此相邻的两处独立修改依旧能区分。
- 新增 3 项行内高亮回归测试（整段替换、共享运算符、共享单词分隔），`npm test` 共 48 项。

## [1.1.0] - 2026-11-06

### 新增

- **文件语言自动识别**：编辑 / 写入卡片按文件路径自动识别语言，共支持 57 种语言与标记格式。识别顺序为「复合扩展名 → 特殊文件名 → 普通扩展名 → 无扩展名脚本的 shebang 首行」：`.d.ts`、`.min.js` 等复合扩展名，`Dockerfile`、`Makefile`、`CMakeLists.txt`、`nginx.conf`、`Jenkinsfile`、`Cargo.toml`、`.gitignore`、`.env` 等特殊文件名，以及 `#!/usr/bin/env node` 等脚本首行都会参与识别；`.txt`、`.log`、LICENSE 等显式文本文件标记为纯文本并跳过高亮。
- **语言徽章**：卡片头部文件路径旁与放大弹窗副标题处显示一枚中性小徽章，支持「短代码 / 全名 / 隐藏」三档。识别不到语言时按设置显示「未知语言」徽章（虚线边框）或完全不显示；徽章只使用宿主前景/边框 token，不使用红、绿。
- **逐语言语法高亮**：内联差异卡片、左右对照弹窗（变更块与全文对照）中的代码行按检测到的语言着色；词法结果按行缓存，同一修改卡片的重复渲染不会重复分词。
- **绕开增删色的高亮配色**：所有语法高亮前景色被约束在蓝→紫区间（色相 180°–285°），红、绿、橙、黄、品红及其相近色一律不参与高亮；每个颜色在官方深色 / 浅色代码底色上的 WCAG 对比度 ≥ 4.5:1，在增删行 11% 与行内 30% 的红绿底色上仍可读。新增/删除行的红绿底色、左侧色条与行内 changed 高亮完全不受影响。
- **高亮设置**：设置页新增「语法高亮」（开启 / 关闭）、「语言标识」（短代码 / 全名 / 隐藏）、「未知语言」（显示「未知语言」/ 不显示）、「字体强调」（颜色 + 字体样式 / 仅颜色）四项，改动即时生效并持久化；关闭高亮、未知语言、纯文本时回退到默认前景色，并在浅色/深色外观下各自保证可读。
- **支持语言说明**：设置页可展开查看当前支持的全部 57 种语言；TOML / JSONC / Vue / Svelte / Astro 等映射到最接近的基础语法（INI / JSON / HTML / XML）。
- **测试与配色安全约束**：新增语言识别、highlight.js token 提取与行渲染单元测试；新增配色安全测试（色相窗口、WCAG 对比度、增删底色混合对比度、CSS 不得引入红绿），`npm test` 现覆盖 45 项。

### 变更

- **设置存储键升级为 `dsh-inline-diff.settings.v4`**：v4 → v3 → v2 自动迁移并删除旧键；顺带修复了旧记录带 `previousTranscript` 时因变量初始化顺序（TDZ）导致整份设置被静默重置为默认值的既有问题。
- 客户端构建新增构建期依赖 `highlight.js@11.11.1`，语法模块随 `client.js` 一起打包，运行时无新增依赖（`client.js` 约 654 KiB）。
- 版本号升至 `1.1.0`；同步更新 README、插件 README、插件管理器描述与中英文本地化文案。

## [1.0.1] - 2026-11-05

### 新增

- **壳 / 内双色层扩展到三类卡片**：文件修改、命令执行、其它工具调用都使用「主题外壳 + 官方明暗内部」的套壳结构；命令执行卡片去掉整卡绿色蒙层，成功/失败只由状态点、退出码与左侧色条表达。
- **每类卡片独立配色**：三类卡片各自新增「外壳配色 / 内部配色」选项，外壳可选自动（主题+外观）/ 浅色 / 深色，内部可选自动（官方外观）/ 浅色 / 深色 / 与外壳一致；三类互不影响。
- **外壳细节对齐官方**：外壳左右边框收细并去掉左右内边距；圆角改用宿主官方半径 token（外层 16px、内部 8px），内、外两层使用不同曲率。命令/工具卡片有内容时去掉底边框、内部面板直接贴到卡片底边，没有内容时底边与顶边保持同宽。
- **状态色修正**：命令执行卡片左侧竖条按实际状态着色（成功绿、失败红、执行中品牌色），不再恒为绿色；工具调用卡片左侧竖条也按成功/失败/执行中显示对应颜色。
- **文件卡片吸附头**：文件条改为不透明背景并保持吸附，内容滚动时不会从横条下方透出；滚动区域启用稳定滚动条槽，展开/收起时头部不再轻微位移。
- **精简卡片底部**：命令执行与工具调用卡片移除底部重复的「执行中 / 准备中」文案，并去掉卡片底边框；顶部状态标签已足够，错误信息行保留。
- **外观自适应**：读取宿主实际解析出的浅色 / 深色 / 跟随系统外观。深色外观下外壳保持主题深蓝色调、浅色外观下外壳转为主题浅蓝/近白，内部代码区随之切换到官方深灰/浅灰并同步调整字色，避免浅底浅字和灰蒙蒙的表面。
- **不透明表面**：在主题半透明 token 之下垫入对应外观的不透明底色，卡片、差异弹窗和设置窗口不再透出壁纸。
- **搜索与网页工具行纳入展开风格**：`grep` / `glob` / `web_search` / `web_fetch` 在「其它工具调用 → 展开风格」下使用统一的行样式，默认展开 IN/OUT，并提供工具类别图标、关键词/路径/URL 摘要和匹配数/文件数/来源数/HTTP 状态徽标。切回「DSH 原生」会恢复官方搜索/网页富结果卡片。
- 补齐 `schedule_view` / `schedule_edit` 等详情类工具的展开风格覆盖，避免同类工具一半展开、一半原生。
- 通用工具行新增 `data-kind` 类别标记（search / web / tool），并补齐 `command` 行已有的 `data-variant` 约定，便于主题与样式按类别定制。

### 变更

- **差异卡片排版**：内联差异卡片与放大弹窗的标题、文件条、行内容、页脚统一增加左右内边距；卡片/弹窗边框由 0.5px 加粗为 1px 并使用略强的边框色。行号栏收窄、左右间距压缩，代码正文起点明显左移；新增/删除行的整行底色与左侧色条仍保持通栏到边缘，只让文字内容内缩。
- **轨迹入口统一**：内联差异卡片底部「检查调用」文字链与工具行右侧 13px 小图标统一为带文字的「轨迹」胶囊按钮，位置固定在行/卡片右侧操作区，与「放大」按钮并列；title 与 aria-label 保留「在轨迹中查看」完整描述。
- 展开风格头部右侧改为独立的操作区（状态、退出码、轨迹按钮），摘要占用剩余宽度，避免按钮漂移或与状态文字挤压。
- **设置文案统一**：重写「文件修改卡片」「命令执行行」「其它工具调用」的描述，统一使用工具 wire 名称与「展开风格 / DSH 原生」措辞，并更新「富结果卡片保持原生」的范围（读取、待办、提问、图片）。
- 同步更新 README、插件 README、插件管理器描述与 locale 元数据。

### 修复

- **历史回放行号定位**：Windows 文件的 CRLF 行尾会让回放时「按当前文件定位行号」逐行比较失败，导致有修改块却没有行号。现统一按 LF 归一化后再定位，`CHANGELOG.md` 等 CRLF 文件在历史回放中也能显示行号。
- **新增行编辑误标「新建文件」**：过去把所有「只有新增行」的编辑当成新建文件；现在只按真实创建信号判断（快照 before 为空、`meta.diffs` 的 `oldText` 为 null、`str_replace_editor create`），普通 edit 一律标记「更新文件」。
- **无法定位行号时的说明**：历史回放的修改块在当前文件中已无法唯一定位时，放大弹窗不再声称「可以读取行号」，改为明确说明只展示修改块、行号待定；内联卡片底部来源也改为「行号待定」。
- **启动动画插件兼容**：动画关键帧改为插件命名空间（`dsh-inline-diff-pulse`），Read 范围观察器改为只响应 Read 行相关 DOM 变更、首帧后再扫描，避免与启动动画类插件在页面级抢占主线程；本插件不注册、不修改启动动画的 slot 或 Shadow DOM。
- 通用工具行的标签与工具名之间多余的分隔点，标题层级更清晰。
- 搜索/网页工具在展开风格下与普通工具混排时的视觉不一致。

## [1.0.0] - 2026-11-05

首个公开开源版本（MIT）。

### 新增

- 逐次文件修改的**内联差异卡片**：编辑/写入工具调用直接显示修改前/后对照，不再等待整轮结束。
- **左右对照放大视图**：按修改点分组的变更块，以及修改前/后整份文件逐行对齐。
- **行内字符级高亮**：一行只有部分内容变化时，只把真正变化的片段标深红/深绿，未变行保持整行色。
- **移动块识别与行号范围**：纯移动块标注「移至 新 Lx–Ly / 移自 旧 Lx–Ly」，支持边界空行的容忍。
- **被动行号位移说明**：两个修改点之间的未改区段显示旧/新行号范围与 `行号顺延 ±N`。
- **读取行范围外显**：Read 工具行折叠时在文件名右侧显示 `L x – L y`，支持单行、多个不连续范围；展开后交还 DSH 原生 Read 内容。
- **固定表头**：内联卡片与放大弹窗中的文件/修改点横条在滚动时吸顶。
- **展开风格设置**：文件卡片、命令执行行、其它工具调用、过程折叠可分别选择「展开风格」或「DSH 原生」。
- **工具行区分**：命令行使用终端图标与等宽标题，通用工具调用带「工具调用」标签和插件图标；两者都保留轨迹跳转按钮。
- **大文件降级** 与 **历史回放降级**：分别给出明确提示，避免无解释的白屏或禁用按钮。
- 设置弹窗与设置页底部显示作者、仓库链接和版本号。
- 声明 DSH 兼容范围 `engines.dsh: >=0.2.2-rc.1 <0.3.0`，不满足时由 DSH 加载器拒绝加载。
- 仓库级 README、安装说明、MIT License、开发/测试说明与 GitHub Actions CI。

### 变更

- 项目对外使用中性命名「展开风格 / Expanded」；不包含任何第三方产品名称或品牌字样。
- 项目身份集中到 `src/client/project.js`（作者、主页、仓库、版本号），设置 UI 与构建版本共用。
- 版本号升至 `1.0.0`；插件包增加 `author`、`homepage`、`repository`、`bugs`、`keywords` 元数据。
- 设置存储键升级为 `dsh-inline-diff.settings.v3`，旧的 `settings.v2` 值在加载时自动迁移为中性值后删除，不丢失用户选择。
- 截图与 README 使用默认主题、无桌宠环境重新生成，不包含第三方主题/壁纸素材。

### 修复

- 历史回放卡片点击「放大」后，「全文对照」页签置灰的原因现在会明确显示，而不再误报为「文件较大」。
- 历史回放提示仅在放大弹窗显示，内联卡片不再出现无法对应操作的说明。
- 左右对照中新增/删除行交错出现时，按顺序分别配对，避免左右错位。
- Read 范围标签在官方折叠树/历史回放路径下也能显示，不再依赖某一条内部渲染路径。
- 命令行与工具调用行不再混淆为同一种视觉样式。

### 已知限制

- 「全文对照」依赖 Host 内存中的修改前后快照；应用重启后的历史回放只能恢复修改块与行号，全文页签会置灰并说明原因。当前运行期间的新修改不受影响。
- 超大文件（任一侧 > 4000 行或 LCS 矩阵超预算）自动退回工具元数据中的差异块，关闭移动识别与全文对照。
- 「移动」只识别完全相同的连续行块；移动同时伴随内容修改的块按普通增删显示。
- 仅支持 DSH 原生 `edit` / `write`（以及可选的 `str_replace_editor`）；不拦截手工写入或外部工具产生的文件变更。

## [0.2.2] - 2026-11-03

内部预发布版本。

- 行内 token 级差异高亮。
- 移动块行号范围（`移至 新 Lx–Ly` / `移自 旧 Lx–Ly`）。
- 修复左右对照交错变更块的配对。
- 增加 `tests/diff.test.mjs`、`tests/read-range.test.mjs` 回归测试。

## [0.2.1] - 2026-11-03

内部预发布版本。

- 清理安装流程与 profile 接线，改为标准 bundle + `link:` 依赖安装。
- 修复命令执行行样式表注入时机，确保纯工具行会话也有完整样式。
- 修复文件卡片/弹窗中 IN/OUT 标识随滚动移动的问题。

## [0.2.0] - 2026-11-03

内部预发布版本。

- 引入「展开风格 / DSH 原生」可配置项。
- 支持命令行、普通/详情类工具调用的默认展开 IN/OUT。
- 增加过程折叠（Verbose transcript）选项。
- 增加「工具调用」/「查询运行时」等详情类工具的覆盖。
- 增加行内差异、移动/位移标注、大文件降级。

## [0.1.0] - 2026-11-02

内部原型。

- 首个 edit/write 内联差异卡片。
- Host 端捕获修改前后快照并提供同源读取 API。
- 左右对照弹窗与全文对照视图。

[1.4.1]: https://github.com/Him666233/dsh-inline-diff
[1.4.0]: https://github.com/Him666233/dsh-inline-diff
[1.3.0]: https://github.com/Him666233/dsh-inline-diff
[1.2.6]: https://github.com/Him666233/dsh-inline-diff
[1.2.5]: https://github.com/Him666233/dsh-inline-diff
[1.2.4]: https://github.com/Him666233/dsh-inline-diff
[1.2.3]: https://github.com/Him666233/dsh-inline-diff
[1.2.2]: https://github.com/Him666233/dsh-inline-diff
[1.2.1]: https://github.com/Him666233/dsh-inline-diff
[1.2.0]: https://github.com/Him666233/dsh-inline-diff
[1.1.1]: https://github.com/Him666233/dsh-inline-diff
[1.1.0]: https://github.com/Him666233/dsh-inline-diff
[1.0.1]: https://github.com/Him666233/dsh-inline-diff
[1.0.0]: https://github.com/Him666233/dsh-inline-diff
[0.2.2]: https://github.com/Him666233/dsh-inline-diff
[0.2.1]: https://github.com/Him666233/dsh-inline-diff
[0.2.0]: https://github.com/Him666233/dsh-inline-diff
[0.1.0]: https://github.com/Him666233/dsh-inline-diff
