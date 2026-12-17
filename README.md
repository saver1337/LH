<p align="center"><a href="https://github.com/saver1337/LH"><img width="200" src="https://github.com/saver1337/LH/blob/main/doc/images/icon.png" alt="lh-music logo"></a></p>

<h1 align="center">LH Music 移动版</h1>

<p align="center">
  <a href="https://github.com/saver1337/LH/releases"><img src="https://img.shields.io/github/release/saver1337/LH" alt="Release version"></a>
  <a href="https://github.com/saver1337/LH/actions"><img src="https://github.com/saver1337/LH/workflows/Build/badge.svg" alt="Build status"></a>
  <a href="https://github.com/facebook/react-native"><img src="https://img.shields.io/github/package-json/dependency-version/saver1337/LH/react-native/master" alt="React native version"></a>
  <!-- <a href="https://github.com/saver1337/LH/releases"><img src="https://img.shields.io/github/downloads/saver1337/LH/latest/total" alt="Downloads"></a> -->
  <a href="https://github.com/saver1337/LH"><img src="https://img.shields.io/github/license/saver1337/LH" alt="License"></a>
</p>

<p align="center">一个基于 React Native 开发的音乐软件，Fork 自 LX Music（洛雪音乐助手）移动版</p>

---

## 项目来源与 Fork 声明

