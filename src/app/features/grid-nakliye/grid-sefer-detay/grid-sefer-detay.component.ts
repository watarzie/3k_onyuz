import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subject, switchMap } from 'rxjs';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { ConfirmService, duzMetin } from '../../../core/services/confirm.service';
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
import {
  GRID_SEFER_SINIRI,
  geriAlinanSayisi,
  iptalGerekcesiGecerli,
  seferDuzenlenebilir,
  seferIlerlemesi,
  seferIptalEdilebilir,
  seferProjeGruplari,
  seferYolaCikabilir,
} from '../ortak/grid-sefer-gorunumu';
import { TanimPenceresiDirective } from '../ortak/tanim-penceresi.directive';

/**
 * Grid seferi detayı (rota /grid-seferleri/:id, grid-seferleri R): başlık bilgileri, özet kartları ve kayıtların proje
 * proje gruplu tablosu. Proje no, kullanıcının o proje tipinin Grid R izni varsa projenin Grid ekranına bağlantıdır.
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

  readonly yazabilir = computed(() => this.permissions.canWrite(this.izin.GRID_SEFERLERI));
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
