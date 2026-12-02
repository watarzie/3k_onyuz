import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { GridSeferService } from '../../../core/services/grid-sefer.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import {
  AracSoforSecimi,
  AracSoforSeciciComponent,
} from '../../../shared/components/arac-sofor-secici/arac-sofor-secici.component';
import { TanimPenceresiDirective } from '../../../shared/directives/tanim-penceresi.directive';
import { GridSeferDetayi, GridSeferOzeti, GridSeferSecenekleri, onayaAlindi } from '../../../shared/models/index';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import { sorunMetinleri } from '../ortak/arac-sofor-formlari';
import { GRID_SEFER_SINIRI, seferDuzenlemesiRevizyonArtirir } from '../ortak/grid-sefer-gorunumu';

export type SeferAlani = 'arac' | 'sofor' | 'aciklama';

/**
 * Grid seferi düzenleme penceresi (araç, şoför, açıklama). Sefer yalnız Grid Sahası'nda irsaliye oluşturulunca açılır;
 * bu pencere yeni sefer açmaz. Çağrılan uçlar (secenekler, düzenleme) grid-seferleri W ister; pencereyi yalnız o izne
 * sahip kullanıcıya açan üst ekrandır. Yola çıkmış (Yolda, irsaliyeli) seferde araç ya da şoför değiştirilirse kesilmiş
 * irsaliyenin içeriği değiştiği için pencere "revizyon artar" uyarısı gösterir; revizyonu sunucu artırır.
 *
 * Araç ve şoför seçenekleri tek istekte `GET api/grid-seferleri/secenekler`dan gelir (paylaşılan
 * `app-arac-sofor-secici`). Pencere hangi kayıtla açıldıysa onu kaydeder; 409'da sunucu mesajı gösterilir ve üst ekran
 * yenilenir, kayıt arada değiştiyse (üstteki sürüm farklıysa) kayıt kapanır ve yeniden açma notu çıkar.
 */
@Component({
  selector: 'app-grid-sefer-duzenle',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, TanimPenceresiDirective, AracSoforSeciciComponent],
  templateUrl: './grid-sefer-duzenle.component.html',
  styleUrls: ['../ortak/tanim-penceresi.scss', './grid-sefer-duzenle.component.scss'],
})
export class GridSeferDuzenleComponent implements OnInit, AfterViewInit {
  private readonly api = inject(GridSeferService);
  private readonly toast = inject(ToastService);
  private readonly translation = inject(TranslationService);
  private readonly destroyRef = inject(DestroyRef);

  /** Düzenlenecek sefer; yalnız açılışta okunur. */
  readonly kayit = input.required<GridSeferOzeti>();
  /** Üst ekrandaki bu seferin güncel sürümü; 409'dan sonra kaydın gerçekten değişip değişmediği bununla anlaşılır. */
  readonly guncelSurum = input<number | null>(null);
  readonly kaydedildi = output<GridSeferDetayi>();
  /** Sunucu 409 döndü: üst ekran yenilenmelidir. */
  readonly cakisma = output<void>();
  readonly kapandi = output<void>();

  readonly SINIR = GRID_SEFER_SINIRI;

  readonly acilanKayit = signal<GridSeferOzeti | null>(null);
  readonly arac = signal<AracSoforSecimi | null>(null);
  readonly sofor = signal<AracSoforSecimi | null>(null);
  readonly aciklama = signal('');
  readonly kaydediliyor = signal(false);
  readonly denendi = signal(false);
  readonly hata = signal<string | null>(null);
  readonly sorunlar = signal<string[]>([]);
  private readonly cakismaGoruldu = signal(false);

  /** null: henüz gelmedi. */
  readonly secenekler = signal<GridSeferSecenekleri | null>(null);
  /** Seçenekler alınamadı: sunucu mesajı (boş metin: varsayılan mesaj). */
  readonly secenekHatasi = signal<string | null>(null);

  readonly surumEskidi = computed(() => {
    const kayit = this.acilanKayit();
    return !!kayit && this.cakismaGoruldu() && this.guncelSurum() !== kayit.version;
  });

