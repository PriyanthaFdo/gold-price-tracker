import { Component } from '@angular/core';
import { GoldPricePageComponent } from './features/gold-price/ui/gold-price-page.component';

@Component({
  selector: 'app-root',
  imports: [GoldPricePageComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {}
