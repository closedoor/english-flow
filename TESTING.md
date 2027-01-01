# 词流英语测试指南

按 [README.md](./README.md) 的入口复现问题，结合[维护交接](./WORK-HANDOFF.md)定位源码。只使用隔离浏览器和模拟学习记录。不要用用户的浏览器配置、备份或真实学习数据做测试。

## 常规检查

在仓库根目录按顺序执行，前一步成功后再继续。Node.js 版本要求见 [package.json](./package.json)，安装使用 [package-lock.json](./package-lock.json)。[CI](./.github/workflows/validate.yml) 使用 Ubuntu 24.04 和 Node.js 22.13.0。Windows PowerShell 如无法直接执行 `npm`，可用 `npm.cmd`。

```sh
npm ci
npm test
npm run typecheck
npm run lint
npm run build:render
```

`npm test` 先构建再运行 `tests/*.test.mjs`，不包含浏览器回归。最后一条命令重新生成并校验 `dist/client`。构建时需能访问本机预渲染服务。定位问题时可在构建后单独执行 `node --test tests/continuous-sessions.test.mjs` 等相关用例。

<a name="browser-regression-checks"></a>

## 浏览器回归

涉及界面、状态、语音或缓存的改动，按以下步骤复现 CI 的 `browser` 任务。完成依赖安装后，在仓库根目录打开两个终端，选择对应系统的命令。

1. 终端一在仓库外安装 Playwright 和 axe-core，用本机地址重新构建，再用 Python 3 提供静态服务。保持服务运行，测试完成后按 Ctrl+C 停止。开发服务器 `npm run dev` 缺少正式构建的版本信息，不能用于这组验收。
2. 终端二依次执行离线重开、词句内容检查和 `npm run test:browser`。前两项由 CI 单独调用。**离线脚本默认访问正式站**，本地回归务必按示例设置 `PRODUCTION_URL`。
3. 构建和测试要使用相同的提交与本机地址。切换提交或修改源码后重新构建。

### Linux 和 macOS

终端一用于构建和启动服务。Linux 缺少系统依赖时，在安装 Playwright 后、下载浏览器前执行下面注释中的命令。

```sh
tools=/tmp/english-flow-browser
npm install --prefix "$tools" --no-save --package-lock=false playwright@1.56.1 axe-core@4.10.3
# node "$tools/node_modules/playwright/cli.js" install-deps chromium webkit
node "$tools/node_modules/playwright/cli.js" install chromium webkit
RENDER_EXTERNAL_URL=http://127.0.0.1:4173 npm run build:render
python3 -m http.server 4173 --bind 127.0.0.1 --directory dist/client
```

终端二用于执行测试。

```sh
export PLAYWRIGHT_MODULE=/tmp/english-flow-browser/node_modules/playwright/index.mjs
export AXE_SOURCE=/tmp/english-flow-browser/node_modules/axe-core/axe.min.js
export BROWSER_TEST_URL=http://127.0.0.1:4173
PRODUCTION_URL="$BROWSER_TEST_URL" EXPECTED_COMMIT="$(git rev-parse HEAD)" node scripts/verify-live-offline.mjs
node scripts/browser-content-context.mjs
npm run test:browser
```

### Windows PowerShell

终端一用于构建和启动服务。若使用 Python 启动器，将最后一行的 `python` 换为 `py -3`。

```powershell
$tools = Join-Path $env:TEMP 'english-flow-browser'
npm.cmd install --prefix "$tools" --no-save --package-lock=false playwright@1.56.1 axe-core@4.10.3
node "$tools/node_modules/playwright/cli.js" install chromium webkit
$env:RENDER_EXTERNAL_URL = 'http://127.0.0.1:4173'
npm.cmd run build:render
python -m http.server 4173 --bind 127.0.0.1 --directory dist/client
```

终端二用于执行测试。

```powershell
$tools = Join-Path $env:TEMP 'english-flow-browser'
$env:PLAYWRIGHT_MODULE = "$tools/node_modules/playwright/index.mjs"
$env:AXE_SOURCE = "$tools/node_modules/axe-core/axe.min.js"
$env:BROWSER_TEST_URL = 'http://127.0.0.1:4173'
$env:PRODUCTION_URL = $env:BROWSER_TEST_URL
$env:EXPECTED_COMMIT = git rev-parse HEAD
node scripts/verify-live-offline.mjs
node scripts/browser-content-context.mjs
npm.cmd run test:browser
```

