// src/modules/ads/vast-parser.service.ts
import { Injectable, Logger } from '@nestjs/common';
import { XMLParser } from 'fast-xml-parser';
import { FeedAdDto } from './dto/feed-ad.dto';

@Injectable()
export class VastParserService {
  private readonly logger = new Logger(VastParserService.name);
  private readonly parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '',
    isArray: (name) =>
      ['Impression', 'Tracking', 'MediaFile', 'ClickThrough', 'ClickTracking'].includes(name),
  });

  parse(vastXml: string): FeedAdDto | null {
    try {
      const parsed = this.parser.parse(vastXml);
      const adNode = parsed?.VAST?.Ad;
      if (!adNode) return null;

      const ad = Array.isArray(adNode) ? adNode[0] : adNode;
      const inline = ad?.InLine;
      if (!inline) return null;

      const creativeNode = inline.Creatives?.Creative;
      const creative = Array.isArray(creativeNode) ? creativeNode[0] : creativeNode;
      const linear = creative?.Linear;
      if (!linear) return null;

      const duration = this.parseDuration(linear.Duration);

      const mediaFiles = linear.MediaFiles?.MediaFile || [];
      const mediaFile = Array.isArray(mediaFiles) ? mediaFiles[0] : mediaFiles;
      const videoUrl =
        typeof mediaFile === 'string'
          ? mediaFile
          : mediaFile?.['#text'] || mediaFile;

      if (!videoUrl) return null;

      const clickThrough = linear.VideoClicks?.ClickThrough;
      const destinationUrl = Array.isArray(clickThrough)
        ? clickThrough[0]?.['#text'] || clickThrough[0]
        : clickThrough?.['#text'] || clickThrough || '';

      const trackingEvents = linear.TrackingEvents?.Tracking || [];
      const getTracking = (event: string): string[] =>
        (Array.isArray(trackingEvents) ? trackingEvents : [trackingEvents])
          .filter((t: any) => t?.event === event)
          .map((t: any) => t?.['#text'] || t)
          .filter(Boolean);

      const impressions = inline.Impression || [];
      const impressionUrls = (Array.isArray(impressions) ? impressions : [impressions])
        .map((i: any) => i?.['#text'] || i)
        .filter(Boolean);

      const clickTrackings = linear.VideoClicks?.ClickTracking || [];
      const clickUrls = (Array.isArray(clickTrackings) ? clickTrackings : [clickTrackings])
        .map((c: any) => c?.['#text'] || c)
        .filter(Boolean);

      return {
        type: 'video',
        id: String(ad.id || creative?.id || `ad_${Date.now()}`),
        title: inline.AdTitle?.['#text'] || inline.AdTitle || undefined,
        advertiserName: inline.AdSystem?.['#text'] || inline.AdSystem || undefined,
        videoUrl,
        destinationUrl,
        duration,
        width: mediaFile?.width ? Number(mediaFile.width) : undefined,
        height: mediaFile?.height ? Number(mediaFile.height) : undefined,
        mimeType: mediaFile?.type || 'video/mp4',
        tracking: {
          impression: impressionUrls,
          start: getTracking('start'),
          firstQuartile: getTracking('firstQuartile'),
          midpoint: getTracking('midpoint'),
          thirdQuartile: getTracking('thirdQuartile'),
          complete: getTracking('complete'),
          click: clickUrls,
        },
      };
    } catch (error) {
      this.logger.error('VAST parse failed', error);
      return null;
    }
  }

  private parseDuration(duration: string | number): number {
    if (typeof duration === 'number') return duration;
    if (!duration) return 0;

    const parts = String(duration).split(':').map(Number);
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    return Number(duration) || 0;
  }
}