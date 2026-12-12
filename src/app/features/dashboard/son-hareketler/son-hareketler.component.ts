import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslationService } from '../../../core/services/translation.service';
import { DashboardHareketDto } from '../../../shared/models/dashboard.model';
import { doldur, goreliZaman } from '../ortak/pano-gorunum';

/** Görünen projelerdeki son 10 hareket; bölüm yalnız `hareket-gecmisi` R ile gelir. */
@Component({
  selector: 'app-son-hareketler',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './son-hareketler.component.html',
  styleUrls: ['../ortak/pano.scss', './son-hareketler.component.scss'],
})
export class SonHareketlerComponent {
  private readonly translation = inject(TranslationService);

  readonly hareketler = input.required<DashboardHareketDto[]>();
  readonly simdi = input.required<Date>();

  protected t(anahtar: string): string {
    return this.translation.translate(`PANO.${anahtar}`);
  }

  protected readonly satirlar = computed(() => {
    const simdi = this.simdi();
    const dil = this.translation.currentLang() === 'en' ? 'en-GB' : 'tr-TR';
    const saat = new Intl.DateTimeFormat(dil, { hour: '2-digit', minute: '2-digit' });
    return this.hareketler().map((h, i) => {
      const z = goreliZaman(h.tarih, simdi);
      const tarih = new Date(h.tarih);
      return {
        id: h.id,
        projeNo: h.projeNo,
        islem: h.islem,
        ayrinti: h.referansMetni || h.aciklama || '',
        kullanici: h.kullaniciAdi,
        zaman: doldur(this.translation.translate(z.anahtar), z.sayi),
        saat: Number.isNaN(tarih.getTime()) ? '' : saat.format(tarih),
        // Noktalar sırayla dört tonda döner: akış okunur, renk anlam taşımaz.
        ton: (['yesil', 'mavi', 'mor', 'turuncu'] as const)[i % 4],
      };
    });
  });
}
