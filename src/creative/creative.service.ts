import {
    BadRequestException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
    Creative,
    CreativeDocument,
    CreativeStatus,
    CreativeType,
} from './schema/creative.schema';
import { imageSize } from 'image-size';
import { CreateCreativeDto } from './dto/create-creative.dto';
import { CreateInlineVideoDto } from './dto/create-inline-video.dto';
import { ReviveService } from '../revive/revive.service';
import { UploadedImageFile, UploadedVideoFile } from './types/creative.types';
import { S3StorageService } from './s3-storage.service';
import { VideoMetadataService } from '../common/video-metadata.service';
import { ConfigService } from '@nestjs/config';

import {
    Campaign,
    CampaignDocument,
    CampaignStatus,
} from '../campaigns/schemas/campaign.schema';
import { ZoneService } from '../zone/zone.service';

@Injectable()
export class CreativeService {
    constructor(
        @InjectModel(Creative.name)
        private readonly creativeModel: Model<CreativeDocument>,

        @InjectModel(Campaign.name)
        private readonly campaignModel: Model<CampaignDocument>,
        private readonly zoneService: ZoneService,
        private readonly reviveService: ReviveService,
        private readonly s3StorageService: S3StorageService,
        private readonly videoMetadataService: VideoMetadataService,
        private readonly configService: ConfigService,
    ) { }

    async create(
        campaignId: string,
        dto: CreateCreativeDto,
        file: UploadedImageFile,
    ): Promise<{
        id: string;
        campaignId: string;
        name: string;
        type: string;
        src: string | undefined;
        width: number;
        height: number;
        destinationUrl?: string;
    }> {

        const isBannerZone = await this.zoneService.isBannerZone(0);

        if (!isBannerZone) {
            throw new BadRequestException('No feed zone exists. Please create a feed zone first.');
        }

        if (!file) {
            throw new BadRequestException('Creative image is required');
        }

        const campaign = await this.campaignModel.findById(campaignId);

        if (!campaign) {
            throw new NotFoundException('Campaign not found');
        }

        if (!campaign.reviveCampaignId) {
            throw new BadRequestException(
                'Campaign has not been synchronized with Revive',
            );
        }

        const allowedMimeTypes = [
            'image/jpeg',
            'image/png',
            'image/gif',
            'image/webp',
        ];

        if (!allowedMimeTypes.includes(file.mimetype)) {
            throw new BadRequestException(
                'Only JPEG, PNG, GIF and WebP images are supported',
            );
        }


        let width: number;
        let height: number;
        try {
            const dimensions = imageSize(file.buffer);
            if (!dimensions.width || !dimensions.height) {
                throw new Error('Dimensions not found');
            }
            width = dimensions.width;
            height = dimensions.height;
        } catch (error) {
            throw new BadRequestException(
                'Could not determine image dimensions — file may be corrupt',
            );
        }

        const uploadedAsset = await this.s3StorageService.uploadImage(file);
        console.log("uploadedAsset for uploading image", uploadedAsset)
        let reviveBannerId: number;

        try {
            reviveBannerId = await this.reviveService.addBanner({
                campaignId: campaign.reviveCampaignId,
                bannerName: dto.name,
                imageUrl: uploadedAsset.url,
                imageFilename: file.originalname,
                imageContent: file.buffer,
                destinationUrl: dto.destinationUrl,
                width,
                height,
            });
        } catch (error) {
            await this.s3StorageService.deleteObject(uploadedAsset.key);
            throw new BadRequestException(
                'Creative could not be created in the ad server',
            );
        }

        campaign.status = CampaignStatus.PENDING
        await campaign.save();

        const creative = await this.creativeModel.create({
            campaignId: campaign._id,
            reviveCampaignId: campaign.reviveCampaignId,
            name: dto.name,
            type: CreativeType.IMAGE,
            destinationUrl: dto.destinationUrl,
            fileName: file.originalname,
            assetUrl: uploadedAsset.url,
            mimeType: file.mimetype,
            width: width,
            height: height,
            reviveBannerId,
            reviveStorageType: 'web',
            status: CreativeStatus.ACTIVE,
        });

        return {
            id: creative._id.toString(),
            campaignId: campaign._id.toString(),
            name: creative.name,
            type: creative.type,
            src: creative.assetUrl,
            width,
            height,
            destinationUrl: creative.destinationUrl,
        };
    }

