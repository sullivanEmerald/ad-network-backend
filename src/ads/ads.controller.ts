import { Controller, Get, Header, UseGuards } from '@nestjs/common';
import { AdsPlacementService } from './ads.service';
import { AuthGuard } from '@nestjs/passport';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

@Controller('ads/placements')
@UseGuards(JwtAuthGuard)

export class AdsController {

    constructor(private readonly adsPlacementService: AdsPlacementService) { }

    @Get('feed')
    @Header('Cache-Control', 'no-store')
    getFeedPlacement(@CurrentUser() user: any) {
        console.log("user", user)
        return this.adsPlacementService.getFeedPlacement(user.userId);
    }

    @Get('next')
    async getNextAd() {
        const ad = await this.adsPlacementService.getNextInFeedAd();

        console.log("next ad", ad)

        if (!ad) {
            return { type: 'empty' };
        }

        return ad;
    }
}
