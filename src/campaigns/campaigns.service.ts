import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Campaign, CampaignDocument } from './schemas/campaign.schema';
import { User, UserDocument } from '../users/schemas/user.schema';
import { LaunchCampaignDto } from './dto/campaign.dto';
import { ReviveService } from '../revive/revive.service';
import { CampaignStatus } from './schemas/campaign.schema';
import { Creative, CreativeDocument } from '../creative/schema/creative.schema';
import { TargetingService } from './targeting.service';
import { AdvertiserUserDocument } from '../advertisers/schema/advertiser.schema';
import { CreativeService } from '../creative/creative.service';
import { Zone, ZoneDocument, ZoneStatus, LinkingMode } from '../zone/schema/zone.schema';
import {
    CampaignZoneLink,
    LinkStatus,
} from './schemas/campaign-zone.link';
import { CampaignCreationStep } from './schemas/campaign.schema';
import { CampaignBudget } from './dto/budget.dto';

@Injectable()
export class CampaignsService {
    constructor(
        @InjectModel(Campaign.name)
        private readonly campaignModel: Model<CampaignDocument>,
        @InjectModel(User.name)
        private readonly userModel: Model<UserDocument>,
        @InjectModel(Creative.name)
        private readonly creativeModel: Model<CreativeDocument>,
        @InjectModel(Zone.name)
        private readonly zoneModel: Model<ZoneDocument>,
        @InjectModel(CampaignZoneLink.name)
        private readonly campaignZoneLinkModel: Model<CampaignZoneLink>,
        private readonly reviveService: ReviveService,
        private readonly targetingService: TargetingService,
        private readonly creativeService: CreativeService
    ) { }

    async lanuchCampaign(dto: LaunchCampaignDto, userId: string) {
        const user_id = this.toObjectId(userId);

        try {
            const advertiser = await this.userModel
                .findOne({ _id: user_id, accountType: 'Advertiser' })
                .exec() as unknown as AdvertiserUserDocument | null;

            if (!advertiser) {
                throw new NotFoundException('Advertiser account not found');
            }

            if (advertiser.reviveAdvertiserId == null) {
                throw new NotFoundException('Advertiser is not linked to Revive');
            }

            const startDate = new Date(dto.startDate);
            const endDate = dto.endDate
                ? new Date(dto.endDate)
                : undefined;

            if (
                endDate &&
                endDate.getTime() <= startDate.getTime()
            ) {
                throw new BadRequestException(
                    'End date must be after start date.',
                );
            }


            const campaign = await this.campaignModel.create({
                advertiser: user_id,
                campaignName: dto.campaignName,
                startDate,
                endDate,
                objective: dto.objective,
                description: dto.description ?? null,
            });

            campaign.completion.basics = true;
            campaign.currentStep = CampaignCreationStep.CREATIVE;
            await campaign.save();

            // link campaign to zone if zoneId is provided

            return {
                message: "Campaign Created Successfully",
                campaignId: campaign._id
            };
        } catch (error) {
            console.error('Error creating campaign:', error);
            throw new BadRequestException('Failed to create campaign');
        }

    }

    async getTotalCampaigns(advertiserId: string): Promise<number> {
        return this.campaignModel
            .countDocuments({ advertiser: this.toObjectId(advertiserId) })
            .exec();
    }

    async getTotalActiveCampaigns(advertiserId: string): Promise<number> {
        return this.campaignModel
            .countDocuments({
                advertiser: this.toObjectId(advertiserId),
                status: CampaignStatus.ACTIVE,
            })
            .exec();
    }

    async getTotalCompletedCampaigns(advertiserId: string): Promise<number> {
        return this.campaignModel
            .countDocuments({
                advertiser: this.toObjectId(advertiserId),
                status: CampaignStatus.COMPLETED,
            })
            .exec();
    }

    async getTotalCampaignBudget(advertiserId: string): Promise<number> {
        const [result] = await this.campaignModel
            .aggregate<{ totalBudget: number }>([
                { $match: { advertiser: this.toObjectId(advertiserId) } },
                {
                    $group: {
                        _id: null,
                        totalBudget: { $sum: { $ifNull: ['$budget.totalBudget', 0] } },
                    },
                },
            ])
            .exec();

        return result?.totalBudget ?? 0;
    }

    async getTotalRunningCampaigns(advertiserId: string): Promise<number> {
        const now = new Date();

        return this.campaignModel
            .countDocuments({
                advertiser: this.toObjectId(advertiserId),
                status: CampaignStatus.ACTIVE,
                startDate: { $lte: now },
                $or: [{ endDate: null }, { endDate: { $gte: now } }],
            })
            .exec();
    }

