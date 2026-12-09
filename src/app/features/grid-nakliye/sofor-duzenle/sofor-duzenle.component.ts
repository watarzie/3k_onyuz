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
import { SoforService } from '../../../core/services/sofor.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { SoforDto, onayaAlindi } from '../../../shared/models/index';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import {
  ARAC_SOFOR_SINIRI,
  SoforFormu,
  bosSoforFormu,
  soforEkleIstegi,
  soforFormuDenetle,
  soforFormuDoldur,
  soforGuncelleIstegi,
  soforTcZorunlu,
  sorunMetinleri,
} from '../ortak/arac-sofor-formlari';
import { TanimPenceresiDirective } from '../../../shared/directives/tanim-penceresi.directive';
import { TC_KIMLIK_NO_UZUNLUGU, tcKimlikNoGirdisi, tcMaskele } from '../../../shared/utils/tc-kimlik-no';

/**
 * Şoför ekleme / düzenleme penceresi. Çağrılan uçlar arac-sofor-tanimlari W ister; pencereyi yalnız o izne sahip
 * kullanıcıya açan üst listedir.
 *
 * Pencere hangi kayıtla açıldıysa onu kaydeder: `kayit` girdisi açılışta bir kez sabitlenir, sonradan değişse de
 * form (yazılan TC dahil) başka şoförün üzerine yazılmaz. 409'da sunucu mesajı pencerede gösterilir ve üst liste
 * yenilenir; kayıt gerçekten değiştiyse (listedeki sürüm farklıysa) kayıt kapanır ve yeniden açma notu çıkar, yalnız
 * TC çakıştıysa kullanıcı alanı düzeltip yeniden kaydedebilir.
 *
 * TC kimlik no kişisel veridir: tam numara sunucudan gelmez, düzenlemede kutu boş açılır ve yer tutucuda yalnız
 * maskeli değer görünür; boş bırakılırsa istekte `tcKimlikNo` gönderilmez (kayıtlı kimlik değişmez). Yazılan numara
 * yalnız bu pencerenin belleğindedir: tarayıcı deposuna, adrese, konsola ya da bildirim/hata metnine yazılmaz ve
 * pencere kapanınca form temizlenir.
 */
@Component({
  selector: 'app-sofor-duzenle',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, TanimPenceresiDirective],
  templateUrl: './sofor-duzenle.component.html',
  styleUrl: '../ortak/tanim-penceresi.scss',
})
export class SoforDuzenleComponent implements OnInit, AfterViewInit {
  private readonly api = inject(SoforService);
  private readonly toast = inject(ToastService);
  private readonly translation = inject(TranslationService);
  private readonly destroyRef = inject(DestroyRef);

  /** Düzenlenecek şoför; null ise yeni şoför. Yalnız açılışta okunur. */
  readonly kayit = input<SoforDto | null>(null);
  /**
   * Üst listede bu kaydın güncel sürümü (kayıt listede yoksa null). 409'dan sonra liste yenilenince kaydın gerçekten
   * değişip değişmediği bununla anlaşılır.
   */
  readonly listedekiSurum = input<number | null>(null);
  /** Kayıt uygulandı: sunucunun döndürdüğü güncel şoför (tam TC içermez). */
  readonly kaydedildi = output<SoforDto>();
  /** Sunucu 409 döndü (aynı TC ya da kayıt arada değişti): üst liste yenilenmelidir. */
  readonly cakisma = output<void>();
  readonly kapandi = output<void>();

  readonly SINIR = ARAC_SOFOR_SINIRI;
  readonly TC_UZUNLUGU = TC_KIMLIK_NO_UZUNLUGU;

  /** Pencerenin açıldığı kayıt (açılışta sabitlenir); null ise yeni şoför. */
  readonly acilanKayit = signal<SoforDto | null>(null);
  readonly form = signal<SoforFormu>(bosSoforFormu());
  readonly kaydediliyor = signal(false);
  /** İlk kaydetme denemesinden sonra alan hataları gösterilir. */
  readonly denendi = signal(false);
  readonly hata = signal<string | null>(null);
  readonly sorunlar = signal<string[]>([]);
  /** Bu pencerede en az bir kez 409 alındı. */
  private readonly cakismaGoruldu = signal(false);

