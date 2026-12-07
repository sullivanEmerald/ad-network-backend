
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type CampaignLaunchDocument = HydratedDocument<CampaignLaunch>;


export enum CampaignLaunchStatus {
    PENDING = 'pending',
    PROCESSING = 'processing',
    COMPLETED = 'completed',
    FAILED = 'failed',
}


export enum LaunchStepStatus {
    PENDING = 'pending',
    PROCESSING = 'processing',
    COMPLETED = 'completed',
    FAILED = 'failed',
}

/**
 * Tracks each provisioning operation.
 */
@Schema({ _id: false })
export class CampaignLaunchStep {
    @Prop({
        type: String,
        enum: ['create_campaign', 'create_banners'],
        required: true,
    })
    name!: 'create_campaign' | 'create_banners';

    @Prop({
        type: String,
        enum: Object.values(LaunchStepStatus),
        default: LaunchStepStatus.PENDING,
    })
    status!: LaunchStepStatus;

    @Prop({ type: Number, default: 0, min: 0 })
    attemptCount!: number;

    @Prop({ type: Date, default: null })
    startedAt!: Date | null;

    @Prop({ type: Date, default: null })
    completedAt!: Date | null;

    @Prop({ type: String, default: null })
    lastError!: string | null;
}

export const CampaignLaunchStepSchema =
    SchemaFactory.createForClass(CampaignLaunchStep);


@Schema({
    timestamps: true,
    collection: 'campaign_launches',
    versionKey: false,
})
export class CampaignLaunch {
    @Prop({
        type: Types.ObjectId,
        ref: 'Campaign',
        required: true,
        index: true,
    })
    campaignId!: Types.ObjectId;

    /**
     * Identifies the exact launch request.
     */
    @Prop({
        type: String,
        required: true,
        trim: true,
    })
    idempotencyKey!: string;

    /**
     * Campaign configuration version used for this launch.
     */
    @Prop({
        type: Number,
        required: true,
        min: 1,
    })
    configurationVersion!: number;

    @Prop({
        type: String,
        enum: Object.values(CampaignLaunchStatus),
        default: CampaignLaunchStatus.PENDING,
        index: true,
    })
    status!: CampaignLaunchStatus;

    @Prop({
        type: [CampaignLaunchStepSchema],
        default: () => [
            { name: 'create_campaign' },
            { name: 'create_banners' },
        ],
    })
    steps!: CampaignLaunchStep[];

    @Prop({ type: Number, default: 0, min: 0 })
    attemptCount!: number;

    @Prop({ type: Date, default: null })
    startedAt!: Date | null;

    @Prop({ type: Date, default: null })
    completedAt!: Date | null;

    @Prop({ type: String, default: null })
    lastError!: string | null;
}

export const CampaignLaunchSchema =
    SchemaFactory.createForClass(CampaignLaunch);

/**
 * Prevent duplicate launch records for the same campaign
 * configuration version.
 */
CampaignLaunchSchema.index(
    {
        campaignId: 1,
        configurationVersion: 1,
    },
    {
        unique: true,
    },
);

/**
 * Prevent reuse of an idempotency key within an organisation.
 */
CampaignLaunchSchema.index(
    {
        campaignId: 1,
        idempotencyKey: 1,
    },
    {
        unique: true,
    },
);
