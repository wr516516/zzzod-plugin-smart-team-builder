"""离线配队。分数只表示队伍之间的推荐顺序。"""
from __future__ import annotations

import json
from dataclasses import dataclass, replace
from itertools import combinations
from pathlib import Path

from .equipment import Disc, disc_info, disc_score, parse_discs

ROLES = {1: '强攻', 2: '击破', 3: '异常', 4: '支援', 5: '防护', 6: '命破', 7: '锋御'}
ELEMENTS = {200: '物理', 201: '火', 202: '冰', 203: '电', 204: '风', 205: '以太', 300: '流明'}
CARRIES = {1, 3, 6, 7}
MAX_TEAMS = 20
MAX_PLANS = 10


@dataclass(frozen=True)
class Member:
    uid: int
    name: str
    role: int
    element: int
    level: int
    rank: int
    weapon: int
    skill: int
    signature: bool
    discs: tuple[Disc, ...] | None = None
    disc_bonus: int = 0

    @property
    def power(self) -> int:
        return self.level + self.weapon // 3 + self.skill + 2 * self.rank + 4 * self.signature + self.disc_bonus

    @property
    def description(self) -> str:
        return f'{ELEMENTS.get(self.element, "未知")} · {ROLES[self.role]} · {self.level}级'


@dataclass
class Roster:
    members: list[Member]
    time: str
    suffix: str
    skipped: int = 0
    account: str = ''
    nickname: str = ''
    account_level: int = 0
    overview: str = ''

    @property
    def gear_summary(self) -> str:
        known = [m.discs for m in self.members if m.discs is not None]
        discs = f'{sum(map(len, known))} 件 · 已查 {len(known)}/{len(self.members)} 人' if known else '未采集'
        return f'驱动盘  {discs}'

    def gear_text(self) -> str:
        lines = [self.gear_summary, '', '已装备驱动盘']
        for member in self.members:
            lines.extend(['', f'【{member.name}】  {member.description}', disc_info(member, detail=True)])
        return '\n'.join(lines)


def number(value: object, limit: int = 99999999) -> int:
    try:
        return max(0, min(int(str(value)), limit))
    except (ValueError, TypeError):
        return 0


def read_snapshot(path: Path) -> Roster:
    if not path.is_file():
        raise ValueError('当前实例还没有快照，请从剪贴板、JSON 文件或粘贴框导入。')
    try:
        raw = path.read_text(encoding='utf-8-sig')
    except (OSError, UnicodeError) as exc:
        raise ValueError('快照无法读取，请重新导入。') from exc
    return parse_snapshot(raw)[0]


MATERIALS = {'丁尼': '10', '资深调查员记录': '300003', '音擎能源模块': '301003', '「仓鼠笼」访问器': '100941'}
MAX_JSON = 8 * 1024 * 1024


