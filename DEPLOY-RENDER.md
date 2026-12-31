# 词流英语 Render 发布与验收

[正式站](https://english-flow-mwnn.onrender.com/) 已连接 [closedoor/english-flow](https://github.com/closedoor/english-flow) 的 `main`。日常发布沿用此静态站点、域名和部署平台，无需新建 Blueprint 或第二个站点。维护授权与范围见 [AGENTS.md](./AGENTS.md)。

## 现有配置

| 项目 | [render.yaml](./render.yaml) 中的值 |
| --- | --- |
| 服务 | `english-flow`，`runtime: static` |
| 自动部署 | 推送到 `main` 即触发，`autoDeployTrigger: commit` |
| Node.js | `22.13.0` |
| 构建命令 | `npm ci && npm run build:render` |
| 发布目录 | `./dist/client` |

静态站无需启动命令、数据库或 API 密钥。只发布上述目录，不发布仓库根目录或 `dist/server`。英语任务不改动 `public/huilv/` 和汇率工具的发布配置。

保留入口页、`/index.html`、`/build-info.json`、`/manifest.webmanifest`、`/sw.js` 的缓存重新验证策略。`/assets/*` 使用一年期不可变缓存。不要添加 `/* → /index.html` 的通配重写，避免缺失的脚本或词句包返回首页 HTML。

## 提交前

1. 按 [交接指南](./WORK-HANDOFF.md) 核对工作区、`origin`、最新 `main` 和写入权限。按 [测试指南](./TESTING.md) 完成常规检查和适用的浏览器回归。
2. [生产构建脚本](./scripts/build-render.mjs) 校验 NGSL 数据包，计算 `public/data/*.json` 的内容指纹，清理生成目录 `dist` 并重新构建。随后[生成版本文件](./scripts/write-build-info.mjs)、[写入 Service Worker 版本](./scripts/stamp-service-worker.mjs)并[校验静态产物](./scripts/validate-render.mjs)。在相同构建环境中可用 `npm run validate:render` 复查已有产物。
3. 检查提交范围和并发变更，不提交密钥、用户备份、依赖目录或构建产物。将通过检查的改动提交并正常推送到原仓库 `main`，不强推。保存本次提交的完整 40 位 SHA。

## 推送后

Render 自动部署和 [GitHub Actions](https://github.com/closedoor/english-flow/actions/workflows/validate.yml) 分别运行。按本次 SHA 查找 `push` 触发的[验证工作流](./.github/workflows/validate.yml)，读取两项任务的最终结果。面向 `main` 的拉取请求也运行两项任务，但跳过正式站步骤。

| 任务 | 检查范围 |
| --- | --- |
| `browser` | 在本机地址启动构建后的 `dist/client`，依次执行离线重开、词句内容检查和 `npm run test:browser`。 |
| `validate` | 执行安装、构建、测试、类型检查和 lint。推送到 `main` 后还会等待 Render 切换到目标 SHA，再执行正式站浏览器验收。 |

### 核对正式站版本

CI 将 `EXPECTED_COMMIT` 设为本次推送的完整 SHA。[verify:production](./scripts/verify-production.mjs) 最多尝试 45 次，失败后间隔 10 秒重试。手动复核时，在新的终端中确认本地 `HEAD` 就是待验收的已推送提交，再按系统执行。

Linux 或 macOS

```sh
export PRODUCTION_URL=https://english-flow-mwnn.onrender.com/
export EXPECTED_COMMIT="$(git rev-parse HEAD)"
npm run verify:production
```

Windows PowerShell

```powershell
$env:PRODUCTION_URL = 'https://english-flow-mwnn.onrender.com/'
$env:EXPECTED_COMMIT = git rev-parse HEAD
npm.cmd run verify:production
```

检查首页 HTTP 200、标题「词流英语」、脚本、样式、Manifest 和图标。HTML 中的 `english-flow-build`、[线上 build-info.json](https://english-flow-mwnn.onrender.com/build-info.json) 的 `commit`、[sw.js](https://english-flow-mwnn.onrender.com/sw.js) 的 `BUILD_COMMIT` 均须匹配本次 SHA。运行中客户端的版本由下一步浏览器脚本确认。

### 核对正式站交互

优先读取 `validate` 中以下步骤的日志。手动复跑时，按[浏览器测试说明](./TESTING.md#browser-regression-checks) 在仓库外安装 Playwright 和两个引擎。在刚完成版本核对的终端中，只需再将 `PLAYWRIGHT_MODULE` 设为 `playwright/index.mjs` 的绝对路径，保留正式站 `PRODUCTION_URL` 和同一个 `EXPECTED_COMMIT`。只用隔离浏览器和模拟学习记录。

| 按顺序执行 | 验收内容 |
| --- | --- |
| `node scripts/verify-live-pwa.mjs` | Chromium 和 WebKit 验证运行中的客户端 SHA、Service Worker 接管、缓存清单和词卡操作。通过后继续执行[句子验收](./scripts/verify-live-sentences.mjs)和[日常操作验收](./scripts/verify-live-maintenance.mjs)。 |
| `node scripts/verify-live-notices.mjs` | 两个引擎验证提示出现时正文可读，学习按钮仍可点击。 |
| `node scripts/verify-live-offline.mjs` | Chromium 断网后重新打开页面，检查词句续学、离线标记和恢复联网后的记录。 |

另验本次变更涉及的实际操作。用中文分别报告完整 SHA、测试与构建、CI、Render 部署、正式网址及未验收范围。实体 iPhone、蓝牙耳机、系统音色和安装后离线冷启动仍需真机确认。

## 结果不一致时

- **仍返回旧 SHA 时**，先核对网址、目标提交和 Render 部署状态。若 `main` 又有推送，检查工作流是否被取消或站点已切换到更新的提交。不要用其他提交的成功结果代替本次验收。
- **资源地址或版本异常时**，检查是否误用了本机地址。`RENDER_EXTERNAL_URL` 决定构建时的站点来源，`PRODUCTION_URL` 指定验证目标。学习内容指纹 `contentRevision` 可以跨代码版本复用，发布身份以完整 SHA 为准。
- **服务器已更新但设备仍显示旧版时**，核对「首页 → 记录与设置」的版本前七位，使用「检查更新」。有未保存记录时先导出备份，不强制刷新，不清除浏览器数据或删除主屏幕应用。备份和恢复步骤见 [README.md](./README.md)。
