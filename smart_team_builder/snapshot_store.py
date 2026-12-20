"""养成快照的本地导入与来源切换。"""
from __future__ import annotations

import json
from pathlib import Path
from typing import TYPE_CHECKING

from .planner import MAX_JSON, Roster, parse_snapshot, read_snapshot
from .sync import folder, write_bytes

if TYPE_CHECKING:
    from zzz_od.context.zzz_context import ZContext


def paths(ctx: ZContext, instance: int) -> tuple[Path, Path]:
    base = folder(ctx, instance)
    return base / 'imported.json', base.parent.parent / 'cultivate_planner' / f'snapshot_{instance:02d}.json'


def read_text(path: Path) -> str:
    if not path.is_absolute():
        raise ValueError('请选择本机的快照 JSON 文件。')
    try:
        if path.stat().st_size > MAX_JSON:
            raise ValueError('文件超过 8 MiB，请检查是否为养成快照。')
        return path.read_text(encoding='utf-8-sig')
    except (OSError, UnicodeError) as exc:
        raise ValueError('读取失败，请确认文件可访问且采用 UTF-8 编码。') from exc


def import_data(ctx: ZContext, instance: int, raw: str | None) -> Roster:
    local, shared = paths(ctx, instance)
    if raw is None:
        roster = read_snapshot(shared)
    else:
        roster, clean = parse_snapshot(raw)
        content = json.dumps(clean, ensure_ascii=False, indent=2).encode('utf-8')
    if ctx.current_instance_idx != instance:
        raise ValueError('实例已切换，本次导入已取消。')
    # 快照变化后旧的待办不应在新角色池中执行。
    (local.parent / 'pending.json').unlink(missing_ok=True)
    if raw is None:
        if local.exists():
            local.replace(local.with_name('previous.json'))
    else:
        if local.exists():
            write_bytes(local.with_name('previous.json'), local.read_bytes())
        write_bytes(local, content)
    return roster
