"""养成快照的本地导入与来源切换。"""
from __future__ import annotations

from pathlib import Path

from PySide6.QtCore import Qt
from PySide6.QtWidgets import QApplication, QFileDialog, QHBoxLayout, QWidget
from qfluentwidgets import (
    CaptionLabel,
    FluentIcon,
    MessageBoxBase,
    PlainTextEdit,
    PushButton,
    SubtitleLabel,
)

from .planner import parse_snapshot
from .snapshot_store import read_text


def clipboard_text() -> str:
    cb = QApplication.clipboard()
    return cb.text() if cb is not None else ''


class ImportDialog(MessageBoxBase):
    def __init__(self, parent: QWidget, previous: Path | None) -> None:
        super().__init__(parent)
        self.previous = previous
        self.widget.setMinimumWidth(min(600, max(420, parent.width()-72)))
        self.viewLayout.addWidget(SubtitleLabel('导入养成快照', self))
        tip = CaptionLabel('使用养成指南采集器导出的 JSON。导入仅更新此实例的自动配队数据，不会修改养成材料规划。', self)
        tip.setWordWrap(True)
        self.viewLayout.addWidget(tip)
        row = QHBoxLayout()
        for icon, title, action in (
            (FluentIcon.PASTE, '读取剪贴板', self.paste),
            (FluentIcon.FOLDER, '从 JSON 文件加载', self.open_file),
            (FluentIcon.HISTORY, '载入上次快照', self.last),
        ):
            button = PushButton(icon, title, self)
            button.clicked.connect(action)
            if action == self.last:
                button.setEnabled(previous is not None)
            row.addWidget(button)
        row.addStretch()
        self.viewLayout.addLayout(row)
        self.entry = PlainTextEdit(self)
        self.entry.setPlaceholderText('粘贴快照 JSON，或选择上方的文件加载按钮。')
        self.entry.setFixedHeight(180)
        self.viewLayout.addWidget(self.entry)
        self.status = CaptionLabel('', self)
        self.status.setWordWrap(True)
        self.status.setTextFormat(Qt.TextFormat.PlainText)
        self.viewLayout.addWidget(self.status)
        self.yesButton.setText('确认导入')
        self.cancelButton.setText('取消')
        self.entry.textChanged.connect(self.check_data)
        self.check_data()

    def paste(self) -> None:
        self.entry.setPlainText(clipboard_text())
        self.check_data()

    def open_file(self) -> None:
        filename, _ = QFileDialog.getOpenFileName(self, '选择养成快照', '', 'JSON 文件 (*.json);;所有文件 (*)')
        if filename:
            self.load_file(Path(filename))

    def last(self) -> None:
        if self.previous is not None:
            self.load_file(self.previous)

    def load_file(self, path: Path) -> None:
        try:
            self.entry.setPlainText(read_text(path))
            self.check_data()
        except ValueError as exc:
            self.entry.clear()
            self.status.setText(str(exc))
            self.yesButton.setEnabled(False)

    def check_data(self) -> bool:
        try:
            roster, _ = parse_snapshot(self.entry.toPlainText())
        except ValueError as exc:
            self.status.setText(str(exc))
            self.yesButton.setEnabled(False)
            return False
        self.status.setText(f'校验通过  ·  {roster.nickname or "未提供昵称"}  ·  尾号 {roster.suffix or "未知"}'
                            f'  ·  已拥有 {len(roster.members)} 位  ·  {roster.time}\n{roster.gear_summary}')
        self.yesButton.setEnabled(True)
        return True

    def validate(self) -> bool:
        return self.check_data()
