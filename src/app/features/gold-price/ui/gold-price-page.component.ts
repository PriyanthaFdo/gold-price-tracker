import { CommonModule, DecimalPipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { ThemeService } from '../../../core/services/theme.service';
import { GoldPriceStore } from '../state/gold-price.store';

@Component({
  selector: 'app-gold-price-page',
  imports: [CommonModule, ReactiveFormsModule, DecimalPipe],
  templateUrl: './gold-price-page.component.html',
  styleUrl: './gold-price-page.component.scss',
  providers: [GoldPriceStore]
})
export class GoldPricePageComponent {
  readonly theme = inject(ThemeService);
  readonly store = inject(GoldPriceStore);

  toggleTheme(): void {
    this.theme.toggle();
  }
}
