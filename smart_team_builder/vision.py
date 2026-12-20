"""预备编队编辑页。所有输入画面及头像均为一条龙标准的 1920×1080 RGB 画面或其裁片。"""
from __future__ import annotations

from dataclasses import dataclass
from typing import TYPE_CHECKING

import cv2
import numpy as np

from one_dragon.base.geometry.point import Point
from one_dragon.base.geometry.rectangle import Rect
from one_dragon.utils import cv2_utils
from zzz_od.operation.agent_template_matcher import match_team_agent_template

if TYPE_CHECKING:
    from zzz_od.context.zzz_context import ZContext


def plus(tile: np.ndarray) -> bool:
    """只有低亮度灰底和完整黑色加号同时存在时才判空，空白或识别失败不算。"""
    grey = cv2.cvtColor(tile, cv2.COLOR_RGB2GRAY)
    if np.percentile(grey, 99) > 90 or np.mean(np.ptp(tile, axis=2) > 15) > .02:
        return False
    h, w = grey.shape
    roi = grey[h//2-39:h//2+39, w//2-38:w//2+38]
    if roi.shape != (78, 76) or np.median(roi) < 15:
        return False
    binary = (roi < min(17, np.median(roi) * .48)).astype('uint8')
    _, _, stats, _ = cv2.connectedComponentsWithStats(binary)
    for x, y, width, height, area in stats[1:]:
        if not (34 <= width <= 52 and 34 <= height <= 52 and 390 <= area <= 940):
            continue
        patch = binary[y:y+height, x:x+width]
        cx, cy = width//2, height//2
        if (abs(x+cx-38) < 8 and abs(y+cy-39) < 9 and patch[cy-2:cy+2].mean() > .83
                and patch[:, cx-2:cx+2].mean() > .83 and patch.mean() < .58):
            return True
    return False


@dataclass
class Card:
    slot: int  # 游戏编队序号，从 1 开始，由滚动条位置和当前卡片位置交叉确认
    name: str
    empty: tuple[bool, ...]
    targets: list[Point]
    rect: Rect
    zero: bool

    @property
    def default(self) -> bool:
        return self.name == f'编队{self.slot}'

    @property
    def unused(self) -> bool:
        return self.default and self.zero and all(self.empty)


class Vision:
    def __init__(self, ctx: ZContext) -> None:
        self.ctx: ZContext = ctx

    def area(self, label: str, dx: int = 0, dy: int = 0) -> Rect:
        info = self.ctx.screen_loader.get_area('自动配队-编辑', label)
        if info is None:
            raise ValueError('插件画面区域尚未加载，请重启一条龙。')
        r = info.rect
        return Rect(r.x1+dx, r.y1+dy, r.x2+dx, r.y2+dy)

    def crop(self, frame: np.ndarray, label: str, dx: int = 0, dy: int = 0) -> np.ndarray:
        return cv2_utils.crop_image_only(frame, self.area(label, dx, dy))

    def line(self, image: np.ndarray) -> str:
        return ''.join(self.ctx.ocr.run_ocr_single_line(image).split())

    def origin(self, frame: np.ndarray) -> int | None:
        """只接受有六个蓝色分享标记、黑色底栏、四列头像的编辑页。"""
        if frame is None or frame.shape[:2] != (1080, 1920):
            return None
        if np.mean(self.crop(frame, '底栏').max(axis=2) > 60) > .007:
            return None
        red = self.crop(frame, '返回')
        if np.sum((red[:, :, 0] > 110) & (red[:, :, 1] < 90) & (red[:, :, 2] < 75)) < 350:
            return None
        anchor = self.area('卡片原点')
        dx = self.area('第二列原点').x1 - anchor.x1
        dy = self.area('第二行原点').y1 - anchor.y1
        for i in range(6):
            tag = self.crop(frame, '分享标记', dx*(i%2), dy*(i//2))
            if np.sum((tag[:, :, 0] < 80) & (tag[:, :, 1] > 100) & (tag[:, :, 2] > 159)) < 200:
                return None
        scroll = self.crop(frame, '滚动条')
        active = np.flatnonzero((scroll.min(axis=2) > 72).sum(axis=1) >= 2)
        if not 215 <= len(active) <= 278:
            return None
        # 实际滑轨行程等于轨道高度减滑块高度，两端扣除留白。共十行，可见三行。
        if len(active) != active[-1]-active[0]+1:
            return None
        row = (float(active[0]) - 4) * 7 / (len(scroll) - 8 - len(active))
        if not -.2 <= row <= 7.2 or abs(row-round(row)) > .18:
            return None
        return round(row)*2+1

    def card(self, frame: np.ndarray, first: int, pos: int) -> Card:
        """pos 是当前可见的行优先卡片下标，范围为 0 到 5。"""
        anchor = self.area('卡片原点')
        dx = (self.area('第二列原点').x1-anchor.x1)*(pos%2)
        dy = (self.area('第二行原点').y1-anchor.y1)*(pos//2)
        boxes = [self.area(f'头像{i}', dx, dy) for i in range(1, 5)]
        tiles = [cv2_utils.crop_image_only(frame, r) for r in boxes]
        empty = tuple(plus(t) for t in tiles)
        title = self.crop(frame, '队名', dx, dy)
        # 去掉队名后铅笔图标，防止单行识别把图标当作字符。
        active = np.flatnonzero((title.min(axis=2) > 146).sum(axis=0) >= 2)
        if len(active) > 8:
            gaps = np.flatnonzero(np.diff(active) >= 5)
            if len(gaps) and active[-1] - active[gaps[-1]+1] < 27:
                title = title[:, :active[gaps[-1]]+5]
        name = self.line(title)
        count = self.line(self.crop(frame, '人数', dx, dy)) if all(empty) else ''
        return Card(first+pos, name, empty, [r.center for r in boxes[:3]],
                    Rect(boxes[0].x1, boxes[0].y1-24, boxes[2].x2, boxes[2].y2+10),
                    count in ('0/0', '０/０'))

    def agents(self, frame: np.ndarray, card: Card, ids: list[str]) -> list[str]:
        found = match_team_agent_template(self.ctx, frame, card.rect, ids)
        result = []
        for point in card.targets[:len(ids) if ids else 3]:
            hits = {m.data.agent_id for m in found if abs(m.center.x-point.x) < 70
                    and abs(m.center.y-point.y) < 64 and m.confidence > .4}
            if len(hits) != 1:
                return []
            result.append(hits.pop())
        return result
