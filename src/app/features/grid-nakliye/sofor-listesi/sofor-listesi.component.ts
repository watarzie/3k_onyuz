import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { ConfirmService, duzMetin } from '../../../core/services/confirm.service';
import { PermissionService } from '../../../core/services/permission.service';
import { SoforService } from '../../../core/services/sofor.service';
import { rakamsizArama } from '../../../core/services/tanim-liste-parametreleri';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { IslemlerMenusuComponent } from '../../../shared/components/islemler-menusu/islemler-menusu.component';
import { ServerPagerComponent } from '../../../shared/components/server-pager/server-pager.component';
import { SoforDto, onayaAlindi } from '../../../shared/models/index';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import { ARAC_SOFOR_SINIRI, soforKimligiSilinebilir } from '../ortak/arac-sofor-formlari';
import { SAYFA_BOYUTLARI, TanimListesi } from '../ortak/tanim-listesi';
import { tcMaskele } from '../../../shared/utils/tc-kimlik-no';
import { SoforDuzenleComponent } from '../sofor-duzenle/sofor-duzenle.component';

/** Tabloda gösterilen şoför satırı: kimlik silme işleminin sunulup sunulmayacağı hazır gelir. */
export interface SoforSatiri extends SoforDto {
  readonly kimlikSilinebilir: boolean;
}

/**
 * Şoförler sekmesi: ad soyadda arama, "pasifleri göster" anahtarı ve sunucu sayfalı tablo. TC kimlik no yalnız
 * sunucunun verdiği maskeli hâliyle gösterilir; arama kutusu rakam kabul etmez (TC ile aranmaz, numara istek adresine
 * girmez). "Yeni şoför", "Düzenle" ve "Kimliği sil" çağırdıkları uçlarla aynı izne (arac-sofor-tanimlari W) bağlıdır;
 * "Kimliği sil" yalnız pasif ve kimliği kayıtlı şoförde sunulur. Aynı anda tek pencere açılır.
 */
@Component({
  selector: 'app-sofor-listesi',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ServerPagerComponent, IslemlerMenusuComponent, TranslatePipe, SoforDuzenleComponent],
  templateUrl: './sofor-listesi.component.html',
  styleUrl: '../ortak/tanim-listesi.scss',
})
export class SoforListesiComponent implements OnInit {
  private readonly api = inject(SoforService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly translation = inject(TranslationService);
  private readonly destroyRef = inject(DestroyRef);
  readonly permissions = inject(PermissionService);
  readonly izin = YETKI.GRID_NAKLIYE;

  readonly SINIR = ARAC_SOFOR_SINIRI;
  readonly SAYFA_BOYUTLARI = SAYFA_BOYUTLARI;
  readonly yazabilir = computed(() => this.permissions.canWrite(this.izin.ARAC_SOFOR_TANIMLARI));

  readonly liste = new TanimListesi<SoforDto>((suzgec) => this.api.liste(suzgec), this.destroyRef);
  readonly satirlar = computed<SoforSatiri[]>(() =>
    this.liste.satirlar().map((sofor) => ({ ...sofor, kimlikSilinebilir: soforKimligiSilinebilir(sofor) })));

  /** Arama kutusuna en son rakam yazıldı (ya da yapıştırıldı): "TC ile aranmaz" ipucu gösterilir. */
  readonly rakamYazildi = signal(false);

  /** Açık pencere: `kayit` null ise yeni şoför. */
  readonly duzenleme = signal<{ kayit: SoforDto | null } | null>(null);
  /**
   * Penceresi açık kaydın ekrandaki listede görünen sürümü (kayıt listede yoksa ya da yeni kayıtsa null). Pencere,
   * 409 sonrası yenilenen listeyle kaydın gerçekten değişip değişmediğini bundan anlar.
   */
  readonly acikKaydinSurumu = computed(() => {
    const kayit = this.duzenleme()?.kayit;
    return kayit ? (this.liste.satirlar().find((satir) => satir.id === kayit.id)?.version ?? null) : null;
  });
  /** Kimliği silinmekte olan şoförün kimliği (onay bekleyen ya da istek süren); aynı anda tek işlem. */
  readonly kimlikSilinen = signal<number | null>(null);

  ngOnInit(): void {
    this.liste.yukle();
  }

  /**
   * Arama yalnız ad soyadda yapılır. Yazılan rakamlar kutudan da silinir ve aramaya girmez: TC kimlik numarası ne
   * ekranda kalır ne de isteğin sorgu parametresine yazılır.
   */
  aramaYazildi(kutu: HTMLInputElement): void {
    const rakamVar = /\d/.test(kutu.value);
    this.rakamYazildi.set(rakamVar);
    if (rakamVar) kutu.value = rakamsizArama(kutu.value);
    this.liste.aramaDegisti(kutu.value);
  }

  yeni(): void {
    if (this.yazabilir() && this.duzenleme() === null) this.duzenleme.set({ kayit: null });
  }

  /** Pencere açıkken yok sayılır: açık form başka şoförün kimliği ve sürümüyle kaydedilemesin. */
  duzenle(sofor: SoforDto): void {
    if (this.yazabilir() && this.duzenleme() === null) this.duzenleme.set({ kayit: sofor });
  }

  /** Kayıt uygulandı: pencere kapanır, liste sunucudan yenilenir (sıra ve süzgeç sunucudadır). */
  kaydedildi(): void {
    this.duzenleme.set(null);
    this.liste.yukle();
  }

  /**
   * Pasif şoförün TC kimlik numarasını kalıcı siler: önce onay, sonra `kimlik-sil`; başarıda satır sunucunun
   * döndürdüğü kayıtla yenilenir. 409'da (şoför aktif ya da kayıt arada değişti) sunucu mesajı gösterilir ve liste
   * yenilenir.
   */
  async kimlikSil(sofor: SoforDto): Promise<void> {
    if (!this.yazabilir() || !soforKimligiSilinebilir(sofor) || this.kimlikSilinen() !== null || this.duzenleme() !== null) return;
    this.kimlikSilinen.set(sofor.id);
    const onay = await this.confirm.ask({
      title: this.t('KIMLIK_SIL_BASLIK'),
      message: `<strong>${duzMetin(sofor.adSoyad)}</strong><br>${duzMetin(this.t('KIMLIK_SIL_ONAY'))}`,
      confirmText: this.t('KIMLIK_SIL_EVET'),
      cancelText: this.t('VAZGEC'),
      type: 'danger',
    });
    if (!onay) {
      this.kimlikSilinen.set(null);
      return;
    }
    this.api.kimlikSil(sofor.id, sofor.version).pipe(takeUntilDestroyed(this.destroyRef)).subscribe((r) => {
      this.kimlikSilinen.set(null);
      if (onayaAlindi(r)) {
        // Onaya alınan istek uygulanmadı: başarı mesajı ve satır yenileme yok.
        this.toast.info(this.t('ONAYA_ALINDI'));
        return;
      }
      if (r.isSuccess && r.value) {
        this.liste.satirDegistir(r.value);
        this.toast.success(this.t('KIMLIK_SILINDI'));
        return;
      }
      this.toast.error(tcMaskele(r.error ?? this.t('KIMLIK_SILINEMEDI')));
      if (r.statusCode === 409) this.liste.yukle();
    });
  }

  private t(anahtar: string): string {
    return this.translation.translate(`ARAC_SOFOR.${anahtar}`);
  }
}
