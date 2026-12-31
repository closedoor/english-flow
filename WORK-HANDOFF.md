# 词流英语维护交接

接手时先读 [AGENTS.md](./AGENTS.md) 的维护规则和 [README.md](./README.md) 的使用说明。本页按用户操作列出复现步骤、相关代码和需要兼容的旧记录。具体变更可查 Git 历史，每次发布以对应提交的验证结果为准。

## 开始前

1. 用 `git status --short --branch` 检查分支和未提交的改动，用 `git remote -v` 确认 `origin` 指向 [closedoor/english-flow](https://github.com/closedoor/english-flow)。保留已有改动，执行 `git fetch origin main` 后比较本地分支与 `origin/main`，核实当前环境和写入权限。
2. 唯一开发和发布主线是 `main`，沿用 [Render 正式站](https://english-flow-mwnn.onrender.com/)。不要另建仓库或站点、更换域名或部署平台。英语任务不改动 `public/huilv/`。
3. 用隔离浏览器和模拟记录复现用户的操作。记录入口、所选范围、卡片位置、网络状态和实际结果，不访问用户的真实学习记录。

## 按使用路径复现

主导航只有「首页」「单词」「句子」。首页显示本周学习情况和两项进度，复习、生词本、记录与设置均从首页进入。单词和句子共用 8 类场景。页面状态和操作入口见 [page.tsx](./app/page.tsx)，手机布局见 [globals.css](./app/globals.css)。

| 路径 | 重点检查 |
| --- | --- |
| 单词 → 学习范围 → 开始学习 | 顶部按钮下显示当前路线和退出保存提示。首页单词进度只统计 2,809 个 NGSL 1.2 高频词。高频路线的连续学习和旧分组每张卡读完整例句三遍，场景路线和临时查词不触发自动朗读。 |
| 句子 → 练习范围 → 开始学习句子 | 默认折叠栏内选择练法、句长和场景。英文卡片直接显示中英文，先读完整英文三遍，再读中文一遍。看中文说英文时，从底部揭晓，之前不显示英文且禁用英文播放。 |
| 学到中途 → 退出 → 查词或查句 → 按原设置开始 | 退出只暂停。临时查阅后应回到原卡，保留标记。更换设置后可在范围内继续上次练习。真正替换已有进度时才确认，取消后原练习仍可继续。 |
| 进入专注画面 → 换卡 → 重播 | 用按钮、滑动、左右方向键和标记分别换卡。换卡、隐藏或离开页面后，旧朗读应停止，迟到回调应失效。读完不翻页、不自动标记。句卡中英文紧邻，顶部可退出、慢播和收藏，底部重播位于上一句和下一句之间。 |

手机上用大字号和横屏检查滚动、按钮遮挡及安全区，选中文字或多指操作时不应误翻卡。桌面端检查方向键是否干扰输入框、弹窗和组合键，长按不应连续翻卡。

## 排障与兼容性

### 进度不对或备份无法恢复

- 从 [会话处理](./app/session-utils.ts) 和 `page.tsx` 中的 `cleanActiveSession`、`cleanSentenceSession` 查起。连续会话有 `continuous: true`，超过 30 天仍保留。区分临时查询 `kind: "lookup"` 和待加强练习 `reviewOnly: true`，兼容缺少可选字段的旧快照。
- 保留现有 `localStorage` 键、学习 ID 和 v1 备份。旧分组出现重复卡片时按原卡 ID 恢复，旧考试按原题序保留位置、草稿和正误。旧版单词和句型练习可从「记录与设置」继续，常规设置不再提供 10/20 数量选择、新考试或新句型入口。
- 阅读已从导航和首页进度中移除。保留历史阅读记录、ID 校验和备份字段，勿因代码中仍有阅读实现而恢复入口。
- [备份校验](./app/backup-data.ts) 在覆盖前检查卡片归属、位置和评级，确认恢复会替换本机记录与偏好。读取失败时先重试，禁止用空记录回写。遇到[多窗口冲突](./app/storage-coordination.ts)或持续写入失败时，先「导出本页备份」保存内存记录。浏览器持续拒写时，回滚也可能失败。

### 词句内容或数量不符

- [NGSL 源数据](./app/ngsl-data.ts) 与 [公开词包](./public/data/) 由 [同步脚本](./scripts/sync-ngsl-packs.mjs) 在构建时校验。词卡还会合并[场景词条](./app/data.ts)和[显示修正](./app/word-corrections.ts)，排查时核对 [word-data.ts](./app/word-data.ts) 最终生成的词卡。
- 句库共 3,300 组英汉句，含 3,000 组 Tatoeba 句对和 300 组场景补充例句。补充句按句长分配三段独立 ID，不能用总数作为 ID 上限。对照 [句包加载](./app/sentence-data.ts)、[补充句区间](./app/sentence-curated.ts) 和 [校订内容](./app/sentence-corrections.ts)，同时检查续学与备份恢复。

### 无声或串音

在「首页 → 记录与设置 → 语音检查」分别试听英文和中文，记录语言、请求、开始、结束阶段及错误码。对照 [试听界面](./app/speech-check.tsx) 和 [播放逻辑](./app/speech-playback.ts) 检查首次点击、换卡和离开页面时的回调。WebKit 可能在实际开始前报告 `speaking`，系统回调无法证明听到了声音。单耳耳机漏听句首的问题按用户此前要求暂缓处理，原因尚未确认。

### 更新未生效或离线打不开

先核对实际打开的网址，再对照「记录与设置」显示的版本前七位和正式站 [build-info.json](https://english-flow-mwnn.onrender.com/build-info.json)。不同来源不共享本机进度。不要用清除 Safari 数据或删除主屏幕应用来排障，有未保存记录时禁止强制刷新。

[版本检查](./app/version-notice.tsx) 使用提交 SHA，[词句包缓存](./app/content-loader.ts) 使用内容指纹。只改代码时可复用原数据包，不能按指纹推断版本先后或跨版本删除缓存。[Service Worker](./public/sw.js) 完整缓存新版本资源后才接管，安装失败时应保留原有可用版本。

## 测试与发布

1. 对照 [项目脚本](./package.json)、[锁文件](./package-lock.json) 和 [测试说明](./TESTING.md) 补充相关[行为回归](./tests/)。依次运行 `npm ci`、`npm test`、`npm run typecheck`、`npm run lint`、`npm run build:render`。界面、状态、语音或缓存改动还需按[浏览器测试说明](./TESTING.md#browser-regression-checks) 运行 `npm run test:browser`。
2. 提交前复查并发修改和文件范围。将通过检查的常规改动同步到原仓库 `main`，不强推。[Render 配置](./render.yaml) 使用 Node.js 22.13.0，执行 `npm ci && npm run build:render`，仅发布 `dist/client`。
3. 按本次完整 SHA 查看 [GitHub Actions](https://github.com/closedoor/english-flow/actions/workflows/validate.yml) 中 `browser` 和 `validate` 两项任务的最终结果。`browser` 测试本地生产包。`validate` 在推送到 `main` 后将 `EXPECTED_COMMIT` 设为该 SHA，运行 `npm run verify:production` 及[工作流](./.github/workflows/validate.yml)中的正式站验收脚本。
   - 确认首页 HTTP 200、标题「词流英语」、静态资源、Manifest 和图标正常。HTML、`build-info.json`、Service Worker 与运行中客户端应全部匹配本次 SHA。
   - 复核[安装及词句操作](./scripts/verify-live-pwa.mjs)、[提示与按钮布局](./scripts/verify-live-notices.mjs)、[离线重开和记录恢复](./scripts/verify-live-offline.mjs)，另验本次修改涉及的交互。
4. 用中文报告改动、测试与构建结果、完整 SHA、CI 和 Render 状态、正式网址与未验收项。实体 iPhone、系统音色、蓝牙耳机、原生分享和安装后离线冷启动仍需真机确认。
