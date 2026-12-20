"""培养价值模式。只使用角色身份、职业、属性和公开规则。"""
from __future__ import annotations

import json
from itertools import combinations
from pathlib import Path
from urllib.parse import urlsplit

DEFAULT = Path(__file__).resolve().with_name('cultivation.json')
LABELS = ('输出潜力', '增益适配', '攻略匹配', '额外能力', '战斗协同', '站场循环', '泛用性', '生存')
HOSTS = {'zzz.gg', 'baike.mihoyo.com', 'zzz.gachabase.net', 'wiki.biligame.com', 'www.miyoushe.com', 'www.taptap.cn', 'news.17173.com'}


def require(ok):
    if not ok:
        raise ValueError('培养数据格式、引用或评分权重不正确。')


def valid_url(url):
    require(isinstance(url, str) and len(url) <= 500 and '\\' not in url)
    u = urlsplit(url)
    return u.scheme == 'https' and u.netloc in HOSTS and not any(c.isspace() for c in url)


def read_db(path=DEFAULT):
    try:
        require(path.is_absolute() and path.stat().st_size <= 2_000_000)
        db = json.loads(path.read_text(encoding='utf-8-sig'))
        require(db['schema'] == 1 and type(db['version']) is int and 0 < db['version'] < 10**9)
        weights = db['weights']
        require(isinstance(weights, list) and len(weights) == 8 and
                all(type(x) is int and 0 <= x <= 100 for x in weights) and sum(weights) == 100)
        profiles = db['characters']
        require(isinstance(profiles, list) and 1 <= len(profiles) <= 512)
        index = {}
        for p in profiles:
            uid = p['id']
            require(type(uid) is int and uid > 0 and uid not in index)
            require(type(p['role']) is int and type(p['field']) is int)
            require(p['role'] in range(1, 8) and p['field'] in (0, 1, 2))
            require(all(isinstance(p[k], str) and len(p[k]) <= 80 for k in ('name', 'group', 'feature')))
            require(all(isinstance(p[k], list) and len(p[k]) <= 24 and
                        all(isinstance(x, str) and len(x) <= 30 for x in p[k])
                        for k in ('needs', 'gives', 'conditions')))
            require(type(p['base']) is int and 0 <= p['base'] <= 15 and valid_url(p['source']))
            index[uid] = p
        guides = {}
        require(isinstance(db['guides'], list) and 1 <= len(db['guides']) <= 5000)
        for row in db['guides']:
            ids = row['members']
            require(isinstance(ids, list) and len(ids) == len(set(ids)) == 3 and set(ids) <= index.keys())
            require(all(type(x) is int for x in ids))
            require(all(isinstance(row[k], str) for k in ('url', 'grade', 'note')))
            require(valid_url(row['url']) and row['grade'] in ('推荐', '备选', '条件', '替代'))
            require(isinstance(row['note'], str) and len(row['note']) <= 140)
            guides.setdefault(ids[0], []).append(row)
        db['index'] = index
        db['by_main'] = guides
        return db
    except (KeyError, TypeError, AttributeError, ValueError, OSError, RecursionError, OverflowError) as exc:
        raise ValueError('培养数据库无效，请检查数据包或恢复内置数据。') from exc


def profile(m, db):
    p = db['index'].get(m.uid)
    if p and p['role'] == m.role:
        return p
    return {'field': 2 if m.role in (1, 3, 6, 7) else 1, 'group': '', 'needs': [], 'gives': [],
                'base': 10, 'feature': '未收录', 'conditions': [], 'source': ''}


def activated(m, other, p, q):
    rules = p['conditions']
    return (('招架' in rules and '招架' in q['gives']) or str(other.role) in rules or ('同属性' in rules and m.element and m.element == other.element)
            or ('同阵营' in rules and p['group'] and p['group'] == q['group']))


def guide_index(db):
    exact, partial = {}, {}
    for uid, rows in db['by_main'].items():
        for row in rows:
            _, a, b = row['members']
            points = {'推荐': 15, '备选': 12, '条件': 9, '替代': 10}[row['grade']]
            for table, key, value in ((exact, (uid, min(a, b), max(a, b)), points),
                                      (partial, (uid, a), 6), (partial, (uid, b), 6)):
                if key not in table or table[key][0] < value:
                    table[key] = value, row
    return exact, partial


