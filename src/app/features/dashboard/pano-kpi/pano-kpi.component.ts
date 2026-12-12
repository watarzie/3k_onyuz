import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Degisim, egilimYolu } from '../ortak/pano-gorunum';

export type KpiTonu = 'yesil' | 'mavi' | 'kirmizi' | 'turuncu' | 'mor';

/**
 * Pano KPI kartı (Trezo KPI kalıbı): etiket, büyük sayı, sağda yumuşak zeminli ikon; altta önceki döneme göre değişim
 * rozeti ve isteğe bağlı küçük eğilim çizgisi. Değişimin iyi mi kötü mü olduğu karta verilir (`artisIyi`): gecikme
 * artışı kırmızı, kapanan sandık artışı yeşildir.
 */
@Component({
  selector: 'app-pano-kpi',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './pano-kpi.component.html',
  styleUrls: ['../ortak/pano.scss', './pano-kpi.component.scss'],
})
export class PanoKpiComponent {
  readonly etiket = input.required<string>();
  readonly deger = input.required<number>();
  readonly ikon = input.required<string>();
  readonly ton = input<KpiTonu>('yesil');
  readonly yukleniyor = input(false);
  /** Kartın altındaki açıklama satırı (değişim yoksa ya da yanında). */
  readonly aciklama = input<string>('');
  readonly degisim = input<Degisim | null>(null);
  /** Değişimin karşılaştırıldığı dönem, ör. "geçen haftaya göre". */
  readonly karsilastirma = input<string>('');
  readonly artisIyi = input(true);
  readonly egilim = input<readonly number[]>([]);
  /** Ekran okuyucu için eğilim açıklaması. */
  readonly egilimEtiketi = input<string>('');

  protected readonly sayiMetni = computed(() => this.deger().toLocaleString('tr-TR'));

  protected readonly degisimTonu = computed(() => {
    const d = this.degisim();
    if (!d || d.yon === 'sabit') return 'notr';
    const iyi = (d.yon === 'artis') === this.artisIyi();
    return iyi ? 'iyi' : 'kotu';
  });

  protected readonly degisimIkonu = computed(() => {
    const d = this.degisim();
    if (!d || d.yon === 'sabit') return 'ri-subtract-line';
    return d.yon === 'artis' ? 'ri-arrow-right-up-line' : 'ri-arrow-right-down-line';
  });

  protected readonly degisimMetni = computed(() => {
    const d = this.degisim();
    if (!d) return '';
    if (d.yuzde !== null) return `%${d.yuzde}`;
    const isaret = d.fark > 0 ? '+' : d.fark < 0 ? '−' : '';
    return `${isaret}${Math.abs(d.fark).toLocaleString('tr-TR')}`;
  });

  protected readonly yol = computed(() => egilimYolu(this.egilim(), 120, 40));
  protected readonly gradyanKimligi = `pano-kpi-${Math.random().toString(36).slice(2, 9)}`;
}
