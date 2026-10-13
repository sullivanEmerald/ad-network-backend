import {
    Injectable,
    InternalServerErrorException,
    NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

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
    constructor(
        @InjectModel(Zone.name)
        private readonly zoneModel: Model<ZoneDocument>,
        private readonly configService: ConfigService,
    ) { }

    async getFeedPlacement(userId: string): Promise<FeedPlacementConfig> {

        // Restrict this public placement to the configured Custex publisher.
        const zone = await this.zoneModel
            .findOne({
                publisherId: new Types.ObjectId(new Types.ObjectId(userId)),
                width: 201,
                height: 251,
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

        return {
            placement: 'feed',
            enabled: true,
            deliveryType: 'revive-async',
            zoneId: zone.reviveZoneId,
            deliveryId,
            asyncScriptUrl,
            width: zone.width,
            height: zone.height,
        };
    }
}