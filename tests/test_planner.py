"""离线测试。只使用模拟快照。"""
import json
import unittest

from smart_team_builder.planner import Goal, describe, parse_snapshot, recommend


def snapshot() -> dict:
    avatars = [
        dict(avatar_id=i, name=f'代理人{i}', unlocked=True, profession=role, level=60)
        for i, role in enumerate((1, 2, 4, 3, 2, 5, 6, 4, 2), start=1)
    ]
    avatars[0]['drive_discs'] = [
        dict(name='测试盘', equipment_type=i, level=15, equip_suit={'name': '甲' if i <= 4 else '乙'},
             properties=[{'property_name': '暴击率', 'base': '4.8%', 'level': 1}])
        for i in range(1, 7)
    ]
    avatars[1]['drive_discs'] = []
    return dict(schema='cultivate_snapshot_v1', avatars=avatars)


class PlannerTests(unittest.TestCase):
    def test_score_and_round_trip(self):
        data = snapshot()
        data.update(buddies=[{'id': 1}], buddy_source='detail', record_at='旧数据')
        roster, clean = parse_snapshot(json.dumps(data))
        self.assertFalse({'buddies', 'buddy_source', 'record_at'} & clean.keys())
        members = {m.uid: m for m in roster.members}
        self.assertEqual([members[i].disc_bonus for i in (1, 2, 3)], [18, 0, 9])
        self.assertIn('暴击率 4.8% +1', roster.gear_text())
        self.assertEqual(parse_snapshot(json.dumps(clean))[0], roster)

    def test_duplicate_slot(self):
        data = snapshot()
        data['avatars'][0]['drive_discs'][1]['equipment_type'] = 1
        with self.assertRaises(ValueError):
            parse_snapshot(json.dumps(data))

    def test_multiteam_and_constraints(self):
        roster, _ = parse_snapshot(json.dumps(snapshot()))
        plan = recommend(roster, [Goal(1), Goal(4), Goal(7)])[0]
        self.assertEqual([t.people[0].uid for t in plan], [1, 4, 7])
        self.assertEqual(len({m.uid for t in plan for m in t.people}), 9)
        self.assertNotIn('邦布', describe(plan))
        with self.assertRaises(ValueError):
            recommend(roster, [Goal(1), Goal(1)])

    def test_potential_ignores_progress_and_order(self):
        data = snapshot()
        def result():
            roster, _ = parse_snapshot(json.dumps(data))
            plans = recommend(roster, [Goal(1), Goal()], 60, frozenset({9}), potential=True)
            self.assertTrue(all(t.training == 0 for plan in plans for t in plan))
            return [[(t.score, [m.uid for m in t.people]) for t in plan] for plan in plans]
        before = result()
        data['avatars'].reverse()
        for a in data['avatars']:
            a.update(level=1, drive_discs=[], rank=5)
        self.assertEqual(before, result())

    def test_ability_and_disc_match(self):
        data = snapshot()
        a, b, c = data['avatars'][:3]
        b.update(avatar_id=1011)
        c.update(avatar_id=1031)
        data['avatars'] = [a, b, c]
        for d in a['drive_discs']:
            d['properties'] = []
        roster, _ = parse_snapshot(json.dumps(data))
        team = recommend(roster, [Goal()])[0][0]
        self.assertEqual(set(team.active), {b['name'], c['name']})
        a['drive_discs'][3]['main_properties'] = [dict(property_name='暴击率', base='24%')]
        updated, _ = parse_snapshot(json.dumps(data))
        self.assertEqual(updated.members[0].disc_bonus, team.people[0].disc_bonus + 1)
        self.assertEqual(recommend(roster, [Goal()], potential=True)[0][0].score,
                         recommend(updated, [Goal()], potential=True)[0][0].score)

    def test_frontline_support_and_fallback(self):
        from smart_team_builder.planner import Member, Roster
        rows = [(1601, '挽昼', 7, 201), (1571, '诺姆', 2, 201), (1661, '知更鸟', 5, 205),
                (1351, '波可娜', 2, 200), (1151, '露西', 4, 201)]
        roster = Roster([Member(*row, 60, 0, 0, 0, False) for row in rows], '', '')
        for potential in (True, False):
            best = recommend(roster, [Goal(1601)], potential=potential)[0][0]
            self.assertEqual([m.uid for m in best.people], [1601, 1571, 1661])
            self.assertEqual(best.score - best.training, 95 if potential else 66)
            self.assertIn('主动连携', best.reason)
            self.assertEqual(best.active, ('挽昼', '知更鸟'))
            other = recommend(roster, [Goal(1601)], excluded=frozenset({1661}), potential=potential)[0][0]
            self.assertNotIn('知更鸟', other.reason)
            self.assertGreater(best.score, other.score)

    def test_cultivation_cross_role(self):
        from smart_team_builder.planner import Member, Roster
        rows = [(1111, '安东', 1, 203), (1181, '格莉丝', 3, 203), (1011, '安比', 2, 203)]
        roster = Roster([Member(*row, 60, 0, 0, 0, False) for row in rows], '', '')
        team = recommend(roster, [Goal(1111)], potential=True)[0][0]
        self.assertIn('感电追击', team.reason)
        self.assertEqual(dict(team.matches)['攻略匹配'], 9)
        self.assertEqual(sum(v for _, v in team.matches), team.score)
        with self.assertRaises(ValueError):
            recommend(roster, [Goal(1111)])

    def test_three_all_damage_teams(self):
        from smart_team_builder.planner import Member, Roster
        roster = Roster([Member(i, str(i), 1, 201, 1, 0, 0, 0, False) for i in range(1, 10)], '', '')
        plan = recommend(roster, [Goal(1), Goal(4), Goal(9)], potential=True)[0]
        self.assertEqual([t.people[0].uid for t in plan], [1, 4, 9])
        self.assertEqual(len({m.uid for t in plan for m in t.people}), 9)

    def test_data_package(self):
        from pathlib import Path
        from tempfile import TemporaryDirectory

        from smart_team_builder.potential import DEFAULT, read_db
        db = read_db()
        self.assertTrue(all(p['conditions'] for p in db['characters']))
        self.assertEqual(set(db['index']), {i for g in db['guides'] for i in g['members']})
        with TemporaryDirectory() as folder:
            path = Path(folder) / 'test.json'
            for key, value in [('members', [1, 1, 1]), ('url', 'file:///invalid')]:
                data = json.loads(DEFAULT.read_text(encoding='utf8'))
                data['guides'][0][key] = value
                path.write_text(json.dumps(data), encoding='utf8')
                with self.assertRaises(ValueError):
                    read_db(path)


    def test_cultivation_rotation(self):
        from smart_team_builder.planner import Member, Roster
        from smart_team_builder.potential import read_db

        db = read_db()

        def evaluate(*ids):
            rows = [db['index'][uid] for uid in ids]
            roster = Roster([Member(p['id'], p['name'], p['role'], p['element'], 1, 0, 0, 0, False)
                             for p in rows], '', '')
            return recommend(roster, [Goal(ids[0])], potential=True, db=db)[0][0]

        relay = evaluate(1581, 1641, 1561)
        self.assertIn('同成员换位', relay.reason)
        self.assertEqual(dict(relay.matches)['攻略匹配'], 12)
        self.assertEqual(dict(relay.matches)['站场循环'], 10)
        self.assertEqual(dict(evaluate(1641, 1561, 1581).matches)['攻略匹配'], 15)
        self.assertLess(dict(evaluate(1261, 1401, 1091).matches)['站场循环'], 10)
        self.assertIn('异放', evaluate(1091, 1511, 1411).reason)
        self.assertIn('失衡延长', evaluate(1371, 1481, 1451).reason)
        db['by_main'] = {}
        self.assertEqual(dict(evaluate(1581, 1641, 1561).matches)['攻略匹配'], 0)

    def test_caesar_conditional_buff(self):
        from smart_team_builder.planner import Member, Roster
        from smart_team_builder.potential import read_db

        db = read_db()
        roster = Roster([Member(1, '输出', 1, 202, 60, 0, 0, 0, False),
                         Member(1071, '凯撒', 5, 200, 60, 0, 0, 0, False),
                         Member(2, '辅助', 4, 202, 60, 0, 0, 0, False)], '', '')
        db['index'][1] = dict(db['index'][1111], id=1, group='', gives=[])
        off = recommend(roster, [Goal(1)], potential=True, db=db)[0][0]
        db['index'][1071]['conditions'] = ['1']
        on = recommend(roster, [Goal(1)], potential=True, db=db)[0][0]
        self.assertNotIn('条件易伤', off.reason)
        self.assertIn('条件易伤', on.reason)
        self.assertEqual(dict(off.matches)['生存'], 5)
        self.assertEqual(dict(on.matches)['增益适配'] - dict(off.matches)['增益适配'], 2)


    def test_lucy_and_anby(self):
        from smart_team_builder.planner import Member, Roster
        from smart_team_builder.potential import read_db

        db = read_db()

        def evaluate(uid):
            rows = [db['index'][i] for i in (1551, 1031, uid)]
            roster = Roster([Member(p['id'], p['name'], p['role'], p['element'], 1, 0, 0, 0, False)
                             for p in rows], '', '')
            return recommend(roster, [Goal(1551)], potential=True, db=db)[0][0]

        anby = evaluate(1011)
        lucy = evaluate(1151)
        self.assertIn('全队攻击', lucy.reason)
        self.assertNotIn('露西', lucy.active)
        self.assertIn('核心搭档', lucy.reason)
        self.assertIn('闪避回能', anby.reason)
        self.assertLess(dict(anby.matches)['站场循环'], dict(lucy.matches)['站场循环'])
        self.assertEqual(dict(anby.matches)['额外能力'] - dict(lucy.matches)['额外能力'], 1)
        db['index'][1151]['conditions'] = ['1']
        active = evaluate(1151)
        self.assertIn('小猪暴击', active.reason)
        self.assertEqual(dict(active.matches)['增益适配'], dict(lucy.matches)['增益适配'])
        self.assertEqual(active.score - lucy.score, 1)
        db['index'][1151]['conditions'] = ['同属性', '同阵营']
        db['by_main'] = {}
        self.assertEqual(evaluate(1011).score, evaluate(1151).score)


    def test_multiple_selections(self):
        from smart_team_builder.planner import Member, Roster
        roster = Roster([Member(i, str(i), (1, 2, 4)[(i-1) % 3], 201, 60, 0, 0, 0, False)
                         for i in range(1, 22)], '', '')
        goals = [Goal(1, selected=(2, 3)), Goal(selected=(5, 6)), Goal(selected=(7,)), Goal(), Goal()]
        for potential in (False, True):
            plans = recommend(roster, goals, potential=potential, limit=10)
            self.assertEqual(len(plans), 10)
            for plan in plans:
                self.assertEqual(len({m.uid for t in plan for m in t.people}), 15)
                for g, t in zip(goals, plan, strict=True):
                    self.assertTrue(g.required <= {m.uid for m in t.people})
                self.assertEqual(plan[0].people[0].uid, 1)
            with self.assertRaises(ValueError):
                recommend(roster, [Goal(1), Goal(selected=(1,))], potential=potential)
            with self.assertRaises(ValueError):
                recommend(roster, [Goal(1, selected=(2, 3, 4))], potential=potential)
            with self.assertRaises(ValueError):
                recommend(roster, goals, excluded=frozenset({2}), potential=potential)

    def test_twenty_teams(self):
        from smart_team_builder.planner import Member, Roster
        roster = Roster([Member(i, str(i), (1, 2, 4)[(i-1) % 3], 201, 60, 0, 0, 0, False)
                         for i in range(1, 61)], '', '')
        goals = [Goal(i, selected=(i+1, i+2)) for i in range(1, 61, 3)]
        for potential in (True, False):
            plan = recommend(roster, goals, potential=potential)[0]
            self.assertEqual(len(plan), 20)
            self.assertEqual(len({m.uid for t in plan for m in t.people}), 60)
            with self.assertRaises(ValueError):
                recommend(roster, [*goals, Goal()], potential=potential)


    def test_legacy(self):
        data = snapshot()
        for avatar in data['avatars']:
            avatar.pop('drive_discs', None)
        roster, _ = parse_snapshot(json.dumps(data))
        self.assertTrue(all(m.disc_bonus == 0 and m.discs is None for m in roster.members))


if __name__ == '__main__':
    unittest.main()
