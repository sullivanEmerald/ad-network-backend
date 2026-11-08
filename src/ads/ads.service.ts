import {
    Injectable,
    InternalServerErrorException,
    NotFoundException,
    Logger,
    BadRequestException
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { VastParserService } from './vast-parse.service';
import { FeedAdDto } from './dto/feed-ad.dto';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { Creative, CreativeDocument, CreativeType } from '../creative/schema/creative.schema';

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
        @InjectModel(Creative.name) private readonly creativeModel: Model<CreativeDocument>,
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
        const preferVideo = Math.random() < 0.5;

        if (preferVideo) {
            const video = await this.fetchVideoAdFromVast();
            if (video) return video;
            return this.getNextImageAd();
        }

        const image = await this.getNextImageAd();
        if (image) return image;
        return this.fetchVideoAdFromVast();
    }


    private async fetchVideoAdFromVast(): Promise<FeedAdDto | null> {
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
                this.logger.debug('No fill from Revive VAST');
                return null;
            }

            // ensure frontend can branch
            return { ...ad, type: 'video' };
        } catch (error: any) {
            this.logger.error('Failed to fetch VAST', error?.message || error);
            return null;
        }
    }

    private async getNextImageAd(): Promise<FeedAdDto | null> {
        const zone = await this.zoneModel.findOne({ type: 0 }).lean();
        if (!zone) {
            throw new BadRequestException('No zone found');
        }
        const creative = await this.creativeModel
            .findOne({
                type: CreativeType.IMAGE,
                reviveBannerId: { $ne: null },
                assetUrl: { $ne: null },
            })
            .sort({ lastServedAt: 1 })
            .exec();

        if (!creative?.assetUrl || !creative.reviveBannerId) {
            this.logger.debug('No image creative available');
            return null;
        }

        await this.creativeModel.updateOne(
            { _id: creative._id },
            { lastServedAt: new Date() },
        );

        const deliveryBase = this.configService.get<string>('REVIVE_DELIVERY_BASE');
        if (!deliveryBase || !zone.reviveZoneId) {
            this.logger.warn('REVIVE_DELIVERY_BASE or REVIVE_IMAGE_ZONE_ID not configured');
            return null;
        }

        const cb = `${Date.now()}${Math.floor(Math.random() * 1e6)}`;

        return {
            type: 'image',
            id: String(creative.reviveBannerId),
            title: creative.name,
            advertiserName: 'Custex',
            imageUrl: creative.assetUrl,
            destinationUrl: creative.destinationUrl ?? '',
            width: creative.width ?? 0,
            height: creative.height ?? 0,
            tracking: {
                impression: [
                    `${deliveryBase}/lg.php?bannerid=${creative.reviveBannerId}&campaignid=${creative.reviveCampaignId}&zoneid=${zone.reviveZoneId}&cb=${cb}`,
                ],
                start: [],
                firstQuartile: [],
                midpoint: [],
                thirdQuartile: [],
                complete: [],
                click: [],
            },
        };
    }
}