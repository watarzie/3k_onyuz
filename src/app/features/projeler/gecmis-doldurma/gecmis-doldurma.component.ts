import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, map, switchMap } from 'rxjs';
import { ConfirmService, duzMetin } from '../../../core/services/confirm.service';
import { ProjeMuduruService } from '../../../core/services/proje-muduru.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { ServerPagerComponent } from '../../../shared/components/server-pager/server-pager.component';
import { TanimPenceresiDirective } from '../../../shared/directives/tanim-penceresi.directive';
import {
  PROJE_MUDURU_DOLDURMA_EN_FAZLA,
  ProjeMuduruDoldurmaDurumu,
  ProjeMuduruDoldurmaOnizlemesi,
  ProjeMuduruDoldurmaSonucu,
  ProjeMuduruDoldurmaSuzgeci,
  onayaAlindi,
} from '../../../shared/models/index';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import {
  DOLDURMA_DURUMLARI,
  DOLDURMA_SAYFA_BOYUTLARI,
  DoldurmaTonu,
  doldurmaDurumAnahtari,
  doldurmaSatirGorunumu,
  doldurmaTonu,
  ozettekiSayi,
} from '../ortak/gecmis-doldurma-etiketleri';

/** Pencerenin adımı: bilgi ve önizleme düğmesi, önizleme tablosu, uygulama sonucu. */
export type DoldurmaAsamasi = 'giris' | 'onizleme' | 'sonuc';

/** Özet hapı: süzgeç düğmesi olarak da çalışır (null = bütün durumlar). */
export interface DoldurmaOzetHapi {
  readonly durum: ProjeMuduruDoldurmaDurumu | null;
  readonly anahtar: string;
  readonly sayi: number;
  readonly ton: DoldurmaTonu;
}

/**
 * Geçmiş projelere proje müdürü doldurma penceresi (Y-20; proje listesi "Diğer" menüsünden açılır). Çekide okunan
 * ad, hatırlanan yazılış ya da tek eşleşen kullanıcı adıyla sistem kullanıcısına bağlanır; eşleşmeyen projeler
 * atanmaz, kullanıcı oluşturulmaz. Önce önizleme alınır (veri değiştirmez).
 * "Önizlemeyi al", "Önizlemeyi yeniden al" ve "Kalan N proje için…" `yenile=true` ile kayıtlı çeki
 * dosyalarını yeniden taratır (ağır, hız sınırlı). Özet hapları durum süzgecidir; süzme ve sayfalama
 * sunucudadır, sayfa/süzgeç değişimi dosya açmaz, sunucunun önbellekteki son taramasından gösterilir.
 * "Uygula" açık onaydan sonra son önizlemenin plan özetini gönderir (en fazla 200 proje). Uygulama 409
 * alırsa (plan güncel değil ya da başka bir doldurma sürüyor; ikisi metinle ayrılmaz) sunucu mesajı
 * gösterilir ve iki yol sunulur: aynı planla "Tekrar dene" ya da "Önizlemeyi yeniden al". Pencereyi yalnız
 * sunucunun istediği iki izinle (proje-mudurleri W, proje-tum-projeler R) açan üst ekrandır.
 */
