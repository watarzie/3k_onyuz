import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { TranslationService } from '../../../core/services/translation.service';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import { GridGorunum } from '../ortak/grid-sandik-gorunumu';

/**
 * Grid modülü açılırken (adreste görünüm yokken) sayfanın içinde gösterilen seçim: Liste (ürün tablosu) ya da Sandık
 * (sandık kartları). Seçim hatırlanmaz; ekran her açılışta sorar. Yalnız seçimi bildirir, gezinme sayfadadır.
 */
@Component({
  selector: 'app-grid-gorunum-secici',
  standalone: true,
  imports: [TranslatePipe],
  templateUrl: './grid-gorunum-secici.component.html',
  styleUrl: './grid-gorunum-secici.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GridGorunumSeciciComponent {
  private readonly ts = inject(TranslationService);

  /** Listede görünecek Grid satırı sayısı. */
  readonly urunSayisi = input(0);
  /** Projenin sandık kaydı sayısı. */
  readonly sandikSayisi = input(0);
  readonly yukleniyor = input(false);
  readonly secildi = output<GridGorunum>();

  readonly urunMetni = computed(() =>
    this.ts.translate('GRID_GORUNUM.URUN_SAYISI').replace('{n}', String(this.urunSayisi())));
  readonly sandikMetni = computed(() =>
    this.ts.translate('GRID_GORUNUM.SANDIK_SAYISI').replace('{n}', String(this.sandikSayisi())));

  sec(gorunum: GridGorunum): void {
    this.secildi.emit(gorunum);
  }
}
