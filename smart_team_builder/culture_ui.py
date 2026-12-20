"""培养数据包管理和单队替换。"""
import json
from pathlib import Path

from PySide6.QtCore import QUrl
from PySide6.QtGui import QDesktopServices
from PySide6.QtWidgets import (
    QDialog,
    QFileDialog,
    QHBoxLayout,
    QMessageBox,
    QPlainTextEdit,
    QVBoxLayout,
)
from qfluentwidgets import ComboBox, PushButton

from .freshness import source_age, stamp, status, summary
from .planner import Goal, candidates
from .potential import DEFAULT, read_db
from .sync import write_bytes


def database(panel):
    path = panel.source.database
    return read_db(path if path.is_file() else DEFAULT)


def refresh_status(panel, path):
    try:
        label = status(read_db(path), True) if path.is_file() else status(read_db())
    except ValueError as exc:
        label = str(exc)
    panel.db_status.setText(label)


def current(panel):
    if not panel.source or panel.instance != panel.ctx.current_instance_idx:
        panel.reload()
        return False
    return True


def manage(panel):
    if not current(panel):
        return
    path = panel.source.database
    popup = QDialog(panel)
    popup.setWindowTitle('培养数据 · 当前实例')
    layout = QVBoxLayout(popup)
    text = QPlainTextEdit()
    text.setReadOnly(True)
    layout.addWidget(text)
    try:
        db = database(panel)
        lines = [summary(db, path.is_file()),
                 f"{len(db['characters'])} 名角色  ·  {len(db['guides'])} 条攻略",
                 '可导入独立 JSON 数据包。恢复内置数据后，独立包保留在备份文件中。']
        for p in db['characters']:
            lines.append(f"\n{p['name']} · {p['group']} · {p['feature']}\n需求  " +
                         '、'.join(p['needs']) + '    提供  ' + ('、'.join(p['gives']) or '未标注'))
            lines.append('机制参考  ' + p['source'])
            for g in db['by_main'].get(p['id'], []):
                lines.append(g['grade'] + '  ' + '、'.join(db['index'][i]['name'] for i in g['members']) + '\n  收录 ' +
                             stamp(g.get('collected')) + '  ·  ' + source_age(g) + '\n  ' + g['url'])
        text.setPlainText('\n'.join(lines))
    except ValueError as exc:
        text.setPlainText(str(exc))

    def install(reset=False):
        try:
            payload = None
            if not reset:
                name, _ = QFileDialog.getOpenFileName(popup, '选择培养数据包', '', 'JSON (*.json)')
                if not name:
                    return
                src = Path(name)
                incoming = read_db(src)
                require_ids = set(read_db()['index'])
                if not require_ids <= incoming['index'].keys():
                    raise ValueError('数据包缺少内置角色。')
                payload = src.read_bytes()
                if json.loads(payload.decode('utf-8-sig')) != {
                        k: v for k, v in incoming.items() if k not in ('index', 'by_main')}:
                    raise ValueError('文件发生变化，请重新选择。')
                prompt = f"导入版本 {incoming['version']}（{len(incoming['guides'])} 条攻略）？"
            else:
                prompt = '恢复插件内置的培养数据？'
            info = summary(read_db()) if reset else summary(incoming, True)
            if QMessageBox.question(popup, '培养数据', prompt + '\n' + info) != QMessageBox.StandardButton.Yes:
                return
            if not current(panel) or panel.source.database != path:
                popup.reject()
                return
            if path.is_file():
                write_bytes(path.with_suffix('.json.bak'), path.read_bytes())
            if payload is None:
                path.unlink(missing_ok=True)
            else:
                write_bytes(path, payload)
            popup.accept()
        except (ValueError, OSError) as exc:
            QMessageBox.warning(popup, '无法更新', str(exc))

    bar = QHBoxLayout()
    layout.addLayout(bar)
    for label, reset in [('导入数据包', False), ('恢复内置', True)]:
        button = PushButton(label)
        button.clicked.connect(lambda checked=False, flag=reset: install(flag))
        bar.addWidget(button)
    popup.resize(640, 500)
    if popup.exec():
        refresh_status(panel, path)
        if panel.source:
            panel.compute(save=False)
    popup.deleteLater()


def swap(panel, n, team):
    if not current(panel):
        return
    idx = panel.selector.currentIndex()
    plan = panel.plans[idx]
    others = {m.uid for t in plan if t is not team for m in t.people}
    pool = sorted((m for m in panel.source.roster.members
                   if m.uid not in others and m.uid not in panel.exclude), key=lambda m: m.uid)
    goal = panel.generated_goals[n - 1]
    locked = Goal(team.people[0].uid, goal.weak, goal.resist)
    try:
        rows = candidates(pool, locked, set(), {m.uid: 1 << i for i, m in enumerate(pool)}, True, database(panel))
    except ValueError as exc:
        QMessageBox.warning(panel, '无法替换', str(exc))
        return
    old = {m.uid for m in team.people}
    rows = [t for t in rows if len(old.intersection(m.uid for m in t.people)) == 2
            and goal.required <= {m.uid for m in t.people}]
    if not rows:
        QMessageBox.information(panel, '替换队友', '没有可替换的空闲角色。')
        return
    dialog = QDialog(panel)
    dialog.setWindowTitle('替换一名队友 · 保留主输出和其他队伍')
    box = QVBoxLayout(dialog)
    pick = ComboBox()
    pick.addItems([f'{t.score} 分  ' + '、'.join(m.name for m in t.people) for t in rows])
    box.addWidget(pick)
    info = QPlainTextEdit()
    info.setReadOnly(True)
    box.addWidget(info)
    pick.currentIndexChanged.connect(lambda i: info.setPlainText(details(rows[i])))
    info.setPlainText(details(rows[0]))
    ok = PushButton('应用到当前方案')
    ok.clicked.connect(dialog.accept)
    box.addWidget(ok)
    dialog.resize(540, 400)
    if dialog.exec() and current(panel) and idx < len(panel.plans) and panel.plans[idx] is plan:
        updated = tuple(rows[pick.currentIndex()] if t is team else t for t in plan)
        panel.plans.append(updated)
        panel.selector.addItem(f'自选 {len(panel.plans)}  ·  {sum(t.score for t in updated)} 分')
        panel.selector.setCurrentIndex(len(panel.plans)-1)
    dialog.deleteLater()


def details(team):
    return '\n'.join([team.reason, '建议培养顺序  ' + ' → '.join(team.priority), '', *(f'{k}  {v}' for k, v in team.matches),
                      f'敌方属性修正  {team.affinity:+d}', f'总分  {team.score}', '',
                      '潜力为版本估计，未知按中性值。培养顺序按主输出、队友增益适配排序。', team.url])


def actions(panel, header, n, team):
    for label, callback in [
        ('评分详情', lambda: QMessageBox.information(panel, '培养价值', details(team))),
        ('查看攻略', lambda: QDesktopServices.openUrl(QUrl(team.url))),
        ('替换队友', lambda: swap(panel, n, team)),
    ]:
        button = PushButton(label)
        button.setEnabled(label != '查看攻略' or bool(team.url))
        button.clicked.connect(callback)
        header.addWidget(button)