@Component({
  selector: 'app-gecmis-doldurma',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, TanimPenceresiDirective, ServerPagerComponent],
  templateUrl: './gecmis-doldurma.component.html',
  styleUrl: './gecmis-doldurma.component.scss',
})
export class GecmisDoldurmaComponent {
  private readonly api = inject(ProjeMuduruService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly translation = inject(TranslationService);
  private readonly destroyRef = inject(DestroyRef);

  /** Uygulama en az bir projeyi değiştirmiş olabilir: üst liste yenilenmelidir. */
  readonly uygulandi = output<ProjeMuduruDoldurmaSonucu>();
  readonly kapandi = output<void>();

  readonly EN_FAZLA = PROJE_MUDURU_DOLDURMA_EN_FAZLA;
  readonly SAYFA_BOYUTLARI = DOLDURMA_SAYFA_BOYUTLARI;

  readonly asama = signal<DoldurmaAsamasi>('giris');
  readonly onizleme = signal<ProjeMuduruDoldurmaOnizlemesi | null>(null);
  readonly yukleniyor = signal(false);
  readonly onizlemeHatasi = signal<string | null>(null);
  readonly durum = signal<ProjeMuduruDoldurmaDurumu | null>(null);
  readonly sayfa = signal(1);
  readonly boyut = signal<number>(DOLDURMA_SAYFA_BOYUTLARI[0]);
  readonly uygulaniyor = signal(false);
  readonly uygulamaHatasi = signal<string | null>(null);
  /**
   * Uygulama 409 aldı: plan güncel değil ya da başka bir doldurma sürüyor (sunucu mesajıyla ayrılmaz; ikincisinde
   * önbellek silinmez). Uygulama kilitlenmez: "Uygula" düğmesi aynı planla "Tekrar dene" olur, "Önizlemeyi yeniden
   * al" ikinci yoldur. Yeniden tarama ya da başarılı uygulama bunu kaldırır; önbellekten sayfa/süzgeç kaldırmaz.
   */
  readonly cakisma = signal(false);
  /** Kullanıcının onayladığı son plan: "Tekrar dene" aynı plan için onayı yeniden sormaz. */
  private onaylananPlan: string | null = null;
  readonly sonuc = signal<ProjeMuduruDoldurmaSonucu | null>(null);

  readonly ozetHaplari = computed<DoldurmaOzetHapi[]>(() => {
    const ozet = this.onizleme()?.ozet;
    if (!ozet) return [];
    return [
      { durum: null, anahtar: 'PROJE_MUDURU.DOLDUR.OZET_TOPLAM', sayi: ozet.toplamProje, ton: 'muted' },
      ...DOLDURMA_DURUMLARI.map((d) => ({
        durum: d,
        anahtar: doldurmaDurumAnahtari(d),
        sayi: ozettekiSayi(ozet, d),
        ton: doldurmaTonu(d),
      })),
    ];
  });
  readonly satirlar = computed(() => (this.onizleme()?.satirlar.items ?? []).map(doldurmaSatirGorunumu));
  readonly atanacak = computed(() => this.onizleme()?.ozet.atanacak ?? 0);
  readonly uygulanabilir = computed(
    () =>
      this.atanacak() > 0 &&
      !!this.onizleme()?.planOzeti &&
      !this.yukleniyor() &&
      !this.uygulaniyor(),
  );

  /** Düğme metinleri (dil değişince yeniden çevrilir). */
  readonly uygulaDugmesi = computed(() => this.t('UYGULA').replace('{sinir}', () => String(this.EN_FAZLA)));
  readonly kalanDugmesi = computed(() =>
    this.t('KALAN_DEVAM').replace('{n}', () => String(this.sonuc()?.kalanAtanacak ?? 0)),
  );

  private readonly istek = new Subject<ProjeMuduruDoldurmaSuzgeci>();

  constructor() {
    this.istek
      .pipe(
        switchMap((suzgec) =>
          this.api.gecmisDoldurmaOnizle(suzgec).pipe(map((r) => ({ r, yenile: suzgec.yenile === true }))),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ r, yenile }) => {
        this.yukleniyor.set(false);
        if (!r.isSuccess || !r.value) {
          // Aşama değişmez: girişte "Önizlemeyi al", önizlemede "Önizlemeyi yeniden al", sonuçta "Kalan N proje…"
          // düğmesi yerinde kalır; kullanıcı aynı yoldan yeniden dener.
          this.onizlemeHatasi.set(r.error || this.t('ONIZLEME_HATASI'));
          return;
        }
        // Sonuç yalnız yeni önizleme gelince bırakılır (hatada "Kalan N proje…" düğmesi kaybolmasın).
        this.sonuc.set(null);
        this.onizleme.set(r.value);
        // Sunucu son sayfadan büyük isteği son sayfaya çeker; ekran da o sayfada kalır.
        this.sayfa.set(r.value.satirlar.pageNumber || 1);
        if (yenile) {
          this.cakisma.set(false);
          this.uygulamaHatasi.set(null);
        }
        this.asama.set('onizleme');
      });
  }

