# 词流英语测试指南

从 [README.md](./README.md) 核对用户操作，按 [WORK-HANDOFF.md](./WORK-HANDOFF.md) 复现问题，维护和发布要求见 [AGENTS.md](./AGENTS.md)。测试只用隔离浏览器和模拟学习记录，不读取、导入或修改用户的真实数据。

## 常规检查

在仓库根目录执行。项目要求 Node.js 22.13.0 或更高版本，[GitHub Actions](./.github/workflows/validate.yml) 使用 Ubuntu 24.04 和 Node.js 22.13.0。依赖版本以 [package-lock.json](./package-lock.json) 为准。

```sh
npm ci
npm test
npm run typecheck
npm run lint
npm run build:render
```

[项目脚本](./package.json) 中的 `npm test` 先构建，再运行 `tests/*.test.mjs`。最后一条命令重新生成并校验 `dist/client`。构建期间需要能访问本机预渲染服务。涉及界面、状态、语音或缓存的改动还要执行下方浏览器回归。

定位问题时可单独运行相关用例，例如在完成构建后执行 `node --test tests/continuous-sessions.test.mjs`。提交前仍需完成整套适用的检查。

## Browser regression checks

以下步骤复现 CI 的 `browser` 任务。准备两个位于仓库根目录的终端，按系统选择一组命令。使用 Python 3 提供本机静态服务，Playwright 和 axe-core 安装在仓库外。每步成功后再继续。

- **终端一**安装工具，用本机地址构建生产包并启动服务。保持服务运行，测试结束后按 Ctrl+C 停止。
- **终端二**执行离线重开、词句内容和浏览器套件。前两项由 CI 单独调用，`npm run test:browser` 不包含它们。本地运行离线脚本时务必设置 `PRODUCTION_URL`，省略该变量会访问正式站。
- 构建与测试须使用同一提交。切换提交或修改源码后重新构建。请用新终端进行正式站验收，避免沿用本地地址。

### Linux 和 macOS

终端一。Linux 缺少浏览器系统依赖时，按 CI 在下载浏览器前运行 `node "$tools/node_modules/playwright/cli.js" install-deps chromium webkit`。

```sh
tools=/tmp/english-flow-browser
npm install --prefix "$tools" --no-save --package-lock=false playwright@1.56.1 axe-core@4.10.3
node "$tools/node_modules/playwright/cli.js" install chromium webkit
RENDER_EXTERNAL_URL=http://127.0.0.1:4173 npm run build:render
python3 -m http.server 4173 --bind 127.0.0.1 --directory dist/client
```

终端二

```sh
export PLAYWRIGHT_MODULE=/tmp/english-flow-browser/node_modules/playwright/index.mjs
export AXE_SOURCE=/tmp/english-flow-browser/node_modules/axe-core/axe.min.js
export BROWSER_TEST_URL=http://127.0.0.1:4173
PRODUCTION_URL="$BROWSER_TEST_URL" EXPECTED_COMMIT="$(git rev-parse HEAD)" node scripts/verify-live-offline.mjs
node scripts/browser-content-context.mjs
npm run test:browser
```

### Windows PowerShell

终端一。若 Python 3 使用 `py` 启动器，将最后一行的 `python` 换为 `py -3`。

```powershell
$tools = Join-Path $env:TEMP 'english-flow-browser'
npm.cmd install --prefix "$tools" --no-save --package-lock=false playwright@1.56.1 axe-core@4.10.3
node "$tools/node_modules/playwright/cli.js" install chromium webkit
$env:RENDER_EXTERNAL_URL = 'http://127.0.0.1:4173'
npm.cmd run build:render
python -m http.server 4173 --bind 127.0.0.1 --directory dist/client
```

终端二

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

## 按改动选择回归场景

从可见按钮和折叠栏进入练习。修复问题时，先让用例复现原故障，再检查修复后的操作结果和保存的记录。

| 场景 | 应验证的行为 | 相关用例 |
| --- | --- | --- |
| 首页和范围 | 导航只有首页、单词、句子。首页两项进度分别按 2,809 个 NGSL 高频词和 3,300 组英汉句统计，额外场景词不计入。检查 8 类场景、顶部开始按钮及折叠的句子练法、句长和场景。 | [首页进度](./tests/dashboard-progress-runtime.test.mjs)、[设置入口](./scripts/browser-setup-start.mjs) |
| 查找和续学 | 标记后退出，临时查词或跨句长查句，再按原设置开始。原卡位置、标记和练法应保留。取消替换后仍能续学，连续会话超过 30 天仍有效。检查收藏、待加强和分页。 | [连续会话](./tests/continuous-sessions.test.mjs)、[查句保护](./scripts/sentence-lookup-pause-check.mjs)、[大量记录](./scripts/browser-large-history.mjs) |
| 朗读和回忆 | NGSL 高频路线连续学习和旧分组读完整例句三遍，临时查词与场景路线不自动读。英文句卡直接显示译文，完整英文三遍后中文一遍。读完不翻卡、不评级。换卡或离开后旧回调无效。看中文说英文和旧句型揭晓前不得显示或播放英文答案。 | [自动朗读](./scripts/browser-autoplay.mjs)、[语音故障](./tests/speech-recovery-runtime.test.mjs)、[句卡](./scripts/browser-sentence-daily.mjs) |
| 专注画面和操作 | 检查小屏、横屏、200% 文字和安全区。长内容可滚动，中英文紧邻，重播位于上一句和下一句之间。验证滑动、选中文本、多指触控、左右方向键、焦点和按钮点击位置。 | [词卡布局](./scripts/browser-word-layout.mjs)、[手机布局](./scripts/iphone-layout-check.mjs)、[键盘](./tests/p2-desktop-polish.test.mjs)、[无障碍](./scripts/browser-accessibility.mjs) |
| 旧记录和备份 | 用 v1 文件往返恢复，检查重复卡片、旧考试草稿、句型、历史阅读记录和补充句的独立 ID 区间。坏文件在确认覆盖前被拒绝。读取失败不回写空记录，多窗口冲突时可导出本页备份。 | [备份兼容](./tests/backup-content-compatibility.test.mjs)、[读取中断](./scripts/browser-backup-navigation.mjs)、[存储保护](./scripts/browser-data-protection.mjs) |
| 弱网、更新和离线 | 部分句包缺失时保留可用内容与重试入口。预检失败或有未保存记录时保留原页面。离线重开后能续学，恢复联网后保留新标记。 | [弱网恢复](./scripts/browser-recovery.mjs)、[版本更新](./scripts/browser-version.mjs)、[离线重开](./scripts/verify-live-offline.mjs) |

## 失败定位与验收边界

- 先区分依赖安装、浏览器下载、构建、服务启动和用例失败。记录提交、引擎、脚本、首个错误和未执行部分。部分脚本支持用 `BROWSER_EVIDENCE_DIR` 指定失败截图目录。只运行单个脚本或单个引擎时注明范围。
- 默认浏览器回归使用 Chromium 和 WebKit。离线新开文档由 Chromium 在真实 Service Worker 接管后验证。WebKit 只检查已加载内容断网后的使用情况。
- 模拟语音可以验证文本、语言、次数、顺序和取消回调。实体 iPhone 发声、蓝牙耳机、系统音色、原生分享、捏合缩放和安装后的离线冷启动仍需真机确认。
- 推送到 `main` 后，按 [Render 发布与验收](./DEPLOY-RENDER.md) 核查同一完整 SHA 的两个 CI 任务和正式站。
