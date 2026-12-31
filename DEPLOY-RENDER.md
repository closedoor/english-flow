# 词流英语 Render 发布与验收

[正式站](https://english-flow-mwnn.onrender.com/) 已连接 [closedoor/english-flow](https://github.com/closedoor/english-flow) 的 `main`。沿用现有静态站点。提交前按 [AGENTS.md](./AGENTS.md) 核对权限与改动范围，完成 [TESTING.md](./TESTING.md) 规定的检查。

## 现有配置

| 项目 | [render.yaml](./render.yaml) 中的值 |
| --- | --- |
| 服务 | `english-flow`，`runtime: static` |
| 自动部署 | 推送到 `main` 即触发，`autoDeployTrigger: commit` |
| Node.js | `22.13.0` |
| 构建命令 | `npm ci && npm run build:render` |
| 发布目录 | `./dist/client` |

静态站无需启动命令、数据库或 API 密钥。只发布上述目录，不发布仓库根目录或 `dist/server`。英语任务不改动 `public/huilv/` 和汇率工具的发布配置。

保留 `/`、`/index.html`、`/build-info.json`、`/manifest.webmanifest`、`/sw.js` 的缓存重新验证策略。`/assets/*` 使用一年期不可变缓存。不要添加 `/* → /index.html` 的通配重写，避免缺失的脚本或词句包返回首页 HTML。

## 构建与部署

[生产构建](./scripts/build-render.mjs) 校验 NGSL 数据包，计算公开学习数据的内容指纹，清理生成目录 `dist` 并重新构建。随后写入版本信息和 Service Worker，自动[校验静态产物](./scripts/validate-render.mjs)。在相同构建环境中可用 `npm run validate:render` 复查已有产物。

推送到 `main` 后，Render 和 [GitHub Actions](https://github.com/closedoor/english-flow/actions/workflows/validate.yml) 分别运行。保存本次提交的完整 40 位 SHA，按该 SHA 查找 `push` 触发的[工作流](./.github/workflows/validate.yml)，读取两项任务的最终结果。面向 `main` 的拉取请求也运行两项任务，但跳过正式站验收。

| 任务 | 通过后能确认什么 |
| --- | --- |
| `browser` | CI 在本机地址提供 `dist/client`，完成[本地生产包的浏览器回归](./TESTING.md#浏览器回归)。 |
| `validate` | 安装、构建、测试、类型检查和 lint 成功。推送到 `main` 时还要等 Render 切换到目标 SHA，并通过下方正式站检查。 |

## 核对正式站版本

CI 将 `EXPECTED_COMMIT` 设为本次推送的完整 SHA。[版本验证脚本](./scripts/verify-production.mjs) 在当前工作流中最多尝试 45 次，失败后间隔 10 秒重试。手动复核时打开新终端，确认本地 `HEAD` 是待验收的已推送提交，再按系统执行。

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

## 核对正式站交互

优先读取 `validate` 中以下步骤的日志。手动复跑时，按[浏览器测试说明](./TESTING.md#浏览器回归) 在仓库外安装 Playwright 和两个引擎。在刚完成版本核对的终端中，将 `PLAYWRIGHT_MODULE` 设为 `playwright/index.mjs` 的绝对路径，保留正式站 `PRODUCTION_URL` 和同一个 `EXPECTED_COMMIT`。验收只用隔离浏览器和模拟记录。

| 按顺序执行 | 验收内容 |
| --- | --- |
| `node scripts/verify-live-pwa.mjs` | Chromium 和 WebKit 验证运行中的客户端 SHA、Service Worker 接管、缓存清单和词卡操作。通过后继续执行[句子验收](./scripts/verify-live-sentences.mjs)和[日常操作验收](./scripts/verify-live-maintenance.mjs)。 |
| `node scripts/verify-live-notices.mjs` | 两个引擎验证提示出现时正文可读，学习按钮仍可点击。 |
| `node scripts/verify-live-offline.mjs` | Chromium 断网后重新打开页面，检查词句续学、离线标记和恢复联网后的记录。 |

另验本次变更涉及的实际操作，按[维护规则](./AGENTS.md#维护与发布)报告结果，注明[未覆盖的真机场景](./TESTING.md#失败定位与验收边界)。

## 版本与缓存排查

| 标识 | 来源与用途 |
| --- | --- |
| 完整 Git SHA | [构建元数据](./scripts/write-build-info.mjs)按顺序读取 `ENGLISH_FLOW_BUILD_COMMIT`、`RENDER_GIT_COMMIT`、`GITHUB_SHA`、`SOURCE_VERSION` 中首个有效值，再回退到 `git rev-parse HEAD`。正式站以该 SHA 标识提交。 |
| `contentRevision` | 由 `public/data/*.json` 生成，用于[词句包缓存](./app/content-loader.ts)。数据未变时可以跨提交复用。指纹不代表版本先后，页面只维护自身版本的学习包。 |
| `BUILD_REVISION` | [生成脚本](./scripts/stamp-service-worker.mjs)根据 Worker 源码和其他发布文件计算离线页面缓存版本。[Service Worker](./public/sw.js) 成功启用完整的新缓存后才清理旧的页面缓存，保留其他版本正在安装的临时缓存。 |

- **提交不符时**，核对目标 SHA、Render 部署状态和上述构建变量。若 `main` 又有推送，检查目标工作流是否被取消、站点是否已更新到下一次提交。
- **资源地址异常时**，区分构建来源 `RENDER_EXTERNAL_URL` 和验证目标 `PRODUCTION_URL`。正式验收时不要沿用本机测试地址。
- **服务器已更新但设备仍显示旧版时**，先确认网址，比较「记录与设置」显示的版本前七位和线上 SHA，再按[更新步骤](./README.md#记录与设置)操作。有未保存记录时先导出本页备份，不强制刷新，不清除浏览器数据或删除主屏幕应用。
