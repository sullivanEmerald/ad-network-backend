// // src/modules/ads/dto/feed-ad.dto.ts
// export class FeedAdDto {
//     type?: 'ad';
//     id?: string;
//     title?: string;
//     advertiserName?: string;
//     videoUrl?: string;
//     destinationUrl?: string;
//     duration?: number;
//     width?: number;
//     height?: number;
//     mimeType?: string;
//     tracking?: {
//         impression: string[];
//         start: string[];
//         firstQuartile: string[];
//         midpoint: string[];
//         thirdQuartile: string[];
//         complete: string[];
//         click: string[];
//     };
// }


export type FeedAdType = 'video' | 'image';

export class FeedAdTrackingDto {
    impression?: string[];
    start?: string[];
    firstQuartile?: string[];
    midpoint?: string[];
    thirdQuartile?: string[];
    complete?: string[];
    click?: string[];
}

export class FeedAdDto {
    type?: FeedAdType;
    id?: string;
    title?: string;
    advertiserName?: string;
    // video
    videoUrl?: string;
    duration?: number;
    mimeType?: string;
    // image
    imageUrl?: string;
    // common
    destinationUrl?: string;
    width?: number;
    height?: number;
    tracking?: FeedAdTrackingDto;
}