  /**
   * İlk önizleme, 409 sonrası ya da kalan projeler için: dosyaları yeniden taratır, ilk sayfadan gösterir. Sonuç
   * ekranı yanıt başarılı gelene kadar kalır; hata (429, 409, ağ) olursa aynı düğmeyle yeniden denenir.
   */
  onizlemeyiAl(): void {
    if (this.uygulaniyor()) return;
    this.sayfa.set(1);
    this.yukle(true);
  }

  durumSec(durum: ProjeMuduruDoldurmaDurumu | null): void {
    if (this.durum() === durum || this.uygulaniyor()) return;
    this.durum.set(durum);
    this.sayfa.set(1);
    this.yukle();
  }

  sayfaDegisti(sayfa: number): void {
    this.sayfa.set(sayfa);
    this.yukle();
  }

  boyutDegisti(boyut: number): void {
    this.boyut.set(boyut);
    this.sayfa.set(1);
    this.yukle();
  }

  /** Açık onaydan sonra uygular; 409 sonrası aynı plan yeniden gönderilirken ("Tekrar dene") onay yeniden sorulmaz. */
  async uygula(): Promise<void> {
    const onizleme = this.onizleme();
    if (!onizleme || !this.uygulanabilir()) return;
    if (this.cakisma() && onizleme.planOzeti === this.onaylananPlan) {
      this.gonder(onizleme.planOzeti);
      return;
    }
    const sayi = (n: number) => `<strong>${duzMetin(n)}</strong>`;
    const onay = await this.confirm.ask({
      title: this.t('ONAY_BASLIK'),
      message: this.t('ONAY_MESAJ')
        .replace('{atanacak}', () => sayi(onizleme.ozet.atanacak))
        .replace('{sinir}', () => sayi(this.EN_FAZLA)),
      confirmText: this.t('ONAY_DUGME'),
      cancelText: this.translation.translate('PROJE_MUDURU.VAZGEC'),
      type: 'warning',
    });
    // Onay beklerken önizleme değişmiş olabilir (sayfa/süzgeç); gönderilen plan her zaman son önizlemeninkidir.
    if (!onay || !this.uygulanabilir()) return;
    const plan = this.onizleme()!.planOzeti;
    this.onaylananPlan = plan;
    this.gonder(plan);
  }

  private gonder(plan: string): void {
    this.uygulaniyor.set(true);
    this.uygulamaHatasi.set(null);
    this.api
      .gecmisDoldur({ planOzeti: plan, enFazlaProje: this.EN_FAZLA })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((r) => {
        this.uygulaniyor.set(false);
        if (onayaAlindi(r)) {
          // Uç onaya bağlı değildir; yine de 202 gelirse uygulanmış sayılmaz.
          this.toast.info(this.translation.translate('PROJE_MUDURU.ONAYA_ALINDI'));
          return;
        }
        if (!r.isSuccess || !r.value) {
          this.cakisma.set(r.statusCode === 409);
          this.uygulamaHatasi.set(r.error || this.t('UYGULAMA_HATASI'));
          return;
        }
        this.cakisma.set(false);
        this.sonuc.set(r.value);
        this.asama.set('sonuc');
        const guncellenen = String(r.value.guncellenenProje);
        this.toast.success(this.t('UYGULANDI').replace('{n}', () => guncellenen));
        this.uygulandi.emit(r.value);
      });
  }

  /** X, Vazgeç, arka plan ve Esc; uygulama sürerken kapanmaz (önizleme isteği kapanınca iptal olur). */
  kapat(): void {
    if (this.uygulaniyor()) return;
    this.kapandi.emit();
  }

  /** `yenile` yalnız açık yeniden tarama düğmelerinden gelir; sayfa, boyut ve süzgeç son taramadan sayfalanır. */
  private yukle(yenile = false): void {
    this.yukleniyor.set(true);
    this.onizlemeHatasi.set(null);
    this.istek.next({ sayfa: this.sayfa(), boyut: this.boyut(), durum: this.durum(), ...(yenile ? { yenile } : {}) });
  }

  private t(anahtar: string): string {
    return this.translation.translate(`PROJE_MUDURU.DOLDUR.${anahtar}`);
  }
}