def parse_snapshot(raw_text: str) -> tuple[Roster, dict]:
    text = raw_text.strip().lstrip('\ufeff').strip()
    if not text:
        raise ValueError('内容为空，请先复制养成采集器导出的快照 JSON。')
    if len(text) > MAX_JSON:
        raise ValueError('快照过大，请选择官方养成指南采集器导出的 JSON。')
    try:
        data = json.loads(text)
    except json.JSONDecodeError as exc:
        raise ValueError(f'JSON 格式错误，请检查第 {exc.lineno} 行第 {exc.colno} 列。') from exc
    except (RecursionError, ValueError) as exc:
        raise ValueError('JSON 内容异常，请重新导出快照。') from exc
    if not isinstance(data, dict) or data.get('schema') not in (None, '', 'cultivate_snapshot_v1'):
        raise ValueError('不支持这份快照，请使用养成规划插件的 v1 快照。')
    if not isinstance(data.get('avatars'), list):
        raise ValueError('快照缺少代理人列表，请重新导入。')
    if len(data['avatars']) > 500:
        raise ValueError('角色列表异常，请检查快照。')
    members: dict[int, Member] = {}
    saved: list[dict] = []
    skipped = 0
    for raw in data['avatars']:
        if not isinstance(raw, dict) or raw.get('unlocked', raw.get('unlock')) not in (True, 1, '1', 'true'):
            continue
        if raw.get('is_teaser') in (True, 1, '1', 'true'):
            continue
        uid = number(raw.get('avatar_id') or raw.get('id'))
        name = str(raw.get('name') or raw.get('name_mi18n') or raw.get('full_name') or raw.get('full_name_mi18n') or '').strip()
        role = number(raw.get('profession') or raw.get('avatar_profession'))
        level = number(raw.get('level'), 60)
        if not uid or not name or role not in ROLES or not level:
            skipped += 1
            continue
        if len(name) > 64:
            raise ValueError('快照中的代理人名字异常，请重新导出。')
        gear = raw.get('equipped_weapon') or raw.get('weapon')
        gear = gear if isinstance(gear, dict) else {}
        skills = raw.get('skills')
        if isinstance(skills, list):
            skills = {str(entry['skill_type']): entry['level'] for entry in skills
                      if isinstance(entry, dict) and 'skill_type' in entry and 'level' in entry}
        skills = {k: number(v, 16) for k, v in skills.items() if k.isdecimal()} if isinstance(skills, dict) else {}
        values = list(skills.values())
        skill = sum(number(v, 16) for v in values) // max(1, len(values))
        wid = number(gear.get('weapon_id') or gear.get('id'))
        member = Member(uid, name, role, number(raw.get('element_type')), level,
                              number(raw.get('rank'), 6), number(gear.get('level'), 60),
                              skill, bool(wid and wid == number(raw.get('signature_weapon_id'))), parse_discs(raw))
        if uid in members:
            if members[uid] != member:
                raise ValueError('同一代理人存在互相冲突的练度，请重新导出。')
            continue
        members[uid] = member
        saved.append({'avatar_id': uid, 'name': name, 'profession': role, 'level': level, 'unlocked': True,
                      'element_type': members[uid].element, 'rank': members[uid].rank, 'skills': skills,
                      'signature_weapon_id': number(raw.get('signature_weapon_id')),
                      'equipped_weapon': {'weapon_id': wid, 'level': members[uid].weapon}})
        if member.discs is not None:
            saved[-1]['drive_discs'] = [disc.dump() for disc in member.discs]
    if not members:
        raise ValueError('没有读到已解锁且有等级的代理人，请确认快照属于当前账号。')
    role_info = data.get('role') if isinstance(data.get('role'), dict) else {}
    account = str(role_info.get('uid') or '').strip()[:40]
    nickname = str(role_info.get('nickname') or '').strip()[:32]
    account_level = number(role_info.get('level'), 100)
    exported = str(data.get('exported_at') or '')[:45]
    stamp = exported.replace('T', ' ')[:16] or '时间未知'
    mapping = data.get('avatar_materials')
    mapped = {str(k): {} for k in members if isinstance(mapping, dict) and str(k) in mapping}
    inventory = data.get('inventory') if isinstance(data.get('inventory'), dict) else {}
    named = data.get('inventory_by_name') if isinstance(data.get('inventory_by_name'), dict) else {}
    assets = {}
    for label, key in MATERIALS.items():
        qty = named.get(label, inventory.get(key))
        if qty is not None:
            assets[label] = number(qty, 10**14)
    stats = [f'已拥有代理人  {len(members)} 位', f'核心映射  {len(mapped)}/{len(members)}']
    stats.extend(f'{label}  {qty:,}' for label, qty in assets.items())
    scores = [disc_score(m.discs, m.role, m.element, m.uid) for m in members.values() if m.discs is not None]
    if scores:
        # 未采集的角色以样本均值作中性估计，明确空盘才计零。
        neutral = round(sum(scores) / len(scores))
        members = {uid: replace(m, disc_bonus=disc_score(m.discs, m.role, m.element, m.uid) if m.discs is not None else neutral)
                   for uid, m in members.items()}
    roster = Roster(sorted(members.values(), key=lambda m: (-m.level, -m.power, m.uid)), stamp,
                    account[-4:], skipped, account, nickname, account_level, '    ·    '.join(stats))
    # 仅保留计算和界面展示所需的字段，剪贴板中的其他信息不写入磁盘。
    clean = {'schema': 'cultivate_snapshot_v1', 'exported_at': exported,
             'role': {'uid': account, 'nickname': nickname, 'level': account_level},
             'avatars': saved, 'avatar_materials': mapped, 'inventory_by_name': assets}
    return roster, clean


@dataclass(frozen=True)
class Goal:
    carry: int = 0
    weak: int = 0
    resist: int = 0
    selected: tuple[int, ...] = ()

    @property
    def required(self) -> frozenset[int]:
        return frozenset(self.selected) | ({self.carry} if self.carry else set())


