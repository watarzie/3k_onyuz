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
import { GridSeferService } from '../../../core/services/grid-sefer.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { GridSeferDetayi, GridSeferOzeti, GridSeferSecenekleri } from '../../../shared/models/index';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import { sorunMetinleri } from '../ortak/arac-sofor-formlari';
import { GRID_SEFER_SINIRI, secenekSuz } from '../ortak/grid-sefer-gorunumu';
import { TanimPenceresiDirective } from '../ortak/tanim-penceresi.directive';

/** Pencerede seçili araç ya da şoför: kimlik ve gösterim metni (düzenlemede seferdeki kopyadan gelir). */
export interface SeferSecimi {
  id: number;
  metin: string;
}

export type SeferAlani = 'arac' | 'sofor' | 'aciklama';

/**
 * Grid seferi açma / düzenleme penceresi. Çağrılan uçlar (secenekler, açma, düzenleme) grid-seferleri W ister; pencereyi
 * yalnız o izne sahip kullanıcıya açan üst ekrandır. Düzenleme yalnız Yukleniyor seferde sunulur (sunucu da denetler).
 *
 * Araç ve şoför seçenekleri tek istekte `GET api/grid-seferleri/secenekler`dan gelir: yalnız aktif araçlar, yalnız aktif
 * ve kimliği kayıtlı şoförler (süzme sunucudadır). Liste sayfasız ve kısadır; arama kutusu gelen listeyi yerelde süzer.
 * Pencere hangi kayıtla açıldıysa onu kaydeder; 409'da sunucu mesajı gösterilir ve üst ekran yenilenir, kayıt arada
 * değiştiyse (üstteki sürüm farklıysa) kayıt kapanır ve yeniden açma notu çıkar.
 */
@Component({
  selector: 'app-grid-sefer-duzenle',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, TanimPenceresiDirective],
  templateUrl: './grid-sefer-duzenle.component.html',
  styleUrls: ['../ortak/tanim-penceresi.scss', './grid-sefer-duzenle.component.scss'],
})
export class GridSeferDuzenleComponent implements OnInit, AfterViewInit {
  private readonly api = inject(GridSeferService);
  private readonly toast = inject(ToastService);
  private readonly translation = inject(TranslationService);
  private readonly destroyRef = inject(DestroyRef);

  /** Düzenlenecek sefer; null ise yeni sefer. Yalnız açılışta okunur. */
  readonly kayit = input<GridSeferOzeti | null>(null);
  /** Üst ekrandaki bu seferin güncel sürümü; 409'dan sonra kaydın gerçekten değişip değişmediği bununla anlaşılır. */
  readonly guncelSurum = input<number | null>(null);
  readonly kaydedildi = output<GridSeferDetayi>();
  /** Sunucu 409 döndü: üst ekran yenilenmelidir. */
  readonly cakisma = output<void>();
  readonly kapandi = output<void>();

  readonly SINIR = GRID_SEFER_SINIRI;

  readonly acilanKayit = signal<GridSeferOzeti | null>(null);
  readonly arac = signal<SeferSecimi | null>(null);
  readonly sofor = signal<SeferSecimi | null>(null);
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
  readonly aracArama = signal('');
  readonly soforArama = signal('');

  readonly yeni = computed(() => this.acilanKayit() === null);
  readonly surumEskidi = computed(() => {
    const kayit = this.acilanKayit();
    return !!kayit && this.cakismaGoruldu() && this.guncelSurum() !== kayit.version;
  });

  readonly aracSatirlari = computed<SeferSecimi[]>(() =>
    secenekSuz(this.secenekler()?.araclar ?? [], this.aracArama(), (a) => a.plakaGosterim)
      .map((a) => ({ id: a.id, metin: a.plakaGosterim })));
  readonly soforSatirlari = computed<SeferSecimi[]>(() =>
    secenekSuz(this.secenekler()?.soforler ?? [], this.soforArama(), (s) => s.adSoyad)
      .map((s) => ({ id: s.id, metin: s.adSoyad })));

  private readonly tumHatalar = computed(() => {
    const hatalar: Partial<Record<SeferAlani, string>> = {};
    if (!this.arac()) hatalar.arac = 'GRID_SEFER.HATA_ARAC_ZORUNLU';
    if (!this.sofor()) hatalar.sofor = 'GRID_SEFER.HATA_SOFOR_ZORUNLU';
    if (this.aciklama().trim().length > GRID_SEFER_SINIRI.aciklama) hatalar.aciklama = 'GRID_SEFER.HATA_COK_UZUN';
    return hatalar;
  });
  readonly hatalar = computed(() => (this.denendi() ? this.tumHatalar() : {}));

  private readonly ilkAlan = viewChild<ElementRef<HTMLElement>>('ilkAlan');

  ngOnInit(): void {
    const kayit = this.kayit();
    this.acilanKayit.set(kayit);
    if (kayit) {
      this.arac.set({ id: kayit.aracId, metin: kayit.aracPlaka });
      this.sofor.set({ id: kayit.soforId, metin: kayit.soforAdSoyad });
      this.aciklama.set(kayit.aciklama ?? '');
    }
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
    this.ilkAlan()?.nativeElement.focus();
  }

  aracSec(satir: SeferSecimi): void {
    this.arac.set({ ...satir });
  }

  soforSec(satir: SeferSecimi): void {
    this.sofor.set({ ...satir });
  }

  aracDegistir(): void {
    this.arac.set(null);
  }

  soforDegistir(): void {
    this.sofor.set(null);
  }

  kaydet(): void {
    if (this.kaydediliyor() || this.surumEskidi()) return;
    this.denendi.set(true);
    this.sorunlar.set([]);
    const arac = this.arac();
    const sofor = this.sofor();
    if (Object.keys(this.tumHatalar()).length || !arac || !sofor) {
      this.hata.set(this.translation.translate('GRID_SEFER.HATA_FORM'));
      return;
    }
    const kayit = this.acilanKayit();
    const govde = { aracId: arac.id, soforId: sofor.id, aciklama: this.aciklama().trim() || null };
    const istek = kayit
      ? this.api.guncelle(kayit.id, { ...govde, version: kayit.version })
      : this.api.olustur(govde);
    this.kaydediliyor.set(true);
    this.hata.set(null);
    istek.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((r) => {
      this.kaydediliyor.set(false);
      if (!r.isSuccess || !r.value) {
        this.hata.set(r.error || this.translation.translate('GRID_SEFER.KAYDEDILEMEDI'));
        this.sorunlar.set(sorunMetinleri(r));
        if (r.statusCode === 409) {
          this.cakismaGoruldu.set(true);
          this.cakisma.emit();
        }
        return;
      }
      this.toast.success(this.translation.translate(kayit ? 'GRID_SEFER.GUNCELLENDI' : 'GRID_SEFER.ACILDI'));
      this.kaydedildi.emit(r.value);
    });
  }

  /** X, Vazgeç, arka plan ve Esc; kayıt sürerken kapanmaz. */
  kapat(): void {
    if (!this.kaydediliyor()) this.kapandi.emit();
  }
}
