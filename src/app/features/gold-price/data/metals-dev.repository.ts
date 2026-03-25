import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { GoldPoint } from '../models/gold-price.models';
import type { MetalsDevTimeseriesResponse } from './metals-dev-api.types';
import { chunkUtcDateRange } from '../../../shared/utils/date-range.util';

const METALS_DEV_BASE = 'https://api.metals.dev/v1';
/** Metals.dev allows at most 30 days per timeseries request. */
const MAX_DAYS_PER_REQUEST = 30;

@Injectable({ providedIn: 'root' })
export class MetalsDevRepository {
  private readonly http = inject(HttpClient);

  /**
   * Daily gold (USD/troy oz in API), converted to `currency` using same-day FX when not USD.
   */
  async fetchGoldPoints(
    apiKey: string,
    start: string,
    end: string,
    currency: string
  ): Promise<GoldPoint[]> {
    const chunks = chunkUtcDateRange(start, end, MAX_DAYS_PER_REQUEST);
    const rows: GoldPoint[] = [];

    for (const chunk of chunks) {
      const params = new HttpParams()
        .set('api_key', apiKey)
        .set('start_date', chunk.start)
        .set('end_date', chunk.end);

      const res = await firstValueFrom(
        this.http.get<MetalsDevTimeseriesResponse>(`${METALS_DEV_BASE}/timeseries`, {
          params,
          headers: { Accept: 'application/json' }
        })
      );

      if (res.status !== 'success') {
        throw new Error(res.error_message ?? 'Metals.dev request failed.');
      }

      const rates = res.rates ?? {};
      for (const [date, day] of Object.entries(rates)) {
        const goldUsd = day.metals?.gold;
        if (typeof goldUsd !== 'number' || !Number.isFinite(goldUsd)) {
          continue;
        }

        let price = goldUsd;
        if (currency !== 'USD') {
          const usdPerUnit = day.currencies?.[currency];
          if (typeof usdPerUnit !== 'number' || usdPerUnit <= 0) {
            continue;
          }
          price = goldUsd / usdPerUnit;
        }

        rows.push({ date, price });
      }
    }

    const byDate = new Map<string, number>();
    for (const row of rows) {
      byDate.set(row.date, row.price);
    }

    return Array.from(byDate.entries())
      .map(([date, price]) => ({ date, price }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }
}