@dataclass(frozen=True)
class Team:
    people: tuple[Member, Member, Member]
    mask: int
    training: int
    synergy: int
    affinity: int
    active: tuple[str, ...]
    style: str
    potential: bool = False
    matches: tuple[tuple[str, int], ...] = ()

    tags: tuple[str, ...] = ()
    guide: str = ''
    url: str = ''
    priority: tuple[str, ...] = ()

    @property
    def score(self) -> int:
        if self.potential:
            return sum(value for _, value in self.matches) + self.affinity
        return (self.training + self.synergy + self.affinity + 3 * len(self.active)
                + sum(points for _, points in self.matches))

    @property
    def reason(self) -> str:
        if self.potential:
            parts = [self.style, *self.tags]
            if self.active:
                parts.append('额外能力 ' + '、'.join(self.active))
            if self.guide:
                parts.append('攻略' + self.guide)
            if self.affinity:
                parts.append(f'敌方属性 {self.affinity:+d}')
            return '  ·  '.join(parts)
        parts = [self.style, '同练度培养' if self.potential else f'练度 {self.training}', f'搭配 +{self.synergy}']
        if self.affinity:
            parts.append(f'属性 {self.affinity:+d}')
        if self.active:
            parts.append(f'额外能力 +{3 * len(self.active)}（{"、".join(self.active)}）')
        parts.extend(f'{label} +{points}' for label, points in self.matches)
        return '  ·  '.join(parts)


def affinity(member: Member, partner: Member | None, goal: Goal) -> int:
    element = member.element
    anomaly = member.role == 3
    # 参照一条龙式舆的染色处理。风异常不能从流明异常获得异色。
    if anomaly and element in (204, 300):
        if partner is None or (element == 204 and partner.element == 300):
            return 0
        element = partner.element
    if element and element == goal.weak:
        return 42 if anomaly else 32
    if element and element == goal.resist:
        return -50 if anomaly else -40
    return 0


# 仅登记已核对的角色。阵营成员表可比已实现的能力条件更广。
FACTIONS = ((1011, 1031, 1081, 1021), (1111, 1121, 1181, 1101),
            (1151, 1281, 1071, 1351, 1171, 1161), (1261, 1271, 1241, 1251),
            (1131, 1221, 1091, 1201), (1061, 1141, 1191, 1211))
ALLIES = {uid: frozenset(group) for group in FACTIONS for uid in group}
STANDARD = {1011, 1031, 1081, 1111, 1121, 1181, 1151, 1281, 1271, 1131, 1061}


def activates(m: Member, other: Member) -> bool:
    same = bool(m.element and m.element == other.element)
    ally = other.uid in ALLIES.get(m.uid, ())
    if m.uid == 1551:  # 佩洛伊斯
        return other.role in (2, 4)
    if m.uid == 1601:  # 挽昼
        return other.role in (2, 5, 7)
    if m.uid == 1661:  # 知更鸟
        return other.role in (2, 7)
    if m.uid == 1571:  # 诺姆，仅计已确认的职业条件
        return other.role in (1, 6)
    if m.uid == 1421:  # 潘引壶
        return other.role == 6
    if m.uid == 1261:  # 简
        return other.role == 3 or ally
    if m.uid == 1221:  # 柳
        return other.role == 3 or same
    if m.uid == 1351:  # 波可娜
        return other.role == 1 or ally
    return m.uid in STANDARD and (same or ally)


# 按增益受益者与提供者匹配。分值用于比较阵容，不是伤害百分比。
ROLE_SUPPORT = {
    (7, 1661): ('知更鸟·锋御增益', 16),
    (6, 1421): ('潘引壶·贯穿力', 12),
    (3, 1271): ('赛斯·异常精通', 8),
}
CARRY_SUPPORT = {
    (1601, 1571): ('诺姆·主动连携', 8),
}


def support_matches(main: Member, a: Member, b: Member) -> tuple[tuple[str, int], ...]:
    matches = []
    for helper in (a, b):
        match = CARRY_SUPPORT.get((main.uid, helper.uid)) or ROLE_SUPPORT.get((main.role, helper.uid))
        if helper.uid == 1031 and main.element == helper.element == 205:
            match = ('妮可·以太增伤', 6)
        if match:
            matches.append(match)
    return tuple(matches)


