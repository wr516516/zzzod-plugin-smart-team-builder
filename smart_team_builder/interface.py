from __future__ import annotations

from typing import TYPE_CHECKING

from one_dragon.utils import os_utils
from one_dragon_qt.services.app_setting.app_setting_provider import GroupIdMixin
from one_dragon_qt.widgets.vertical_scroll_interface import VerticalScrollInterface
from PySide6.QtCore import Qt
from PySide6.QtGui import QPixmap
from PySide6.QtWidgets import (
    QApplication,
    QDialog,
    QGridLayout,
    QHBoxLayout,
    QLabel,
    QPlainTextEdit,
    QScrollArea,
    QVBoxLayout,
    QWidget,
)
from qfluentwidgets import (
    BodyLabel,
    CaptionLabel,
    CardWidget,
    CheckBox,
    ComboBox,
    FluentIcon,
    MessageBox,
    PrimaryPushButton,
    PushButton,
    SpinBox,
    StrongBodyLabel,
    SubtitleLabel,
)
from zzz_od.game_data.agent import AgentEnum

from . import const
from .bridge import Options, Source, TeamConfig, load
from .equipment import disc_info
from .planner import (
    CARRIES,
    ELEMENTS,
    MAX_TEAMS,
    Goal,
    Member,
    Plan,
    Team,
    describe,
    parse_snapshot,
    read_snapshot,
)
from .snapshot_import import ImportDialog, clipboard_text
from .snapshot_store import import_data, paths
from .sync import arm, folder

if TYPE_CHECKING:
    from zzz_od.context.zzz_context import ZContext


