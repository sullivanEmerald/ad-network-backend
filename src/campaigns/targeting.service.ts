import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ReviveService } from '../revive/revive.service';
import { Creative, CreativeDocument } from '../creative/schema/creative.schema';
import { Zone, ZoneDocument, LinkingMode, ZoneStatus } from '../zone/schema/zone.schema';
import {
    CampaignZoneLink,
    LinkInitiator,
    LinkStatus,
} from './schemas/campaign-zone.link';
import { Campaign, CampaignDocument, CampaignStatus } from './schemas/campaign.schema';


@Injectable()
export class TargetingService {
    private readonly logger = new Logger(TargetingService.name);

    constructor(
        @InjectModel(Zone.name)
        private readonly zoneModel: Model<ZoneDocument>,
        @InjectModel(Campaign.name)
        private readonly campaignModel: Model<CampaignDocument>,
        @InjectModel(CampaignZoneLink.name)
        private readonly linkModel: Model<CampaignZoneLink>,
        @InjectModel(Creative.name)
        private readonly creativeModel: Model<CreativeDocument>,
        private readonly reviveService: ReviveService,
    ) { }

    async applyAutomaticLinking(
        campaignMongoId: Types.ObjectId,
        reviveCampaignId: number,
        zoneId: string | null,
    ): Promise<{ linked: number; failed: number }> {
        const creatives = await this.creativeModel
            .find({ campaignId: campaignMongoId })
            .lean();

        if (creatives.length === 0) {
            this.logger.warn(`No creatives found for campaign ${campaignMongoId}`);
            return { linked: 0, failed: 0 };
        }

        const normalizedZoneId = typeof zoneId === 'string' ? zoneId.trim() : '';
        const automaticSelection =
            !normalizedZoneId || ['null', 'undefined', 'auto'].includes(normalizedZoneId.toLowerCase());

        if (!automaticSelection) {
            if (!/^[a-f\d]{24}$/i.test(normalizedZoneId)) {
                throw new BadRequestException('Invalid zone ID. Select a valid zone or use automatic linking.');
            }

            const zoneMongoId = new Types.ObjectId(normalizedZoneId);
            const zone = await this.zoneModel.findById(zoneMongoId);

            if (!zone) {
                this.logger.warn(`Zone ${zoneId} not found for campaign ${campaignMongoId}`);
                return { linked: 0, failed: 0 };
            }

            await this.linkOne(
                campaignMongoId,
                zoneMongoId,
                reviveCampaignId,
                zone.reviveZoneId,
                LinkInitiator.SYSTEM,
            );
            return { linked: 1, failed: 0 };
        }

        const sizePairs = [
            ...new Map(
                creatives.map((creative) => [
                    `${creative.width}x${creative.height}`,
                    { width: creative.width, height: creative.height },
                ]),
            ).values(),
        ];

        const matchingZones = await this.zoneModel.find({
            linkingMode: LinkingMode.automatic,
            status: { $ne: ZoneStatus.DISABLED },
            $or: sizePairs.map(({ width, height }) => ({ width, height })),
        });

        console.log(`Found ${matchingZones.length} matching zones for campaign ${campaignMongoId}`);

        if (matchingZones.length === 0) {
            return { linked: 0, failed: 0 };
        }

        let linked = 0;
        let failed = 0;

        for (const zone of matchingZones) {
            try {
                await this.linkOne(
                    campaignMongoId,
                    zone._id as Types.ObjectId,
                    reviveCampaignId,
                    zone.reviveZoneId,
                    LinkInitiator.SYSTEM,
                );
                linked++;
            } catch (error) {
                failed++;
                this.logger.error(
                    `Failed to link campaign ${campaignMongoId} to zone ${zone._id}`,
                    error,
                );
            }
        }

        return { linked, failed };
    }

    async linkOne(
        campaignMongoId: Types.ObjectId,
        zoneMongoId: Types.ObjectId,
        reviveCampaignId: number,
        reviveZoneId: number,
        initiatedBy: LinkInitiator,
    ): Promise<void> {
        await this.reviveService.linkCampaignToZone(reviveZoneId, reviveCampaignId);

        await this.linkModel.findOneAndUpdate(
            { campaignId: campaignMongoId, zoneId: zoneMongoId },
            {
                campaignId: campaignMongoId,
                zoneId: zoneMongoId,
                reviveCampaignId,
                reviveZoneId,
                status: LinkStatus.ACTIVE,
                initiatedBy,
            },
            { upsert: true, new: true },
        );
    }

    async unlinkAll(campaignMongoId: Types.ObjectId): Promise<void> {
        const links = await this.linkModel.find({
            campaignId: campaignMongoId,
            status: LinkStatus.ACTIVE,
        });

        for (const link of links) {
            try {
                await this.reviveService.unlinkCampaignFromZone(
                    link.reviveZoneId,
                    link.reviveCampaignId,
                );
                link.status = LinkStatus.UNLINKED;
                await link.save();
            } catch (error) {
                this.logger.error(
                    `Failed to unlink campaign ${campaignMongoId} from zone ${link.zoneId}`,
                    error,
                );
            }
        }
    }

    async getLinkedZoneCount(campaignMongoId: Types.ObjectId): Promise<number> {
        return this.linkModel.countDocuments({
            campaignId: campaignMongoId,
            status: LinkStatus.ACTIVE,
        });
    }

    async findEligibleCampaignsForZone(zone: Zone, zoneId: string) {
        const matchingCreatives = await this.creativeModel.find({
            width: Number(zone.width),
            height: Number(zone.height),
        }).lean();

        const campaignIds = [...new Set(matchingCreatives.map(c => c.campaignId.toString()))];

        const alreadyLinked = await this.linkModel.find({
            zoneId: new Types.ObjectId(zoneId),
            status: LinkStatus.ACTIVE,
        }).distinct('campaignId');

        const alreadyLinkedIds = new Set(alreadyLinked.map(id => id.toString()));
        const eligibleIds = campaignIds.filter(id => !alreadyLinkedIds.has(id));

        const campaigns = await this.campaignModel.find({
            _id: { $in: eligibleIds },
            status: {
                $in: [CampaignStatus.ACTIVE, CampaignStatus.ASSIGNED, CampaignStatus.QUEUED],
            },
        }).populate('advertiser', 'advertiserName advertiserEmail').lean();

        return campaigns.map(campaign => ({
            ...campaign,
            matchingBannerCount: matchingCreatives.filter(
                c => c.campaignId.toString() === campaign._id.toString(),
            ).length,
        }));
    }
}