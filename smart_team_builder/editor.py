"""每轮最多发出一次输入。换页和编辑之后必须在新截图上重新识别。"""
from __future__ import annotations

from typing import TYPE_CHECKING

import numpy as np

from one_dragon.base.geometry.point import Point
from zzz_od.application.game_config_checker.predefined_team_checker.predefined_team_checker import (
    PredefinedTeamChecker,
)

from .picker import picker_step
from .sync import available, commit_verified, current
from .vision import Card, Vision

if TYPE_CHECKING:
    from zzz_od.context.zzz_context import ZContext


class Editor:
    def __init__(self, ctx: ZContext, task: dict) -> None:
        self.ctx: ZContext = ctx
        self.instance: int = task['instance']
        self.v: Vision = Vision(ctx)
        self.requested: list[list[str]] = task['teams']
        self.cards: dict[int, Card] = {}
        self.existing: set[frozenset[str]] = set()
        self.jobs: list[tuple[int, list[str]]] = []
        self.written: list[int] = []
        self.stage: str = '巡检'
        self.index: int = 0  # 正在编辑的角色从 0 开始，3 表示等待写入
        self.turns: int = 0
        self.scrolls: int = 0
        self.status: str = ''
        self.stable: int = 0
        self.initial = current(ctx, self.instance)[1]

    def drag(self, forward: bool) -> None:
        self.turns += 1
        if self.turns > 16:
            raise ValueError('无法准确定位预备编队页，已停止翻页。')
        start, end = self.v.area('翻页起点').center, self.v.area('翻页终点').center
        self.ctx.controller.drag_to(start=start if forward else end, end=end if forward else start,
                                    timing=PredefinedTeamChecker.TEAM_DRAG_TIMING)

    def tap(self, point: Point) -> None:
        if self.ctx.current_instance_idx != self.instance or not self.ctx.run_context.is_context_running:
            raise ValueError('账号或任务状态变化，已停止操作。')
        if current(self.ctx, self.instance)[1] != self.initial:
            raise ValueError('本地编队已变化，未继续操作。')
        if not self.ctx.controller.click(point):
            raise ValueError('点击未生效，已停止。')

    def scan(self, frame: np.ndarray, first: int) -> None:
        missing = next((i for i in range(1, 21) if i not in self.cards), None)
        if missing is not None and not first <= missing < first+6:
            self.drag(missing > first)
            return
        for pos in range(6):
            if first+pos in self.cards:
                continue
            card = self.v.card(frame, first, pos)
            self.cards[card.slot] = card
            if self.requested and not any(card.empty[:3]):
                for team in self.requested:
                    if frozenset(self.v.agents(frame, card, team)) == frozenset(team):
                        self.existing.add(frozenset(team))
                        break
        if len(self.cards) < 20:
            self.drag(True)
            return
        self.plan()

    def plan(self) -> None:
        local = current(self.ctx, self.instance)[2]
        self.existing.update(frozenset(r.get('agent_id_list') or []) for r in local.get('team_list', []))
        needed = []
        for team in self.requested:
            if frozenset(team) not in self.existing:
                needed.append(team)
                self.existing.add(frozenset(team))
        slots = sorted(slot for slot, c in self.cards.items() if c.unused and available(local, slot))
        if len(needed) > len(slots):
            raise ValueError(f'需要 {len(needed)} 个空位，只确认了 {len(slots)} 个，未写入任何队伍。')
        if not needed:
            self.status = '游戏或本地已有相同成员，未重复添加。'
            return
        self.jobs = list(zip(slots[:len(needed)], needed, strict=True))
        self.stage = '定位'

    def inspect(self, frame: np.ndarray, first: int) -> None:
        slot, team = self.jobs[0]
        if not first <= slot < first+6:
            if self.stage != '定位':
                raise ValueError('编辑中的目标队伍已离开当前页，已停止。')
            self.drag(slot > first)
            return
        card = self.v.card(frame, first, slot-first)
        if not card.default:
            raise ValueError(f'无法确认默认队名「编队{slot}」，已停止。')
        if not available(current(self.ctx, self.instance)[2], slot):
            raise ValueError(f'本地第 {slot} 队已被使用，已停止。')
        if self.stage in ('已点空位', '已选', '已确认'):
            if card.empty[self.index]:
                raise ValueError(f'未确认第 {slot} 队的位置 {self.index+1} 已填入，停止操作。')
            self.index += 1
            self.stage = '核验'
            self.stable = 0
        prefix = min(3, self.index)
        if self.index == 0 and not card.unused:
            raise ValueError(f'编队 {slot} 不再是完整空位，未进行编辑。')
        if card.empty != tuple(i >= self.index for i in range(4)):
            raise ValueError('非目标位置发生变化，停止操作。')
        observed = self.v.agents(frame, card, team[:prefix]) if prefix else []
        if observed != team[:prefix]:
            raise ValueError('游戏中无法核实刚加入的角色，未继续操作。')
        self.stable += 1
        if self.stable < 2:
            return
        self.stable = 0
        if self.index < 3:
            self.tap(card.targets[self.index])
            self.stage = '已点空位'
            self.scrolls = 0
            return
        commit_verified(self.ctx, self.instance, slot, team, observed, card.empty[3])
        self.initial = current(self.ctx, self.instance)[1]
        self.written.append(slot)
        self.cards[slot] = card
        self.jobs.pop(0)
        self.index = 0
        self.stage = '定位'
        if not self.jobs:
            self.status = '已追加并同步编队 ' + '、'.join(map(str, self.written))

    def advance(self, frame: np.ndarray) -> str:
        if self.ctx.current_instance_idx != self.instance:
            raise ValueError('账号发生变化，已停止。')
        first = self.v.origin(frame)
        if first is not None:
            if self.stage == '巡检':
                self.scan(frame, first)
            else:
                self.inspect(frame, first)
        elif self.stage in ('已点空位', '已选'):
            _, team = self.jobs[0]
            point = picker_step(self.v, frame, team[self.index], self.stage == '已选')
            if point is None:
                self.scrolls += 1
                if self.scrolls > 5:
                    raise ValueError('未找到唯一匹配的头像，已停止，不会尝试其他角色。')
                zone = self.v.area('候选区')
                self.ctx.controller.drag_to(start=Point(zone.center.x, zone.y2-zone.height//4),
                                            end=Point(zone.center.x, zone.y1+zone.height//4), duration=1)
            else:
                self.tap(point)
                self.stage = '已选' if self.stage == '已点空位' else '已确认'
        else:
            raise ValueError('未确认预备编队编辑页，未继续。请确认游戏分辨率为 16:9 且列表未被遮挡。')
        return self.status
