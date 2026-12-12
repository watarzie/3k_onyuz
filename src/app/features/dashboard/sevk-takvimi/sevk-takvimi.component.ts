import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PermissionService } from '../../../core/services/permission.service';
import { TranslationService } from '../../../core/services/translation.service';
import { PROJE_TIPI_BAGLAMLARI } from '../../../core/constants/proje-tipi';
import { ProjeTipi } from '../../../core/constants/enums';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { DashboardSevkTakvimiDto } from '../../../shared/models/dashboard.model';
import { doldur, hazirlikTonu, hazirlikYuzdesi, sevkZamanlamasi, Ton } from '../ortak/pano-gorunum';

interface SevkSatiri {
  projeId: number;
  projeNo: string;
  musteri: string;
  tipAdi: string;
  tip: ProjeTipi;
  tarih: string;
  zamanTonu: Ton;
  zamanMetni: string;
  hazir: number;
  toplam: number;
  yuzde: number;
  hazirlikTonu: Ton;
  /** Kullanıcının o tipin sandık listesi izni yoksa null: satır bağlantısız kalır. */
  rota: string[] | null;
}

/** Bugünden itibaren 14 gün içinde sevki planlanan projeler (sunucudan sabit üst-8); gecikmiş sevk gösterilmez. */
@Component({
  selector: 'app-sevk-takvimi',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './sevk-takvimi.component.html',
  styleUrls: ['../ortak/pano.scss', './sevk-takvimi.component.scss'],
})
export class SevkTakvimiComponent {
  private readonly translation = inject(TranslationService);
  readonly permissions = inject(PermissionService);
  readonly izin = YETKI;

  readonly takvim = input.required<DashboardSevkTakvimiDto>();

  protected t(anahtar: string): string {
    return this.translation.translate(`PANO.${anahtar}`);
  }

  protected readonly satirlar = computed<SevkSatiri[]>(() => {
    const dil = this.translation.currentLang() === 'en' ? 'en-GB' : 'tr-TR';
    const bicim = new Intl.DateTimeFormat(dil, { day: 'numeric', month: 'short', weekday: 'short' });
    return this.takvim().kayitlar.map((k) => {
      const baglam = PROJE_TIPI_BAGLAMLARI[k.projeTipiId as ProjeTipi] ?? PROJE_TIPI_BAGLAMLARI[ProjeTipi.Normal];
      const zaman = sevkZamanlamasi(k.kalanGun);
      const yuzde = hazirlikYuzdesi(k.hazirSandik, k.toplamSandik);
      const tarih = new Date(k.planlananSevkTarihi);
      return {
        projeId: k.projeId,
        projeNo: k.projeNo,
        musteri: k.musteri,
        tip: baglam.tip,
        tipAdi: this.translation.translate(`PANO.TIP.${baglam.tip}`),
        tarih: Number.isNaN(tarih.getTime()) ? '—' : bicim.format(tarih),
        zamanTonu: zaman.ton,
        zamanMetni: doldur(this.translation.translate(zaman.anahtar), zaman.gun),
        hazir: k.hazirSandik,
        toplam: k.toplamSandik,
        yuzde,
        hazirlikTonu: hazirlikTonu(yuzde),
        rota: this.permissions.hasAccess(baglam.yetki.sandiklar) ? [baglam.yonetimRotasi, String(k.projeId)] : null,
      };
    });
  });

  protected readonly kalanKayit = computed(() =>
    Math.max(0, this.takvim().toplamKayit - this.takvim().kayitlar.length),
  );

  protected readonly projelerGorulebilir = computed(() => this.permissions.hasAccess(this.izin.PROJE.AKTIF_PROJELER));

  protected doldur = doldur;
}