- 本项目是 [LX Music（洛雪音乐助手）移动版](https://github.com/lyswhut/lx-music-mobile) 的**第三方衍生版本（Fork）**，上游作者为 **lyswhut**，原始代码遵循 [Apache License 2.0](https://github.com/lyswhut/lx-music-mobile/blob/master/LICENSE) 发布。
- 本仓库（[saver1337/LH](https://github.com/saver1337/LH)）由 **saver1337** 独立维护，主要改动为品牌重命名（LX → LH）及后续少量修改，不代表上游项目，也未获得上游作者的授权、认可或背书。
- 本项目**不是** LX Music 官方版本，与 LY（洛雪）、Any Listen 等上游项目及其维护者**没有任何隶属、代理、赞助或合作关系**。
- 上游原有的版权、专利、商标与署名声明均予以保留，详见 [NOTICE](https://github.com/saver1337/LH/blob/main/NOTICE) 与 [LICENSE](https://github.com/saver1337/LH/blob/main/LICENSE)。

## AI 辅助开发（“氛围编程”）声明

本项目在 Fork 及后续维护过程中，**大量使用 AI 编程助手（大语言模型代码生成工具）完成代码阅读、批量修改与文档撰写**，即通常所说的 “vibe coding”（氛围编程）。因此：

- 本仓库的改动**可能未经充分的人工逐行审查**，可能存在缺陷、遗漏、不完全的适配或与上游行为不一致之处；
- 发布前请自行进行构建、测试与安全评估，**不要将本项目直接用于生产或对稳定性有严格要求的场景**；
- 欢迎通过 Issue / PR 指出问题，但不保证任何修复时效。

## 说明

所用技术栈：

- React Native
- Redux

已支持的平台：

- Android 5 及以上

***注：上游目前没有计划支持 iOS 和 HarmonyOS NEXT**。*<br>
*上游桌面版项目地址：<https://github.com/lyswhut/lx-music-desktop>*<br>
*上游项目发展调整与新项目计划：https://github.com/lyswhut/lx-music-desktop/issues/1912*

软件变化请查看[更新日志](https://github.com/saver1337/LH/blob/main/CHANGELOG.md)（历史记录与链接沿用上游原仓库）。

软件下载请查看 [GitHub Releases](https://github.com/saver1337/LH/releases)。请只从本仓库的 Releases 下载安装包。

使用常见问题请参阅**上游文档**（第三方内容，非本仓库维护）：[移动版常见问题](https://lyswhut.github.io/lx-music-doc/mobile/faq)。

本项目的发布渠道只有本仓库的 GitHub Releases，其他渠道的转载、二次打包均与本项目无关。

为了提高使用门槛，本软件内的默认设置、UI 操作不以新手友好为目标，所以使用前建议先根据你的喜好浏览调整一遍软件设置，阅读一遍[音乐播放列表机制](https://lyswhut.github.io/lx-music-doc/mobile/faq/playlist)。

### 数据同步服务

上游自 v1.0.0 起提供了独立的[数据同步服务](https://github.com/lyswhut/lx-music-sync-server#readme)，本项目沿用其协议；该服务由上游维护，本仓库不提供、不托管任何同步服务器。

## 免责声明（重要，请务必阅读）

1. **非官方、无授权**：本项目是非官方第三方 Fork，与上游作者、各音乐平台均无关联，未获得任何一方授权或认可。
2. **不提供音源**：本项目**不内置、不提供、不托管、不分发**任何音频文件、音源接口或版权内容。软件内的在线播放能力完全依赖使用者**自行配置的“自定义源”**，本项目仅将用户输入的歌曲信息传递给该源，无法校验其来源合法性与准确性。
3. **法律合规**：请勿在任何违反当地法律法规的场景下使用本项目。因使用者使用本软件产生的任何违法违规行为及后果，由使用者自行承担全部责任。
4. **版权数据**：使用过程中可能产生版权数据，其所有权不属于本项目。请务必在 **24 小时内**删除相关数据，并尊重版权、支持正版。
5. **无担保**：本项目按 “AS IS” 现状提供，不附带任何明示或暗示的担保，包括但不限于适销性、特定用途适用性与不侵权担保。
6. **责任限制**：在适用法律允许的最大范围内，维护者与贡献者不对因使用或无法使用本项目而产生的任何直接、间接、附带、特殊或后果性损害承担责任。
7. **侵权处理**：若权利人认为本仓库内容侵犯其合法权益，请发送邮件至 **370294603+saver1337@users.noreply.github.com**，说明具体内容与权利证明，我们将在核实后及时删除或修改相关内容。

## 贡献代码

本项目欢迎 PR，但为了 PR 能顺利合并，需要注意以下几点：

- 对于添加新功能的 PR，建议在提交 PR 前先创建 Issue 进行说明，以确认该功能是否确实需要；
- 对于修复 bug 的 PR，请提供修复前后的说明及重现方式；
- 对于其他类型的 PR，则适当附上说明。

贡献代码步骤：

1. 参照[源码使用方法](https://lyswhut.github.io/lx-music-doc/mobile/use-source-code)设置开发环境（上游文档）；
2. 克隆本仓库代码并切换至 `dev` 分支进行开发；
3. 提交 PR 至 `dev` 分支。

<!--
## 用户界面

<p><img width="100%" src="https://github.com/saver1337/LH/blob/main/doc/images/app.png" alt="lh-music mobile UI"></p> -->

## 版权与许可

- 原始项目版权归 **lyswhut** 及 LX Music 贡献者所有，遵循 Apache License 2.0。
- 本 Fork 中由 **saver1337** 作出的修改部分，版权归 saver1337 所有，同样以 Apache License 2.0 发布。
- 完整许可文本见 [LICENSE](https://github.com/saver1337/LH/blob/main/LICENSE)，上游署名与修改说明见 [NOTICE](https://github.com/saver1337/LH/blob/main/NOTICE)。

## 项目协议

本项目基于 [Apache License 2.0](https://github.com/saver1337/LH/blob/main/LICENSE) 许可证发行，以下协议是对于 Apache License 2.0 的补充，如有冲突，以以下协议为准。

---

*词语约定：本协议中的“本项目”指 LH Music 移动版（由 saver1337 维护的 LX Music 移动版衍生项目）；“使用者”指签署本协议的使用者；“官方音乐平台”指对本项目内置的包括酷我、酷狗、咪咕等音乐源的官方平台统称；“版权数据”指包括但不限于图像、音频、名字等在内的他人拥有所属版权的数据。*

### 一、数据来源

1.1 本项目的各官方平台在线数据来源原理是从其公开服务器中拉取数据（与未登录状态在官方平台 APP 获取的数据相同），经过对数据简单地筛选与合并后进行展示，因此本项目不对数据的合法性、准确性负责。

1.2 本项目本身没有获取某个音频数据的能力，本项目使用的在线音频数据来源来自软件设置内“自定义源”设置所选择的“源”返回的在线链接。例如播放某首歌，本项目所做的只是将希望播放的歌曲名、艺术家等信息传递给“源”，若“源”返回了一个链接，则本项目将认为这就是该歌曲的音频数据而进行使用，至于这是不是正确的音频数据本项目无法校验其准确性，所以使用本项目的过程中可能会出现希望播放的音频与实际播放的音频不对应或者无法播放的问题。

1.3 本项目的非官方平台数据（例如“我的列表”内列表）来自使用者本地系统或者使用者连接的同步服务，本项目不对这些数据的合法性、准确性负责。

### 二、版权数据

2.1 使用本项目的过程中可能会产生版权数据。对于这些版权数据，本项目不拥有它们的所有权。为了避免侵权，使用者务必在 **24 小时内** 清除使用本项目的过程中所产生的版权数据。

### 三、音乐平台别名

3.1 本项目内的官方音乐平台别名为本项目内对官方音乐平台的一个称呼，不包含恶意。如果官方音乐平台觉得不妥，可联系本项目更改或移除。

### 四、资源使用

4.1 本项目内使用的部分包括但不限于字体、图片等资源来源于互联网。如果出现侵权可联系本项目移除。

### 五、免责声明

5.1 由于使用本项目产生的包括由于本协议或由于使用或无法使用本项目而引起的任何性质的任何直接、间接、特殊、偶然或结果性损害（包括但不限于因商誉损失、停工、计算机故障或故障引起的损害赔偿，或任何及所有其他商业损害或损失）由使用者负责。

### 六、使用限制

6.1 本项目完全免费，且开源发布于 GitHub 面向全世界人用作对技术的学习交流。本项目不对项目内的技术可能存在违反当地法律法规的行为作保证。

6.2 **禁止在违反当地法律法规的情况下使用本项目。** 对于使用者在明知或不知当地法律法规不允许的情况下使用本项目所造成的任何违法违规行为由使用者承担，本项目不承担由此造成的任何直接、间接、特殊、偶然或结果性责任。

### 七、版权保护

7.1 音乐平台不易，请尊重版权，支持正版。

### 八、非商业性质

8.1 本项目仅用于对技术可行性的探索及研究，不接受任何商业（包括但不限于广告等）合作及捐赠。

### 九、接受协议

9.1 若你使用了本项目，即代表你接受本协议。

---

若对此有疑问请 mail to: 370294603+saver1337@users.noreply.github.com
