
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type CampaignDocument = HydratedDocument<Campaign>;


export enum CampaignObjective {
    BRAND_AWARENESS = 'awareness',
    TRAFFIC = 'traffic',
    CONVERSIONS = 'conversions',
    APP_INSTALLS = 'app_installation',
}

/**
 * Campaign lifecycle status
 */
export enum CampaignStatus {
    DRAFT = 'draft',
    LAUNCHING = 'launching',
    ACTIVE = 'active',
    PAUSED = 'paused',
    COMPLETED = 'completed',
    FAILED = 'failed',
    ARCHIVED = 'archived',
}

export enum CampaignCreationStep {
    BASICS = 'basics',
    CREATIVE = 'creative',
    BUDGET = 'budget',
    TARGETING = 'targeting',
    REVIEW = 'review',
}


@Schema({ _id: false })
export class CampaignCompletion {
    @Prop({ type: Boolean, default: false })
    basics!: boolean;

    @Prop({ type: Boolean, default: false })
    creative!: boolean;

    @Prop({ type: Boolean, default: false })
    budget!: boolean;

    @Prop({ type: Boolean, default: false })
    targeting!: boolean;
}

export const CampaignCompletionSchema =
    SchemaFactory.createForClass(CampaignCompletion);

/**
 * Revive Adserver references.
 * These remain null until campaign provisioning succeeds.
 */
@Schema({ _id: false })
export class CampaignReviveReferences {
    @Prop({ type: Number, default: null })
    advertiserId!: number | null;

    @Prop({ type: Number, default: null })
    campaignId!: number | null;

    @Prop({ type: Number, default: null })
    agencyId!: number | null;
}

export const CampaignReviveReferencesSchema = SchemaFactory.createForClass(CampaignReviveReferences);

// Embedded Budget schema

@Schema({ _id: false })
export class CampaignBudget {
    @Prop({
        type: Number,
        required: true,
        min: 50,
    })
    totalBudget!: number;

    @Prop({
        type: String,
        enum: ['daily', 'lifetime'],
        required: true,
    })
    budgetType!: 'daily' | 'lifetime';

    // @Prop({
    //     type: String,
    //     enum: ['impressions', 'clicks', 'conversions'],
    //     required: true,
    // })
    // billingModel!: 'impressions' | 'clicks' | 'conversions';

    @Prop({
        type: String,
        enum: ['NGN', 'USD', 'EUR', 'GBP'],
        default: 'USD',
        required: true,
    })
    currency!: string;

    @Prop({
        type: String,
        enum: ['standard', 'accelerated'],
        default: 'standard',
        required: true,
    })
    pacing!: 'standard' | 'accelerated';
}

export const CampaignBudgetSchema = SchemaFactory.createForClass(CampaignBudget);


@Schema({
    timestamps: true,
    collection: 'campaigns',
    versionKey: false,
})
export class Campaign {
    @Prop({
        type: Types.ObjectId,
        ref: 'User',
        required: true,
        index: true,
    })
    advertiser!: Types.ObjectId;

    @Prop({
        type: String,
        required: true,
        trim: true,
        minlength: 3,
        maxlength: 120,
    })
    campaignName!: string;

    @Prop({
        type: String,
        trim: true,
        maxlength: 1000,
        default: null,
    })
    description!: string | null;

    @Prop({
        type: String,
        enum: Object.values(CampaignObjective),
        required: true,
    })
    objective!: CampaignObjective;

    @Prop({
        type: String,
        enum: Object.values(CampaignStatus),
        default: CampaignStatus.DRAFT,
        index: true,
    })
    status!: CampaignStatus;

    @Prop({
        type: String,
        enum: Object.values(CampaignCreationStep),
        default: CampaignCreationStep.BASICS,
    })
    currentStep!: CampaignCreationStep;

    @Prop({
        type: CampaignCompletionSchema,
        default: () => ({}),
    })
    completion!: CampaignCompletion;

    @Prop({ type: Date, default: null })
    startDate!: Date | null;

    @Prop({ type: Date, default: null })
    endDate!: Date | null;

    @Prop({
        type: CampaignReviveReferencesSchema,
        default: () => ({}),
    })
    revive!: CampaignReviveReferences;

    @Prop({
        type: Types.ObjectId,
        ref: 'CampaignLaunch',
        default: null,
    })
    activeLaunchId!: Types.ObjectId | null;

    @Prop({
        type: CampaignBudgetSchema,
        default: null,
    })
    budget!: CampaignBudget | null;

    /**
     * Increment whenever campaign configuration changes.
     */
    @Prop({ type: Number, default: 1, min: 1 })
    configurationVersion!: number;

    @Prop({ type: Date, default: null })
    launchedAt!: Date | null;

    @Prop({ type: Date, default: null })
    archivedAt!: Date | null;
}

export const CampaignSchema = SchemaFactory.createForClass(Campaign);

/**
 * Advertiser campaign listing
 */
CampaignSchema.index({
    advertiser: 1,
    status: 1,
    createdAt: -1,
});

/**
 * Advertiser campaign listing
 */
CampaignSchema.index({
    advertiser: 1,
    status: 1,
    createdAt: -1,
});

/**
 * Campaign names must be unique within an organisation.
 */
CampaignSchema.index(
    { advertiser: 1, campaignName: 1 },
    { unique: true },
);
