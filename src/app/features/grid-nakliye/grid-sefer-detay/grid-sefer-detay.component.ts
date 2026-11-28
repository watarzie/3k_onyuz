import { DatePipe, formatDate } from '@angular/common';
import { HttpErrorResponse, HttpResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Observable, Subject, finalize, switchMap } from 'rxjs';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { ConfirmService, duzMetin } from '../../../core/services/confirm.service';
import { dosyaAdiBasliktan, dosyayiKaydet } from '../../../core/services/dosya-kaydet';
import { GridSeferService } from '../../../core/services/grid-sefer.service';
import { PermissionService } from '../../../core/services/permission.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { BreadcrumbComponent } from '../../../shared/components/breadcrumb/breadcrumb.component';
import { ReadOnlyBannerComponent } from '../../../shared/components/readonly-banner/readonly-banner.component';
import { StatCardComponent } from '../../../shared/components/stat-card/stat-card.component';
import {
  ApiResult,
  GridSeferDetayi,
  GridSeferDurum,
  GridSevkKaydiDurum,
  gridSeferDurumEtiketi,
  gridSeferMiktarMetni,
  gridSevkKaydiDurumEtiketi,
  gridSevkPartiTuruAnahtari,
} from '../../../shared/models/index';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import { GridSeferDuzenleComponent } from '../grid-sefer-duzenle/grid-sefer-duzenle.component';
import { GridSeferKayitBaglaComponent } from '../grid-sefer-kayit-bagla/grid-sefer-kayit-bagla.component';
import {
  GRID_SEFER_SINIRI,
  geriAlinanSayisi,
  iptalGerekcesiGecerli,
  irsaliyeRevizyonu,
  seferDuzenlenebilir,
  seferIlerlemesi,
  seferIptalEdilebilir,
  seferIrsaliyesiVar,
  seferKayitBaglanabilir,
  seferProjeGruplari,
  seferYolaCikabilir,
} from '../ortak/grid-sefer-gorunumu';
import { TanimPenceresiDirective } from '../ortak/tanim-penceresi.directive';
import { tcMaskele } from '../ortak/tc-kimlik-no';

/** Detaydan indirilen dosya türü (aynı anda tek indirme). */
type SeferDosyasi = 'irsaliye' | 'rapor';

/**
 * Grid seferi detayı (rota /grid-seferleri/:id, grid-seferleri R): başlık bilgileri (irsaliye no, tarih ve N > 0 ise
 * "Rev. N" dahil), özet kartları ve kayıtların proje proje gruplu tablosu. İrsaliye kesildikten sonra eklenen kayıt
 * satırında "Sonradan eklendi gg.aa.yyyy ss:dd · ekleyen" rozeti çıkar. Proje no, kullanıcının o proje tipinin Grid R izni varsa projenin Grid ekranına bağlantıdır.
 * GeriAlindi kayıtlar varsayılan gizlidir, açılınca soluk gösterilir.
 *
 * Kayıtlar yalnız kullanıcının Grid R izni olan proje tiplerinden gelir; görünmeyen etkin kayıt varsa tablonun üstünde
 * "Yetkiniz olmayan proje tiplerinde N kalem daha var." notu çıkar. Özet kartları bütün kayıtlardandır.
 *
 * İşlemler grid-seferleri W ister ve sunucu kuralının aynasıdır (kesin karar sunucunundur): "Düzenle" ve "Yola çıktı"
 * Yukleniyor seferde (yola çıktı en az bir Yolda kayıtla; gövdede ekrandaki kalem sayısı ve toplam miktar gider, sefere
 * arada kalem eklendiyse sunucu 409 verir), "İptal" Yukleniyor ve etkin kaydı yokken. 409'da sunucu mesajı gösterilir
 * ve detay yeniden yüklenir.
 *
 * Dosyalar (`HttpResponse<Blob>`, sunucunun dosya adıyla): "Sefer raporu (PDF)" grid-seferleri R ile her durumda;
 * "İrsaliye (PDF)" yalnız Yolda seferde ve grid-sefer-irsaliye R ile (PDF şoförün tam TC'sini içerir). Hata gövdesi Blob
 * içinden çözülür; 429'da (dışa aktarım hız sınırı) bekleme mesajı, 409/404'te sunucu mesajı gösterilir ve detay
 * yeniden yüklenir.
 *
 * "Sevk kaydı bağla" (grid-seferleri W) Yukleniyor seferde ve çıkışı 30 gün içindeki Yolda seferde sunulur; sefersiz
 * sevkleri bu sefere bağlayan pencereyi açar. Başarıda detay sunucunun döndürdüğüyle yenilenir; 409'da pencere kapanır
 * ve detay yeniden yüklenir.
 *
 * İptal, `ConfirmService.askWithReason` yerine bu bileşenin kendi penceresiyle sorulur: gerekçe 5–500 karakter
 * denetlenir ve sunucunun 400 doğrulama yanıtında pencere açık kalır (kullanıcı gerekçeyi düzeltip yeniden gönderir);
 * askWithReason onaydan sonra kapanır ve uzunluk denetimi yapmaz.
 */
