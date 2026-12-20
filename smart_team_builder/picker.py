"""选人页只点击已确认的头像或加入按钮。不可识别的画面停留原处。"""
from __future__ import annotations

from typing import TYPE_CHECKING

import numpy as np

from one_dragon.base.geometry.point import Point
from zzz_od.game_data.agent import AgentEnum
from zzz_od.operation.agent_template_matcher import match_team_agent_template

from .bridge import canonical

if TYPE_CHECKING:
    from .vision import Vision


def blocked(words: list[str]) -> bool:
    return any(flag in text for text in words for flag in (
        '覆盖', '替换', '交换', '移除', '卸下', '解散', '清空', '删除', '重置', '出战确认', '消耗', '购买',
    ))


def find_target(v: Vision, frame: np.ndarray, agent: str) -> Point | None:
    """在 RGB 候选区按代理人模板寻找唯一匹配。"""
    rect = v.area('候选区')
    hits = match_team_agent_template(v.ctx, frame, rect, [agent])
    centers = [h.center for h in hits if h.confidence >= .47 and 45 <= h.w <= 300]
    if not centers or any(abs(c.x-centers[0].x)+abs(c.y-centers[0].y)>48 for c in centers):
        return None
    p = centers[0]
    if rect.x1+24 < p.x < rect.x2-24 and rect.y1+32 < p.y < rect.y2-32:
        return p
    return None


def picker_step(v: Vision, frame: np.ndarray, agent: str,
                selected: bool) -> Point | None:
    """返回唯一可信的点击位置，None 只表示已确认的列表还需翻页。"""
    ocr = v.ctx.ocr.run_ocr(frame)
    entries = [(''.join(k.split()), mr.center) for k, matches in ocr.items() for mr in matches]
    words = [s for s, _ in entries]
    if blocked(words):
        raise ValueError('检测到覆盖、替换或其他风险提示，已停止。')
    label = '代理人'
    heading = v.area('选人标题')
    header = [s for s, p in entries if p.x < heading.x2 and p.y < heading.y2]
    labels = [label, '快速编队', '选择角色']
    if not any(word in text for text in header for word in labels):
        raise ValueError(f'未确认{label}选择页，未继续点击。')
    if not selected:
        return find_target(v, frame, agent)
    expected = next(a.value.agent_name for a in AgentEnum if a.value.agent_id == agent)
    if not any(canonical(s) == canonical(expected) for s in words):
        raise ValueError(f'无法确认当前角色是{expected}，已停止。')
    action = v.area('选人操作')
    allowed = {'加入队伍', '加入编队', '编入队伍', '编入', '加入', '确认选择', '确认编队', '确定', '确认'}
    actions = [p for s, p in entries if s in allowed and p.x > action.x1 and p.y > action.y1]
    if len(actions) != 1:
        raise ValueError('没有找到唯一的加入按钮，未继续点击。')
    return actions[0]
