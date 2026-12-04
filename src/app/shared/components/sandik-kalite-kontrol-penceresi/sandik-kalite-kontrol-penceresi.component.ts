import {
  ChangeDetectionStrategy, Component, DOCUMENT, DestroyRef, ElementRef, Injector, afterNextRender,
  computed, inject, input, linkedSignal, output, signal, viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SandikDurum } from '../../../core/constants/enums';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { ConfirmService, duzMetin } from '../../../core/services/confirm.service';
import { PermissionService } from '../../../core/services/permission.service';
import { SandikService } from '../../../core/services/sandik.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { TanimPenceresiDirective } from '../../directives/tanim-penceresi.directive';
import { onayaAlindi } from '../../models/common.model';
import {
  SANDIK_KALITE_GEREKCE_EN_FAZLA, sandikEksikMetni, sandikKaliteOnayMetni,
  sandikKaliteOnayiBekliyorMu, sandikTarihMetni,
} from '../../models/sandik-durum.model';
import { SandikDto } from '../../models/sandik.model';
import { TranslatePipe } from '../../pipes/translate.pipe';
import { KaliteRozetiComponent } from '../kalite-rozeti/kalite-rozeti.component';
import {
  SandikKaliteGecmisiComponent,
} from '../sandik-kalite-gecmisi/sandik-kalite-gecmisi.component';
import { SandikMalzemeleriComponent } from '../sandik-malzemeleri/sandik-malzemeleri.component';

/**
 * Pencerede kalite durumu sunucuda değişti ya da istek reddedildi: liste güncel durumla
 * yenilenmeli. `onaylandi` yalnız bu pencerede yeni verilen onayda true'dur (kart rozeti mühür
 * animasyonuyla gelir).
 */
export interface KaliteKontrolSonucu {
  sandikId: number;
  onaylandi: boolean;
}

/** Başlıktaki durum çipinin tonu. */
type DurumTonu = 'basari' | 'uyari' | 'bilgi' | 'notr';

/** Karar alanındaki salt okunur hazırlık göstergesi (veriden hesaplanır; onay kutusu değildir). */
interface HazirlikGostergesi {
  anahtar: 'kapali' | 'eksik' | 'malzeme';
  ton: 'tamam' | 'uyari' | 'eksik' | 'bilgi';
  ikon: string;
  metin: string;
}

const IKON_TAMAM = 'ri-checkbox-circle-fill';

/**
 * Sandığın kalite kontrol penceresi: kalite kararı (rozet ya da boş rozet yeri), hazırlık
 * göstergeleri, kullanılan malzemeler ({@link SandikMalzemeleriComponent}) ve onay geçmişi
 * ({@link SandikKaliteGecmisiComponent}). Tekil kalite onayı ver/kaldır akışının tek yeridir; toplu
 * onay sandık listesindedir.
 *
 * - Onay ve kaldırma sandik-kalite-onayi W ister (sunucuyla aynı izin). Pencere zaten onay adımı
 *   olduğu için onayda ikinci soru sorulmaz; kaldırma gerekçe ister.
 * - 202: yetkili onayına gönderildi; rozet gösterilmez, liste yenilenmez, onay düğmesi "Onaya
 *   gönderildi" olarak kapanır. Ret (yalnız kapalı, 404, 409): mesaj ve güncel durum. Ağ hatası:
 *   yalnız mesaj.
 * - Malzeme ve geçmiş bölümlerinin görünürlüğü ekranın rota iznine bağlı olduğu için girdidir.
 * - Gerekçe/kaydetmeme sorusu açıkken ve istek sürerken pencere kapatılamaz (Esc, ×, Kapat, arka
 *   plan); gömülü malzeme düzenleyicisi de onay/kaldırma sürerken kilitlenir.
 *
 * Klavye: açılışta odak kapat düğmesine gelir (yanlışlıkla onay verilmesin); Tab pencere içinde
 * döner, Esc kapatmayı ister, kapanınca odak pencereyi açan düğmeye döner
 * ({@link TanimPenceresiDirective}). Onay/kaldırma sonucunda odağı taşıyan düğme kalkar ya da
 * kapanırsa odak karar başlığına taşınır.
 */