@Component({
  selector: 'app-grid-sefer-detay',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    RouterLink,
    BreadcrumbComponent,
    ReadOnlyBannerComponent,
    StatCardComponent,
    TranslatePipe,
    TanimPenceresiDirective,
    GridSeferDuzenleComponent,
    GridSeferKayitBaglaComponent,
  ],
  templateUrl: './grid-sefer-detay.component.html',
  styleUrls: [
    '../ortak/tanim-listesi.scss',
    '../ortak/tanim-penceresi.scss',
    '../ortak/grid-sefer.scss',
    './grid-sefer-detay.component.scss',
  ],
})
export class GridSeferDetayComponent implements OnInit {
  private readonly api = inject(GridSeferService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly translation = inject(TranslationService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  readonly permissions = inject(PermissionService);
  readonly izin = YETKI.GRID_NAKLIYE;
  readonly SINIR = GRID_SEFER_SINIRI;

  readonly seferId = signal(0);
  readonly detay = signal<GridSeferDetayi | null>(null);
  readonly yukleniyor = signal(false);
  /** Detay alınamadı; `bulunamadi` 404'te. */
  readonly hata = signal<{ mesaj: string; bulunamadi: boolean } | null>(null);
  readonly geriAlinanlariGoster = signal(false);
  /** Yola çıktı / iptal isteği sürerken işlemler kilitlenir. */
  readonly islemde = signal(false);
  readonly duzenlePencere = signal(false);
  readonly iptalPencere = signal(false);
  readonly iptalGerekcesi = signal('');
  readonly iptalDenendi = signal(false);
  readonly iptalHatasi = signal<string | null>(null);
  readonly baglaPencere = signal(false);
  /** Süren indirme; aynı anda ikinci indirme başlatılmaz. */
  readonly indiriliyor = signal<SeferDosyasi | null>(null);

  readonly yazabilir = computed(() => this.permissions.canWrite(this.izin.GRID_SEFERLERI));
  /** Sefer raporu (TC'siz) grid-seferleri R ister; ekranın kendi iznidir. */
  readonly raporIndirilebilir = computed(() => this.permissions.hasAccess(this.izin.GRID_SEFERLERI));
  /** İrsaliye PDF'i: Yolda sefer ve grid-sefer-irsaliye R (sunucu ayrıca grid-seferleri R ister). */
  readonly irsaliyeIndirilebilir = computed(() => {
    const d = this.detay();
    return !!d && seferIrsaliyesiVar(d) && this.permissions.hasAccess(this.izin.GRID_SEFER_IRSALIYE);
  });
  /** Sefersiz kayıt bağlama: grid-seferleri W ve Yukleniyor ya da çıkışı 30 gün içindeki Yolda sefer. */
  readonly kayitBaglanabilir = computed(() => {
    const d = this.detay();
    return !!d && this.yazabilir() && seferKayitBaglanabilir(d);
  });
  /** "Rev. N" metni (N > 0); ilk kesimde null. */
  readonly revizyonMetni = computed(() => {
    const d = this.detay();
    const rev = d ? irsaliyeRevizyonu(d) : null;
    return rev === null ? null : this.t('REVIZYON').replace('{n}', String(rev));
  });
  readonly durumEtiketi = computed(() => {
    const d = this.detay();
    return d ? gridSeferDurumEtiketi(d.durum) : null;
  });
  readonly yukleniyorDurumu = computed(() => this.detay()?.durum === GridSeferDurum.Yukleniyor);
  readonly duzenlenebilir = computed(() => !!this.detay() && seferDuzenlenebilir(this.detay()!));
  readonly yolaCikabilir = computed(() => !!this.detay() && seferYolaCikabilir(this.detay()!));
  readonly iptalEdilebilir = computed(() => !!this.detay() && seferIptalEdilebilir(this.detay()!));
  readonly iptalGerekcesiHatali = computed(() => this.iptalDenendi() && !iptalGerekcesiGecerli(this.iptalGerekcesi()));

  readonly ozet = computed(() => {
    const d = this.detay();
    if (!d) return null;
    const dil = this.translation.currentLang();
    const ilerleme = seferIlerlemesi(d);
    return {
      teslim: `${gridSeferMiktarMetni(ilerleme.teslimAlinan, dil)} / ${gridSeferMiktarMetni(ilerleme.toplam, dil)}`,
      yuzde: ilerleme.yuzde,
    };
  });

  readonly geriAlinan = computed(() => geriAlinanSayisi(this.detay()?.kayitlar ?? []));
  /** Yetkisi olmayan proje tiplerindeki etkin kalemler için not; yoksa null. */
  readonly gizliKalemNotu = computed(() => {
    const sayi = this.detay()?.gizliKalemSayisi ?? 0;
    return sayi > 0 ? this.t('GIZLI_KALEM_NOTU').replace('{n}', String(sayi)) : null;
  });

  /** Proje proje gruplu, ekrana hazır kayıt satırları. */
  readonly gruplar = computed(() => {
    const d = this.detay();
    if (!d) return [];
    const dil = this.translation.currentLang();
    return seferProjeGruplari(d.kayitlar, this.geriAlinanlariGoster(), (kod) => this.permissions.hasAccess(kod)).map(
      (grup) => ({
        ...grup,
        satirlar: grup.kayitlar.map((k) => {
          const durum = gridSevkKaydiDurumEtiketi(k.durum);
          const geriAlindi = k.durum === GridSevkKaydiDurum.GeriAlindi;
          const miktar = `${gridSeferMiktarMetni(k.miktar, dil)} ${k.birim}`;
          return {
            ...k,
            durumAnahtari: durum.anahtar,
            durumTonu: durum.ton,
            partiAnahtari: gridSevkPartiTuruAnahtari(k.partiTuru),
            // Geri alınan kaydın miktarı iz olarak durur; "gitti" gibi okunmasın diye açıkça etiketlenir.
            miktarMetni: geriAlindi ? `${this.t('GERI_ALINAN_MIKTAR')}: ${miktar}` : miktar,
            teslimMetni: gridSeferMiktarMetni(k.teslimAlinanMiktar, dil),
            geriAlindi,
            ekRozeti: k.irsaliyeSonrasiEklendi ? this.ekRozetiMetni(k.sefereEklenmeTarihi, k.sefereEkleyen) : null,
          };
        }),
      }),
    );
  });

  readonly breadcrumb = computed(() => [
    { label: this.translation.translate('COMMON.DASHBOARD'), link: '/dashboard' },
    { label: this.translation.translate('MENU.GRID_SEFERLERI'), link: '/grid-seferleri' },
    { label: this.detay()?.seferNo ?? '…' },
  ]);

  private readonly istek = new Subject<number>();

  constructor() {
    this.istek
      .pipe(switchMap((id) => this.api.detay(id)), takeUntilDestroyed())
      .subscribe((r) => {
        this.yukleniyor.set(false);
        if (r.isSuccess && r.value) {
          this.detay.set(r.value);
          this.hata.set(null);
          return;
        }
        this.detay.set(null);
        this.hata.set({ mesaj: r.error ?? '', bulunamadi: r.statusCode === 404 });
      });
  }

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = Number(params.get('id'));
      this.seferId.set(Number.isInteger(id) && id > 0 ? id : 0);
      this.detay.set(null);
      this.yukle();
    });
  }

  yukle(): void {
    const id = this.seferId();
    if (!id) {
      this.hata.set({ mesaj: '', bulunamadi: true });
      return;
    }
    this.yukleniyor.set(true);
    this.istek.next(id);
  }

  duzenle(): void {
    if (this.yazabilir() && this.duzenlenebilir() && !this.islemde()) this.duzenlePencere.set(true);
  }

  duzenlendi(detay: GridSeferDetayi): void {
    this.duzenlePencere.set(false);
    this.detay.set(detay);
  }

  /** Onay penceresinden sonra seferi yola çıkarır; geri alınamaz. */
  async yolaCikti(): Promise<void> {
    const d = this.detay();
    if (!d || !this.yazabilir() || !seferYolaCikabilir(d) || this.islemde()) return;
    this.islemde.set(true);
    const onay = await this.confirm.ask({
      title: this.t('YOLA_CIKTI_BASLIK'),
      message: `<strong>${duzMetin(d.seferNo)} · ${duzMetin(d.aracPlaka)}</strong><br>${duzMetin(this.t('YOLA_CIKTI_ONAY'))}`,
      confirmText: this.t('YOLA_CIKTI_EVET'),
      cancelText: this.t('VAZGEC'),
      type: 'warning',
    });
    if (!onay) {
      this.islemde.set(false);
      return;
    }
    this.api.yolaCikti(d.id, { version: d.version, kalemSayisi: d.kalemSayisi, toplamMiktar: d.toplamMiktar }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe((r) => {
      this.islemde.set(false);
      this.sonucuIsle(r, 'YOLA_CIKTI_TAMAM', 'YOLA_CIKTI_HATA');
    });
  }

  iptalAc(): void {
    if (!this.yazabilir() || !this.iptalEdilebilir() || this.islemde()) return;
    this.iptalGerekcesi.set('');
    this.iptalDenendi.set(false);
    this.iptalHatasi.set(null);
    this.iptalPencere.set(true);
  }

  iptalKapat(): void {
    if (!this.islemde()) this.iptalPencere.set(false);
  }

  iptalEt(): void {
    const d = this.detay();
    if (!d || this.islemde()) return;
    this.iptalDenendi.set(true);
    const gerekce = this.iptalGerekcesi().trim();
    if (!iptalGerekcesiGecerli(gerekce)) return;
    this.islemde.set(true);
    this.iptalHatasi.set(null);
    this.api.iptal(d.id, gerekce, d.version).pipe(takeUntilDestroyed(this.destroyRef)).subscribe((r) => {
      this.islemde.set(false);
      if (!r.isSuccess && r.statusCode !== 409) {
        // Doğrulama ve diğer hatalar pencerede kalır; kullanıcı gerekçeyi düzeltebilir.
        this.iptalHatasi.set(r.error || this.t('IPTAL_HATA'));
        return;
      }
      this.iptalPencere.set(false);
      this.sonucuIsle(r, 'IPTAL_TAMAM', 'IPTAL_HATA');
    });
  }

  /** İrsaliye PDF'i; yalnız Yolda seferde ve grid-sefer-irsaliye R ile. */
  irsaliyeIndir(): void {
    const d = this.detay();
    if (!d || !this.irsaliyeIndirilebilir() || this.indiriliyor()) return;
    this.indir('irsaliye', this.api.irsaliye(d.id), `Irsaliye_${d.irsaliyeNo ?? d.seferNo}.pdf`, 'IRSALIYE_HATA');
  }

  /** Tek sefer raporu (TC'siz); her durumda. */
  seferRaporuIndir(): void {
    const d = this.detay();
    if (!d || !this.raporIndirilebilir() || this.indiriliyor()) return;
    this.indir('rapor', this.api.seferRaporu(d.id), `Sefer_${d.seferNo}.pdf`, 'RAPOR_HATA');
  }

  baglaAc(): void {
    if (this.kayitBaglanabilir() && !this.islemde()) this.baglaPencere.set(true);
  }

  /** Kayıtlar bağlandı: detay sunucunun döndürdüğüyle (yeni sürüm, kalemler, revizyon) yenilenir. */
  baglandi(detay: GridSeferDetayi): void {
    this.baglaPencere.set(false);
    this.detay.set(detay);
  }

  /** Bağlama 409/404: mesajı pencere gösterdi; pencere kapanır ve detay yeniden yüklenir. */
  baglamaCakismasi(): void {
    this.baglaPencere.set(false);
    this.yukle();
  }

  private indir(
    tur: SeferDosyasi,
    istek: Observable<HttpResponse<Blob>>,
    varsayilanAd: string,
    hataAnahtari: string,
  ): void {
    this.indiriliyor.set(tur);
    istek.pipe(finalize(() => this.indiriliyor.set(null)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (yanit) =>
        dosyayiKaydet(yanit.body ?? new Blob(), dosyaAdiBasliktan(yanit.headers.get('Content-Disposition'), varsayilanAd)),
      error: async (hata: unknown) => {
        const durum = hata instanceof HttpErrorResponse ? hata.status : 0;
        const varsayilan = this.t(durum === 429 ? 'INDIRME_SINIRI' : hataAnahtari);
        // İrsaliye TC içerir: sunucu metni ne olursa olsun 11 haneli diziler ekrana yazılmaz.
        this.toast.error(tcMaskele(await this.api.downloadErrorMessage(hata, varsayilan)));
        // Sefer arada değişti (ör. artık Yolda değil) ya da silindi: ekran sunucunun hâline getirilir.
        if (durum === 409 || durum === 404) this.yukle();
      },
    });
  }

  /** "Sonradan eklendi 28.11.2026 14:05 · Ad Soyad"; tarih ya da ekleyen yoksa o parça yazılmaz. */
  private ekRozetiMetni(tarih: string | null, ekleyen: string | null): string {
    const tarihMetni = tarih ? ` ${formatDate(tarih, 'dd.MM.yyyy HH:mm', 'en-US')}` : '';
    const parcalar = [`${this.t('SONRADAN_EKLENDI')}${tarihMetni}`];
    if (ekleyen?.trim()) parcalar.push(ekleyen.trim());
    return parcalar.join(' · ');
  }

  /** Başarıda detay sunucunun döndürdüğü sürümle yenilenir; 409'da mesaj gösterilir ve detay yeniden yüklenir. */
  private sonucuIsle(r: ApiResult<GridSeferDetayi>, basari: string, hata: string): void {
    if (r.isSuccess && r.value) {
      this.detay.set(r.value);
      this.toast.success(this.t(basari));
      return;
    }
    this.toast.error(r.error || this.t(hata));
    if (r.statusCode === 409 || r.statusCode === 404) this.yukle();
  }

  private t(anahtar: string): string {
    return this.translation.translate(`GRID_SEFER.${anahtar}`);
  }
}
