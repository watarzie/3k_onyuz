import {
  ChangeDetectionStrategy, Component, ElementRef, afterNextRender, computed, inject, input, output, viewChild,
} from '@angular/core';
import { ConfirmService } from '../../../core/services/confirm.service';
import { TranslationService } from '../../../core/services/translation.service';
import { TanimPenceresiDirective } from '../../directives/tanim-penceresi.directive';
import { SandikMalzemeListesiDto } from '../../models/sandik-malzeme.model';
import { TranslatePipe } from '../../pipes/translate.pipe';
import { SandikMalzemeleriComponent } from '../sandik-malzemeleri/sandik-malzemeleri.component';

/**
 * Sandık malzemeleri penceresi: {@link SandikMalzemeleriComponent}'i Trezo penceresinde açar. 3K sandık listesi ve
 * sandık detayı aynı pencereyi kullanır. Kaydedilmemiş değişiklik varken kapatma sorulur; kayıt sürerken kapanmaz.
 *
 * Klavye: açılışta odak pencerenin ilk alanına (liste henüz yükleniyorsa kapat düğmesine) gelir; Tab pencere içinde
 * döner, Esc kapatmayı ister, kapanınca odak pencereyi açan düğmeye döner ({@link TanimPenceresiDirective}).
 */
@Component({
  selector: 'app-sandik-malzemeleri-penceresi',
  standalone: true,
  imports: [TranslatePipe, TanimPenceresiDirective, SandikMalzemeleriComponent],
  templateUrl: './sandik-malzemeleri-penceresi.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SandikMalzemeleriPenceresiComponent {
  readonly sandikId = input.required<number>();
  readonly sandikNo = input('');
  readonly kapat = output<void>();
  readonly kaydedildi = output<SandikMalzemeListesiDto>();

  private readonly confirm = inject(ConfirmService);
  private readonly ts = inject(TranslationService);
  private readonly duzenleyici = viewChild(SandikMalzemeleriComponent);
  private readonly pencere = viewChild.required<ElementRef<HTMLElement>>('pencere');
  private readonly kapatDugmesi = viewChild.required<ElementRef<HTMLButtonElement>>('kapatDugmesi');
  /** Kapatma onayı açıkken ikinci Esc/tıklama yeni onay açmaz. */
  private soruluyor = false;

  /** Kayıt sürerken kapatma düğmeleri kapalıdır (kapatIste de kayıt sürerken bir şey yapmaz). */
  readonly kaydediliyor = computed(() => this.duzenleyici()?.kaydediliyor() ?? false);

  readonly altBaslik = computed(() => {
    const no = this.sandikNo().trim();
    const aciklama = this.ts.translate('SANDIK_MALZEME.ACIKLAMA');
    return no ? `${this.ts.translate('SANDIK_MALZEME.SANDIK').replace('{no}', no)} · ${aciklama}` : aciklama;
  });

  constructor() {
    afterNextRender(() => {
      const ilkAlan = this.pencere().nativeElement.querySelector<HTMLElement>(
        '.tz-modal__body input:not(:disabled), .tz-modal__body select:not(:disabled)');
      (ilkAlan ?? this.kapatDugmesi().nativeElement).focus();
    });
  }

  async kapatIste(): Promise<void> {
    const duzenleyici = this.duzenleyici();
    if (this.soruluyor || duzenleyici?.kaydediliyor()) return;
    if (duzenleyici?.degisti()) {
      this.soruluyor = true;
      try {
        const onay = await this.confirm.ask({
          title: this.ts.translate('SANDIK_MALZEME.KAYDEDILMEMIS_BASLIK'),
          message: this.ts.translate('SANDIK_MALZEME.KAYDEDILMEMIS_MESAJ'),
          confirmText: this.ts.translate('SANDIK_MALZEME.KAYDEDILMEMIS_DUGME'),
          cancelText: this.ts.translate('SANDIK_MALZEME.VAZGEC'),
          type: 'warning',
        });
        if (!onay) return;
      } finally {
        this.soruluyor = false;
      }
    }
    this.kapat.emit();
  }
}
