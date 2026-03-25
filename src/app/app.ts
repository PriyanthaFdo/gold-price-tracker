import { CommonModule, DecimalPipe, DOCUMENT } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { firstValueFrom } from 'rxjs';
import { environment } from '../environments/environment';

interface GoldPoint {
  data: string;
  cena: number;
}

interface DateRange {
  start: string;
  end: string;
}

interface MetalsDevDayRate {
  date: string;
  metals?: { gold?: number };
  currencies?: Record<string, number>;
}

interface MetalsDevTimeseriesResponse {
  status: 'success' | 'failure';
  currency?: string;
  unit?: string;
  rates?: Record<string, MetalsDevDayRate>;
  error_code?: number;
  error_message?: string;
}

@Component({
  selector: 'app-root',
  imports: [CommonModule, ReactiveFormsModule, DecimalPipe],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {
  private readonly http = inject(HttpClient);
  private readonly document = inject(DOCUMENT);
  private readonly metalsDevApiBase = 'https://api.metals.dev/v1';
  /** Metals.dev timeseries allows at most 30 days per request. */
  private readonly maxDaysPerTimeseriesRequest = 30;
  private readonly themeStorageKey = 'theme-preference';

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly points = signal<GoldPoint[]>([]);
  readonly activeRange = signal<DateRange>(this.getDefaultRange());
  readonly theme = signal<'light' | 'dark'>(this.getInitialTheme());

  readonly currencyOptions = [
    { code: 'LKR', label: 'LKR — Sri Lankan Rupee' },
    { code: 'USD', label: 'USD — US Dollar' },
    { code: 'EUR', label: 'EUR — Euro' },
    { code: 'GBP', label: 'GBP — British Pound' },
    { code: 'INR', label: 'INR — Indian Rupee' },
    { code: 'AUD', label: 'AUD — Australian Dollar' },
    { code: 'CAD', label: 'CAD — Canadian Dollar' },
    { code: 'JPY', label: 'JPY — Japanese Yen' },
    { code: 'CHF', label: 'CHF — Swiss Franc' }
  ] as const;

  readonly startControl = new FormControl(this.activeRange().start, { nonNullable: true });
  readonly endControl = new FormControl(this.activeRange().end, { nonNullable: true });
  readonly currencyControl = new FormControl('LKR', { nonNullable: true });
  readonly isDarkTheme = computed(() => this.theme() === 'dark');

  readonly chartPoints = computed(() => this.createChartPoints(this.points()));
  readonly chartPath = computed(() => {
    const points = this.chartPoints();
    if (!points.length) {
      return '';
    }

    return points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');
  });

  readonly stats = computed(() => {
    const points = this.points();
    if (!points.length) {
      return null;
    }

    const first = points[0]!.cena;
    const last = points[points.length - 1]!.cena;
    const change = last - first;
    const changePct = first === 0 ? 0 : (change / first) * 100;
    const min = Math.min(...points.map((point) => point.cena));
    const max = Math.max(...points.map((point) => point.cena));

    return { first, last, change, changePct, min, max };
  });

  constructor() {
    this.applyTheme(this.theme());

    this.startControl.valueChanges
      .pipe(
        debounceTime(250),
        distinctUntilChanged()
      )
      .subscribe(() => this.refreshData());

    this.endControl.valueChanges
      .pipe(
        debounceTime(250),
        distinctUntilChanged()
      )
      .subscribe(() => this.refreshData());

    this.currencyControl.valueChanges
      .pipe(
        debounceTime(250),
        distinctUntilChanged()
      )
      .subscribe(() => this.refreshData());

    this.refreshData();
  }

  toggleTheme(): void {
    const nextTheme = this.theme() === 'dark' ? 'light' : 'dark';
    this.theme.set(nextTheme);
    this.applyTheme(nextTheme);
  }

  readonly yAxisLabels = computed(() => {
    const stats = this.stats();
    if (!stats) {
      return [];
    }

    const step = (stats.max - stats.min) / 4 || 1;
    return [0, 1, 2, 3, 4].map((i) => (stats.max - i * step).toFixed(2));
  });

  refreshData(): void {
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
      this.error.set('Set your Metals.dev API key in src/environments/environment.ts (metalsApiKey).');
      this.points.set([]);
      this.loading.set(false);
      return;
    }

    const apiEnd = this.minDate(end, this.yesterdayDateString());
    const apiStart = start > apiEnd ? apiEnd : start;

    this.fetchMetalsSeries(accessKey, apiStart, apiEnd, this.currencyControl.value.trim().toUpperCase())
      .then((series) => {
        const filtered = series.filter((point) => point.data >= start && point.data <= end);
        this.points.set(filtered);
      })
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : 'Unable to load gold prices.';
        this.error.set(msg);
        this.points.set([]);
      })
      .finally(() => this.loading.set(false));
  }

  private async fetchMetalsSeries(
    accessKey: string,
    start: string,
    end: string,
    currency: string
  ): Promise<GoldPoint[]> {
    const chunks = this.chunkDateRange(start, end, this.maxDaysPerTimeseriesRequest);
    const rows: GoldPoint[] = [];

    for (const chunk of chunks) {
      const params = new HttpParams()
        .set('api_key', accessKey)
        .set('start_date', chunk.start)
        .set('end_date', chunk.end);

      const res = await firstValueFrom(
        this.http.get<MetalsDevTimeseriesResponse>(`${this.metalsDevApiBase}/timeseries`, {
          params,
          headers: { Accept: 'application/json' }
        })
      );

      if (res.status !== 'success') {
        const msg = res.error_message ?? 'Metals.dev request failed.';
        throw new Error(msg);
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

        rows.push({ data: date, cena: price });
      }
    }

    const byDate = new Map<string, number>();
    for (const row of rows) {
      byDate.set(row.data, row.cena);
    }

    return Array.from(byDate.entries())
      .map(([data, cena]) => ({ data, cena }))
      .sort((a, b) => a.data.localeCompare(b.data));
  }

  private chunkDateRange(start: string, end: string, chunkDays: number): DateRange[] {
    const ranges: DateRange[] = [];
    let current = new Date(`${start}T00:00:00Z`);
    const endDate = new Date(`${end}T00:00:00Z`);

    while (current <= endDate) {
      const chunkEnd = new Date(current);
      chunkEnd.setUTCDate(chunkEnd.getUTCDate() + chunkDays - 1);
      if (chunkEnd > endDate) {
        chunkEnd.setTime(endDate.getTime());
      }

      ranges.push({
        start: this.toDateInputUtc(current),
        end: this.toDateInputUtc(chunkEnd)
      });

      current = new Date(chunkEnd);
      current.setUTCDate(current.getUTCDate() + 1);
    }

    return ranges;
  }

  private yesterdayDateString(): string {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - 1);
    return this.toDateInputUtc(d);
  }

  private minDate(a: string, b: string): string {
    return a < b ? a : b;
  }

  private toDateInputUtc(date: Date): string {
    const y = date.getUTCFullYear();
    const m = String(date.getUTCMonth() + 1).padStart(2, '0');
    const day = String(date.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  private createChartPoints(points: GoldPoint[]): Array<{ x: number; y: number }> {
    if (!points.length) {
      return [];
    }

    const width = 900;
    const height = 360;
    const padding = { left: 24, right: 24, top: 16, bottom: 16 };

    const min = Math.min(...points.map((point) => point.cena));
    const max = Math.max(...points.map((point) => point.cena));
    const yRange = max - min || 1;
    const xSpan = Math.max(points.length - 1, 1);

    return points.map((point, index) => {
      const x = padding.left + (index / xSpan) * (width - padding.left - padding.right);
      const y =
        padding.top +
        ((max - point.cena) / yRange) * (height - padding.top - padding.bottom);

      return { x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) };
    });
  }

  private getDefaultRange(): DateRange {
    const end = new Date();
    const start = new Date(end);
    start.setUTCDate(start.getUTCDate() - 30);

    return {
      start: this.toDateInput(start),
      end: this.toDateInput(end)
    };
  }

  private toDateInput(date: Date): string {
    return date.toISOString().slice(0, 10);
  }

  private getInitialTheme(): 'light' | 'dark' {
    const storedTheme = localStorage.getItem(this.themeStorageKey);
    if (storedTheme === 'dark' || storedTheme === 'light') {
      return storedTheme;
    }

    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  private applyTheme(theme: 'light' | 'dark'): void {
    this.document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(this.themeStorageKey, theme);
  }
}
