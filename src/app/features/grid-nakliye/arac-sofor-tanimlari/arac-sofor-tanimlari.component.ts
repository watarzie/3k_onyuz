import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { TranslationService } from '../../../core/services/translation.service';
import { BreadcrumbComponent } from '../../../shared/components/breadcrumb/breadcrumb.component';
import { ReadOnlyBannerComponent } from '../../../shared/components/readonly-banner/readonly-banner.component';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import { AracListesiComponent } from '../arac-listesi/arac-listesi.component';
import { SoforListesiComponent } from '../sofor-listesi/sofor-listesi.component';

export type AracSoforSekmesi = 'araclar' | 'soforler';

/**
 * Araç ve Şoför Tanımları (rota /arac-sofor, arac-sofor-tanimlari): tek sayfada iki sekme. R ekranı ve listeleri
 * görür (salt okunur şerit çıkar); W ekler, düzenler, pasife alır/aktif eder ve pasif şoförün kimliğini siler.
 * Her sekme kendi listesini sunucudan sayfalı çeker; sekme değişince öteki sekmenin süzgeci sıfırlanır.
 */
@Component({
  selector: 'app-arac-sofor-tanimlari',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BreadcrumbComponent, ReadOnlyBannerComponent, TranslatePipe, AracListesiComponent, SoforListesiComponent],
  templateUrl: './arac-sofor-tanimlari.component.html',
  styleUrl: './arac-sofor-tanimlari.component.scss',
})
export class AracSoforTanimlariComponent {
  private readonly translation = inject(TranslationService);
  readonly izin = YETKI.GRID_NAKLIYE;

  readonly sekme = signal<AracSoforSekmesi>('araclar');

  /** Dil değişince yeniden çevrilir (çeviri servisi seçili dili sinyalden okur). */
  readonly breadcrumb = computed(() => [
    { label: this.translation.translate('COMMON.DASHBOARD'), link: '/dashboard' },
    { label: this.translation.translate('MENU.ARAC_SOFOR_TANIMLARI') },
  ]);

  sekmeDegistir(sekme: AracSoforSekmesi): void {
    this.sekme.set(sekme);
  }
}
