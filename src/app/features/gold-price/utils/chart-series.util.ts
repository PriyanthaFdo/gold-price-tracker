import type { GoldPoint, PriceStats } from '../models/gold-price.models';

export interface ChartPoint {
  x: number;
  y: number;
}

const CHART_WIDTH = 900;
const CHART_HEIGHT = 360;
const PADDING = { left: 24, right: 24, top: 16, bottom: 16 };

export function buildChartPoints(points: GoldPoint[]): ChartPoint[] {
  if (!points.length) {
    return [];
  }

  const min = Math.min(...points.map((point) => point.price));
  const max = Math.max(...points.map((point) => point.price));
  const yRange = max - min || 1;
  const xSpan = Math.max(points.length - 1, 1);

  return points.map((point, index) => {
    const x =
      PADDING.left +
      (index / xSpan) * (CHART_WIDTH - PADDING.left - PADDING.right);
    const y =
      PADDING.top +
      ((max - point.price) / yRange) * (CHART_HEIGHT - PADDING.top - PADDING.bottom);

    return { x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) };
  });
}

export function buildSvgPathD(chartPoints: ChartPoint[]): string {
  if (!chartPoints.length) {
    return '';
  }

  return chartPoints
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`)
    .join(' ');
}

export function yAxisLabelsFromStats(stats: PriceStats): string[] {
  const step = (stats.max - stats.min) / 4 || 1;
  return [0, 1, 2, 3, 4].map((i) => (stats.max - i * step).toFixed(2));
}
