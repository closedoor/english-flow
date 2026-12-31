# 词流英语维护交接

先按 [AGENTS.md](./AGENTS.md) 核对维护范围，用 [README.md](./README.md) 确认用户操作。本文按现象定位源码。测试命令和发布流程分别见 [TESTING.md](./TESTING.md) 与 [DEPLOY-RENDER.md](./DEPLOY-RENDER.md)。

## 接手与复现

先检查工作区和远端地址。确认 `origin` 指向 `closedoor/english-flow` 后，再执行后两条命令。

```sh
git status --short --branch
git remote -v
git fetch origin main
git rev-list --left-right --count HEAD...origin/main
```

最后一条命令输出两个数字，依次表示本地独有和远端独有的提交数。有差异时先查清来源，保留现有修改。复现时记录实际网址、运行版本、设备、入口、练习范围、卡片位置、网络状态和触发动作。

## 首页数字与预期不同

从 [page.tsx](./app/page.tsx) 的 `renderHome` 查起。分开核对已学习数量、待加强列表和复习时间。

| 现象 | 核对方法 |
| --- | --- |
| 已学习数量与已掌握数量不同 | 单词在 NGSL 词库内对已掌握、待加强和有复习计划的 ID 去重。句子对 `sentenceSeen`、`sentenceMastered`、`sentenceDifficult` 取并集。未全部完成时百分比最多显示 99.9%。 |
| 生词本有词，复习列表为空 | 比较 `wordbookWords` 和 `dueWords`。有计划的单词按到期时间进入复习，未安排计划的待加强词直接进入。两个列表都可包含额外场景词。 |
| 刚开始的练习顺序与词频表不同 | [selectContinuousSession](./app/session-utils.ts) 先去重，再按未学、待加强、其他已学、已掌握排列，各组内保持原顺序。续学时应按快照保留的 ID 顺序和位置恢复。 |

## 续学位置或标记异常

在 `page.tsx` 中对照开始、恢复和清理快照的函数，先确认是哪类练习。

- **单词**　查看 `startSession`、`resumeWordSession` 和 `cleanActiveSession`。同一路线的自由学习可直接恢复。切换路线后，未完成的原练习可从「学习范围」继续。查词只搜索 NGSL，额外场景词需核对场景词表。
- **句子**　查看 `startSentenceSession`、`resumeSentenceSession` 和 `cleanSentenceSession`。顶部开始按钮按句长、场景和练法匹配常规练习，排除 `kind: "lookup"` 与 `reviewOnly: true`。临时查句可以保存收藏和明确标记，同时保留原课进度。切换范围时，未移动也未标记的首卡可以直接替换。
- **旧快照**　`continuous: true` 不受 30 天期限限制。其余快照按 `updatedAt` 校验，超过 30 天的旧分组、考试、句型或独立查询可能无法续接。备份文件本身没有这项期限。遇到重复卡片，按原卡 ID 恢复位置，旧考试按原题序保留题位、草稿和正误。

## 词句内容或备份校验异常

- [NGSL 源数据](./app/ngsl-data.ts) 与 [公开词包](./public/data/) 由[同步脚本](./scripts/sync-ngsl-packs.mjs)在构建时校验。[word-data.ts](./app/word-data.ts) 还会合并[场景词条](./app/data.ts)与[显示修正](./app/word-corrections.ts)。排查词卡显示时需检查合并后的结果。
- [句包加载](./app/sentence-data.ts) 会应用[显示校订](./app/sentence-corrections.ts)并加入[场景补充句](./app/sentence-curated.ts)。补充句按句长使用三段独立 ID。快照、备份校验和首页总数共用[句库 ID 范围](./app/sentence-ranges.ts)，修改时运行[句库边界测试](./tests/sentence-ranges.test.mjs)。
- [备份校验](./app/backup-data.ts) 会检查可选字段、卡片归属、位置、评级及旧阅读 ID。若读取失败，优先在原页面重试。遇到[多窗口冲突](./app/storage-coordination.ts)或持续拒写时，先「导出本页备份」保存内存记录，再决定是否载入另一窗口的记录。持续拒写也可能阻止回滚。

## 卡片、语音与离线故障

- **误翻卡或遮挡**　查看 `page.tsx` 中的 `endCardSwipe`、`cardArrowHandlerRef` 和 [globals.css](./app/globals.css)。记录手势起止位置、选区、焦点、视口和文字缩放比例。
- **无声或串音**　对照[语音检查](./app/speech-check.tsx)和[播放逻辑](./app/speech-playback.ts)，分别记录英文与中文的请求、开始、结束及错误码。WebKit 可能在实际开始前报告 `speaking`。单耳耳机漏听句首的问题按用户此前要求暂缓处理，原因尚未确认。
- **更新或离线异常**　先按[版本排查步骤](./DEPLOY-RENDER.md#版本与缓存排查)区分部署、数据包和离线页面。若已发现新版本却不能更新，检查 `canReloadForUpdate` 中的未完成写入、备份操作和窗口冲突，再查[新页面预检](./app/version-utils.ts)。