# 各项分值是阵容排序权重。额外能力是否满足要等三人确定后判断。
def support(main, other, needs, provider):
    common = needs.intersection(provider['gives'])
    if other.uid == 1071:
        common.discard('增伤')
    values = {'贯穿': 8, '防御': 8, '精通': 8, '连携': 8}
    if other.uid == 1071:
        values['攻击'] = 3 if main.role == 3 else 4
    points = sum(values.get(k, 5) for k in common)
    if other.uid == 1151 and '攻击' in common:
        # 同练度下假设能触发加油。不要求小猪的额外能力生效。
        points += 3
    if other.role == 2:
        points += 3 if main.role == 3 else 5
        if other.uid == 1011 and main.role != 3:
            points += 1
            common.add('落雷击破')
        if other.uid == 1481 and main.role in (1, 6):
            points += 5
            common.add('失衡延长')
        elif other.uid == 1511 and main.role == 3:
            points += 7
            common.add('异放')
    if other.uid == 1451 and main.role == 6:
        points += 2
    label = '、'.join(sorted(common))
    if other.uid == 1151 and '攻击' in common:
        label = label.replace('攻击', '加油·全队攻击')
    return min(10, points), label, common


def rotation(people, profiles, relay):
    loads = []
    for m in people:
        load = profiles[m.uid]['field']
        if m.role == 3:
            if m.uid == 1561:
                load = 1
            if relay and m.uid == 1581:
                load = 0
        loads.append(load)
    # 即使排第一的是后台输出，两名争夺站场的队友仍会受到冲突扣分。
    # 前台安比需要打完普攻第三段。高站场主输出且另一队友也需要上场时计切换成本。
    cost = 4 * max(0, sum(loads) - 4) + 2 * max(0, loads.count(2) - 1)
    if loads[0] == 2 and min(loads[1:]) and any(m.uid == 1011 for m in people[1:]):
        cost += 2
    return max(0, 10 - cost)


def ability_points(people, flags, mask):
    # 自身回能、召唤物暴击与直接影响输出的队伍增益分开估值。
    return sum(4 if i == 0 else 1 if m.uid in (1011, 1151) else 3
               for i, m in enumerate(people) if flags[m.uid] & mask)


