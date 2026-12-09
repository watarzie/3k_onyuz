import { DatePipe, formatDate } from '@angular/common';
import { HttpErrorResponse, HttpResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Observable, Subject, finalize, switchMap } from 'rxjs';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { dosyaAdiBasliktan, dosyayiKaydet } from '../../../core/services/dosya-kaydet';
import { GridSeferService } from '../../../core/services/grid-sefer.service';
import { PermissionService } from '../../../core/services/permission.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { BreadcrumbComponent } from '../../../shared/components/breadcrumb/breadcrumb.component';
import { ReadOnlyBannerComponent } from '../../../shared/components/readonly-banner/readonly-banner.component';
import { StatCardComponent } from '../../../shared/components/stat-card/stat-card.component';
import { TanimPenceresiDirective } from '../../../shared/directives/tanim-penceresi.directive';
import {
  ApiResult,
  GridSeferDetayi,
  GridSeferDurum,
  GridSevkKaydi,
  GridSevkKaydiDurum,
  gridSeferMiktarMetni,
  gridSevkKaydiDurumEtiketi,
  gridSevkPartiTuruAnahtari,
  onayaAlindi,
} from '../../../shared/models/index';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import { tcMaskele } from '../../../shared/utils/tc-kimlik-no';
import { GridSeferDuzenleComponent } from '../grid-sefer-duzenle/grid-sefer-duzenle.component';
import {
  GRID_SEFER_SINIRI,
  geriAlinanSayisi,
  iptalGerekcesiGecerli,
  irsaliyeEkRevizyonlari,
  irsaliyeRevizyonu,
  seferDuzenlenebilir,
  seferGorunenDurumu,
  seferIlerlemesi,
  seferIptalEdilebilir,
  seferIrsaliyesiVar,
  seferProjeGruplari,
} from '../ortak/grid-sefer-gorunumu';

/** Detaydan indirilen dosya türü (aynı anda tek indirme). */
type SeferDosyasi = 'irsaliye' | 'excel' | 'rapor';

