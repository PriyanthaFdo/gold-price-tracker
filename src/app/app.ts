import { CommonModule, DecimalPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';

interface GoldPoint {
  data: string;
  cena: number;
}

interface DateRange {
  start: string;
  end: string;
}

@Component({
  selector: 'app-root',
  imports: [CommonModule, ReactiveFormsModule, DecimalPipe],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {
  private readonly http = inject(HttpClient);
  private readonly apiBase = 'https://api.nbp.pl/api/cenyzlota';

  readonly maxDaysPerRequest = 367;
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly points = signal<GoldPoint[]>([]);
  readonly activeRange = signal<DateRange>(this.getDefaultRange());

  readonly startControl = new FormControl(this.activeRange().start, { nonNullable: true });
  readonly endControl = new FormControl(this.activeRange().end, { nonNullable: true });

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

    this.refreshData();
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

    const chunks = this.chunkDateRange(start, end, this.maxDaysPerRequest);
    Promise.all(
      chunks.map((chunk) => this.fetchChunk(chunk.start, chunk.end))
    )
      .then((responses) => {
        const merged = responses.flat().sort((a, b) => a.data.localeCompare(b.data));
        this.points.set(merged);
      })
      .catch(() => {
        this.error.set('Unable to load gold prices for this range. Please try a different date range.');
        this.points.set([]);
      })
      .finally(() => this.loading.set(false));
  }

  private fetchChunk(start: string, end: string): Promise<GoldPoint[]> {
    const url = `${this.apiBase}/${start}/${end}/?format=json`;
    return new Promise((resolve, reject) => {
      this.http.get<GoldPoint[]>(url).subscribe({
        next: (res) => resolve(res),
        error: () => reject(new Error('request_failed'))
      });
    });
  }

  private chunkDateRange(start: string, end: string, chunkDays: number): DateRange[] {
    const ranges: DateRange[] = [];
    let current = new Date(`${start}T00:00:00`);
    const endDate = new Date(`${end}T00:00:00`);

    while (current <= endDate) {
      const chunkEnd = new Date(current);
      chunkEnd.setDate(chunkEnd.getDate() + chunkDays - 1);
      if (chunkEnd > endDate) {
        chunkEnd.setTime(endDate.getTime());
      }

      ranges.push({
        start: this.toDateInput(current),
        end: this.toDateInput(chunkEnd)
      });

      current = new Date(chunkEnd);
      current.setDate(current.getDate() + 1);
    }

    return ranges;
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
    const start = new Date();
    start.setFullYear(start.getFullYear() - 1);

    return {
      start: this.toDateInput(start),
      end: this.toDateInput(end)
    };
  }

  private toDateInput(date: Date): string {
    return date.toISOString().slice(0, 10);
  }
}