def assess(pool, goal, reserved, bits, db):
    from .planner import CARRIES, Team, affinity

    profiles = {m.uid: profile(m, db) for m in pool}
    exact, partial = guide_index(db)
    flags = {m.uid: sum(bits[o.uid] for o in pool if o.uid != m.uid and
                        activated(m, o, profiles[m.uid], profiles[o.uid])) for m in pool}
    synergy = {}
    for m in pool:
        if m.role not in CARRIES:
            continue
        needs = set(profiles[m.uid]['needs'])
        for o in pool:
            p = profiles[o.uid]
            synergy[m.uid, o.uid] = support(m, o, needs, p)
    # 同为异常时，允许攻略中的前后台角色换位。保持原本指定主输出更高的优先级。
    shared = {}
    for (uid, a, b), record in exact.items():
        if all(db['index'][k]['role'] == 3 for k in (uid, a, b)):
            key = frozenset((uid, a, b))
            if key not in shared or shared[key][0] < record[0]:
                shared[key] = record
    choices = {}
    fixed = goal.required
    chosen = tuple(m for m in pool if m.uid in fixed)
    free = [m for m in pool if m.uid not in fixed]
    for rest in combinations(free, 3 - len(chosen)):
        trio = chosen + rest
        mask = sum(bits[m.uid] for m in trio)
        if goal.carry and not mask & bits[goal.carry]:
            continue
        if any(m.uid in reserved and m.uid != goal.carry for m in trio):
            continue
        for main in trio:
            if main.role not in CARRIES or goal.carry and main.uid != goal.carry:
                continue
            a, b = sorted((x for x in trio if x.uid != main.uid),
                          key=lambda x: (x.role in (4, 5), x.uid))
            u, x, y = main.uid, a.uid, b.uid
            pm, pa, pb = profiles[u], profiles[x], profiles[y]
            people = main, a, b
            active = tuple(m.name for m in people if flags[m.uid] & mask)
            gp, guide = exact.get((u, min(x, y), max(x, y)), (0, None))
            triple = main.role == a.role == b.role == 3
            relay = triple and 1581 in (u, x, y)
            exchanged = False
            if triple and not guide:
                gp, guide = shared.get(frozenset((u, x, y)), (0, None))
                if guide:
                    exchanged = True
                    gp = min(12, gp)
            if not guide:
                gp, guide = partial.get((u, x)) or partial.get((u, y)) or (0, None)
            is_partial = gp == 6
            # 保留能激活专属增益的核心搭档，且补位者实际提供互补增益。
            if is_partial:
                for anchor, sub in ((a, b), (b, a)):
                    record = partial.get((u, anchor.uid))
                    if not record or not flags[anchor.uid] & mask:
                        continue
                    tags = synergy[u, anchor.uid][2]
                    other_tags = synergy[u, sub.uid][2]
                    if (tags & {'以太', '贯穿', '锐暴', '精通', '异放', '连携', '冰', '火'}
                            and other_tags - tags):
                        gp, guide = 10, record[1]
                        break
            roles = a.role, b.role
            stun = 2 in roles
            helper = 4 in roles or 5 in roles
            partner = next((m for m in (a, b) if m.role == 3 and m.element != main.element
                            and {main.element, m.element} != {204, 300}), None)
            pair = main.role == 3 and partner is not None
            if relay:
                style, fight = '流明后台协同', 15
            elif main.role == 3 and 1511 in (x, y):
                style, fight = '失衡异放', 15
            elif main.role == 6 and stun and helper:
                style, fight = '命破爆发', 15
            elif u == 1111 and 1181 in (x, y):
                style, fight = '感电追击', 15
            elif u == 1291 and roles == (2, 2):
                style, fight = '双击破', 15
            elif pair:
                style, fight = '异色异常', 15 if helper else 12
            elif stun and helper:
                style, fight = '击破＋辅助', 14 if main.role != 3 else 10
            elif 1 in roles and u == 1461:
                style, fight = '双强攻', 14
            elif roles == (4, 4) and synergy[u, x][0] and synergy[u, y][0] and not (
                    synergy[u, x][2] & synergy[u, y][2]):
                style, fight = '互补双支援', 12
            elif helper:
                style, fight = '辅助协同', 12 if main.role == 3 else 10
            else:
                style, fight = '多输出协同', 8 if guide and not is_partial else 5
            if u == 1601 and 1571 in (x, y):
                style, fight = '主动连携', 15
            if u == 1551 and stun:
                style, fight = '失衡爆发', 15 if helper else 10
            left, right = synergy[u, x], synergy[u, y]
            buff = left[0] + right[0] - 3 * len(left[2] & right[2])
            extras = []
            if 1011 in (x, y) and flags[1011] & mask:
                extras.append('安比·闪避回能')
            if 1151 in (x, y) and flags[1151] & mask:
                extras.append('露西·小猪暴击')
            if 1071 in (x, y) and flags[1071] & mask and '增伤' in pm['needs']:
                buff += 2
                extras.append('凯撒·条件易伤')
            if relay:
                # 流明角色可在后台转化伤害，风异常协同与异常暴击分别计算。
                buff += 9
                if 1561 in (u, x, y):
                    buff += 5
                    extras.append('维琳娜·风异常')
                if 1641 in (u, x, y):
                    buff += 6
                    extras.append('菲欧妮·异常暴击')
            elif pair:
                buff += 6
            buff = max(0, min(20, buff))
            field = rotation(people, profiles, relay)
            breadth = min(10, sum(4 if any(g != '招架' for g in p['gives']) or m.role == 2 else 2
                                  for p, m in ((pa, a), (pb, b))) + int(any(g != '招架' for g in pm['gives'])) + int(pair))
            if relay:
                breadth = max(breadth, 8)
            survival = 5 if any('护盾' in p['gives'] or '治疗' in p['gives'] for p in (pa, pb)) else (
                3 if 5 in roles else 0)
            base = pm['base']
            if {u, x, y} == {1581, 1641, 1561}:
                base = 15
            raw = (base, buff, gp, ability_points(people, flags, mask), fight, field, breadth, survival)
            scores = tuple(round(v * w / cap) for v, w, cap in zip(
                raw, db['weights'], (15, 20, 15, 10, 15, 10, 10, 5), strict=True))
            element = affinity(main, partner if pair else None, goal)
            if pair:
                element += int(affinity(partner, main, goal) / 2)
            if mask in choices and choices[mask].score >= sum(scores) + element:
                continue
            tags = tuple(f'{m.name}·{s}' for m, s in ((a, left[1]), (b, right[1])) if s) + tuple(extras)
            # 主输出优先，其次比较两名队友的增益和职业适配。
            order = (main.name, a.name, b.name) if left[0] >= right[0] else (main.name, b.name, a.name)
            label = ''
            if guide:
                label = (('核心搭档' if gp == 10 else '局部匹配') if is_partial else guide['grade']) + ' · ' + '、'.join(
                    db['index'][i]['name'] for i in guide['members'] if i in (u, x, y))
                if exchanged:
                    label = '同成员换位 · ' + label
                if not is_partial and guide['note']:
                    label += '（' + guide['note'] + '）'
                if guide.get('published') or guide.get('source_updated'):
                    from .freshness import source_age
                    label += ' · ' + source_age(guide)
            choices[mask] = Team(people, mask, 0, 0, element, active, style, True,
                                 tuple(zip(LABELS, scores, strict=True)), tags, label, guide['url'] if guide else '', order)
    return sorted(choices.values(), key=lambda team: -team.score)