    async createInlineVideo(
        campaignId: string,
        dto: CreateInlineVideoDto,
        video: UploadedVideoFile,
    ) {
        if (!video) {
            throw new BadRequestException('Inline video file is required');
        }

        const allowedMimeTypes = ['video/mp4', 'video/webm', 'video/flv'];
        if (!allowedMimeTypes.includes(video.mimetype)) {
            throw new BadRequestException('Only MP4, WebM, and FLV videos are supported');
        }

        const duration = this.parseDurationSeconds(dto.duration);

        const campaign = await this.campaignModel.findById(campaignId);
        if (!campaign) {
            throw new NotFoundException('Campaign not found');
        }
        if (!campaign.reviveCampaignId) {
            throw new BadRequestException('Campaign has not been synchronized with Revive');
        }

        const uploadedAsset = await this.s3StorageService.uploadVideo(video);
        console.log("uploadedAsset for uploading inline video", uploadedAsset)
        let reviveBannerId: number;
        try {
            reviveBannerId = await this.reviveService.addInlineVideoBanner({
                campaignId: campaign.reviveCampaignId,
                bannerName: dto.name,
                videoUrl: uploadedAsset.url,
                destinationUrl: dto.destinationUrl,
                duration,
            });
        } catch (error) {
            await this.s3StorageService.deleteObject(uploadedAsset.key);
            throw error;
        }
        const creative = await this.creativeModel.create({
            campaignId: campaign._id,
            reviveCampaignId: campaign.reviveCampaignId,
            name: dto.name,
            type: CreativeType.VIDEO,
            destinationUrl: dto.destinationUrl,
            fileName: video.originalname,
            assetUrl: uploadedAsset.url,
            videoUrl: uploadedAsset.url,
            mimeType: video.mimetype,
            reviveBannerId,
            reviveStorageType: 'html',
            status: CreativeStatus.ACTIVE,
            cta: dto.ctaText,
        });

        // const vastUrl = `${this.configService.get('APP_URL')}/api/vast/${creative._id.toString()}`;
        // creative.vastUrl = vastUrl;
        // await creative.save();

        campaign.status = CampaignStatus.PENDING;
        await campaign.save();

        return {
            id: creative._id.toString(),
            campaignId: campaign._id.toString(),
            name: creative.name,
            type: creative.type,
            assetUrl: uploadedAsset.url,
            videoUrl: creative.videoUrl,
            width: creative.width,
            height: creative.height,
            destinationUrl: creative.destinationUrl,
            reviveBannerId: creative.reviveBannerId,
            vastUrl: creative.vastUrl,
            cta: creative.cta,
        };
    }

    async getBanners(campaignId: string) {
        const id = new Types.ObjectId(campaignId)
        return this.creativeModel.find({ campaignId: id }).sort({ createdAt: -1 })
            .lean();
    }

    async getCreativeByCampaignId(campaignId: string) {
        const id = new Types.ObjectId(campaignId)
        return this.creativeModel.find({ campaignId: id }).sort({ createdAt: -1 })
            .lean();
    }


    async getSingleCreativeByCampaignId(campaignId: string) {
        const id = new Types.ObjectId(campaignId)
        return this.creativeModel.findOne({ campaignId: id }).sort({ createdAt: -1 })
            .lean();
    }

    private parseDurationSeconds(value: string): number {
        const duration = value.trim();
        const numericSeconds = Number(duration);
        if (duration !== '' && Number.isFinite(numericSeconds) && numericSeconds > 0) {
            return numericSeconds;
        }

        const parts = duration.split(':');
        if (parts.length < 2 || parts.length > 3) {
            throw new BadRequestException('Duration must be seconds or a time string (MM:SS or HH:MM:SS)');
        }

        const numbers = parts.map(Number);
        if (numbers.some((part) => !Number.isFinite(part) || part < 0)) {
            throw new BadRequestException('Duration contains an invalid time value');
        }

        const [hoursOrMinutes, minutesOrSeconds, seconds] = numbers;
        if (parts.length === 2) {
            if (minutesOrSeconds >= 60) {
                throw new BadRequestException('Seconds in MM:SS duration must be less than 60');
            }
            return hoursOrMinutes * 60 + minutesOrSeconds;
        }

        if (minutesOrSeconds >= 60 || seconds! >= 60) {
            throw new BadRequestException('Minutes and seconds in HH:MM:SS duration must be less than 60');
        }

        return hoursOrMinutes * 3600 + minutesOrSeconds * 60 + seconds!;
    }
}