    async getCampaigns(userId: string) {
        const advertiserId = this.toObjectId(userId);

        const campaigns = await this.campaignModel
            .find({ advertiser: advertiserId })
            .sort({ createdAt: -1 })
            .lean()
            .exec();

        console.log("campaign", campaigns)

        return campaigns.map((campaign) => this.transformCampaign(campaign))

    }

    async getCampaignById(id: string, userId: string) {
        const advertiserId = this.toObjectId(userId);
        const campaign = await this.campaignModel
            .findOne({ _id: this.toObjectId(id), advertiser: advertiserId })
            .lean()
            .exec();

        if (!campaign) {
            throw new NotFoundException('Campaign not found');
        }

        return this.transformCampaign(campaign);
    }

    async getCampaignSummary(campaignId: string, userId: string): Promise<unknown> {
        const advertiserId = this.toObjectId(userId);
        const campaign = await this.campaignModel
            .findOne({ _id: this.toObjectId(campaignId), advertiser: advertiserId })
            .lean()
            .exec();

        if (!campaign) {
            throw new NotFoundException('Campaign not found');
        }

        const banners = await this.creativeModel
            .find({ campaignId: campaign._id })
            .lean()
            .exec();

        if (!banners) {
            throw new NotFoundException('No banner found');
        }

        return {
            campaign: {
                id: campaign._id.toString(),
                campaignName: campaign.campaignName,
                startDate: campaign.startDate,
                endDate: campaign.endDate,
                status: campaign.status,
                budget: campaign.budget,
                completion: campaign.completion,
            },
            banners: banners.map((banner: CreativeDocument) => this.transformBanner(banner)),
        };
    }

    private transformCampaign(campaign: CampaignDocument | Record<string, any>) {
        const { _id, ...campaignData } = campaign as any;

        const now = Date.now();
        const isRunning =
            new Date(campaignData.startDate).getTime() <= now &&
            (!campaignData.endDate ||
                new Date(campaignData.endDate).getTime() >= now);
        const isCompleted = new Date(campaignData.endDate) &&
            new Date(campaignData.endDate).getTime() < now

        return {
            campaignName: campaignData.campaignName,
            startDate: campaignData.startDate,
            endDate: campaignData.endDate,
            status: campaignData.status,
            // statistics: isRunning || isCompleted
            //     ? await this.reviveService.getCampaignStatistics(
            //         campaignData.reviveCampaignId,
            //         campaignData.startDate,
            //         campaignData.endDate || new Date(),
            //     )
            //     : null,
            isScheduled: new Date(campaignData.startDate).getTime() > Date.now(),
            isRunning,
            isCompleted,
            id: _id.toString(),
            budget: campaignData?.budget?.totalBudget ?? null
        };
    }

    private transformBanner(Banner: CreativeDocument | Record<string, any>) {
        const { _id, ...banner } = Banner as any;

        return {
            name: banner.name,
            destinationUrl: banner.destinationUrl,
            videoUrl: banner.videoUrl,
            id: _id.toString(),
            assetUrl: banner.assetUrl,
            fileName: banner.fileName,
            mimeType: banner.mimeType,
            type: banner.type,
        };
    }

    private toObjectId(id: string): Types.ObjectId {
        if (!Types.ObjectId.isValid(id)) {
            throw new NotFoundException('Campaign not found');
        }

        return new Types.ObjectId(id);
    }

    // async findDraft(userId: string) {
    //     const campaign = await this.campaignModel
    //         .find({ userId, status: 'draft' })
    //         .sort({ updatedAt: -1 })
    //         .lean();
    //     console.log("campaign service findDraft", campaign)

    //     const transformedCampaign = campaign.map((c) => ({
    //         ...c.data,
    //         id: c._id.toString(),
    //         status: c.status,
    //         lastSavedAt: c.lastSavedAt,
    //     }));

    //     return transformedCampaign;
    // 

    // async createDraft(dto: Partial<Campaign>, userId: string) {
    //     const organizationId = this.toObjectId(userId);
    //     const organization = await this.userModel.findById(organizationId).exec();
    //     if (!organization) {
    //         throw new NotFoundException('Organization not found');
    //     }

    //     const advertiser = await this.userModel
    //         .findOne({ _id: organizationId, accountType: 'advertiser' })
    //         .exec() as unknown as AdvertiserUserDocument | null;
    //     if (!advertiser) {
    //         throw new NotFoundException('Advertiser not found for this organization');
    //     }
    //     if (advertiser.reviveAdvertiserId == null) {
    //         throw new NotFoundException('Advertiser is not linked to Revive');
    //     }

    //     // const startDate = new Date(dto?.startDate);
    //     // const endDate = dto.endDate ? new Date(dto.endDate) : undefined;
    //     // if (endDate && endDate.getTime() <= startDate.getTime()) {
    //     //     throw new BadRequestException('End date must be after start date.');
    //     // }

