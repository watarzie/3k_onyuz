import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslationService } from '../../../core/services/translation.service';
import { DashboardOnayOzetiDto } from '../../../shared/models/dashboard.model';
import { doldur, goreliZaman } from '../ortak/pano-gorunum';

/**
 * Kullanıcının kararını bekleyen onaylar (en uzun bekleyen 5) ve kendi bekleyen talepleri. Sunucu Finans/Ambalaj
 * onaylarını bu bölüme hiç koymaz; bölüm yalnız `islem-onay-merkezi` R ile gelir, bağlantı da aynı ekrana gider.
 */
@Component({
  selector: 'app-bekleyen-islerim',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './bekleyen-islerim.component.html',
  styleUrls: ['../ortak/pano.scss', './bekleyen-islerim.component.scss'],
})
export class BekleyenIslerimComponent {
  private readonly translation = inject(TranslationService);

  readonly onaylar = input.required<DashboardOnayOzetiDto>();
  /** Göreli zaman hesabının referansı (sunucunun yanıt zamanı). */
  readonly simdi = input.required<Date>();

  protected t(anahtar: string): string {
    return this.translation.translate(`PANO.${anahtar}`);
  }

  protected readonly kayitlar = computed(() => {
    const simdi = this.simdi();
    return this.onaylar().ilkKayitlar.map((k) => {
      const z = goreliZaman(k.olusturulmaTarihi, simdi);
      const gun = (simdi.getTime() - new Date(k.olusturulmaTarihi).getTime()) / 86400000;
      return {
        id: k.id,
        aciklama: k.islemAciklamasi,
        talepEden: k.talepEdenKisi,
        bekleme: doldur(this.translation.translate(z.anahtar), z.sayi),
        // İki günden uzun bekleyen onay turuncu: karar verilmeyen iş akışı durdurur.
        uzunBekliyor: gun >= 2,
      };
    });
  });

  protected readonly kalan = computed(() => Math.max(0, this.onaylar().bekleyenSayisi - this.kayitlar().length));

  protected doldur = doldur;
}
