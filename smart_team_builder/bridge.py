"""只读访问当前实例的养成快照。"""
from __future__ import annotations

from dataclasses import asdict, dataclass
from pathlib import Path
from typing import TYPE_CHECKING

from one_dragon.base.config.yaml_operator import YamlOperator
from one_dragon.base.operation.application.application_config import ApplicationConfig
from zzz_od.game_data.agent import AgentEnum

from .planner import (
    ELEMENTS,
    MAX_PLANS,
    MAX_TEAMS,
    Goal,
    Plan,
    Roster,
    number,
    read_snapshot,
    recommend,
)
from .snapshot_store import paths

if TYPE_CHECKING:
    from zzz_od.context.zzz_context import ZContext


def canonical(name: str) -> str:
    clean = name.translate(str.maketrans('', '', '「」· 　'))
    return {'奥菲丝&鬼火': '奥菲丝', '星徽比利': '星辉比利', '柚叶': '浮波柚叶'}.get(clean, clean)


@dataclass
class Options:
    goals: list[Goal]
    minimum: int
    excluded: frozenset[int]
    potential: bool = False


class TeamConfig(ApplicationConfig):
    def __init__(self, folder: Path, instance: int) -> None:
        # 不同入口共用同一实例的偏好，避免“应用运行”丢失插件页的选择。
        YamlOperator.__init__(self, str(folder / f'options_{instance:02d}.yml'))

    def options(self) -> Options:
        rows = self.get('goals', [])
        rows = rows[:MAX_TEAMS] if isinstance(rows, list) else []
        goals = []
        for row in rows:
            if isinstance(row, dict):
                weak, resist = number(row.get('weak')), number(row.get('resist'))
                selected = row.get('selected', [])
                if not isinstance(selected, (list, tuple)):
                    raise ValueError('预选名单格式错误，请检查配队设置。')
                goals.append(Goal(number(row.get('carry')), weak if weak in ELEMENTS else 0,
                                  resist if resist in ELEMENTS else 0, tuple(number(x) for x in selected)))
        skip = self.get('excluded', [])
        excluded = frozenset(number(x) for x in skip) if isinstance(skip, list) else frozenset()
        return Options(goals or [Goal()], max(1, number(self.get('minimum'), 60)), excluded,
                       self.get('potential', False) is True)

    def remember(self, options: Options) -> None:
        self.data = {'goals': [{**asdict(g), 'selected': list(g.selected)} for g in options.goals], 'minimum': options.minimum,
                     'excluded': sorted(options.excluded), 'potential': options.potential}
        self.save()


@dataclass
class Source:
    roster: Roster
    agents: dict[int, str]
    database: Path | None = None

    def calculate(self, options: Options) -> list[Plan]:
        db = None
        if options.potential and self.database and self.database.is_file():
            from .potential import read_db
            db = read_db(self.database)
        return recommend(self.roster, options.goals, options.minimum, options.excluded,
                         potential=options.potential, db=db, limit=MAX_PLANS)


def load(ctx: ZContext, instance: int) -> Source:
    if ctx.current_instance_idx != instance:
        raise ValueError('账号已切换，请重新打开自动配队。')
    local, shared = paths(ctx, instance)
    roster = read_snapshot(local if local.is_file() else shared)
    by_name = {canonical(a.value.agent_name): a.value.agent_id for a in AgentEnum}
    agents = {m.uid: by_name[canonical(m.name)] for m in roster.members if canonical(m.name) in by_name}
    return Source(roster, agents, local.parent / 'cultivation.json')