    //     return this.campaignModel.create({
    //         organizationId,
    //         advertiserId: advertiser.reviveAdvertiserId,
    //         campaignName: dto.campaignName,
    //         startDate: dto.startDate,
    //         endDate: dto.endDate,
    //         status: dto.status ?? CampaignStatus.CREATED,
    //     });
    // }

    async findDraftById(id: string, userId: string) {
        const advertiserId = this.toObjectId(userId)
        const campaign = await this.campaignModel.findOne({ _id: id, advertiser: advertiserId }).lean();
        if (!campaign) {
            throw new NotFoundException('Draft not found');
        }

        return campaign;
    }

    async finalLaunch(campaignId: string, zoneId: string | null) {
        const newCampaignId = new Types.ObjectId(campaignId)
        try {
            const campaign = await this.campaignModel.findById(newCampaignId);

            if (!campaign || !campaign.revive.reviveCampaignId) {
                throw new NotFoundException('Campaign not found');
            }

            // if (!campaign.reviveCampaignId) {
            //     throw new BadRequestException(
            //         'Campaign has not been synchronized with Revive',
            //     );
            // }

            const campaignCreatives = await this.creativeService.getSingleCreativeByCampaignId(campaignId);

            const linkCampaignToZoneResult = await this.targetingService.linkCampaignToZone(
                campaign.revive.reviveCampaignId,

            );

            const { success, message } = linkCampaignToZoneResult;

            if (!success) {
                console.error('Error during final launch:', message);
                throw new BadRequestException(message);
            }
            campaign.status = CampaignStatus.ACTIVE;
            await campaign.save();

            return {
                status: campaign.status,
                message,
                success
            };
        } catch (error) {
            console.error('Error during final launch:', error);
            throw new BadRequestException('Failed to launch campaign');
        }
    }

    async storeCampaign(campaignId: string) {
        const newCampaignId = new Types.ObjectId(campaignId)
        const campaign = await this.campaignModel.findById(newCampaignId);
        if (!campaign) {
            throw new NotFoundException('Campaign not found');
        }
        campaign.status = CampaignStatus.PAUSED;
        await campaign.save();
        return campaign;
    }


    async updateCampaignBudget(campaignId: string, data: CampaignBudget) {
        const newCampaignId = new Types.ObjectId(campaignId)
        const campaign = await this.campaignModel.findById(newCampaignId);
        if (!campaign) {
            throw new NotFoundException('Campaign not found');
        }

        const campaignBudgetData = {
            totalBudget: data.budgetAmount,
            currency: 'USD',
            budgetType: data.budgetType,
            pacing: data.pacing || 'standard',
        }

        campaign.budget = campaignBudgetData;
        campaign.completion.budget = true;
        campaign.currentStep = CampaignCreationStep.TARGETING;
        await campaign.save();
        return {
            campaignId: campaign._id.toString(),
        };
    }


    // async getEligibleZones(campaignId: string) {
    //     const campaignObjectId = this.toObjectId(campaignId);
    //     const campaign = await this.campaignModel.findById(campaignObjectId);
    //     if (!campaign) {
    //         throw new NotFoundException('Campaign not found');
    //     }
    //     const campaignCreatives = await this.creativeService.getCreativeByCampaignId(campaignId);

    //     const sizePairs = [
    //         ...new Map(
    //             campaignCreatives
    //                 .filter((creative) => creative.width != null && creative.height != null)
    //                 .map((creative) => [
    //                     `${creative.width}x${creative.height}`,
    //                     { width: creative.width, height: creative.height },
    //                 ]),
    //         ).values(),
    //     ];

    //     if (sizePairs.length === 0) {
    //         throw new BadRequestException(
    //             'Campaign needs at least one banner with dimensions to check for eligible zones',
    //         );
    //     }

    //     const linkedZoneIds = await this.campaignZoneLinkModel
    //         .find({
    //             campaignId: campaignObjectId,
    //             status: LinkStatus.ACTIVE,
    //         })
    //         .distinct('zoneId');

    //     const zones = await this.zoneModel
    //         .find({
    //             _id: { $nin: linkedZoneIds },
    //             status: ZoneStatus.ENABLED,
    //             linkingMode: LinkingMode.automatic,
    //             $or: sizePairs,
    //         })
    //         .lean();

    //     return zones.map((zone) => ({
    //         ...zone,
    //         matchingBannerCount: campaignCreatives.filter(
    //             (creative) =>
    //                 creative.width === zone.width &&
    //                 creative.height === zone.height,
    //         ).length,
    //     }));
    // }
}
