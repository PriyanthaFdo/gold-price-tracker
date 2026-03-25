import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { GoldPoint } from '../models/gold-price.models';
import type { MetalsDevTimeseriesResponse } from './metals-dev-api.types';
import { chunkUtcDateRange } from '../../../shared/utils/date-range.util';

const METALS_DEV_BASE = 'https://api.metals.dev/v1';
const NBP_GOLD_BASE = 'https://api.nbp.pl/api/cenyzlota';
/** Metals.dev allows at most 30 days per timeseries request. */
const MAX_DAYS_PER_REQUEST = 30;
/** Gold API and Metals.dev use USD per troy ounce (toz). */
const GRAMS_PER_TROY_OUNCE = 31.1034768;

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
    const targetCurrency = currency.trim().toUpperCase();

    for (const chunk of chunks) {
      try {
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
          if (targetCurrency !== 'USD') {
            const usdPerUnit = day.currencies?.[targetCurrency];
            if (typeof usdPerUnit !== 'number' || usdPerUnit <= 0) {
              continue;
            }
            price = goldUsd / usdPerUnit;
          }

          rows.push({ date, price });
        }
      } catch {
        // Keyless free fallback: NBP gold prices (PLN/gram) for the same date window,
        // then convert PLN/oz -> selected currency/oz using Metals.dev `/latest` FX.
        const fx = await this.fetchUsdPerUnitMapFromMetalsLatest(apiKey, targetCurrency);

        const nbpPoints = await this.fetchNbpGoldPlnPerGram(chunk.start, chunk.end);
        const usdPerPln = fx['PLN'];

        if (typeof usdPerPln !== 'number' || !Number.isFinite(usdPerPln) || usdPerPln <= 0) {
          throw new Error('NBP fallback: Metals.dev latest missing PLN FX rate.');
        }

        const usdPerUnitTarget = targetCurrency === 'USD' ? 1 : fx[targetCurrency];
        if (targetCurrency !== 'USD' && (typeof usdPerUnitTarget !== 'number' || usdPerUnitTarget <= 0)) {
          throw new Error(`NBP fallback: Metals.dev latest missing FX rate for ${targetCurrency}.`);
        }

        for (const point of nbpPoints) {
          const plnPerTroyOz = point.cena * GRAMS_PER_TROY_OUNCE;
          const usdPerTroyOz = plnPerTroyOz * usdPerPln;
          const price = targetCurrency === 'USD' ? usdPerTroyOz : usdPerTroyOz / usdPerUnitTarget;
          rows.push({ date: point.data, price });
        }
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

  /**
   * Returns Metals.dev `/latest` FX rates needed by NBP fallback:
   * - PLN (always) to convert NBP PLN/oz -> USD/oz
   * - selected currency (unless USD) to convert USD/oz -> target currency/oz
   */
  private async fetchUsdPerUnitMapFromMetalsLatest(
    apiKey: string,
    targetCurrency: string
  ): Promise<Record<string, number>> {
    const params = new HttpParams()
      .set('api_key', apiKey)
      .set('currency', 'USD')
      .set('unit', 'toz');

    const res = await firstValueFrom(
      this.http.get<any>(`${METALS_DEV_BASE}/latest`, { params, headers: { Accept: 'application/json' } })
    );

    if (res?.status !== 'success') {
      throw new Error(res?.error_message ?? 'Metals.dev latest failed.');
    }

    const currencies = res?.currencies ?? {};
    const needed: string[] = ['PLN'];
    if (targetCurrency !== 'USD') {
      needed.push(targetCurrency);
    }

    const out: Record<string, number> = {};
    for (const code of needed) {
      const v = currencies?.[code];
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        out[code] = v;
      }
    }

    return out;
  }

  private async fetchNbpGoldPlnPerGram(start: string, end: string): Promise<Array<{ data: string; cena: number }>> {
    const url = `${NBP_GOLD_BASE}/${start}/${end}/?format=json`;
    const res = await firstValueFrom(
      this.http.get<Array<{ data: string; cena: number }>>(url, { headers: { Accept: 'application/json' } })
    );
    return res;
  }
}
