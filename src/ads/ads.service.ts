import {
    Injectable,
    InternalServerErrorException,
    NotFoundException,
    Logger
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { VastParserService } from './vast-parse.service';
import { FeedAdDto } from './dto/feed-ad.dto';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

import {
    Zone,
    ZoneDocument,
    ZoneStatus,
} from '../zone/schema/zone.schema';

export interface FeedPlacementConfig {
    placement: 'feed';
    enabled: boolean;
    deliveryType: 'revive-async';
    zoneId?: number;
    deliveryId?: string;
    asyncScriptUrl?: string;
    width?: number;
    height?: number;
}

@Injectable()
export class AdsPlacementService {
    private readonly logger = new Logger(AdsPlacementService.name);
    constructor(
        @InjectModel(Zone.name)
        private readonly zoneModel: Model<ZoneDocument>,
        private readonly configService: ConfigService,
        private readonly vastParserService: VastParserService,
        private readonly httpService: HttpService,
    ) { }

    async getFeedPlacement(userId: string): Promise<FeedPlacementConfig> {

        // Restrict this public placement to the configured Custex publisher.
        const zone = await this.zoneModel
            .findOne({
                publisherId: new Types.ObjectId(new Types.ObjectId(userId)),
                width: -1,
                height: -1,
            })
            .select({
                publisherId: 1,
                reviveZoneId: 1,
                status: 1,
                width: 1,
                height: 1,
            })
            .lean()
            .exec();

        if (!zone) {
            throw new NotFoundException('Feed ad placement was not found');
        }

        // A disabled zone must not load Revive at all.
        if (zone.status !== ZoneStatus.ENABLED) {
            return {
                placement: 'feed',
                enabled: false,
                deliveryType: 'revive-async',
            };
        }

        console.log('zone', zone)

        const deliveryId = this.configService.get<string>(
            'REVIVE_DELIVERY_ID',
        );
        const deliveryBaseUrl = this.configService.get<string>(
            'REVIVE_DELIVERY_BASE_URL',
        );

        if (!deliveryId || !deliveryBaseUrl) {
            throw new InternalServerErrorException(
                'Revive delivery is not configured',
            );
        }

        let asyncScriptUrl: string;

        try {
            const base = deliveryBaseUrl.endsWith('/')
                ? deliveryBaseUrl
                : `${deliveryBaseUrl}/`;

            const parsedBase = new URL(base);

            if (
                parsedBase.protocol !== 'https:' &&
                parsedBase.hostname !== 'localhost'
            ) {
                throw new Error('Revive delivery must use HTTPS');
            }

            asyncScriptUrl = new URL('asyncjs.php', parsedBase).toString();
        } catch {
            throw new InternalServerErrorException(
                'Revive delivery URL is invalid',
            );
        }

        // A wildcard zone has no size of its own, so tell the app what shape to draw the slot in.
        const flexible = !(zone.width > 0) || !(zone.height > 0);
        const frameWidth = Number(this.configService.get('FEED_AD_FRAME_WIDTH') ?? 1080);
        const frameHeight = Number(this.configService.get('FEED_AD_FRAME_HEIGHT') ?? 1920);

        if (!Number.isInteger(zone.reviveZoneId)) {
            throw new InternalServerErrorException('Feed zone has no valid Revive zone ID');
        }

        return {
            placement: 'feed',
            enabled: true,
            deliveryType: 'revive-async',
            zoneId: zone.reviveZoneId,
            deliveryId,
            asyncScriptUrl,
            width: flexible ? frameWidth : zone.width,
            height: flexible ? frameHeight : zone.height,
        };
    }


    async getNextInFeedAd(): Promise<FeedAdDto | null> {
        const vastUrl = this.configService.get<string>('REVIVE_INFEED_VAST_URL');
        if (!vastUrl) {
            this.logger.warn('REVIVE_INFEED_VAST_URL not configured');
            return null;
        }

        try {
            const url = vastUrl.includes('?')
                ? `${vastUrl}&r=${Date.now()}`
                : `${vastUrl}?r=${Date.now()}`;

            const response = await firstValueFrom(
                this.httpService.get(url, {
                    timeout: 3000,
                    responseType: 'text',
                    headers: { 'User-Agent': 'CustexAdServer/1.0' },
                }),
            );

            const ad = this.vastParserService.parse(response.data);
            if (!ad) {
                this.logger.debug('No fill from Revive');
                return null;
            }

            return ad;
        } catch (error: any) {
            this.logger.error('Failed to fetch VAST', error?.message || error);
            return null;
        }
    }
}