import { BadRequestException, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as xmlrpc from 'xmlrpc';
import { REVIVE_ADVERTISER_METHODS } from '../advertisers/revive/advertiser-methods.revive';
import { REVIVE_CAMPAIGN_METHODS, REVIVE_BANNER_METHODS } from './enums/campaigns.enums';
import { REVIVE_CREATIVE_METHODS } from '../creative/methods/creative-methods.revive';
import { REVIVE_PUBLISHER_METHODS } from '../publishers/revive/publishers-method.revive';
import { REVIVE_AGENCY_METHODS } from './enums/agency.enums';
import { REVIVE_ZONE_METHODS } from '../zone/revive/zone-methods.revive';

@Injectable()
export class ReviveService implements OnModuleInit {
    private readonly logger = new Logger(ReviveService.name);
    private client!: xmlrpc.Client;
    private sessionId: string | null = null;

    constructor(private readonly configService: ConfigService) { }

    onModuleInit() {
        this.client = xmlrpc.createClient({
            host: this.configService.get<string>('REVIVE_HOST', 'localhost'),
            port: this.configService.get<number>('REVIVE_PORT', 80),
            path: this.configService.get<string>('REVIVE_XMLRPC_PATH', '/revive/api/v2/xmlrpc/index.php'),
        });
    }

    private callApi<T>(methodName: string, params: any[]): Promise<T> {
        return new Promise((resolve, reject) => {
            this.client.methodCall(methodName, params, (error: any, value: T) => {
                if (error) {
                    this.logger.error(`XML-RPC Error [${methodName}]:`, error);
                    return reject(error);
                }
                resolve(value);
            });
        });
    }

    async login(): Promise<string> {
        const username = this.configService.get<string>('REVIVE_USERNAME', 'admin');
        const password = this.configService.get<string>('REVIVE_PASSWORD');

        try {
            this.sessionId = await this.callApi<string>('ox.logon', [username, password]);
            this.logger.log(`Successfully authenticated with Revive. Session ID: ${this.sessionId}`);
            return this.sessionId;
        } catch (error) {
            this.logger.error('Failed to log into Revive XML-RPC API', error);
            throw error;
        }
    }

    private async ensureSession(): Promise<string | null> {
        if (!this.sessionId) {
            await this.login();
        }
        return this.sessionId;
    }

    async addAdvertiser(name: string, email: string): Promise<number> {
        const session = await this.ensureSession();
        const agencyId = Number(this.configService.get<string>('REVIVE_AGENCY_ID'));

        return this.callApi<number>(REVIVE_ADVERTISER_METHODS.ADD, [
            session,
            {
                agencyId,
                advertiserName: name,
                contactName: name,
                emailAddress: email,
            },
        ]);
    }

    async getAdvertiser(advertiserId: number): Promise<any> {
        const session = await this.ensureSession();

        return this.callApi<any>(REVIVE_ADVERTISER_METHODS.GETADVERTISER, [
            session,
            advertiserId,
        ]);
    }

    // CAMPAGINS
    async addCampaign(dto: { advertiserId: number | null | undefined, campaignName: string, startDate: Date, endDate?: Date | null }) {
        const sessionId = await this.ensureSession()

        try {
            const campaignId = await this.callApi<any>(REVIVE_CAMPAIGN_METHODS.ADDCAMPAIGN, [
                sessionId,
                {
                    advertiserId: dto.advertiserId,
                    campaignName: dto.campaignName,
                    startDate: dto.startDate,
                    ...(dto.endDate && {
                        endDate: dto.endDate,
                    }),
                }
            ])

            return campaignId;
        } catch (error) {
            console.log(error)
            throw new BadRequestException('Campaign not successfully Created')
        } finally {
            // await this.logout(sessionId);
        }
    }

    // GET CAMPAIGNS STATISTICS

    async getCampaignStatistics(campaignId: number, startDate: Date, endDate: Date): Promise<any> {
        const sessionId = await this.ensureSession();

        try {
            const rows = await this.callApi<any>(REVIVE_CAMPAIGN_METHODS.GET_CAMPAIGN_BANNER_STATISTICS, [
                sessionId,
                campaignId,
                startDate,
                endDate,
            ]);
            const totals = rows.reduce(
                (acc: { impressions: number; clicks: number }, row: any) => ({
                    impressions: acc.impressions + Number(row.impressions ?? 0),
                    clicks: acc.clicks + Number(row.clicks ?? 0),
                }),
                {
                    impressions: 0,
                    clicks: 0,
                },
            );

            return {
                impressions: totals.impressions,
                clicks: totals.clicks,
                crt: totals.impressions > 0 ? (totals.clicks / totals.impressions) * 100 : 0
            };
        } catch (error) {
            console.log(error)
            throw new BadRequestException('Failed to retrieve campaign statistics')
        }
    }

    // Banners
    async addBanner(dto: {
        campaignId: number;
        bannerName: string;
        imageFilename: string;
        imageContent: Buffer;
        destinationUrl: string;
        width: number,
        height: number
    }) {
        const sessionId = await this.ensureSession();

        console.log('imageContent length:', dto.imageContent?.length, 'isBuffer:', Buffer.isBuffer(dto.imageContent));

        try {
            const bannerId = await this.callApi<number>(
                REVIVE_CREATIVE_METHODS.ADD_BANNER,
                [
                    sessionId,
                    {
                        campaignId: dto.campaignId,
                        bannerName: dto.bannerName,
                        aImage: { filename: dto.imageFilename, content: dto.imageContent, },
                        storageType: 'web',
                        url: dto.destinationUrl,
                        weight: 1,
                        width: dto.width,
                        height: dto.height,
                        target: '_blank',
                        status: 0,
                    },
                ],
            );

            return bannerId;
        } catch (error) {
            this.logger.error('Failed to create Revive banner', error);

            throw new BadRequestException(
                'Banner not successfully created',
            );
        }
    }

    // PUBLISHERS
    async addPublisher(dto: {
        publisherName: string;
        contactName: string;
        emailAddress: string;
        website: string;
    }) {
        const sessionId = await this.ensureSession();

        const agencyId = Number(this.configService.get<string>('REVIVE_AGENCY_ID'));

        return this.callApi<number>(REVIVE_PUBLISHER_METHODS.ADD, [
            sessionId,
            {
                agencyId,
                publisherName: dto.publisherName,
                website: dto.website,
                contactName: dto.contactName,
                emailAddress: dto.emailAddress,
            },
        ]);
    }

    // Publishers
    async addAgency(dto: {
        agencyName: string;
        contactName: string;
        emailAddress: string;
        username: string;
        password: string;
        userEmail: string;
        language?: string;
        status?: number;
    }): Promise<number> {
        const sessionId = await this.ensureSession();

        try {
            const agencyId = await this.callApi<number>(
                REVIVE_AGENCY_METHODS.ADD,
                [
                    sessionId,
                    {
                        agencyName: dto.agencyName,
                        contactName: dto.contactName,
                        emailAddress: dto.emailAddress,
                        username: dto.username,
                        password: dto.password,
                        userEmail: dto.userEmail,
                        language: dto.language ?? 'en',
                        status: dto.status ?? 1,
                    },
                ],
            );

            this.logger.log(
                `Successfully created Revive agency: ${agencyId}`,
            );

            return agencyId;
        } catch (error) {
            this.logger.error(
                'Failed to create agency in Revive',
                error,
            );

            throw error;
        }
    }


    // ZONES
    async addZone(dto: {
        publisherId: number;
        zoneName: string;
        type: string;
        width: number;
        height: number;
        comments?: string;
    }): Promise<number> {
        const sessionId = await this.ensureSession();
        let zoneId: number
        try {

            zoneId = await this.callApi<number>(
                REVIVE_ZONE_METHODS.ADD,
                [
                    sessionId,
                    {
                        publisherId: dto.publisherId,
                        zoneName: dto.zoneName,
                        type: dto.type,
                        width: dto.width,
                        height: dto.height,
                        comments: dto.comments ?? '',
                    },
                ],
            );

            return zoneId;
        } catch (error) {
            this.logger.error(
                `Failed to configure zone for publisher ${dto.publisherId}`,
                error,
            );
            throw error;
        }
    }

    async getZone(zoneId: number): Promise<unknown> {
        const sessionId = await this.ensureSession();

        return this.callApi(
            REVIVE_ZONE_METHODS.GET,
            [sessionId, zoneId],
        );
    }

    async getZonesByPublisherId(
        publisherId: number,
    ): Promise<unknown[]> {
        const sessionId = await this.ensureSession();

        return this.callApi<unknown[]>(
            REVIVE_ZONE_METHODS.GET_LIST_BY_PUBLISHER_ID,
            [sessionId, publisherId],
        );
    }

    async modifyZone(dto: {
        zoneId: number;
        publisherId: number;
        zoneName: string;
        type: string;
        width: number;
        height: number;
        comments?: string;
    }): Promise<boolean> {
        const sessionId = await this.ensureSession();

        return this.callApi<boolean>(
            REVIVE_ZONE_METHODS.MODIFY,
            [
                sessionId,
                {
                    zoneId: dto.zoneId,
                    publisherId: dto.publisherId,
                    zoneName: dto.zoneName,
                    type: dto.type,
                    width: dto.width,
                    height: dto.height,
                    comments: dto.comments ?? '',
                },
            ],
        );
    }

    async deleteZone(zoneId: number): Promise<boolean> {
        const sessionId = await this.ensureSession();

        return this.callApi<boolean>(
            REVIVE_ZONE_METHODS.DELETE,
            [sessionId, zoneId],
        );
    }

    async linkBanner(
        zoneId: number,
        bannerId: number,
    ): Promise<boolean> {
        const sessionId = await this.ensureSession();

        return this.callApi<boolean>(
            REVIVE_ZONE_METHODS.LINK_BANNER,
            [sessionId, zoneId, bannerId],
        );
    }

    async unlinkBanner(
        zoneId: number,
        bannerId: number,
    ): Promise<boolean> {
        const sessionId = await this.ensureSession();

        return this.callApi<boolean>(
            REVIVE_ZONE_METHODS.UNLINK_BANNER,
            [sessionId, zoneId, bannerId],
        );
    }


    async linkCampaign(
        zoneId: number,
        campaignId: number,
    ): Promise<boolean> {
        const sessionId = await this.ensureSession();

        return this.callApi<boolean>(
            REVIVE_ZONE_METHODS.LINK_CAMPAIGN,
            [sessionId, zoneId, campaignId],
        );
    }


    async unlinkCampaign(
        zoneId: number,
        campaignId: number,
    ): Promise<boolean> {
        const sessionId = await this.ensureSession();

        return this.callApi<boolean>(
            REVIVE_ZONE_METHODS.UNLINK_CAMPAIGN,
            [sessionId, zoneId, campaignId],
        );
    }

    // LINKING CAMPAIGN TO BANNERS

    async linkCampaignToZone(zoneId: number, campaignId: number): Promise<boolean> {
        const sessionId = await this.ensureSession();

        console.log("campaign zone and campaign Id", zoneId, campaignId)

        try {
            return await this.callApi<boolean>(
                REVIVE_CAMPAIGN_METHODS.LINK_CAMPAIGN,
                [sessionId, zoneId, campaignId],
            );
        } catch (error) {
            this.logger.error(
                `Failed to link campaign ${campaignId} to zone ${zoneId}`,
                error,
            );
            throw error;
        }
    }

    async unlinkCampaignFromZone(zoneId: number, campaignId: number): Promise<boolean> {
        const sessionId = await this.ensureSession();
        try {
            return await this.callApi<boolean>(
                REVIVE_CAMPAIGN_METHODS.UNLINK_CAMPAIGN,
                [sessionId, zoneId, campaignId],
            );
        } catch (error) {
            this.logger.error(
                `Failed to unlink campaign ${campaignId} from zone ${zoneId}`,
                error,
            );
            throw error;
        }
    }

    // Generating Zone Tags
    async generateZoneTag(
        zoneId: number,
        codeType: string | undefined,
        params: {},
    ): Promise<unknown> {
        const sessionId = await this.login();

        try {
            const result = await this.callApi<string>(
                REVIVE_CAMPAIGN_METHODS.GENERATE_TAGS,
                [
                    sessionId,
                    zoneId,
                    codeType,
                    params ?? {},
                ],
            );

            if (typeof result !== 'string' || !result.trim()) {
                throw new Error('Revive returned an empty ad tag');
            }

            console.log(result)

            return result;
        } catch (error) {
            this.logger.error(
                `Failed to generate tag`,
                error,
            );
        }
    }

    async linkZoneToBanner(zoneId: number, bannerId: number): Promise<number> {
        const sessionId = await this.ensureSession();
        try {
            return await this.callApi<number>(
                REVIVE_BANNER_METHODS.LINK_BANNER,
                [sessionId, zoneId, bannerId],
            );
        } catch (error) {
            this.logger.error(
                `Failed to link zone ${zoneId} to banner ${bannerId}`,
                error,
            );
            throw error;
        }
    }

    async unlinkZoneFromBanner(zoneId: number, bannerId: number): Promise<number> {
        const sessionId = await this.ensureSession();
        try {
            return await this.callApi<number>(
                REVIVE_BANNER_METHODS.UNLINK_BANNER,
                [sessionId, zoneId, bannerId],
            );
        } catch (error) {
            this.logger.error(
                `Failed to unlink zone ${zoneId} from banner ${bannerId}`,
                error,
            );
            throw error;
        }
    }
}
