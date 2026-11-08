// src/modules/ads/dto/feed-ad.dto.ts
export class FeedAdDto {
    type?: 'ad';
    id?: string;
    title?: string;
    advertiserName?: string;
    videoUrl?: string;
    destinationUrl?: string;
    duration?: number;
    width?: number;
    height?: number;
    mimeType?: string;
    tracking?: {
        impression: string[];
        start: string[];
        firstQuartile: string[];
        midpoint: string[];
        thirdQuartile: string[];
        complete: string[];
        click: string[];
    };
}