class TeamInterface(VerticalScrollInterface, GroupIdMixin):
    def __init__(self, ctx: ZContext, parent: QWidget | None = None) -> None:
        super().__init__(None, 'smart_team_builder_panel', const.APP_NAME, FluentIcon.PEOPLE, parent)
        self.ctx: ZContext = ctx
        self.source: Source | None = None
        self.instance: int = -1
        self.updating: bool = True
        self.plans: list[Plan] = []
        self.exclude: set[int] = set()
        self.selected = [set() for _ in range(MAX_TEAMS)]
        self.pick_buttons = []
        self.elements: list[int] = [0, *ELEMENTS]
        self.leads: list[int] = [0]
        self.rows: list[tuple[QWidget, ComboBox, ComboBox, ComboBox]] = []
        self.templates: dict[str, list[str]] = {a.value.agent_id: a.value.template_id_list for a in AgentEnum}

    def get_content_widget(self) -> QWidget:
        root = QWidget()
        layout = QVBoxLayout(root)
        layout.setContentsMargins(4, 2, 4, 10)
        layout.setSpacing(10)
        top = CardWidget()
        panel = QVBoxLayout(top)
        panel.setContentsMargins(15, 10, 15, 11)
        header = QHBoxLayout()
        header.addWidget(SubtitleLabel('自动配队'))
        self.summary = StrongBodyLabel('正在读取养成快照')
        self.summary.setTextFormat(Qt.TextFormat.PlainText)
        self.summary.setWordWrap(True)
        header.addWidget(self.summary, 1)
        self.clip_btn = PushButton(FluentIcon.PASTE, '从剪贴板导入')
        self.clip_btn.clicked.connect(self.import_clipboard)
        header.addWidget(self.clip_btn)
        self.file_btn = PushButton(FluentIcon.FOLDER, '导入文件 / 粘贴')
        self.file_btn.clicked.connect(self.import_dialog)
        header.addWidget(self.file_btn)
        refresh = PushButton(FluentIcon.SYNC, '刷新快照')
        refresh.clicked.connect(self.reload)
        header.addWidget(refresh)
        panel.addLayout(header)
        line = QHBoxLayout()
        self.overview = CaptionLabel('')
        self.overview.setTextFormat(Qt.TextFormat.PlainText)
        self.overview.setWordWrap(True)
        line.addWidget(self.overview, 1)
        self.follow_btn = PushButton('恢复跟随养成规划')
        self.follow_btn.clicked.connect(self.follow_shared)
        line.addWidget(self.follow_btn)
        panel.addLayout(line)
        record = QHBoxLayout()
        self.record = CaptionLabel('')
        self.record.setWordWrap(True)
        self.record.setTextFormat(Qt.TextFormat.PlainText)
        record.addWidget(self.record, 1)
        from .culture_ui import manage
        self.data_btn = PushButton('培养数据库')
        self.data_btn.clicked.connect(lambda: manage(self))
        record.addWidget(self.data_btn)
        self.details = PushButton('驱动盘明细')
        self.details.clicked.connect(self.show_gear)
        record.addWidget(self.details)
        panel.addLayout(record)
        self.db_status = CaptionLabel('')
        self.db_status.setTextFormat(Qt.TextFormat.PlainText)
        self.db_status.setWordWrap(True)
        self.db_status.setToolTip('原文日期见培养数据库。不会联网自动更新。')
        panel.addWidget(self.db_status)
        self.notice = CaptionLabel('')
        self.notice.setTextFormat(Qt.TextFormat.PlainText)
        self.notice.setWordWrap(True)
        self.notice.hide()
        panel.addWidget(self.notice)
        layout.addWidget(top)

        self.filters = CardWidget()
        box = QVBoxLayout(self.filters)
        box.setContentsMargins(16, 14, 16, 14)
        box.setSpacing(9)
        bar = QHBoxLayout()
        self.count = ComboBox()
        self.count.addItems([f'{n} 队' for n in range(1, MAX_TEAMS + 1)])
        self.count.currentIndexChanged.connect(self.changed)
        self.mode = ComboBox()
        self.mode.addItems(['当前装备', '培养价值'])
        self.mode.setToolTip('培养价值按同等练度比较阵容，忽略最低等级、技能、影画、音擎和驱动盘。')
        self.mode.currentIndexChanged.connect(self.changed)
        self.minimum = SpinBox()
        self.minimum.setRange(1, 60)
        self.minimum.setFixedWidth(144)
        self.minimum.valueChanged.connect(self.changed)
        self.exclude_btn = PushButton('排除角色')
        self.exclude_btn.clicked.connect(self.choose_exclusions)
        self.generate = PrimaryPushButton('生成配队')
        self.generate.clicked.connect(self.compute)
        bar.addWidget(self.mode)
        bar.addWidget(self.count)
        bar.addSpacing(6)
        bar.addWidget(BodyLabel('最低等级'))
        bar.addWidget(self.minimum)
        bar.addStretch()
        bar.addWidget(self.exclude_btn)
        bar.addWidget(self.generate)
        box.addLayout(bar)
        for i in range(MAX_TEAMS):
            row = QWidget()
            line = QHBoxLayout(row)
            line.setContentsMargins(0, 0, 0, 0)
            line.addWidget(StrongBodyLabel(f'第 {i+1} 队'))
            lead, weak, resist = ComboBox(), ComboBox(), ComboBox()
            weak.addItems(['弱点不限', *[f'弱 {v}' for v in ELEMENTS.values()]])
            resist.addItems(['抗性不限', *[f'抗 {v}' for v in ELEMENTS.values()]])
            for control, width in ((lead, 3), (weak, 2), (resist, 2)):
                control.currentIndexChanged.connect(self.changed)
                line.addWidget(control, width)
            pick = PushButton('预选角色')
            pick.setFixedWidth(158)
            pick.clicked.connect(lambda checked=False, idx=i: self.choose_members(idx))
            self.pick_buttons.append(pick)
            line.addWidget(pick)
            row.hide()
            self.rows.append((row, lead, weak, resist))
            box.addWidget(row)
        layout.addWidget(self.filters)

        toolbar = QHBoxLayout()
        toolbar.addWidget(SubtitleLabel('推荐阵容'))
        toolbar.addStretch()
        self.selector = ComboBox()
        self.selector.currentIndexChanged.connect(self.render)
        toolbar.addWidget(self.selector)
        self.copy_btn = PushButton(FluentIcon.COPY, '复制阵容')
        self.copy_btn.clicked.connect(self.copy_result)
        toolbar.addWidget(self.copy_btn)
        layout.addLayout(toolbar)
        self.message = BodyLabel('')
        self.message.setWordWrap(True)
        self.message.setTextFormat(Qt.TextFormat.PlainText)
        layout.addWidget(self.message)
        self.results = QVBoxLayout()
        self.results.setSpacing(8)
        layout.addLayout(self.results)
        game = CardWidget()
        controls = QVBoxLayout(game)
        controls.setContentsMargins(16, 12, 16, 12)
        buttons = QHBoxLayout()
        buttons.addWidget(BodyLabel('只追加三名代理人，第四格留空。'), 1)
        self.append_btn = PrimaryPushButton('准备追加当前方案')
        self.append_btn.clicked.connect(self.prepare)
        buttons.addWidget(self.append_btn)
        controls.addLayout(buttons)
        pending = QHBoxLayout()
        self.task_msg = CaptionLabel('')
        self.task_msg.setWordWrap(True)
        pending.addWidget(self.task_msg, 1)
        self.cancel_task = PushButton('取消待办')
        self.cancel_task.clicked.connect(self.cancel)
        pending.addWidget(self.cancel_task)
        controls.addLayout(pending)
        layout.addWidget(game)
        note = CaptionLabel('实验功能。追加仅使用游戏和本地都为空的位置。重复队伍跳过，无法核验时停止。')

        note.setWordWrap(True)
        layout.addWidget(note)
        layout.addStretch()
        return root

    def on_interface_shown(self) -> None:
        super().on_interface_shown()
        self.reload()

    def reload(self) -> None:
        self.updating = True
        self.instance = self.ctx.current_instance_idx
        self.source = None
        self.db_status.clear()
        self.notice.hide()
        self.overview.setText('支持养成指南采集器导出的快照 JSON，也可自动读取当前实例的养成规划快照。')
        self.follow_btn.hide()
        self.record.setText('扩展快照可导入已装备驱动盘。')
        self.details.setEnabled(False)
        self.filters.setEnabled(False)
        self.reload_task()
        self.summary.setToolTip('')
        self.summary.setText(f'实例 {self.instance:02d}  ·  养成快照')
        self.clear_result('')
        try:
            local, shared = paths(self.ctx, self.instance)
            from .culture_ui import refresh_status
            refresh_status(self, local.parent / 'cultivation.json')
            self.follow_btn.setVisible(local.is_file() and shared.is_file())
            self.source = load(self.ctx, self.instance)
            self.options_config = TeamConfig(self.ctx.get_plugin_data_dir(const.APP_ID), self.instance)
            opts = self.options_config.options()
        except (ValueError, OSError) as exc:
            self.clear_result(str(exc))
            self.updating = False
            return
        self.reload_task()
        roster = self.source.roster
        suffix = f'  ·  尾号 {roster.suffix}' if roster.suffix else ''
        skipped = f'  ·  跳过 {roster.skipped} 人' if roster.skipped else ''
        mode = '本地导入' if local.is_file() else '养成规划'
        level = f'  ·  Lv.{roster.account_level}' if roster.account_level else ''
        owner = f'  ·  {roster.nickname}' if roster.nickname else suffix
        self.summary.setText(f'实例 {self.instance:02d}{owner}{level}  ·  {roster.time}')
        self.summary.setToolTip(f'实例 {self.instance:02d}{suffix}')
        self.overview.setText(f'{mode}    ·    {roster.overview}{skipped}')
        self.record.setText(roster.gear_summary)
        self.details.setEnabled(any(m.discs is not None for m in roster.members))
        carries = [m for m in roster.members if m.role in CARRIES]
        self.leads = [0, *[m.uid for m in carries]]
        self.exclude = set(opts.excluded) & {m.uid for m in roster.members}
        self.mode.setCurrentIndex(int(opts.potential))
        self.minimum.setEnabled(not opts.potential)
        self.minimum.setValue(opts.minimum)
        self.count.setCurrentIndex(len(opts.goals)-1)
        lost = False
        for i, (row, lead, weak, resist) in enumerate(self.rows):
            goal = opts.goals[i] if i < len(opts.goals) else Goal()
            self.selected[i] = set(goal.selected)
            row.setVisible(i < len(opts.goals))
            lead.clear()
            lead.addItems(['自动选主输出', *[f'{m.name}  ·  {m.level}级' for m in carries]])
            lost |= goal.carry not in self.leads
            lead.setCurrentIndex(self.leads.index(goal.carry) if goal.carry in self.leads else 0)
            weak.setCurrentIndex(self.elements.index(goal.weak))
            resist.setCurrentIndex(self.elements.index(goal.resist))
        self.filters.setEnabled(True)
        self.updating = False
        self.changed()
        if lost:
            self.clear_result('快照中找不到之前指定的主输出，请重新选择并生成。')
        else:
            self.compute(save=False)

    def show_gear(self) -> None:
        if self.instance != self.ctx.current_instance_idx or not self.source:
            self.reload()
            return
        dialog = QDialog(self)
        dialog.setWindowTitle('已装备驱动盘')
        dialog.resize(760, 560)
        box = QVBoxLayout(dialog)
        text = QPlainTextEdit(dialog)
        text.setReadOnly(True)
        text.setPlainText(self.source.roster.gear_text())
        box.addWidget(text)
        close = PushButton('关闭')
        close.clicked.connect(dialog.accept)
        box.addWidget(close)
        dialog.exec()
        dialog.deleteLater()

    def changed(self) -> None:
        self.minimum.setEnabled(self.mode.currentIndex() == 0)
        if self.updating:
            return
        for i, (row, _, _, _) in enumerate(self.rows):
            row.setVisible(i <= self.count.currentIndex())
            if self.source:
                picked = [m.name for m in self.source.roster.members if m.uid in self.selected[i]]
                unknown = len(self.selected[i]) - len(picked)
                if unknown:
                    picked.append(f'{unknown} 位不可用')
                label = '、'.join(picked)
                self.pick_buttons[i].setText((label if len(label) <= 8 else f'已预选 {len(picked)} 人') or '预选角色')
                self.pick_buttons[i].setToolTip(label or '可预选 1～3 人，主输出也占一个位置')
        self.exclude_btn.setText(f'排除角色（{len(self.exclude)}）')
        self.clear_result('条件已调整，请点击「生成配队」更新结果并保存条件。')

    def clear_result(self, text: str) -> None:
        self.plans = []
        self.selector.clear()
        self.selector.setVisible(False)
        self.copy_btn.setEnabled(False)
        self.append_btn.setEnabled(False)
        self.message.setText(text)
        self.message.setVisible(bool(text))
        self.clear_cards()

    def clear_cards(self) -> None:
        while self.results.count():
            widget = self.results.takeAt(0).widget()
            widget.hide()
            widget.deleteLater()

    def choose_exclusions(self) -> None:
        self.choose_members(None)

    def choose_members(self, slot: int | None) -> None:
        if self.source is None:
            return
        dialog = QDialog(self)
        chosen = self.exclude if slot is None else self.selected[slot]
        owners = {}
        main = 0
        for i, (_, lead, _, _) in enumerate(self.rows[:self.count.currentIndex()+1]):
            uid = self.leads[lead.currentIndex()]
            if i == slot:
                main = uid
                continue
            for key in self.selected[i] | {uid}:
                owners[key] = i+1
        dialog.setWindowTitle('排除勾选的代理人' if slot is None else f'第 {slot+1} 队 · 预选必上角色')
        dialog.resize(530, 450)
        body = QVBoxLayout(dialog)
        hint = BodyLabel('')
        body.addWidget(hint)
        area = QScrollArea()
        area.setWidgetResizable(True)
        panel = QWidget()
        grid = QGridLayout(panel)
        checks = {}
        for i, m in enumerate(self.source.roster.members):
            reason = ''
            if m.uid == main:
                reason = '主输出'
            elif m.uid in owners:
                reason = f'第 {owners[m.uid]} 队已选'
            elif slot is not None and m.uid in self.exclude:
                reason = '已排除'
            elif slot is not None and not self.mode.currentIndex() and m.level < self.minimum.value():
                reason = '等级不足'
            check = CheckBox(f'{m.name}  ·  ' + (reason or f'{m.level}级'))
            check.setChecked(m.uid in chosen or m.uid == main)
            check.setEnabled(not reason or (m.uid in chosen and m.uid != main))
            checks[m.uid] = check
            grid.addWidget(check, i // 2, i % 2)
        area.setWidget(panel)
        body.addWidget(area)
        actions = QHBoxLayout()
        clear = PushButton('清空排除' if slot is None else '清空预选')
        clear.clicked.connect(lambda: [c.setChecked(False) for c in checks.values() if c.isEnabled()])
        actions.addWidget(clear)
        actions.addStretch()
        confirm = PrimaryPushButton('确定')
        def update_count():
            count = sum(c.isChecked() for c in checks.values())
            if slot is None:
                hint.setText(f'已排除 {count} 人')
            else:
                hint.setText(f'已选 {count}/3 人（含主输出），空位自动补齐。')
                confirm.setEnabled(count <= 3)

        for check in checks.values():
            check.stateChanged.connect(update_count)
        update_count()
        confirm.clicked.connect(dialog.accept)
        actions.addWidget(confirm)
        body.addLayout(actions)
        if dialog.exec() == QDialog.DialogCode.Accepted:
            values = {key for key, c in checks.items() if c.isChecked() and key != main}
            if slot is None:
                self.exclude = values
            else:
                self.selected[slot] = values
            self.changed()
        dialog.deleteLater()

    def compute(self, *, save: bool = True) -> None:
        if self.source is None:
            return
        if self.instance != self.ctx.current_instance_idx:
            self.reload()
            return
        if save:
            from .culture_ui import refresh_status
            refresh_status(self, self.source.database)
        goals = [Goal(self.leads[main.currentIndex()], self.elements[weak.currentIndex()],
                      self.elements[resist.currentIndex()], tuple(sorted(self.selected[i])))
                 for i, (_, main, weak, resist) in enumerate(self.rows[:self.count.currentIndex()+1])]
        options = Options(goals, self.minimum.value(), frozenset(self.exclude), self.mode.currentIndex() == 1)
        self.clear_result('')
        try:
            plans = self.source.calculate(options)
        except ValueError as exc:
            self.clear_result(str(exc))
            return
        if save:
            try:
                self.options_config.remember(options)
            except OSError:
                self.message.setText('配队已生成，但无法保存条件，请检查插件数据目录的写入权限。')
                self.message.show()
        self.selector.blockSignals(True)
        self.selector.addItems([f'方案 {i+1}   ·   {sum(t.score for t in p)} 分' for i, p in enumerate(plans)])
        self.selector.setCurrentIndex(0)
        self.selector.blockSignals(False)
        self.selector.setVisible(True)
        self.copy_btn.setEnabled(True)
        self.append_btn.setEnabled(True)
        self.generated_goals = goals
        self.plans = plans
        self.render()

    def render(self) -> None:
        self.clear_cards()
        i = self.selector.currentIndex()
        if 0 <= i < len(self.plans):
            for n, team in enumerate(self.plans[i], 1):
                self.results.addWidget(self.card(n, team))

    def card(self, n: int, team: Team) -> QWidget:
        card = CardWidget()
        box = QVBoxLayout(card)
        box.setContentsMargins(16, 12, 16, 12)
        header = QHBoxLayout()
        header.addWidget(StrongBodyLabel(f'第 {n} 队    ·    {team.score} 分'))
        header.addStretch()
        if team.potential:
            from .culture_ui import actions
            actions(self, header, n, team)
        box.addLayout(header)
        members = QHBoxLayout()
        for i, member in enumerate(team.people):
            members.addWidget(self.member_widget(member, i == 0), 1)
        box.addLayout(members)
        reason = CaptionLabel(team.reason)
        reason.setTextFormat(Qt.TextFormat.PlainText)
        reason.setWordWrap(True)
        box.addWidget(reason)
        return card

    def member_widget(self, member: Member, main: bool) -> QWidget:
        widget = QWidget()
        row = QHBoxLayout(widget)
        row.setContentsMargins(0, 4, 0, 4)
        key = self.source.agents.get(member.uid, '')
        for template in self.templates.get(key, []):
            path = os_utils.get_resource_path('assets', 'template', 'predefined_team', f'avatar_{template}', 'raw.png')
            pixmap = QPixmap(str(path))
            if not pixmap.isNull():
                portrait = QLabel()
                portrait.setPixmap(pixmap.scaled(40, 40, Qt.AspectRatioMode.KeepAspectRatio,
                                                 Qt.TransformationMode.SmoothTransformation))
                row.addWidget(portrait)
                break
        text = QVBoxLayout()
        text.setSpacing(2)
        name = StrongBodyLabel(member.name + ('  · 主输出' if main else ''))
        name.setWordWrap(True)
        name.setTextFormat(Qt.TextFormat.PlainText)
        text.addWidget(name)
        description = CaptionLabel(member.description)
        description.setWordWrap(True)
        text.addWidget(description)
        if member.discs is not None:
            text.addWidget(CaptionLabel(disc_info(member)))
        elif self.source and any(m.discs is not None for m in self.source.roster.members):
            text.addWidget(CaptionLabel(f'驱动盘未采集 · 估算 +{member.disc_bonus}'))
        row.addLayout(text, 1)
        widget.setToolTip(f'影画 {member.rank}  ·  音擎 {member.weapon}级  ·  技能均级 {member.skill}')
        return widget

    def copy_result(self) -> None:
        if self.instance != self.ctx.current_instance_idx:
            self.reload()
            return
        if self.plans:
            QApplication.clipboard().setText(describe(self.plans[self.selector.currentIndex()]))
            self.show_info_bar('已复制阵容', '含队号、角色名和等级')


    def reload_task(self) -> None:
        self.cancel_task.hide()
        self.task_msg.setText('先在这里准备任务，再到「应用运行 → 自动配队」点开始。未安排任务时只生成推荐。')
        if self.source is None:
            return
        base = folder(self.ctx, self.instance)
        if (base / 'pending.json').is_file():
            self.task_msg.setText('有已准备的任务。运行前请确认当前账号和游戏画面，或取消后重新安排。')
            self.cancel_task.show()

    def prepare(self) -> None:
        if self.instance != self.ctx.current_instance_idx:
            self.reload()
            return
        if self.source is None or not self.plans:
            return
        selected = self.plans[self.selector.currentIndex()]
        try:
            arm(self.ctx, self.instance, self.source, selected)
        except (ValueError, OSError) as exc:
            self.task_msg.setText(str(exc))
            return
        label = f'追加方案 {self.selector.currentIndex()+1}（{len(selected)} 队）'
        self.task_msg.setText(f'已准备「{label}」。进入大世界，10 分钟内到「应用运行 → 自动配队」点开始。本次选择已固定。')
        self.cancel_task.show()

    def cancel(self) -> None:
        try:
            (folder(self.ctx, self.instance) / 'pending.json').unlink(missing_ok=True)
        except (OSError, ValueError) as exc:
            self.task_msg.setText(str(exc))
            return
        self.task_msg.setText('已取消待办。正在运行的任务请用一条龙的停止按钮结束。')
        self.cancel_task.hide()



    def notify_import(self, text: str) -> None:
        self.notice.setText(text)
        self.notice.show()

    def import_clipboard(self) -> None:
        self.apply_import(clipboard_text())

    def follow_shared(self) -> None:
        self.apply_import(None)

    def import_dialog(self) -> None:
        try:
            local, shared = paths(self.ctx, self.instance)
        except (ValueError, OSError) as exc:
            self.notify_import(str(exc))
            return
        saved = next((p for p in (local, local.with_name('previous.json'), shared) if p.is_file()), None)
        dialog = ImportDialog(self.window(), saved)
        if dialog.exec():
            self.apply_import(dialog.entry.toPlainText())
        dialog.deleteLater()

    def apply_import(self, raw: str | None) -> None:
        try:
            local, shared = paths(self.ctx, self.instance)
            target = read_snapshot(shared) if raw is None else parse_snapshot(raw)[0]
            current = self.source.roster if self.source is not None else None
            if current is not None and current.account and current.account != target.account:
                prompt = MessageBox('快照账号不同',
                                    f'当前尾号 {current.suffix}，新快照尾号 {target.suffix or "未知"}。'
                                    f'确定为实例 {self.instance:02d} 切换快照吗？已准备的游戏任务将取消。',
                                    self.window())
                prompt.yesButton.setText('切换快照')
                prompt.cancelButton.setText('取消')
                if not prompt.exec():
                    return
            pending = (local.parent / 'pending.json').is_file()
            roster = import_data(self.ctx, self.instance, raw)
        except (OSError, ValueError) as exc:
            self.notify_import(f'导入失败，已保留现有快照。{exc}')
            return
        self.reload()
        if self.source is None:
            return
        action = '已恢复跟随养成规划' if raw is None else '导入成功'
        suffix = '，已取消之前的游戏待办' if pending else ''
        self.notify_import(f'{action}，已读取 {len(roster.members)} 位代理人{suffix}。')