def candidates(pool: list[Member], goal: Goal, reserved: set[int],
               bits: dict[int, int], potential: bool = False, db=None) -> list[Team]:
    if potential:
        from .potential import assess, read_db
        return assess(pool, goal, reserved, bits, db or read_db())
    triggers = {m.uid: sum(bits[o.uid] for o in pool if o.uid != m.uid and activates(m, o))
                for m in pool}
    required = sum(bits[key] for key in goal.required)
    choices: dict[int, Team] = {}
    helpers = [m for m in pool if m.role not in CARRIES]
    anomaly = [m for m in pool if m.role == 3 and m.uid not in reserved]
    for main in pool:
        if main.role not in CARRIES or (goal.carry and main.uid != goal.carry):
            continue
        if not goal.carry and main.uid in reserved:
            continue
        partners = helpers + ([m for m in anomaly if m.uid != main.uid] if main.role == 3 else [])
        for a, b in combinations(partners, 2):
            if a.role == b.role == 3:
                continue
            # 让击破或第二位异常靠前，支援靠后。顺序只用于展示。
            if b.role == 3 or (a.role != 3 and (b.role == 2 or a.role == 4 and b.role == 5)):
                a, b = b, a
            mask = bits[main.uid] | bits[a.uid] | bits[b.uid]
            if mask & required != required:
                continue
            if a.role == 3:
                different = main.element != a.element and {main.element, a.element} != {204, 300}
                style = '异色双异常' if different else '双异常'
                bonus = (30 if different else 12) + (4 if b.role in (4, 5) else 0)
                element = affinity(main, a, goal) + int(affinity(a, main, goal) / 2)
            else:
                element = affinity(main, None, goal)
                if a.role == 2 and b.role in (4, 5):
                    style, bonus = '击破＋辅助', 34 if main.role != 3 else 25
                elif a.role == b.role:
                    style, bonus = '双' + ROLES[a.role], 12 if a.role == 4 else 4
                else:
                    style, bonus = '支援＋防护', 30 if main.role == 3 else 24
            if main.element and main.element in (a.element, b.element):
                bonus += 2
            training = 0 if potential else main.power + (a.power + b.power) // 2
            people = (main, a, b)
            active = tuple(m.name for m in people if triggers[m.uid] & mask)
            team = Team(people, mask, training, bonus, element, active, style, potential,
                        support_matches(main, a, b))
            if mask not in choices or team.score > choices[mask].score:
                choices[mask] = team
    return sorted(choices.values(), key=lambda x: -x.score)


Plan = tuple[Team, ...]


def iter_ranked(rows, valid):
    while valid:
        first = valid & -valid
        yield rows[first.bit_length() - 1]
        valid ^= first


