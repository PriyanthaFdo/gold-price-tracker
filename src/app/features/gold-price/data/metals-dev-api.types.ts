export interface MetalsDevDayRate {
  date: string;
  metals?: { gold?: number };
  currencies?: Record<string, number>;
}

export interface MetalsDevTimeseriesResponse {
  status: 'success' | 'failure';
  currency?: string;
  unit?: string;
  rates?: Record<string, MetalsDevDayRate>;
  error_code?: number;
  error_message?: string;
}
