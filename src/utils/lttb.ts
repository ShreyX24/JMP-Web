/**
 * Largest-Triangle-Three-Buckets (LTTB) downsampling algorithm
 * Reduces the number of data points while preserving the visual shape of the data
 */

export interface Point {
  x: number;
  y: number;
  meta?: string;  // For storing fileName or other metadata
}

/**
 * Downsample data using LTTB algorithm
 * @param data - Array of points to downsample
 * @param threshold - Target number of points after downsampling
 * @returns Downsampled array of points
 */
export function lttb(data: Point[], threshold: number): Point[] {
  if (threshold >= data.length || threshold <= 2) {
    return data;
  }

  const sampled: Point[] = [];

  // Always include the first point
  sampled.push(data[0]);

  const bucketSize = (data.length - 2) / (threshold - 2);

  let a = 0;  // Index of previously selected point

  for (let i = 0; i < threshold - 2; i++) {
    // Calculate the average point for the next bucket (used for area calculation)
    const avgRangeStart = Math.floor((i + 1) * bucketSize) + 1;
    const avgRangeEnd = Math.min(Math.floor((i + 2) * bucketSize) + 1, data.length);
    const avgRangeLength = avgRangeEnd - avgRangeStart;

    let avgX = 0;
    let avgY = 0;

    for (let j = avgRangeStart; j < avgRangeEnd; j++) {
      avgX += data[j].x;
      avgY += data[j].y;
    }
    avgX /= avgRangeLength;
    avgY /= avgRangeLength;

    // Get the range for this bucket
    const rangeStart = Math.floor(i * bucketSize) + 1;
    const rangeEnd = Math.floor((i + 1) * bucketSize) + 1;

    // Point A (previously selected point)
    const pointA = data[a];

    // Find the point with the largest triangle area
    let maxArea = -1;
    let maxAreaIndex = rangeStart;

    for (let j = rangeStart; j < rangeEnd; j++) {
      // Calculate triangle area using cross product
      const area = Math.abs(
        (pointA.x - avgX) * (data[j].y - pointA.y) -
        (pointA.x - data[j].x) * (avgY - pointA.y)
      ) * 0.5;

      if (area > maxArea) {
        maxArea = area;
        maxAreaIndex = j;
      }
    }

    sampled.push(data[maxAreaIndex]);
    a = maxAreaIndex;
  }

  // Always include the last point
  sampled.push(data[data.length - 1]);

  return sampled;
}

/**
 * Downsample chart data (array of [x, y, meta] tuples)
 * @param data - Array of [x, y, meta] tuples
 * @param threshold - Target number of points
 * @returns Downsampled array
 */
export function lttbChartData(
  data: Array<[number, number, string]>,
  threshold: number
): Array<[number, number, string]> {
  if (data.length <= threshold) {
    return data;
  }

  const points: Point[] = data.map(([x, y, meta]) => ({ x, y, meta }));
  const sampled = lttb(points, threshold);

  return sampled.map(p => [p.x, p.y, p.meta || ''] as [number, number, string]);
}

/**
 * Downsample multiple series, preserving relative positions across series
 * Useful for temperature/frequency panels with 24 lines
 */
export function lttbMultipleSeries(
  seriesData: Array<Array<[number, number, string]>>,
  threshold: number
): Array<Array<[number, number, string]>> {
  // Find the series with the most points to use as the reference
  const maxLength = Math.max(...seriesData.map(s => s.length));

  if (maxLength <= threshold) {
    return seriesData;
  }

  // Use the first series (or the longest one) to determine which indices to keep
  const refSeries = seriesData.reduce((a, b) => a.length >= b.length ? a : b);
  const refPoints: Point[] = refSeries.map(([x, y]) => ({ x, y }));
  const sampledRef = lttb(refPoints, threshold);

  // Find the original indices of sampled points
  const sampledIndices = new Set<number>();
  sampledRef.forEach(sampledPoint => {
    for (let i = 0; i < refPoints.length; i++) {
      if (refPoints[i].x === sampledPoint.x && refPoints[i].y === sampledPoint.y) {
        sampledIndices.add(i);
        break;
      }
    }
  });

  // Apply same indices to all series
  return seriesData.map(series => {
    const result: Array<[number, number, string]> = [];
    series.forEach((point, index) => {
      if (sampledIndices.has(index)) {
        result.push(point);
      }
    });
    return result;
  });
}
