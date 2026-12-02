import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AracService } from '../../../core/services/arac.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { AracDto, AracTipi, onayaAlindi } from '../../../shared/models/index';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import {
  ARAC_SOFOR_SINIRI,
  ARAC_TIPLERI,
  AracFormu,
  aracEkleIstegi,
  aracFormuDenetle,
  aracFormuDoldur,
  aracGuncelleIstegi,
  aracTipiAnahtari,
  bosAracFormu,
  sorunMetinleri,
} from '../ortak/arac-sofor-formlari';
import { TanimPenceresiDirective } from '../../../shared/directives/tanim-penceresi.directive';

/**
 * Araç ekleme / düzenleme penceresi. Çağrılan uçlar arac-sofor-tanimlari W ister; pencereyi yalnız o izne sahip
 * kullanıcıya açan üst listedir.
 *
 * Pencere hangi kayıtla açıldıysa onu kaydeder: `kayit` girdisi açılışta bir kez sabitlenir, sonradan değişse de
 * form başka kaydın üzerine yazılmaz. Güncellemede açılıştaki sürüm (`version`) gönderilir. 409'da sunucu mesajı
 * pencerede gösterilir ve üst liste yenilenir; kayıt gerçekten değiştiyse (listedeki sürüm farklıysa) kayıt kapanır
 * ve yeniden açma notu çıkar, yalnız plaka çakıştıysa kullanıcı alanı düzeltip yeniden kaydedebilir.
 */
@Component({
  selector: 'app-arac-duzenle',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, TanimPenceresiDirective],
  templateUrl: './arac-duzenle.component.html',
  styleUrl: '../ortak/tanim-penceresi.scss',
})
export class AracDuzenleComponent implements OnInit, AfterViewInit {
  private readonly api = inject(AracService);
  private readonly toast = inject(ToastService);
  private readonly translation = inject(TranslationService);
  private readonly destroyRef = inject(DestroyRef);

  /** Düzenlenecek araç; null ise yeni araç. Yalnız açılışta okunur. */
  readonly kayit = input<AracDto | null>(null);
  /**
   * Üst listede bu kaydın güncel sürümü (kayıt listede yoksa null). 409'dan sonra liste yenilenince kaydın gerçekten
   * değişip değişmediği bununla anlaşılır.
   */
  readonly listedekiSurum = input<number | null>(null);
  /** Kayıt uygulandı: sunucunun döndürdüğü güncel araç. */
  readonly kaydedildi = output<AracDto>();
  /** Sunucu 409 döndü (aynı plaka ya da kayıt arada değişti): üst liste yenilenmelidir. */
  readonly cakisma = output<void>();
  readonly kapandi = output<void>();

  readonly SINIR = ARAC_SOFOR_SINIRI;
  readonly tipler = ARAC_TIPLERI.map((deger) => ({ deger, anahtar: aracTipiAnahtari(deger) }));

  /** Pencerenin açıldığı kayıt (açılışta sabitlenir); null ise yeni araç. */
  readonly acilanKayit = signal<AracDto | null>(null);
  readonly form = signal<AracFormu>(bosAracFormu());
  readonly kaydediliyor = signal(false);
  /** İlk kaydetme denemesinden sonra alan hataları gösterilir. */
  readonly denendi = signal(false);
  readonly hata = signal<string | null>(null);
  readonly sorunlar = signal<string[]>([]);
  /** Bu pencerede en az bir kez 409 alındı. */
  private readonly cakismaGoruldu = signal(false);

  readonly yeni = computed(() => this.acilanKayit() === null);
  /**
   * Kayıt arada değişti: 409 alındı ve yenilenen listede kaydın sürümü açılıştakinden farklı (ya da kayıt artık
   * listede yok). Form eski sürümle kaydedilemez; pencere kapatılıp kayıt yeniden açılmalıdır.
   */
  readonly surumEskidi = computed(() => {
    const kayit = this.acilanKayit();
    return !!kayit && this.cakismaGoruldu() && this.listedekiSurum() !== kayit.version;
  });
  private readonly tumHatalar = computed(() => aracFormuDenetle(this.form(), this.translation.currentLang()));
  readonly hatalar = computed(() => (this.denendi() ? this.tumHatalar() : {}));

  private readonly ilkAlan = viewChild.required<ElementRef<HTMLInputElement>>('ilkAlan');

  ngOnInit(): void {
    const kayit = this.kayit();
    this.acilanKayit.set(kayit);
    this.form.set(kayit ? aracFormuDoldur(kayit, this.translation.currentLang()) : bosAracFormu());
  }

  ngAfterViewInit(): void {
    this.ilkAlan().nativeElement.focus();
  }

  alan(degisiklik: Partial<AracFormu>): void {
    this.form.update((f) => ({ ...f, ...degisiklik }));
  }

  /** Seçim kutusunun metin değerini enum sayısına çevirir; boş seçenek `null` olur. */
  tipSec(deger: string): void {
    this.alan({ aracTipi: deger ? (Number(deger) as AracTipi) : null });
  }

  kaydet(): void {
    if (this.kaydediliyor() || this.surumEskidi()) return;
    this.denendi.set(true);
    this.sorunlar.set([]);
    if (Object.keys(this.tumHatalar()).length) {
      this.hata.set(this.t('HATA_FORM'));
      return;
    }
    const kayit = this.acilanKayit();
    const form = this.form();
    const dil = this.translation.currentLang();
    const istek = kayit
      ? this.api.guncelle(kayit.id, aracGuncelleIstegi(form, kayit.version, dil))
      : this.api.ekle(aracEkleIstegi(form, dil));
    this.kaydediliyor.set(true);
    this.hata.set(null);
    istek.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((r) => {
      this.kaydediliyor.set(false);
      if (onayaAlindi(r)) {
        // Onaya alınan istek uygulanmadı: başarı mesajı ve liste yenileme yok.
        this.toast.info(this.t('ONAYA_ALINDI'));
        this.kapandi.emit();
        return;
      }
      if (!r.isSuccess || !r.value) {
        this.hata.set(r.error ?? this.t('ARAC_KAYDEDILEMEDI'));
        this.sorunlar.set(sorunMetinleri(r));
        if (r.statusCode === 409) {
          this.cakismaGoruldu.set(true);
          this.cakisma.emit();
        }
        return;
      }
      this.toast.success(this.t(kayit ? 'ARAC_GUNCELLENDI' : 'ARAC_EKLENDI'));
      this.kaydedildi.emit(r.value);
    });
  }

  /** X, Vazgeç, arka plan ve Esc; kayıt sürerken kapanmaz. */
  kapat(): void {
    if (this.kaydediliyor()) return;
    this.kapandi.emit();
  }

  private t(anahtar: string): string {
    return this.translation.translate(`ARAC_SOFOR.${anahtar}`);
  }
}
