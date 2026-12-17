# LH Music 任务看板

> 维护：saver1337 / AI 协作
> 最后更新：2026-12-17

## 一、已接手任务

### T-01 移动端下载功能移植（参考 lx-music-mobile-pride）

| 项 | 内容 |
| --- | --- |
| 状态 | **进行中**（2026-12-03：核心与 UI 已落地，待构建与真机验证） |
| 接手人 | AI（Trae） |
| 分支 | `main` |
| 参考实现 | `Ref/lx-music-mobile-pride` |
| 优先级 | 高 |

**背景**

上游 LX Music 移动版已移除下载能力，当前仓库仅保留部分下载相关残留。`Ref/lx-music-mobile-pride` 在相近版本（v1.9.5）上完整实现了下载队列，适合作为移植蓝本。

**当前缺口**

- `src/screens/Home/Views/Download/index.js` 仅为占位页（只渲染一行“下载”文字）。
- `src/core/music/download.ts` 只保留取链逻辑，落盘相关代码均被注释。
- `src/config/defaultSetting.ts` 仅有 `download.fileName`，缺少保存路径、音质、封面/歌词嵌入等 8 项配置。
- `src/utils/fs.ts` 缺少下载目录创建、媒体库扫描、下载目标存在性判断与删除等工具。

**移植范围**

1. 核心：下载任务队列、进度/速度、取消、失败重试、落盘、封面与歌词/元数据嵌入（`core/music/downloader.ts`、`downloadInfo.ts`、`download.ts`）。
2. 工具：文件名模板与扩展名推导、Content-Length 解析（`utils/download.ts`）；下载目录与媒体库扫描（`utils/fs.ts`）。
3. UI：下载页列表与操作、音质选择弹窗、设置页 Download 分组（保存路径、音质、文件名格式、嵌入封面/歌词及翻译/音译等）。
4. 配置与类型：`download.*` 设置项、`types/download_list.d.ts`、三语 i18n 文案、菜单入口与事件。
5. 适配：参考实现中的 `global.lx` 需改为 `global.lh`；类型命名空间 `LX.*` 需改为 `LH.*`。

**实施进度（2026-12-03）**

- 新增 `src/core/music/downloader.ts`、`downloadInfo.ts`、`src/utils/download.ts`、`src/components/MusicDownloadModal.tsx` 与设置页 `Download` 分组。
- `src/utils/fs.ts` 增加下载目录、媒体库扫描、目标存在性判断与删除工具。
- 下载页由占位替换为任务列表 + 本地文件列表，支持播放、删除记录/文件。
- 在线列表与“我的列表”歌曲菜单加入下载入口；导航新增 `nav_download`。
- `download.*` 设置、三语 i18n、`app_setting` 类型已补齐。
- 待办：安装依赖后运行 lint；真机验证权限流程、标准/无损下载与元数据写入。

**验收标准**

- 可在歌曲菜单选择音质并发起下载，下载页实时显示进度与状态。
- 下载完成后文件落在设置目录，Android 媒体库可扫描到。
- 断开/取消/失败有明确提示，不产生半成品文件。
- `npm run lint` 通过；真机完成一次标准音质与一次无损下载验证。

**风险与约定**

- 下载能力依赖用户自建音源，不内置任何音频内容。
- 参考实现的接口基于 v1.9.5，本仓库为 v1.9.4，合并时需逐个文件比对，避免覆盖上游后续修复。
- 下载仅在用户主动操作时触发，不做后台自动批量下载。

### T-06 播放取链阶梯并发换源

| 项 | 内容 |
| --- | --- |
| 状态 | **进行中**（2026-12-11：核心已落地，CI 验证中，待真机验证） |
| 接手人 | AI |
| 分支 | `feat/fast-toggle-source` |
| 参考实现 | 无，自研（外部规划文档的方案经修正后落地） |
| 优先级 | 中 |

**背景**

原换源逻辑是串行的：原音源失败 → 5 个源并行搜索 → 候选逐个取链，最坏路径 8~12 秒。

**与规划文档的差异（重要）**

- 不用 `AbortController`：音源取链跑在 QuickJS 沙箱，`canceleFn` 是空实现，宿主无法中断在飞请求，落败者只能逻辑放弃。
- 不用 `Promise.any`：自研阶梯竞速，才能控制发射节奏与并发上限。
- 阶梯 250ms 早停：候选按 `findMusic` 匹配度顺序发射，先到先用，胜出后不再发射后续候选，避免"最快但播错版本"。
- 定时器统一走 `BackgroundTimer`，原生 `setTimeout` 在后台会被冻结。
- 每个源只发一次请求（沿用 `retryedSource` 语义），并发上限 ≤ 5。
- 失败候选 8s 冷却，吞掉播放器的"立即重试 + 2~6s 延迟重试"，避免重试风暴。
- 原源取链期间延迟 600ms 预取替代源搜索，省掉 2~3s 搜索等待。
- 下载取链（`allowToggleSource=false`）与关闭开关时走原串行逻辑，行为完全不变。

