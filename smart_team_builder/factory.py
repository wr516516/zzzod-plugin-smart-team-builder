from __future__ import annotations

from typing import TYPE_CHECKING

from one_dragon.base.operation.application.application_factory import ApplicationFactory

from . import const
from .app import TeamApplication
from .bridge import TeamConfig

if TYPE_CHECKING:
    from zzz_od.context.zzz_context import ZContext


class TeamFactory(ApplicationFactory):
    def __init__(self, ctx: ZContext) -> None:
        super().__init__(const)
        self.ctx: ZContext = ctx

    def create_config(self, instance_idx: int, group_id: str) -> TeamConfig:
        return TeamConfig(self.data_dir, instance_idx)

    def create_application(self, instance_idx: int, group_id: str) -> TeamApplication:
        return TeamApplication(self.ctx, instance_idx, self.create_config(instance_idx, group_id))
