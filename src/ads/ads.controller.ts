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
}
