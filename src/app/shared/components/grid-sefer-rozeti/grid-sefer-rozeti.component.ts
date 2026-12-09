import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { PermissionService } from '../../../core/services/permission.service';
import { TranslationService } from '../../../core/services/translation.service';
import {
  GridSatirSeferi,
  GridSeferTonu,
  gridSatirSeferiMetni,
  gridSeferMiktarMetni,
  gridSevkKaydiDurumEtiketi,
} from '../../models/index';

/** Satırda en çok bu kadar rozet açık gösterilir; kalanı "+n" olarak özetlenir. */
export const GORUNEN_SEFER_ROZETI = 2;

export interface GridSeferRozeti {
  readonly metin: string;
  readonly ipucu: string;
  readonly ton: GridSeferTonu;
  /** Sefer detayına bağlantı; sefersiz kayıtta ya da grid-seferleri R izni yoksa null (düz rozet). */
  readonly bag: readonly (string | number)[] | null;
}

/**
 * Grid ve 3K ürün satırındaki "hangi araçla gitti" rozeti: satırın aktif sevk partisindeki etkin kayıtlar
 * ("GS-2026-000045 · 34 ABC 123 · 6", sefersiz kayıt "Araç seçilmedi · 6"). Rozetler yalnız en az bir kayıt bir sefere
 * bağlıysa çizilir: yalnız sefersiz kayıt varsa (sefer seçilmeden yapılan bugünkü sevk) satır eskisi gibi kalır.
 * En çok iki rozet ve "+n" gösterilir.
 * grid-seferleri R izni varsa rozet sefer detayına bağlantıdır. Yalnız gösterimdir; satırın kilit, seçim ve
 * işlem kararlarına katılmaz. Satır tıklaması bağlantıyı yok saydığı için rozete tıklamak satır panelini açmaz.
 */
@Component({
  selector: 'app-grid-sefer-rozeti',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  templateUrl: './grid-sefer-rozeti.component.html',
  styleUrl: './grid-sefer-rozeti.component.scss',
})
export class GridSeferRozetiComponent {
  private readonly permissions = inject(PermissionService);
  private readonly translation = inject(TranslationService);

  readonly seferler = input<readonly GridSatirSeferi[] | null | undefined>(null);

  private readonly rozetler = computed<GridSeferRozeti[]>(() => {
    const kayitlar = this.seferler() ?? [];
    if (!kayitlar.some((k) => k.seferId != null)) return [];
    const dil = this.translation.currentLang();
    const seferYok = this.translation.translate('GRID_SEFER.ARAC_SECILMEDI');
    const baglanabilir = this.permissions.hasAccess(YETKI.GRID_NAKLIYE.GRID_SEFERLERI);
    return kayitlar.map((kayit) => {
      const durum = gridSevkKaydiDurumEtiketi(kayit.durum);
      const metin = gridSatirSeferiMetni(kayit, seferYok, dil);
      const teslim = `${this.translation.translate('GRID_SEFER.TESLIM_ALINAN')}: ${gridSeferMiktarMetni(kayit.teslimAlinanMiktar, dil)}`;
      return {
        metin,
        ipucu: `${metin} · ${this.translation.translate(durum.anahtar)} · ${teslim}`,
        ton: durum.ton,
        bag: baglanabilir && kayit.seferId != null ? ['/grid-seferleri', kayit.seferId] : null,
      };
    });
  });

  readonly gorunenler = computed(() => this.rozetler().slice(0, GORUNEN_SEFER_ROZETI));
  readonly fazlaSayisi = computed(() => Math.max(0, this.rozetler().length - GORUNEN_SEFER_ROZETI));
  readonly fazlaIpucu = computed(() => this.rozetler().slice(GORUNEN_SEFER_ROZETI).map((r) => r.ipucu).join('\n'));
  /** "+n" ekran okuyucu metni: kaç kayıt daha olduğu ve hepsinin metni. */
  readonly fazlaEtiketi = computed(() =>
    `${this.translation.translate('GRID_SEFER.DIGER_KAYITLAR').replace('{n}', String(this.fazlaSayisi()))}: ${this.rozetler().slice(GORUNEN_SEFER_ROZETI).map((r) => r.ipucu).join('; ')}`);
}
