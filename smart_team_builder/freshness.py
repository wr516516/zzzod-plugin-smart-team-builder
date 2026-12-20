"""展示数据包声明的日期，不以文件时间推断资料时效。"""
from datetime import date


def stamp(value):
    try:
        return date.fromisoformat(value).isoformat() if isinstance(value, str) else '未知'
    except ValueError:
        return '未知'


def source_age(row):
    if row.get('source_updated'):
        return '原文更新 ' + stamp(row['source_updated'])
    if row.get('published'):
        return '原文发布 ' + stamp(row['published']) + '，后续更新未知'
    return '原文更新未知'


def status(db, independent=False):
    label = '独立包' if independent else '内置包'
    return (f"{label} v{db['version']}  ·  适用游戏 {db.get('game_version') or '未知'}"
            f"  ·  角色库更新 {stamp(db.get('characters_updated'))}"
            f"  ·  攻略库更新 {stamp(db.get('guides_updated'))}")


def summary(db, independent=False):
    return (status(db, independent) + f"\n数据包更新 {stamp(db.get('package_updated'))}"
            + '\n本地资料不自动更新。库更新指整理日期，原文更新时间另列。')