/**
 * Grid seferi detayı (rota /grid-seferleri/:id, grid-seferleri R): başlık bilgileri (irsaliye no, tarih ve N > 0 ise
 * "Rev. N" dahil), özet kartları ve kayıtların proje proje gruplu tablosu. Sefer Grid Sahası'nda irsaliye oluşturulunca
 * açılır; bu ekran raporlama ve takip içindir. İrsaliye kesildikten sonra eklenen kayıt satırında "Rev. N'de eklendi"
 * (eski kayıtta revizyon bilinmiyorsa "Sonradan eklendi") rozeti, tarih ve ekleyenle çıkar. Proje no, kullanıcının o
 * proje tipinin Grid R izni varsa projenin Grid ekranına bağlantıdır. GeriAlindi kayıtlar varsayılan gizlidir.
 *
 * Kayıtlar yalnız kullanıcının Grid R izni olan proje tiplerinden gelir; görünmeyen etkin kayıt varsa tablonun üstünde
 * "Yetkiniz olmayan proje tiplerinde N kalem daha var." notu çıkar. Özet kartları bütün kayıtlardandır.
 *
 * Dosyalar (`HttpResponse<Blob>`, sunucunun dosya adıyla), Yolda seferde: "İrsaliye Excel" grid-seferleri R ile; ek
 * kalemli revizyon varsa (`ekRevizyonlari`) "Tüm kalemler" ya da "Rev. N ekleri" seçilir (ekte kalem yoksa sunucu 404). "İrsaliye (PDF)" grid-sefer-irsaliye R ile (şoförün tam TC'sini
 * içerir). "Sefer raporu (PDF)" grid-seferleri R ile her durumda. Hata gövdesi Blob içinden çözülür ve TC maskelenir;
 * 429'da bekleme mesajı, 409/404'te sunucu mesajı gösterilir ve detay yeniden yüklenir.
 *
 * İşlemler grid-seferleri W ister ve sunucu kuralının aynasıdır: "Düzenle" (araç, şoför, açıklama; Yolda seferde irsaliye
 * revizyonu artar) iptal edilmemiş seferde; "İptal" iptal edilmemiş ve etkin kaydı (görünmeyenler dahil) yokken. 409'da
 * sunucu mesajı gösterilir ve detay yeniden yüklenir.
 *
 * İptal, `ConfirmService.askWithReason` yerine bu bileşenin kendi penceresiyle sorulur: gerekçe 5–500 karakter
 * denetlenir ve sunucunun 400 doğrulama yanıtında pencere açık kalır (kullanıcı gerekçeyi düzeltip yeniden gönderir).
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
  /** İptal isteği sürerken işlemler kilitlenir. */
  readonly islemde = signal(false);
  readonly duzenlePencere = signal(false);
  readonly iptalPencere = signal(false);
  readonly iptalGerekcesi = signal('');
  readonly iptalDenendi = signal(false);
  readonly iptalHatasi = signal<string | null>(null);
  /** Süren indirme; aynı anda ikinci indirme başlatılmaz. */
  readonly indiriliyor = signal<SeferDosyasi | null>(null);
  /** İrsaliye Excel'inin kapsamı: null tüm kalemler, N yalnız Rev. N'de eklenenler. */
  readonly excelRevizyonu = signal<number | null>(null);

  readonly yazabilir = computed(() => this.permissions.canWrite(this.izin.GRID_SEFERLERI));
  /** Sefer raporu (TC'siz) grid-seferleri R ister; ekranın kendi iznidir. */
  readonly raporIndirilebilir = computed(() => this.permissions.hasAccess(this.izin.GRID_SEFERLERI));
  /** İrsaliye kalem Excel'i: Yolda sefer ve grid-seferleri R (TC yok). */
  readonly excelIndirilebilir = computed(() => {
    const d = this.detay();
    return !!d && seferIrsaliyesiVar(d) && this.raporIndirilebilir();
  });
  /** İrsaliye PDF'i: Yolda sefer ve grid-sefer-irsaliye R (sunucu ayrıca grid-seferleri R ister). */
  readonly irsaliyeIndirilebilir = computed(() => {
    const d = this.detay();
    return !!d && seferIrsaliyesiVar(d) && this.permissions.hasAccess(this.izin.GRID_SEFER_IRSALIYE);
  });
  /**
   * Yetkisi olmayan proje tiplerinde kalem varken "Tüm kalemler" Excel'i sunulmaz (Excel bütün kalemleri içerir); yalnız
   * ek revizyonları indirilebilir.
   */
  readonly tumKalemlerKapali = computed(() => (this.detay()?.gizliKalemSayisi ?? 0) > 0);
  /** Seçili kapsam "Tüm kalemler" ve o seçenek kapalıysa Excel düğmesi kapalıdır. */
  readonly excelKapali = computed(() => this.tumKalemlerKapali() && this.excelRevizyonu() === null);
  /** Excel kapsam seçenekleri ("Rev. N ekleri"); ilk kesimde boş (yalnız tüm kalemler). */
  readonly excelRevizyonlari = computed(() => {
    const d = this.detay();
    const etiket = this.t('EXCEL_REV_EKLERI');
    return (d ? irsaliyeEkRevizyonlari(d) : []).map((rev) => ({ rev, etiket: etiket.replace('{n}', String(rev)) }));
  });
  /** "Rev. N" metni (N > 0); ilk kesimde null. */
  readonly revizyonMetni = computed(() => {
    const d = this.detay();
    const rev = d ? irsaliyeRevizyonu(d) : null;
    return rev === null ? null : this.t('REVIZYON').replace('{n}', String(rev));
  });
  readonly durumEtiketi = computed(() => {
    const d = this.detay();
    return d ? seferGorunenDurumu(d) : null;
  });
  readonly yukleniyorDurumu = computed(() => this.detay()?.durum === GridSeferDurum.Yukleniyor);
  /** Düzenle ve İptal düğmeleri: W ve iptal edilmemiş sefer. */
  readonly islemlerGorunur = computed(() => {
    const d = this.detay();
    return !!d && this.yazabilir() && d.durum !== GridSeferDurum.Iptal;
  });
  readonly duzenlenebilir = computed(() => !!this.detay() && seferDuzenlenebilir(this.detay()!));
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
            ekRozeti: this.ekRozetiMetni(k),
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
          this.detayAyarla(r.value);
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
    this.detayAyarla(detay);
  }

  /** Excel kapsamı seçimi: boş değer tüm kalemler, sayı o revizyonun ekleri. */
  excelRevizyonuSec(deger: string): void {
    const rev = Number(deger);
    this.excelRevizyonu.set(deger && Number.isInteger(rev) && rev >= 1 ? rev : null);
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
      if (onayaAlindi(r)) {
        // Onaya alındı, uygulanmadı: bilgi verilir; başarı mesajı ve detay yenileme yok.
        this.iptalPencere.set(false);
        this.toast.info(this.t('ONAYA_ALINDI'));
        return;
      }
      if (!r.isSuccess && r.statusCode !== 409) {
        // Doğrulama ve diğer hatalar pencerede kalır; kullanıcı gerekçeyi düzeltebilir.
        this.iptalHatasi.set(r.error || this.t('IPTAL_HATA'));
        return;
      }
      this.iptalPencere.set(false);
      this.sonucuIsle(r, 'IPTAL_TAMAM', 'IPTAL_HATA');
    });
  }

  /** İrsaliye kalem Excel'i: seçili kapsamla (tüm kalemler ya da Rev. N ekleri). */
  irsaliyeExcelIndir(): void {
    const d = this.detay();
    if (!d || !this.excelIndirilebilir() || this.indiriliyor() || this.excelKapali()) return;
    const rev = this.excelRevizyonu();
    const ad = `Irsaliye_Kalemleri_${d.irsaliyeNo ?? d.seferNo}${rev ? `_Rev${rev}` : ''}.xlsx`;
    // Ek kalemi olmayan revizyonda sunucu 404 döner: mesaj gösterilir, sefer duruyor diye detay yeniden yüklenmez.
    this.indir('excel', this.api.irsaliyeExcel(d.id, rev), ad, 'EXCEL_HATA', false);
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

  /** Yeni detay; seçili Excel revizyonu artık yoksa "tüm kalemler"e döner. */
  private detayAyarla(detay: GridSeferDetayi): void {
    this.detay.set(detay);
    const rev = this.excelRevizyonu();
    if (rev !== null && !irsaliyeEkRevizyonlari(detay).includes(rev)) this.excelRevizyonu.set(null);
    // "Tüm kalemler" kapalıysa (gizli kalem var) son ek revizyonu önceden seçilir.
    const ekler = irsaliyeEkRevizyonlari(detay);
    if (detay.gizliKalemSayisi > 0 && this.excelRevizyonu() === null && ekler.length) this.excelRevizyonu.set(ekler[ekler.length - 1]);
  }

  private indir(
    tur: SeferDosyasi,
    istek: Observable<HttpResponse<Blob>>,
    varsayilanAd: string,
    hataAnahtari: string,
    bulunamayindaYenile = true,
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
        if (durum === 409 || (durum === 404 && bulunamayindaYenile)) this.yukle();
      },
    });
  }

  /**
   * İrsaliye kesildikten sonra eklenen kaydın rozeti: "Rev. 2'de eklendi 28.11.2026 14:05 · Ad Soyad"; revizyonu
   * bilinmeyen eski kayıtta "Sonradan eklendi …". Kesimde giren kayıtta null.
   */
  private ekRozetiMetni(kayit: GridSevkKaydi): string | null {
    const rev = kayit.eklendigiRevizyonNo;
    if (!kayit.irsaliyeSonrasiEklendi && !(rev != null && rev > 0)) return null;
    const baslik = rev != null && rev > 0 ? this.t('REV_EKLENDI').replace('{n}', String(rev)) : this.t('SONRADAN_EKLENDI');
    const tarih = kayit.sefereEklenmeTarihi ? ` ${formatDate(kayit.sefereEklenmeTarihi, 'dd.MM.yyyy HH:mm', 'en-US')}` : '';
    const parcalar = [`${baslik}${tarih}`];
    if (kayit.sefereEkleyen?.trim()) parcalar.push(kayit.sefereEkleyen.trim());
    return parcalar.join(' · ');
  }

  /** Başarıda detay sunucunun döndürdüğü sürümle yenilenir; 409'da mesaj gösterilir ve detay yeniden yüklenir. */
  private sonucuIsle(r: ApiResult<GridSeferDetayi>, basari: string, hata: string): void {
    if (r.isSuccess && r.value) {
      this.detayAyarla(r.value);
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
