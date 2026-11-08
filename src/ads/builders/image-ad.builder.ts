
import { FeedAdDto } from '../dto/feed-ad.dto';

export function buildImageFeedAd(input: {
    bannerId: number;
    campaignId: number;
    zoneId: number;
    name: string;
    imageUrl: string;
    destinationUrl: string;
    width: number;
    height: number;
    deliveryBase: string;
}): FeedAdDto {
    const cb = `${Date.now()}${Math.floor(Math.random() * 1e6)}`;
    const { deliveryBase, bannerId, campaignId, zoneId } = input;

    return {
        type: 'image',
        id: String(bannerId),
        title: input.name,
        advertiserName: 'Custex',
        imageUrl: input.imageUrl,
        destinationUrl: input.destinationUrl ?? '',
        width: input.width,
        height: input.height,
        tracking: {
            impression: [
                `${deliveryBase}/lg.php?bannerid=${bannerId}&campaignid=${campaignId}&zoneid=${zoneId}&cb=${cb}`,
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