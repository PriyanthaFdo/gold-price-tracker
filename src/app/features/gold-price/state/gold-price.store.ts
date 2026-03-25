import { Injectable, computed, inject, signal } from '@angular/core';
import { FormControl } from '@angular/forms';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';
import { MetalsDevRepository } from '../data/metals-dev.repository';
import type { GoldPoint, PriceStats } from '../models/gold-price.models';
import {
  defaultLastDaysUtcRange,
  minIsoDate,
  utcYesterdayIso,
  type DateRange
} from '../../../shared/utils/date-range.util';
import { buildChartPoints, buildSvgPathD, yAxisLabelsFromStats } from '../utils/chart-series.util';
import { CURRENCY_OPTIONS, GOLD_CHART_DEFAULT_RANGE_DAYS } from './gold-price.constants';

/**
 * Feature state + orchestration (similar to a lean Bloc / ViewModel for this screen).
 */
@Injectable()
export class GoldPriceStore {
  private readonly repository = inject(MetalsDevRepository);

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly points = signal<GoldPoint[]>([]);
  readonly activeRange = signal<DateRange>(defaultLastDaysUtcRange(GOLD_CHART_DEFAULT_RANGE_DAYS));

  readonly currencyOptions = CURRENCY_OPTIONS;

  readonly startControl = new FormControl(this.activeRange().start, { nonNullable: true });
  readonly endControl = new FormControl(this.activeRange().end, { nonNullable: true });
  readonly currencyControl = new FormControl('LKR', { nonNullable: true });

  readonly chartPoints = computed(() => buildChartPoints(this.points()));
  readonly chartPath = computed(() => buildSvgPathD(this.chartPoints()));

  readonly stats = computed((): PriceStats | null => {
    const points = this.points();
    if (!points.length) {
      return null;
    }

    const first = points[0]!.price;
    const last = points[points.length - 1]!.price;
    const change = last - first;
    const changePct = first === 0 ? 0 : (change / first) * 100;
    const min = Math.min(...points.map((p) => p.price));
    const max = Math.max(...points.map((p) => p.price));

    return { first, last, change, changePct, min, max };
  });

  readonly yAxisLabels = computed(() => {
    const stats = this.stats();
    return stats ? yAxisLabelsFromStats(stats) : [];
  });

  constructor() {
    this.startControl.valueChanges
      .pipe(debounceTime(250), distinctUntilChanged())
      .subscribe(() => this.refresh());

    this.endControl.valueChanges
      .pipe(debounceTime(250), distinctUntilChanged())
      .subscribe(() => this.refresh());

    this.currencyControl.valueChanges
      .pipe(debounceTime(250), distinctUntilChanged())
      .subscribe(() => this.refresh());

    this.refresh();
  }

  refresh(): void {
    const start = this.startControl.value;
    const end = this.endControl.value;

    if (!start || !end) {
      this.error.set('Please select both start and end dates.');
      this.points.set([]);
      return;
    }

    if (start > end) {
      this.error.set('Start date must be earlier than end date.');
      this.points.set([]);
      return;
    }

    this.loading.set(true);
    this.error.set(null);
    this.activeRange.set({ start, end });

    const accessKey = environment.metalsApiKey?.trim();
    if (!accessKey) {
      this.error.set(
        'Set your Metals.dev API key in src/environments/environment.secrets.ts (metalsApiKey).'
      );
      this.points.set([]);
      this.loading.set(false);
      return;
    }

    const apiEnd = minIsoDate(end, utcYesterdayIso());
    const apiStart = start > apiEnd ? apiEnd : start;
    const currency = this.currencyControl.value.trim().toUpperCase();

    this.repository
      .fetchGoldPoints(accessKey, apiStart, apiEnd, currency)
      .then((series) => {
        const filtered = series.filter((p) => p.date >= start && p.date <= end);
        this.points.set(filtered);
      })
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : 'Unable to load gold prices.';
        this.error.set(msg);
        this.points.set([]);
      })
      .finally(() => this.loading.set(false));
  }
}
