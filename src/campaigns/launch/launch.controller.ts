import { Controller, Post, Param, UseGuards } from '@nestjs/common';
import { LaunchService } from './launch.service';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';

@UseGuards(JwtAuthGuard)
@Controller('launch')
export class LaunchController {
    constructor(
        private readonly launchService: LaunchService,
    ) { }

    @Post(':campaignId/launch')
    async launchCampaign(
        @Param('campaignId') campaignId: string,
        @CurrentUser() user: any,
    ) {

        console.log("campaignID", campaignId)

        return this.launchService.launchCampaign(
            campaignId,
            user.userId,
        );
    }
}