def recommend(roster: Roster, goals: list[Goal], minimum: int = 1,
              excluded: frozenset[int] = frozenset(), *, potential: bool = False, db=None, limit: int = 3) -> list[Plan]:
    if not 1 <= len(goals) <= MAX_TEAMS:
        raise ValueError(f'请选择 1～{MAX_TEAMS} 队。')
    limit = max(1, min(limit, MAX_PLANS))
    if any(g.weak and g.weak == g.resist for g in goals):
        raise ValueError('同一队的弱点与抗性不能相同。')
    pool = [m for m in roster.members if (potential or m.level >= minimum) and m.uid not in excluded]
    if potential:
        # 快照默认按练度排列，同分时也不能由练度决定顺序。
        pool.sort(key=lambda m: m.uid)
    locks = [g.carry for g in goals if g.carry]
    if len(locks) != len(set(locks)):
        raise ValueError('有两队指定了同一位主输出，请更换其中一位。')
    if not set(locks) <= {m.uid for m in pool if m.role in CARRIES}:
        raise ValueError('指定的主输出不在可用名单中，请检查账号、排除名单和等级。')
    owners = {}
    names = {m.uid: m.name for m in pool}
    for i, goal in enumerate(goals, 1):
        if len(goal.required) > 3:
            raise ValueError(f'第 {i} 队超过三人，指定主输出也占一个位置。')
        for uid in goal.required:
            if uid not in names:
                raise ValueError(f'第 {i} 队预选角色不可用，请检查账号、等级与排除名单。')
            if uid in owners:
                raise ValueError(f'{names[uid]} 同时预选在第 {owners[uid]} 队和第 {i} 队，请取消其中一个。')
            owners[uid] = i
    if len(pool) < 3 * len(goals):
        raise ValueError(f'可用角色只有 {len(pool)} 人，至少需要 {3 * len(goals)} 人。请降低等级或减少队数。')
    if sum(m.role in CARRIES for m in pool) < len(goals):
        raise ValueError('主输出数量不足，请降低最低等级或调整排除名单。')
    if not potential:
        helpers = sum(m.role not in CARRIES for m in pool)
        damage = len(pool) - helpers
        anomalies = sum(m.role == 3 for m in pool)
        # 每支双异常队比常规队少用一名辅助，多用一名输出。
        for count in range(len(goals), 0, -1):
            pairs = max(0, 2 * count - helpers)
            if pairs <= count and 2 * pairs <= anomalies and count + pairs <= damage:
                break
        else:
            count = 0
        if count < len(goals):
            raise ValueError(f'当前装备模式下有 {helpers} 名辅助、{anomalies} 名异常，按职业最多组 {count} 队。'
                             '请减少队数、放宽筛选或选择培养价值模式。')
    bits = {m.uid: 1 << i for i, m in enumerate(pool)}
    cache: dict[Goal, list[Team]] = {}
    for i, g in enumerate(goals, 1):
        if g not in cache:
            allowed = [m for m in pool if owners.get(m.uid, i) == i]
            cache[g] = candidates(allowed, g, set(), bits, potential, db)
            if not cache[g]:
                raise ValueError(f'第 {i} 队没有可用组合，请调整预选、职业或排除条件。')
    # 先分配受限关卡。每层保留一批不同的角色集合，避免重复比较相同剩余阵容。
    order = sorted(range(len(goals)), key=lambda i: (len(cache[goals[i]]), not goals[i].weak))
    helper_bits = sum(bits[m.uid] for m in pool if m.role not in CARRIES)
    anomaly_bits = sum(bits[m.uid] for m in pool if m.role == 3)
    damage_bits = sum(bits.values()) ^ helper_bits
    locked_anomaly = {m.uid for m in pool if m.uid in locks and m.role == 3}
    beam: list[tuple[int, int, Plan]] = [(0, 0, ())]
    # 大队列后期剩余人少，用候选位置位图跳过已经占用的角色。
    indexes = {}
    for step, slot in enumerate(order):
        final = step == len(order) - 1
        later = order[step+1:]
        needed = len(later)
        forced = [goals[i].carry for i in later if goals[i].carry]
        locked_pairs = sum(uid in locked_anomaly for uid in forced)
        best: dict[object, tuple[int, int, Plan]] = {}
        goal = goals[slot]
        rows = cache[goal]
        if step >= 5 and len(rows) > 1500 and goal not in indexes:
            positions = {m.uid: bytearray((len(rows) + 7) // 8) for m in pool}
            for j, candidate in enumerate(rows):
                for member in candidate.people:
                    positions[member.uid][j // 8] |= 1 << (j % 8)
            indexes[goal] = {key: int.from_bytes(value, 'little') for key, value in positions.items()}
        for total, used, picked in beam:
            count = 0
            available = rows
            if goal in indexes:
                valid = (1 << len(rows)) - 1
                for uid, flag in bits.items():
                    if used & flag:
                        valid &= ~indexes[goal][uid]
                available = iter_ranked(rows, valid)
            for team in available:
                if team.mask & used:
                    continue
                new_used = used | team.mask
                # 每队至少一名辅助。辅助不足时，剩下的空位只能由双异常补齐。
                if needed and potential and (damage_bits & ~new_used).bit_count() < needed:
                    continue
                if needed and not potential:
                    helpers_left = (helper_bits & ~new_used).bit_count()
                    pairs = max(0, 2 * needed - helpers_left)
                    if helpers_left < needed or (damage_bits & ~new_used).bit_count() < needed + pairs:
                        continue
                    if pairs > needed - len(forced) + locked_pairs:
                        continue
                    if (anomaly_bits & ~new_used).bit_count() < pairs + max(pairs, locked_pairs):
                        continue
                combo = (*picked, team)
                key = tuple(sorted(t.mask for t in combo)) if final else new_used
                score = total + team.score
                if key not in best or score > best[key][0]:
                    best[key] = (score, new_used, combo)
                count += 1
                if count >= (max(6, limit) if final else 180 if step == 0 else 50):
                    break
        beam = sorted(best.values(), key=lambda entry: -entry[0])[:180]
    if not beam:
        raise ValueError('组不出符合条件的队伍。请增加击破、支援或防护角色，或减少队数。')
    return [tuple(plan[order.index(i)] for i in range(len(goals)))
            for _, _, plan in beam[:limit]]


def describe(plan: Plan) -> str:
    return '\n'.join(f'第{i}队  ' + ' / '.join(f'{m.name}（{m.level}级）' for m in team.people)
                     for i, team in enumerate(plan, 1))
