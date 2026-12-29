import { Component, OnInit, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { PortfolioStoreService } from './services/portfolio-store.service';
import { SpinnerComponent } from './components/skeleton/skeleton.component';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, SpinnerComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App implements OnInit {
  readonly store = inject(PortfolioStoreService);

  ngOnInit(): void {
    void this.store.inicializarApp();
  }
}