## 回归用例索引

按[产品行为](./AGENTS.md#产品行为)选择相关场景。使用可见按钮和折叠栏操作，核对界面反馈、保存的记录及刷新后的结果。

| 场景 | 建议复现步骤 | 相关用例 |
| --- | --- | --- |
| 首页和范围 | 分别载入空记录、仅有复习计划的词、重复的句子记录和历史阅读记录。核对导航、进度去重和未完成时的百分比。 | [首页进度](./tests/dashboard-progress-runtime.test.mjs)、[设置入口](./scripts/browser-setup-start.mjs) |
| 续学和查找 | 标记后暂停，跨句长查句并收藏，再回到原卡。分别用顶部开始和「继续上次练习」测试常规练习、查询单卡与待加强专练。检查取消替换和长时间离开后的恢复。 | [开始与续学](./tests/sentence-start-runtime.test.mjs)、[连续会话](./tests/continuous-sessions.test.mjs)、[查句保护](./scripts/sentence-lookup-pause-check.mjs)、[分页](./scripts/browser-large-history.mjs) |
| 换卡和朗读 | 先跳过一张，再标记至末卡，检查回补顺序。分别验证自动朗读、重播、慢速、揭晓前的禁用状态，以及换卡后收到旧回调的情况。 | [自动朗读](./scripts/browser-autoplay.mjs)、[语音故障](./tests/speech-recovery-runtime.test.mjs)、[句卡](./scripts/browser-sentence-daily.mjs) |
| 手机连续操作 | 两门练习先后暂停，重开较早的一门后刷新，核对两份记录。快速横滑后点慢速或上一张，滑动中切后台，连点揭晓与标记，检查每次操作只生效一次。 | [手机学习流程](./scripts/mobile-lesson-checks.mjs)、[触摸边界](./tests/touch-layout-regression.test.mjs) |
| 锁屏和耳机 | 按住标记时切后台，返回后松手。分别在启动前、英文和中文播放中模拟设备切换或系统暂停，确认旧回调失效，重连后无意外播放，主动重播或换卡只请求当前卡的语音。用模拟本机音色检查断网重开后的词句顺序。 | [手机中断](./scripts/mobile-lesson-checks.mjs)、[语音恢复](./tests/speech-recovery-runtime.test.mjs)、[离线重开](./scripts/verify-live-offline.mjs) |
| 手机和键盘 | 用小屏、横屏、200% 文字和模拟安全区检查滚动、英汉间距及按钮点击位置。测试选中文字、多指操作、输入框焦点和长按方向键。 | [词卡布局](./scripts/browser-word-layout.mjs)、[手机布局](./scripts/iphone-layout-check.mjs)、[键盘](./tests/p2-desktop-polish.test.mjs)、[无障碍](./scripts/browser-accessibility.mjs) |
| 备份和存储 | 用 v1 文件往返恢复，覆盖旧考试草稿、重复卡片和补充句 ID。损坏数据应在确认前被拒绝。模拟读取中断、写入失败和多窗口冲突，检查本页备份能否导出。 | [备份兼容](./tests/backup-content-compatibility.test.mjs)、[读取中断](./scripts/browser-backup-navigation.mjs)、[存储保护](./scripts/browser-data-protection.mjs) |
| 弱网和更新 | 模拟缺包、版本预检失败及未保存记录。用已接管页面的 Service Worker 离线重开，标记后恢复联网，验证记录保留。 | [弱网恢复](./scripts/browser-recovery.mjs)、[版本更新](./scripts/browser-version.mjs)、[离线重开](./scripts/verify-live-offline.mjs) |

## 失败定位与验收边界

- 记录提交、引擎、脚本、首个错误和未执行部分。区分依赖安装、浏览器下载、构建、服务启动和用例失败。部分脚本可用 `BROWSER_EVIDENCE_DIR` 指定截图目录。
- 默认回归使用 Chromium 和 WebKit。离线新开文档由 Chromium 验证，WebKit 只检查已加载内容断网后的使用情况。单引擎或单脚本通过时注明覆盖范围。
- 模拟语音可验证文本、语言、次数、顺序和取消回调。实体 iPhone 发声、蓝牙耳机、系统音色、原生分享、捏合缩放和安装后的离线冷启动仍需真机确认。

推送后的 CI 与正式站验收见 [DEPLOY-RENDER.md](./DEPLOY-RENDER.md)。