@Component({
  selector: 'app-sandik-kalite-kontrol-penceresi',
  standalone: true,
  imports: [
    TranslatePipe, TanimPenceresiDirective, KaliteRozetiComponent, SandikMalzemeleriComponent,
    SandikKaliteGecmisiComponent,
  ],
  templateUrl: './sandik-kalite-kontrol-penceresi.component.html',
  styleUrl: './sandik-kalite-kontrol-penceresi.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SandikKaliteKontrolPenceresiComponent {
  readonly sandik = input.required<SandikDto>();
  /** Kilitli (sevkli, sahaya aktarılmış…) sandık bu ekrandan onaylanamaz; kaldırılabilir. */
  readonly kilitli = input(false);
  /** Karttaki durum etiketi (ör. "KAPANDI", "SAHAYA AKTARILDI"). */
  readonly durumEtiketi = input('');
  readonly malzemeGorunur = input(false);
  readonly gecmisGorunur = input(false);
  readonly kapat = output<void>();
  readonly guncellendi = output<KaliteKontrolSonucu>();

  private readonly sandikService = inject(SandikService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly ts = inject(TranslationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  readonly permissions = inject(PermissionService);
  readonly izin = YETKI.SANDIK;

  private readonly malzemeBileseni = viewChild(SandikMalzemeleriComponent);
  private readonly gecmisBileseni = viewChild(SandikKaliteGecmisiComponent);
  private readonly kapatDugmesi = viewChild.required<ElementRef<HTMLButtonElement>>('kapatDugmesi');
  private readonly pencere = viewChild.required<ElementRef<HTMLElement>>('pencere');
  private readonly kararBasligiOgesi = viewChild.required<ElementRef<HTMLElement>>('kararBasligiOgesi');
  /** Pencere kaldırıldı (soru açıkken sayfa değişti): yanıt gelen soruda istek atılmaz. */
  private yokEdildi = false;

  readonly kaliteYazabilir = computed(() => this.permissions.canWrite(this.izin.KALITE_ONAYI));
  /** Süren kalite isteği; düğmeler kilitlenir, çift tıklama ikinci istek atmaz. */
  readonly islem = signal<'onay' | 'kaldir' | null>(null);
  /** Üstte bir soru (gerekçe ya da kaydedilmemiş malzeme) açık: pencere kapatılamaz, işlem başlamaz. */
  readonly soruluyor = signal(false);
  /** Onay talebi yetkili onayına gönderildi (202): onay düğmesi "Onaya gönderildi" olarak kapanır. */
  readonly talepGonderildi = signal(false);
  /** Yanıtla yerelde güncellenir; liste yenilenip sandık girdisi değişince ona döner. */
  readonly onayli = linkedSignal(() => this.sandik().kaliteOnayliMi === true);
  /** Onay bu pencerede verildi: büyük rozet mühür animasyonuyla gelir. */
  readonly damga = signal(false);
  /** Salt görüntüleyen (kalite W yok) için geçmiş açık gelir; onaycıda daraltılmıştır. */
  readonly gecmisAcik = signal(!this.kaliteYazabilir());

  readonly malzemeKaydediliyor = computed(() => this.malzemeBileseni()?.kaydediliyor() ?? false);
  readonly calisiyor = computed(() => this.islem() !== null || this.malzemeKaydediliyor());
  /** İstek sürüyor ya da soru açık: kapatma (Esc, ×, Kapat, arka plan) ve işlem düğmeleri kilitli. */
  readonly mesgul = computed(() => this.calisiyor() || this.soruluyor());

  readonly altBaslik = computed(() => {
    const no = (this.sandik().sandikNo ?? '').trim();
    const ad = this.sandik().ad?.trim();
    const sandik = this.t('SANDIK').replace('{no}', no);
    return ad ? `${sandik} · ${ad}` : sandik;
  });

  readonly durumTonu = computed<DurumTonu>(() => {
    const s = this.sandik();
    const sevkli = s.sahaUzerindenSevkEdildiMi || s.durumId === SandikDurum.Sevkedildi;
    if (s.sahayaAktarildiMi || sevkli) return 'bilgi';
    if (s.durumId === SandikDurum.Hazir) return 'basari';
    if (s.durumId === SandikDurum.Hazirlaniyor) return 'uyari';
    return 'notr';
  });
  readonly kapanmaMetni = computed(() => sandikTarihMetni(this.sandik().kapanmaTarihi));
  readonly urunSayisiMetni = computed(() =>
    this.t('URUN_SAYISI').replace('{n}', String(this.sandik().urunSayisi ?? 0)));
  /** Eksik uyarısı (kartla aynı hesap: {@link sandikEksikMetni}), seçili dilde; eksik yoksa null. */
  readonly eksikMetni = computed(() => sandikEksikMetni(this.sandik(), {
    sablon: this.t('EKSIK_VAR'),
    yerel: this.ts.currentLang() === 'en' ? 'en-US' : 'tr-TR',
  }));

  /** Kart kuralı: kapalı, onaysız ve kilitli değil (sunucu kuralının aynası; karar sunucunun). */
  readonly onaylanabilir = computed(() => !this.kilitli() &&
    sandikKaliteOnayiBekliyorMu({ durumId: this.sandik().durumId, kaliteOnayliMi: this.onayli() }));
  readonly onayDugmesiGorunur = computed(() => this.kaliteYazabilir() && this.onaylanabilir());
  readonly kaldirDugmesiGorunur = computed(() => this.kaliteYazabilir() && this.onayli());

  /** Karar alanının başlığı. */
  readonly kararBasligi = computed(() =>
    this.t(this.onayli() ? 'ONAYLI' : this.onaylanabilir() ? 'ONAY_BEKLIYOR' : 'ONAYLANAMAZ'));
  readonly onaylayan = computed(() =>
    (this.onayli() ? this.sandik().kaliteOnaylayanAdi?.trim() || null : null));
  readonly onayTarihi = computed(() =>
    (this.onayli() ? sandikTarihMetni(this.sandik().kaliteOnayTarihi) : null));
  readonly rozetEtiketi = computed(() => sandikKaliteOnayMetni(this.sandik()));
  /** Onay verilemiyorsa nedeni; onaylı ya da onaylanabilir ve yetkiliyse null. */
  readonly nedenMetni = computed(() => {
    if (this.onayli()) return null;
    if (this.kilitli()) return this.t('NEDEN_KILITLI');
    if (!this.onaylanabilir()) return this.t('NEDEN_KAPALI_DEGIL');
    return this.kaliteYazabilir() ? null : this.t('NEDEN_YETKI');
  });

  readonly hazirlik = computed<HazirlikGostergesi[]>(() => {
    const s = this.sandik();
    const satirlar: HazirlikGostergesi[] = [this.kapaliGostergesi(s)];
    const eksik = this.eksikMetni();
    satirlar.push(eksik
      ? { anahtar: 'eksik', ton: 'uyari', ikon: 'ri-error-warning-fill', metin: eksik }
      : { anahtar: 'eksik', ton: 'tamam', ikon: IKON_TAMAM, metin: this.t('EKSIK_YOK') });
    if (this.malzemeGorunur()) satirlar.push(this.malzemeGostergesi());
    return satirlar;
  });

  constructor() {
    afterNextRender(() => this.kapatDugmesi().nativeElement.focus());
    this.destroyRef.onDestroy(() => (this.yokEdildi = true));
  }

  t(anahtar: string): string {
    return this.ts.translate(`KALITE_KONTROL.${anahtar}`);
  }

  gecmisiAcKapat(): void {
    this.gecmisAcik.update((acik) => !acik);
  }

  onayla(): void {
    const sandik = this.sandik();
    if (!this.onayDugmesiGorunur() || this.mesgul() || this.talepGonderildi()) return;
    // Onaylı sandığın malzemesi düzenlenemez; kaydedilmemiş taslak kaybolmasın.
    if (this.malzemeBileseni()?.degisti()) {
      this.toast.warning(this.t('MALZEME_KAYDEDILMEDI'));
      return;
    }

    this.islem.set('onay');
    this.sandikService.kaliteOnayla(sandik.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => {
        this.islem.set(null);
        this.odagiKoru();
        if (!res.isSuccess) {
          this.toast.error(res.error ?? 'Kalite onayı verilemedi.');
          this.guncelDurumuIste(sandik.id, false);
          return;
        }
        if (onayaAlindi(res)) {
          this.talepGonderildi.set(true);
          this.toast.info(
            `Sandık "${sandik.sandikNo}" kalite onayı talebi yetkili onayına gönderildi.`);
          return;
        }
        const sonuc = res.value;
        const zatenOnayli = !!sonuc && sonuc.onaylananSayisi === 0 && sonuc.zatenOnayliSayisi > 0;
        if (zatenOnayli) {
          this.toast.info(`Sandık "${sandik.sandikNo}" zaten kalite onaylıydı.`);
        } else {
          this.toast.success(`Sandık "${sandik.sandikNo}" kalite onaylandı.`);
          this.damga.set(true);
        }
        this.onayli.set(true);
        this.guncelDurumuIste(sandik.id, !zatenOnayli);
      },
      error: () => {
        this.islem.set(null);
        this.odagiKoru();
        this.toast.error('Kalite onayı verilirken sunucu ile iletişim kurulamadı.');
      },
    });
  }

  async onayiKaldir(): Promise<void> {
    const sandik = this.sandik();
    if (!this.kaldirDugmesiGorunur() || this.mesgul()) return;

    // Soru açıkken pencere kapatılamaz: kapanırsa yanıt yok edilmiş pencereye düşer, istek gitmez.
    this.soruluyor.set(true);
    let gerekce: string | null;
    try {
      gerekce = await this.confirm.askWithReason({
        title: 'Kalite Onayını Kaldır',
        message: `<strong>${duzMetin(sandik.sandikNo)}</strong> numaralı sandığın kalite onayı ` +
          `kaldırılacak.<br><small class="text-muted">` +
          `${duzMetin(sandikKaliteOnayMetni(sandik))}</small>`,
        confirmText: 'Evet, Kaldır',
        cancelText: 'Vazgeç',
        type: 'warning',
        reason: { label: 'Gerekçe', hint: 'Zorunlu; onayın neden kaldırıldığı kayda yazılır.' },
      });
    } finally {
      this.soruluyor.set(false);
    }
    if (this.yokEdildi) return;
    if (!gerekce) {
      if (gerekce === '') this.toast.error('Kalite onayını kaldırmak için gerekçe girilmelidir.');
      return;
    }
    // Sunucudaki gerekçe sınırıyla aynı (onay penceresinin genel alanı daha uzun metne izin verir).
    if (gerekce.length > SANDIK_KALITE_GEREKCE_EN_FAZLA) {
      this.toast.error(`Gerekçe en fazla ${SANDIK_KALITE_GEREKCE_EN_FAZLA} karakter olabilir.`);
      return;
    }
    if (this.calisiyor()) return;

    this.islem.set('kaldir');
    this.sandikService.kaliteOnayiKaldir(sandik.id, gerekce)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.islem.set(null);
          this.odagiKoru();
          if (!res.isSuccess) {
            this.toast.error(res.error ?? 'Kalite onayı kaldırılamadı.');
            this.guncelDurumuIste(sandik.id, false);
            return;
          }
          if (onayaAlindi(res)) {
            this.toast.info(`Sandık "${sandik.sandikNo}" kalite onayını kaldırma talebi ` +
              'yetkili onayına gönderildi.');
            return;
          }
          this.toast.success(`Sandık "${sandik.sandikNo}" kalite onayı kaldırıldı.`);
          this.onayli.set(false);
          this.damga.set(false);
          this.talepGonderildi.set(false);
          this.guncelDurumuIste(sandik.id, false);
        },
        error: () => {
          this.islem.set(null);
          this.odagiKoru();
          this.toast.error('Kalite onayı kaldırılırken sunucu ile iletişim kurulamadı.');
        },
      });
  }

  async kapatIste(): Promise<void> {
    const malzeme = this.malzemeBileseni();
    if (this.mesgul()) return;
    if (malzeme?.degisti()) {
      this.soruluyor.set(true);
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
        this.soruluyor.set(false);
      }
    }
    this.kapat.emit();
  }

  /**
   * İşlem bitti: odağı taşıyan düğme kalktıysa ya da kapandıysa (onay → kaldır düğmesi, 202 →
   * "Onaya gönderildi") odak gövdeye düşer; o durumda karar başlığına taşınır (sonuç orada yazar).
   */
  private odagiKoru(): void {
    afterNextRender(() => {
      const etkin = this.document.activeElement;
      const kayip = !etkin || etkin === this.document.body ||
        (etkin instanceof HTMLButtonElement && etkin.disabled);
      if (kayip && this.pencere().nativeElement.isConnected) {
        this.kararBasligiOgesi().nativeElement.focus();
      }
    }, { injector: this.injector });
  }

  private kapaliGostergesi(s: SandikDto): HazirlikGostergesi {
    if (s.durumId === SandikDurum.Sevkedildi || s.sahaUzerindenSevkEdildiMi) {
      return { anahtar: 'kapali', ton: 'tamam', ikon: IKON_TAMAM, metin: this.t('SEVK_EDILDI') };
    }
    if (s.durumId === SandikDurum.Hazir) {
      return { anahtar: 'kapali', ton: 'tamam', ikon: IKON_TAMAM, metin: this.t('KAPALI') };
    }
    return {
      anahtar: 'kapali', ton: 'eksik', ikon: 'ri-close-circle-fill', metin: this.t('KAPALI_DEGIL'),
    };
  }

  /** Kullanılan malzeme (bilgi; onay için zorunlu değil): gömülü listenin kayıtlı hâlinden. */
  private malzemeGostergesi(): HazirlikGostergesi {
    const bilesen = this.malzemeBileseni();
    const liste = bilesen?.liste();
    if (!liste) {
      const anahtar = bilesen?.yuklemeHatasi() ? 'MALZEME_YUKLENEMEDI' : 'MALZEME_YUKLENIYOR';
      return { anahtar: 'malzeme', ton: 'bilgi', ikon: 'ri-stack-line', metin: this.t(anahtar) };
    }
    if (liste.satirlar.length > 0) {
      const metin = this.t('MALZEME_VAR').replace('{n}', String(liste.satirlar.length));
      return { anahtar: 'malzeme', ton: 'tamam', ikon: IKON_TAMAM, metin };
    }
    return {
      anahtar: 'malzeme', ton: 'bilgi', ikon: 'ri-information-fill', metin: this.t('MALZEME_YOK'),
    };
  }

  /** Liste güncel durumla yenilenir; pencerede geçmiş ve malzeme yeniden yüklenir. */
  private guncelDurumuIste(sandikId: number, onaylandi: boolean): void {
    this.gecmisBileseni()?.yenile();
    this.malzemeBileseni()?.yenile();
    this.guncellendi.emit({ sandikId, onaylandi });
  }
}
