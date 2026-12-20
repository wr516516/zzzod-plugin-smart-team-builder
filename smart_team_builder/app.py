from __future__ import annotations

from typing import TYPE_CHECKING

from one_dragon.base.operation.operation_edge import node_from
from one_dragon.base.operation.operation_node import operation_node
from one_dragon.base.operation.operation_round_result import OperationRoundResult
from one_dragon.utils.log_utils import log
from zzz_od.application.zzz_application import ZApplication
from zzz_od.operation.back_to_normal_world import BackToNormalWorld
from zzz_od.operation.goto.goto_menu import GotoMenu

from . import const
from .bridge import TeamConfig, load
from .editor import Editor
from .planner import describe
from .sync import consume

if TYPE_CHECKING:
    from zzz_od.context.zzz_context import ZContext


class TeamApplication(ZApplication):
    def __init__(self, ctx: ZContext, instance: int, config: TeamConfig) -> None:
        super().__init__(ctx, app_id=const.APP_ID, op_name=const.APP_NAME, need_check_game_win=False)
        self.instance: int = instance
        self.options_config: TeamConfig = config
        self.editor: Editor | None = None

    @operation_node(name='核对配队任务', is_start_node=True, screenshot_before_round=False)
    def calculate(self) -> OperationRoundResult:
        try:
            source = load(self.ctx, self.instance)
            task = consume(self.ctx, self.instance, source)
            if task is not None:
                if not self.ctx.is_game_window_ready:
                    return self.round_fail('请先打开游戏并进入大世界，重新安排本次任务。', wait=0)
                self.editor = Editor(self.ctx, task)
                return self.round_success('游戏任务', wait=0)
            best = source.calculate(self.options_config.options())[0]
        except (ValueError, OSError, KeyError, TypeError) as exc:
            return self.round_fail(status=str(exc), wait=0)
        result = describe(best)
        log.info('自动配队（快照 %s）\n%s', source.roster.time, result)
        return self.round_success(status='已生成推荐，详见日志或插件设置', data=result, wait=0)

    @node_from(from_name='核对配队任务', status='游戏任务')
    @operation_node(name='进入菜单', node_max_retry_times=1)
    def menu(self) -> OperationRoundResult:
        try:
            if self.editor.v.origin(self.last_screenshot) is not None:
                return self.round_success('已在编辑页', wait=.4)
        except ValueError as exc:
            return self.round_fail(str(exc), wait=0)
        return self.round_by_op_result(GotoMenu(self.ctx).execute(), status='到达菜单', wait=.4)

    @node_from(from_name='进入菜单', status='到达菜单')
    @operation_node(name='更多功能', node_max_retry_times=6)
    def more(self) -> OperationRoundResult:
        return self.round_by_goto_screen(screen_name='菜单-更多功能', success_wait=.5, retry_wait=1)

    @node_from(from_name='更多功能')
    @operation_node(name='打开编辑列表', node_max_retry_times=5)
    def enter(self) -> OperationRoundResult:
        return self.round_by_find_and_click_area(
            screen_name='菜单-更多功能', area_name='按钮-预备编队', pre_delay=.3,
            until_not_find_all=[('菜单-更多功能', '按钮-兑换码')], success_wait=1.5, retry_wait=1)

    @node_from(from_name='打开编辑列表')
    @node_from(from_name='进入菜单', status='已在编辑页')
    @operation_node(name='核验空位与追加', node_max_retry_times=0, timeout_seconds=1800)
    def edit(self) -> OperationRoundResult:
        try:
            done = self.editor.advance(self.last_screenshot)
        except Exception as exc:
            written = self.editor.written
            status = f'{exc} 已完成的编队序号 {written}。请检查未完成的位置，不会自动清空。'
            log.warning(status)
            return self.round_fail(status, wait=0)
        if done:
            log.info(done)
            return self.round_success(done, wait=.5)
        return self.round_wait(f'{self.editor.stage}，已检查 {len(self.editor.cards)} 个位置', wait=1.25)

    @node_from(from_name='核验空位与追加')
    @operation_node(name='回到大世界', screenshot_before_round=False)
    def finish(self) -> OperationRoundResult:
        result = BackToNormalWorld(self.ctx).execute()
        if not result.success:
            return self.round_fail(self.editor.status + '。返回大世界失败。', wait=0)
        return self.round_success(self.editor.status, wait=0)