**改动文件**

- 新增 `src/core/music/dispatcher.ts`（阶梯竞速、超时清理、失败冷却）
- `src/core/music/utils.ts`：新增 `getOnlineOtherSourceMusicUrlFast`；`handleGetOnlineMusicUrl` 增加快速换源分支
- 设置项 `player.fastToggleSource`（默认开）+ 三语 i18n + 播放设置页开关

**验收标准**

- `npm run lint` 与 `npm run build-test` 在 GitHub Actions 通过。
- 原源失效时状态栏出现"尝试切换到其他来源..."，出声明显快于改造前。
- 关闭开关后行为与改造前一致。
- 连续快速切歌 5 首不串歌、不卡"获取中"。
- 后台（息屏）切歌不卡死，验证 `BackgroundTimer` 生效。

### T-07 酷狗概念版（KuGou Lite）实验性音源

| 项 | 内容 |
| --- | --- |
| 状态 | **待确认/未开工**（协议已调研，方案见 `doc/KUGOU_LITE_PLAN.md`） |
| 接手人 | AI |
| 分支 | `feat/fast-toggle-source` |
| 参考实现 | `MakcRe/KuGouMusicApi`（MIT）、`reindex-ot/MeloX-Android/docs/KUGOU-LITE.md` |
| 优先级 | 待定 |

**背景与结论**

- 概念版与标准酷狗 appid/clientver/签名盐/设备指纹/Token/权益完全隔离，标准 `kg` + 自定义源无法使用概念版免费 VIP。
- 推荐折中方案：新增独立实验源 `kglite`（默认关闭、不参与聚合与自动换源），做搜索 + 扫码登录 + 按账号真实权益取链；不做 DRM 绕过，首期不做自动领取每日 VIP。
- 完整协议、签名、接口映射、分阶段计划、验证门禁、踩坑记录、项目约束与注释规范见 **`doc/KUGOU_LITE_PLAN.md`**。

**下一步**

- 用户确认范围后先做 Phase 0 协议预研（设备注册/搜索/匿名取链/ssa-code/真实账号登录验证），通过门禁再按 Phase 1→4 实施。

## 二、候选任务（未认领）

| 编号 | 任务 | 参考仓库 | 说明 |
| --- | --- | --- | --- |
| T-02 | 播放音效 / 均衡器 | `lx-music-desktop`、`RocoEQ`、`Audio_EQ` | RN 侧无 Web Audio，需评估原生 ExoPlayer 音频会话方案 |
| T-03 | 插件系统 | `extension-kit`、`extension-template`、`MaidMic` | 沙箱与白名单 API 设计 |
| T-04 | Shizuku 免 root 全局音效 | `Shizuku`、`Stellar`、`wecho`、`RootlessViPER4Android` | 侵入性高，需真机与权限流程验证 |
| T-05 | 主题 / Monet 取色 | `Audio_EQ` | 与现有主题系统整合 |

## 三、构建环境检查（2026-12-03）

| 项 | 现状 | 结论 |
| --- | --- | --- |
| Node | 系统 Node 24 的 npm 已损坏；项目改用便携版 Node 18.20.8（`D:\JavaCode\LH\.tools\node-v18.20.8-win-x64`） | 已验证可用于 npm 与 Gradle |
| JDK | 构建使用 `D:\java\java17`（17.0.16） | Gradle 8.8 运行正常 |
| Android SDK | `C:\Users\Lenovo\AppData\Local\Android\Sdk`，已补 `android/local.properties` | platforms 34/36/37、build-tools 35.0.0 可用 |
| NDK / CMake | NDK 26.1.10909125、CMake 3.22.1 已手动安装（sdkmanager 12.0 过旧，不识别 XML v4） | quick-md5 / quick-base64 可正常编译 |
| Gradle Wrapper | 8.8 `-all` 已下载到项目级 `D:\JavaCode\LH\.gradle` | 后续构建不再下载 |
| JS 依赖 | `npm ci` 卡在最后一个 Git 依赖的嵌套安装；其余已装，`react-native-local-media-metadata` 从临时克隆手动补齐 | `node_modules/.bin` 未生成，lint 需用 `node node_modules/eslint/bin/eslint.js` |
| 内存 | 总 7.84GB；已调整为 `-Xmx2048m -XX:MaxMetaspaceSize=512m`、`workers.max=2`、关闭并行与常驻 daemon，并强制 Kotlin 编译 in-process | 仍建议构建时关闭浏览器等大内存程序 |
| 磁盘 | C: 剩余约 4GB（含一份重复的 `ndk/android-ndk-r26b` 可手动删除），D: 充足 | Gradle 缓存已放项目目录 |

**构建结果（2026-12-04）**：`assembleDebug` 成功，耗时 41m35s，产物位于 `android/app/build/outputs/apk/debug/`（arm64-v8a / armeabi-v7a / x86 / x86_64 / universal，共 5 个 APK）。首次失败原因是缺 `keystore.properties`，已用仓库内 `debug.keystore` 生成本地配置（已被 gitignore）。
