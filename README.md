# 绝区零一条龙 · 自动配队

根据当前账号已解锁代理人、音擎、技能、影画和已装备驱动盘，最多同时推荐 20 队，提供最多 10 套方案，队伍之间不复用角色。每队可预选 1～3 人并指定主输出、弱点和抗性，还可以排除角色。

「当前装备」按角色现有练度和装备推荐。「培养价值」假设全员练度相同，忽略最低等级、角色等级、技能、影画、音擎及驱动盘，按职业组合、角色机制配合、已收录的额外能力和敌方属性推荐。两种模式都支持锁定主输出和排除角色。已有编队只在追加时用于查重和保护空位。

## 培养模式与数据更新

培养模式允许强攻与异常、双强攻等组合。点击评分详情查看八项分数，点击替换队友保留其他队。内置 64 名角色档案和 83 条阵容记录。通过「培养数据库 → 导入数据包」可独立导入[培养数据包](smart_team_builder/cultivation.json)，也可恢复内置数据。详见[评分说明](smart_team_builder/README.md)。

## 采集脚本来源

本仓库的[浏览器采集脚本](userscript/zzz-onedragon-team-exporter.user.js)改编自 [lonelyman0108](https://github.com/lonelyman0108) 在[养成材料规划项目](https://github.com/lonelyman0108/zzzod-plugin-cultivate-planner)中发布的[「绝区零 OneDragon 养成材料快照采集器」v0.6.0](https://github.com/lonelyman0108/zzzod-plugin-cultivate-planner/blob/v0.6.0/userscript/zzz-onedragon-cultivate-exporter.user.js)。

本版保留原版的静态游戏库最小覆盖探针、官网推荐方案与补采未收录角色，并增加：

- 采集范围切换：`全部已拥有` / `跳过已达标`（Lv60 + 核心技 F + 持有专武则专武 Lv60），选择写入本地存储；
- 已装备驱动盘及主副词条导出，并在采集前后核对账号和区服。

脚本内保留了原作者的版权声明及 [MIT 许可全文](https://github.com/lonelyman0108/zzzod-plugin-cultivate-planner/blob/v0.6.0/LICENSE)。此处的来源和许可说明仅针对浏览器采集脚本。

## 安装和使用

1. 下载 [自动配队安装包](dist/smart_team_builder.zip)，在一条龙「插件 → 插件管理」中导入 ZIP。若已有同名开发版，请确认实际加载的版本。
2. 下载 [养成指南采集脚本](userscript/zzz-onedragon-team-exporter.user.js)，在浏览器的用户脚本管理器中安装。先停用其他采集脚本（原版「养成材料快照采集器」或旧版自动配队采集器），避免重复运行。
3. 打开[绝区零官方养成指南](https://act.mihoyo.com/zzz/gt/character-builder-h/index.html)，登录并确认账号。点「自动配队采集 → 采集快照数据 → 复制快照 JSON」。左侧「采集范围」可按需切换「全部已拥有」或「跳过已达标」。
4. 在一条龙「自动配队」点「从剪贴板导入」，查看「驱动盘明细」，调整条件后点「生成配队」。也可导入文件或跟随养成材料规划的快照。

脚本仅在养成指南页面运行，不采集邦布。驱动盘仅覆盖代理人已装备的部分。旧版快照可以继续用于配队，重新采集后可查看驱动盘。

**游戏内追加为实验功能。** 默认仅生成推荐。准备追加任务并开始运行后，插件只选择游戏与本地均为空的位置，依次加入三名代理人，保留第四格。游戏内选人和保存尚未实机联测。请先阅读[配队规则、空位保护与使用说明](smart_team_builder/README.md)。

## 项目结构与测试

- `smart_team_builder` 包含一条龙插件源代码和画面识别区域。
- `userscript` 包含养成指南页面使用的浏览器采集脚本。
- `tests` 包含离线配队与采集器测试，使用模拟数据。Python 测试需要 Python 3.11 或以上，脚本测试使用 Node.js 22。

请勿提交账号快照、个人配置或登录凭据。
