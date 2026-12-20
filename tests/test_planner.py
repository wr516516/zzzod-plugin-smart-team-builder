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

    def test_legacy(self):
        data = snapshot()
        for avatar in data['avatars']:
            avatar.pop('drive_discs', None)
        roster, _ = parse_snapshot(json.dumps(data))
        self.assertTrue(all(m.disc_bonus == 0 and m.discs is None for m in roster.members))


if __name__ == '__main__':
    unittest.main()
