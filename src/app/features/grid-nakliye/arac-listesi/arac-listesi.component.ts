import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { AracService } from '../../../core/services/arac.service';
import { PermissionService } from '../../../core/services/permission.service';
import { TranslationService } from '../../../core/services/translation.service';
import { IslemlerMenusuComponent } from '../../../shared/components/islemler-menusu/islemler-menusu.component';
import { ServerPagerComponent } from '../../../shared/components/server-pager/server-pager.component';
import { AracDto } from '../../../shared/models/index';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import { AracDuzenleComponent } from '../arac-duzenle/arac-duzenle.component';
import { ARAC_SOFOR_SINIRI, aracTipiAnahtari, azamiYukMetni } from '../ortak/arac-sofor-formlari';
import { SAYFA_BOYUTLARI, TanimListesi } from '../ortak/tanim-listesi';

/** Tabloda gösterilen araç satırı: tip etiketi çeviri anahtarına, azami yük ekran diline göre metne çevrilmiş hâliyle. */
export interface AracSatiri extends AracDto {
  readonly tipAnahtari: string;
  /** Azami yük yoksa `null` (ekranda "—"). */
  readonly azamiYukMetni: string | null;
}

/**
 * Araçlar sekmesi: arama, "pasifleri göster" anahtarı ve sunucu sayfalı tablo. Listeyi arac-sofor-tanimlari R gören
 * herkes görür; "Yeni araç" ve satırdaki "Düzenle" çağırdıkları uçlarla aynı izne (arac-sofor-tanimlari W) bağlıdır.
 * Aynı anda tek pencere açılır: pencere açıkken yeni bir pencere isteği yok sayılır.
 */
@Component({
  selector: 'app-arac-listesi',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ServerPagerComponent, IslemlerMenusuComponent, TranslatePipe, AracDuzenleComponent],
  templateUrl: './arac-listesi.component.html',
  styleUrl: '../ortak/tanim-listesi.scss',
})
export class AracListesiComponent implements OnInit {
  private readonly api = inject(AracService);
  private readonly translation = inject(TranslationService);
  readonly permissions = inject(PermissionService);
  readonly izin = YETKI.GRID_NAKLIYE;

  readonly SINIR = ARAC_SOFOR_SINIRI;
  readonly SAYFA_BOYUTLARI = SAYFA_BOYUTLARI;
  readonly yazabilir = computed(() => this.permissions.canWrite(this.izin.ARAC_SOFOR_TANIMLARI));

  readonly liste = new TanimListesi<AracDto>((suzgec) => this.api.liste(suzgec), inject(DestroyRef));
  readonly satirlar = computed<AracSatiri[]>(() => {
    const dil = this.translation.currentLang();
    return this.liste.satirlar().map((arac) => ({
      ...arac,
      tipAnahtari: aracTipiAnahtari(arac.aracTipi),
      azamiYukMetni: azamiYukMetni(arac.azamiYukKg, dil),
    }));
  });

  /** Açık pencere: `kayit` null ise yeni araç. */
  readonly duzenleme = signal<{ kayit: AracDto | null } | null>(null);
  /**
   * Penceresi açık kaydın ekrandaki listede görünen sürümü (kayıt listede yoksa ya da yeni kayıtsa null). Pencere,
   * 409 sonrası yenilenen listeyle kaydın gerçekten değişip değişmediğini bundan anlar.
   */
  readonly acikKaydinSurumu = computed(() => {
    const kayit = this.duzenleme()?.kayit;
    return kayit ? (this.liste.satirlar().find((satir) => satir.id === kayit.id)?.version ?? null) : null;
  });

  ngOnInit(): void {
    this.liste.yukle();
  }

  yeni(): void {
    if (this.yazabilir() && this.duzenleme() === null) this.duzenleme.set({ kayit: null });
  }

  /** Pencere açıkken yok sayılır: açık form başka kaydın kimliği ve sürümüyle kaydedilemesin. */
  duzenle(arac: AracDto): void {
    if (this.yazabilir() && this.duzenleme() === null) this.duzenleme.set({ kayit: arac });
  }

  /** Kayıt uygulandı: pencere kapanır, liste sunucudan yenilenir (sıra ve süzgeç sunucudadır). */
  kaydedildi(): void {
    this.duzenleme.set(null);
    this.liste.yukle();
  }
}
