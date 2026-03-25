export interface GoldPoint {
  date: string;
  price: number;
}

export interface PriceStats {
  first: number;
  last: number;
  change: number;
  changePct: number;
  min: number;
  max: number;
}