  /**
   * Yola çıkmış (irsaliyeli) seferde araç ya da şoför değiştirildiyse kaydedilince irsaliye "Rev. N+1" olur; uyarı metni
   * (değilse null). Açıklama irsaliyede yer almadığı için açıklama değişikliği revizyon artırmaz.
   */
  readonly revizyonUyarisi = computed(() => {
    const kayit = this.acilanKayit();
    if (!kayit || !seferDuzenlemesiRevizyonArtirir(kayit)) return null;
    if (this.arac()?.id === kayit.aracId && this.sofor()?.id === kayit.soforId) return null;
    return this.translation.translate('GRID_SEFER.DUZENLE_REVIZYON_UYARISI')
      .replace('{irsaliye}', kayit.irsaliyeNo ?? '')
      .replace('{rev}', String(kayit.irsaliyeRevizyonNo + 1));
  });

  private readonly tumHatalar = computed(() => {
    const hatalar: Partial<Record<SeferAlani, string>> = {};
    if (!this.arac()) hatalar.arac = 'GRID_SEFER.HATA_ARAC_ZORUNLU';
    if (!this.sofor()) hatalar.sofor = 'GRID_SEFER.HATA_SOFOR_ZORUNLU';
    if (this.aciklama().trim().length > GRID_SEFER_SINIRI.aciklama) hatalar.aciklama = 'GRID_SEFER.HATA_COK_UZUN';
    return hatalar;
  });
  readonly hatalar = computed(() => (this.denendi() ? this.tumHatalar() : {}));

  private readonly secici = viewChild(AracSoforSeciciComponent);

  ngOnInit(): void {
    const kayit = this.kayit();
    this.acilanKayit.set(kayit);
    this.arac.set({ id: kayit.aracId, metin: kayit.aracPlaka });
    this.sofor.set({ id: kayit.soforId, metin: kayit.soforAdSoyad });
    this.aciklama.set(kayit.aciklama ?? '');
    this.api.secenekler().pipe(takeUntilDestroyed(this.destroyRef)).subscribe((r) => {
      if (r.isSuccess && r.value) {
        this.secenekler.set(r.value);
        this.secenekHatasi.set(null);
        return;
      }
      this.secenekler.set({ araclar: [], soforler: [] });
      this.secenekHatasi.set(r.error ?? '');
    });
  }

  ngAfterViewInit(): void {
    this.secici()?.odakla();
  }

  kaydet(): void {
    const kayit = this.acilanKayit();
    if (!kayit || this.kaydediliyor() || this.surumEskidi()) return;
    this.denendi.set(true);
    this.sorunlar.set([]);
    const arac = this.arac();
    const sofor = this.sofor();
    if (Object.keys(this.tumHatalar()).length || !arac || !sofor) {
      this.hata.set(this.translation.translate('GRID_SEFER.HATA_FORM'));
      return;
    }
    this.kaydediliyor.set(true);
    this.hata.set(null);
    this.api
      .guncelle(kayit.id, { aracId: arac.id, soforId: sofor.id, aciklama: this.aciklama().trim() || null, version: kayit.version })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((r) => {
        this.kaydediliyor.set(false);
        if (onayaAlindi(r)) {
          // Onaya alındı, uygulanmadı: bilgi verilir ve pencere kapanır; başarı ve detay yenileme yok.
          this.toast.info(this.translation.translate('GRID_SEFER.ONAYA_ALINDI'));
          this.kapandi.emit();
          return;
        }
        if (!r.isSuccess || !r.value) {
          this.hata.set(r.error || this.translation.translate('GRID_SEFER.KAYDEDILEMEDI'));
          this.sorunlar.set(sorunMetinleri(r));
          if (r.statusCode === 409) {
            this.cakismaGoruldu.set(true);
            this.cakisma.emit();
          }
          return;
        }
        this.toast.success(this.translation.translate('GRID_SEFER.GUNCELLENDI'));
        this.kaydedildi.emit(r.value);
      });
  }

  /** X, Vazgeç, arka plan ve Esc; kayıt sürerken kapanmaz. */
  kapat(): void {
    if (!this.kaydediliyor()) this.kapandi.emit();
  }
}
