export const WILDCARD = -1;

export const zoneAcceptsSize = (
    zone: { width: number; height: number },
    creative: { width: number; height: number },
) =>
    (zone.width === WILDCARD || zone.width === creative.width) &&
    (zone.height === WILDCARD || zone.height === creative.height);

export const uniqueSizePairs = (
    creatives: { width?: number; height?: number }[],
) => [
        ...new Map(
            creatives
                .filter(
                    (creative): creative is { width: number; height: number } =>
                        typeof creative.width === 'number' &&
                        typeof creative.height === 'number',
                )
                .map((creative) => [
                    `${creative.width}x${creative.height}`,
                    { width: creative.width, height: creative.height },
                ]),
        ).values(),
    ];

// Mongo conditions: a zone fits a size if each dimension is that size OR the wildcard
export const zoneSizeConditions = (pairs: { width: number; height: number }[]) =>
    pairs.map(({ width, height }) => ({
        $and: [{ width: { $in: [width, WILDCARD] } }, { height: { $in: [height, WILDCARD] } }],
    }));

// When listing campaigns for a zone: only filter on the dimensions the zone fixes
export const creativeFilterForZone = (zone: { width: number; height: number }) => {
    const filter: { width?: number; height?: number } = {};
    if (zone.width !== WILDCARD) filter.width = Number(zone.width);
    if (zone.height !== WILDCARD) filter.height = Number(zone.height);
    return filter;
};