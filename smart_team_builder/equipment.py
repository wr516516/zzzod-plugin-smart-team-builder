"""已装备驱动盘。仅保留展示和推荐需要的数据。"""
from __future__ import annotations

from collections import Counter
from dataclasses import asdict, dataclass
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from .planner import Member


def label(value: object) -> str:
    if not isinstance(value, (str, int, float)) or isinstance(value, bool):
        return ''
    return ' '.join(str(value).split())[:80]


def integer(value: object, upper: int, minimum: int = 0) -> int:
    text = str(value)
    if not text.isdecimal() or len(text) > 16 or not minimum <= int(text) <= upper:
        raise ValueError('驱动盘的编号、等级或强化次数无效，请重新采集。')
    return int(text)


def rows(items: object, limit: int) -> list[dict]:
    if not isinstance(items, list) or len(items) > limit or not all(isinstance(x, dict) for x in items):
        raise ValueError('驱动盘数据异常，请重新采集。')
    return items


@dataclass(frozen=True)
class Stat:
    property_name: str
    base: str
    level: int

    def show(self) -> str:
        times = f' +{self.level}' if self.level else ''
        return f'{self.property_name} {self.base}{times}'


def properties(source: object) -> tuple[Stat, ...]:
    return tuple(Stat(label(r.get('property_name')), label(r.get('base')), integer(r.get('level', 0), 99))
                 for r in rows(source, 8) if label(r.get('property_name')))


@dataclass(frozen=True)
class Disc:
    id: int
    name: str
    equipment_type: int
    level: int
    rarity: str
    suit: str
    main_properties: tuple[Stat, ...]
    properties: tuple[Stat, ...]

    def dump(self) -> dict:
        row = asdict(self)
        row['equip_suit'] = {'name': row.pop('suit')}
        return row

    def show(self) -> str:
        main = ' / '.join(p.show() for p in self.main_properties) or '未提供'
        subs = ' / '.join(p.show() for p in self.properties) or '无记录'
        return (f'{self.equipment_type}号位  {self.name}  {self.rarity} +{self.level}    主词条  {main}\n'
                f'           副词条  {subs}')


def parse_discs(data: dict) -> tuple[Disc, ...] | None:
    if 'drive_discs' not in data:
        return None
    result = {}
    for row in rows(data['drive_discs'], 6):
        slot = integer(row.get('equipment_type'), 6, 1)
        name = label(row.get('name'))
        if slot in result or not name:
            raise ValueError('驱动盘槽位重复或缺少名称，请重新采集。')
        suit = row.get('equip_suit')
        result[slot] = Disc(integer(row.get('id', 0), 10**12), name, slot, integer(row.get('level'), 15),
                            label(row.get('rarity'))[:4], label(suit.get('name')) if isinstance(suit, dict) else '',
                            properties(row.get('main_properties', [])), properties(row.get('properties', [])))
    return tuple(result[i] for i in sorted(result))


def disc_score(discs: tuple[Disc, ...]) -> int:
    sets = Counter(d.suit for d in discs if d.suit)
    return len(discs) + sum(d.level for d in discs) // 10 + sum((n >= 2) + (n >= 4) for n in sets.values())


def disc_info(member: Member, *, detail: bool = False) -> str:
    if member.discs is None:
        return '驱动盘未采集'
    if not member.discs:
        return '驱动盘 0/6'
    sets = Counter(d.suit for d in member.discs if d.suit)
    info = f'驱动盘 {len(member.discs)}/6  ·  练度 +{disc_score(member.discs)}'
    if not detail:
        return info
    names = ' / '.join(f'{s} ×{n}' for s, n in sets.most_common())
    return '\n'.join([info, names, *(d.show() for d in member.discs)]).replace('\n\n', '\n')
