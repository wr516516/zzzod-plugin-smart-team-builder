"""一次性任务和空位写入保护。游戏端核验通过以后才能写入本地。"""
from __future__ import annotations

import json
import time
from copy import deepcopy
from pathlib import Path
from tempfile import NamedTemporaryFile
from typing import TYPE_CHECKING

import yaml
from one_dragon.base.config.yaml_operator import invalidate_cache

from .const import APP_ID
from .planner import MAX_TEAMS

if TYPE_CHECKING:
    from zzz_od.context.zzz_context import ZContext

    from .bridge import Source
    from .planner import Plan


def write_bytes(path: Path, data: bytes, expected: bytes | None = None) -> None:
    with NamedTemporaryFile(dir=path.parent, delete=False) as f:
        temp = Path(f.name)
        f.write(data)
    try:
        if expected is not None and (path.read_bytes() if path.exists() else b'') != expected:
            raise ValueError('编队配置已发生变化，停止写入。')
        temp.replace(path)
    finally:
        temp.unlink(missing_ok=True)


def folder(ctx: ZContext, instance: int) -> Path:
    if instance != ctx.current_instance_idx:
        raise ValueError('实例已切换，请重新选择方案。')
    path = ctx.get_plugin_data_dir(APP_ID) / f'{instance:02d}'
    path.mkdir(exist_ok=True)
    return path


def arm(ctx: ZContext, instance: int, source: Source, plan: Plan) -> None:
    base = folder(ctx, instance)
    if not 1 <= len(plan) <= MAX_TEAMS:
        raise ValueError('请先选择 1～20 支队伍。')
    teams = []
    for team in plan:
        agents = [source.agents.get(m.uid) for m in team.people]
        if not all(agents) or len(set(agents)) != 3:
            raise ValueError('有角色未能匹配一条龙的代理人编号，未安排写入。')
        teams.append(agents)
    request = {'created': time.time(), 'roster': source.roster.time, 'suffix': source.roster.suffix,
                   'teams': teams, 'format': 2, 'instance': instance}
    write_bytes(base / 'pending.json', json.dumps(request).encode())


def consume(ctx: ZContext, instance: int, source: Source) -> dict | None:
    path = folder(ctx, instance) / 'pending.json'
    if not path.is_file():
        return None
    content = path.read_bytes()
    path.unlink()
    task = json.loads(content)
    if not isinstance(task, dict) or task.get('instance') != instance or not 0 <= time.time() - task['created'] < 600:
        raise ValueError('配队任务已过期，请在插件设置重新选择。')
    if (task['roster'], task['suffix']) != (source.roster.time, source.roster.suffix):
        raise ValueError('快照已更新，需重新选择方案。')
    if task.get('format') != 2:
        raise ValueError('任务来自旧版本，请重新准备方案。')
    if not 1 <= len(task['teams']) <= MAX_TEAMS or any(len(set(t)) != 3 or len(t) != 3 or not set(t) <= set(source.agents.values())
                                      for t in task['teams']):
        raise ValueError('任务包含未拥有或无法识别的代理人。')
    return task


def free(row: dict, slot: int) -> bool:
    """slot 是游戏列表中从 1 起算的编队序号。任何非默认字段均受保护。"""
    return (set(row) <= {'name', 'auto_battle', 'agent_id_list'}
            and row.get('name', f'编队{slot}') == f'编队{slot}'
            and row.get('auto_battle', '全配队通用') == '全配队通用'
            and row.get('agent_id_list', []) in ([], ['unknown'] * 3))


def current(ctx: ZContext, instance: int) -> tuple[Path, bytes, dict]:
    config = ctx.team_config
    if ctx.current_instance_idx != instance or config.instance_idx != instance:
        raise ValueError('当前账号与任务账号不符。')
    path = Path(config.file_path)
    if path.name != 'team.yml' or path.parent.name != f'{instance:02d}' or not path.is_absolute():
        raise ValueError('无法核实当前账号的编队文件。')
    raw = path.read_bytes() if path.exists() else b''
    try:
        data = yaml.safe_load(raw) if raw else {}
    except yaml.YAMLError as exc:
        raise ValueError('本地编队文件格式异常，已停止。') from exc
    if not isinstance(data, dict) or data != config.data:
        raise ValueError('磁盘和一条龙内存中的编队不一致，请重新加载后再运行。')
    rows = data.get('team_list', [])
    if not isinstance(rows, list) or len(rows) > 20 or not all(isinstance(r, dict) for r in rows):
        raise ValueError('本地编队列表异常，已停止。')
    return path, raw, data


def available(data: dict, slot: int) -> bool:
    rows = data.get('team_list', [])
    return 1 <= slot <= 20 and (len(rows) < slot or free(rows[slot-1], slot))


def commit_verified(ctx: ZContext, instance: int, slot: int, expected: list[str],
                    observed: list[str], fourth_empty: bool) -> None:
    if len(set(expected)) != 3 or len(expected) != 3 or expected != observed or not fourth_empty:
        raise ValueError('未确认三名代理人或第四格已被占用，取消本地写入。')
    path, raw, data = current(ctx, instance)
    if not available(data, slot):
        raise ValueError(f'本地编队 {slot} 已有内容，未覆盖。')
    updated = deepcopy(data)
    rows = updated.setdefault('team_list', [])
    while len(rows) < slot:
        rows.append({'name': f'编队{len(rows)+1}', 'auto_battle': '全配队通用', 'agent_id_list': ['unknown'] * 3})
    rows[slot-1] = {'name': f'编队{slot}', 'auto_battle': '全配队通用', 'agent_id_list': list(expected)}
    if raw:
        backup = folder(ctx, instance) / f'team_{time.time_ns()}.yml.bak'
        backup.write_bytes(raw)
    encoded = yaml.safe_dump(updated, allow_unicode=True, sort_keys=False).encode()
    if ctx.current_instance_idx != instance or ctx.team_config.data != data:
        raise ValueError('编队数据已变化，未写入。')
    write_bytes(path, encoded, raw)
    invalidate_cache(str(path))
    ctx.team_config.data = updated