  readonly yeni = computed(() => this.acilanKayit() === null);
  /**
   * TC kutusunun yer tutucusu (yalnız düzenlemede): kimlik kayıtlıysa sunucunun maskeli değeri, kimlik yoksa
   * "Kimlik yok"; kimlik kayıtlı ama maskeli değer gelmediyse yer tutucu yoktur. Dil değişince yeniden çevrilir.
   */
  readonly tcYerTutucu = computed<string | null>(() => {
    const kayit = this.acilanKayit();
    if (!kayit) return null;
    return kayit.kimlikVar ? kayit.tcKimlikNoMaskeli : this.t('KIMLIK_YOK');
  });
  /**
   * Kayıt arada değişti: 409 alındı ve yenilenen listede kaydın sürümü açılıştakinden farklı (ya da kayıt artık
   * listede yok). Form eski sürümle kaydedilemez; pencere kapatılıp kayıt yeniden açılmalıdır.
   */
  readonly surumEskidi = computed(() => {
    const kayit = this.acilanKayit();
    return !!kayit && this.cakismaGoruldu() && this.listedekiSurum() !== kayit.version;
  });
  /** Kaydın sunucudaki kimlik durumu (yeni şoförde anlamsız; true sayılır). */
  private readonly kimlikVar = computed(() => this.acilanKayit()?.kimlikVar ?? true);
  /** TC kutusu zorunlu mu: yeni şoför ya da kimliği olmayan şoför aktif ediliyor. */
  readonly tcZorunlu = computed(() => soforTcZorunlu(this.form(), this.yeni(), this.kimlikVar()));
  private readonly tumHatalar = computed(() => soforFormuDenetle(this.form(), this.yeni(), this.kimlikVar()));
  readonly hatalar = computed(() => (this.denendi() ? this.tumHatalar() : {}));

  private readonly ilkAlan = viewChild.required<ElementRef<HTMLInputElement>>('ilkAlan');

  constructor() {
    // Pencere nasıl kapanırsa kapansın (üst ekran kaldırsa da) yazılan TC kimlik no bellekte bırakılmaz.
    this.destroyRef.onDestroy(() => this.form.set(bosSoforFormu()));
  }

  ngOnInit(): void {
    const kayit = this.kayit();
    this.acilanKayit.set(kayit);
    this.form.set(kayit ? soforFormuDoldur(kayit) : bosSoforFormu());
  }

  ngAfterViewInit(): void {
    this.ilkAlan().nativeElement.focus();
  }

  alan(degisiklik: Partial<SoforFormu>): void {
    this.form.update((f) => ({ ...f, ...degisiklik }));
  }

  /** Yalnız rakam ve en çok 11 hane kabul edilir; yapıştırılan boşluk, tire vb. kutudan da silinir. */
  tcYazildi(kutu: HTMLInputElement): void {
    const temiz = tcKimlikNoGirdisi(kutu.value);
    if (kutu.value !== temiz) kutu.value = temiz;
    this.alan({ tcKimlikNo: temiz });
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
    const istek = kayit
      ? this.api.guncelle(kayit.id, soforGuncelleIstegi(form, kayit.version))
      : this.api.ekle(soforEkleIstegi(form));
    this.kaydediliyor.set(true);
    this.hata.set(null);
    istek.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((r) => {
      this.kaydediliyor.set(false);
      if (onayaAlindi(r)) {
        // Onaya alınan istek uygulanmadı: başarı mesajı ve liste yenileme yok.
        this.toast.info(this.t('ONAYA_ALINDI'));
        this.formuTemizle();
        this.kapandi.emit();
        return;
      }
      if (!r.isSuccess || !r.value) {
        // Sunucu mesajı girilen numarayı yansıtsa bile ekrana yazılmaz.
        this.hata.set(tcMaskele(r.error ?? this.t('SOFOR_KAYDEDILEMEDI')));
        this.sorunlar.set(sorunMetinleri(r).map(tcMaskele));
        if (r.statusCode === 409) {
          this.cakismaGoruldu.set(true);
          this.cakisma.emit();
        }
        return;
      }
      this.toast.success(this.t(kayit ? 'SOFOR_GUNCELLENDI' : 'SOFOR_EKLENDI'));
      this.formuTemizle();
      this.kaydedildi.emit(r.value);
    });
  }

  /** X, Vazgeç, arka plan ve Esc; kayıt sürerken kapanmaz. Kapanırken form (yazılan TC dahil) temizlenir. */
  kapat(): void {
    if (this.kaydediliyor()) return;
    this.formuTemizle();
    this.kapandi.emit();
  }

  private formuTemizle(): void {
    this.form.set(bosSoforFormu());
    this.denendi.set(false);
  }

  private t(anahtar: string): string {
    return this.translation.translate(`ARAC_SOFOR.${anahtar}`);
  }
}
