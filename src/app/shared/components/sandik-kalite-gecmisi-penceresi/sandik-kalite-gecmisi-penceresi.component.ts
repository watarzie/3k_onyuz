import {
  ChangeDetectionStrategy, Component, ElementRef, afterNextRender, computed, inject, input, output, viewChild,
} from '@angular/core';
import { TranslationService } from '../../../core/services/translation.service';
import { TanimPenceresiDirective } from '../../directives/tanim-penceresi.directive';
import { TranslatePipe } from '../../pipes/translate.pipe';
import { SandikKaliteGecmisiComponent } from '../sandik-kalite-gecmisi/sandik-kalite-gecmisi.component';

/**
 * Sandık kalite onay geçmişi penceresi: {@link SandikKaliteGecmisiComponent}'i Trezo penceresinde açar. Salt okunurdur;
 * kaydedilecek bir şey olmadığı için Esc, arka plan ve Kapat düğmesi sormadan kapatır.
 *
 * Klavye: açılışta odak kapat düğmesine gelir; Tab pencere içinde döner, kapanınca odak pencereyi açan düğmeye döner
 * ({@link TanimPenceresiDirective}).
 */
@Component({
  selector: 'app-sandik-kalite-gecmisi-penceresi',
  standalone: true,
  imports: [TranslatePipe, TanimPenceresiDirective, SandikKaliteGecmisiComponent],
  templateUrl: './sandik-kalite-gecmisi-penceresi.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SandikKaliteGecmisiPenceresiComponent {
  readonly sandikId = input.required<number>();
  readonly sandikNo = input('');
  readonly kapat = output<void>();

  private readonly ts = inject(TranslationService);
  private readonly kapatDugmesi = viewChild.required<ElementRef<HTMLButtonElement>>('kapatDugmesi');

  readonly altBaslik = computed(() => {
    const no = this.sandikNo().trim();
    const aciklama = this.ts.translate('SANDIK_KALITE_GECMISI.ACIKLAMA');
    return no
      ? `${this.ts.translate('SANDIK_KALITE_GECMISI.SANDIK').replace('{no}', no)} · ${aciklama}`
      : aciklama;
  });

  constructor() {
    afterNextRender(() => this.kapatDugmesi().nativeElement.focus());
  }
}
