import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subject, debounceTime, finalize, map, switchMap } from 'rxjs';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { dosyaAdiBasliktan, dosyayiKaydet } from '../../../core/services/dosya-kaydet';
import { GridSeferService } from '../../../core/services/grid-sefer.service';
import { PermissionService } from '../../../core/services/permission.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { BreadcrumbComponent } from '../../../shared/components/breadcrumb/breadcrumb.component';
import { ReadOnlyBannerComponent } from '../../../shared/components/readonly-banner/readonly-banner.component';
import { ServerPagerComponent } from '../../../shared/components/server-pager/server-pager.component';
import {
  GridSeferDetayi,
  GridSeferDurum,
  GridSeferListeSuzgeci,
  GridSeferOzeti,
  GridSeferRaporBicimi,
  GridSeferRaporSuzgeci,
  PaginatedList,
  gridSeferDurumEtiketi,
  gridSeferMiktarMetni,
} from '../../../shared/models/index';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import { GridSeferDuzenleComponent } from '../grid-sefer-duzenle/grid-sefer-duzenle.component';
import {
  GRID_SEFER_SINIRI,
  SEFER_DURUM_SUZGECLERI,
  seferGorunenDurumu,
  seferIlerlemesi,
  tarihAraligiGecersiz,
} from '../ortak/grid-sefer-gorunumu';
import { ARAMA_GECIKMESI_MS, SAYFA_BOYUTLARI } from '../ortak/tanim-listesi';
import { tcMaskele } from '../ortak/tc-kimlik-no';

/** Tablodaki sefer satırı: durum etiketi ve teslim ilerlemesi hazır gelir. */
export interface GridSeferSatiri extends GridSeferOzeti {
  readonly durumAnahtari: string;
  readonly durumTonu: string;
  /** Yola çıkmış seferin teslim sonucu gösterildiğinde durumu açıklayan ipucu (çeviri anahtarı). */
  readonly durumIpucuAnahtari: string | null;
  readonly ilerlemeMetni: string;
  readonly ilerlemeYuzde: number;
  /** İptal edilmiş sefer soluk gösterilir. */
  readonly soluk: boolean;
}

/**
 * Grid Seferleri (rota /grid-seferleri, grid-seferleri): araçların Grid → 3K taşımaları. Liste sunucu sayfalıdır;
 * durum (tek durum ya da tümü), oluşturma tarihi aralığı ve arama (sefer no, plaka, şoför, proje no) sunucuda süzülür.
 * R listeyi ve detayı görür; W "Yeni sefer" açar (`?yeni=1` ile gelindiyse pencere açık başlar: sevk penceresindeki
 * "yeni sefer" bağlantısı). İstekler `switchMap` ile sıralanır; eski süzgecin yanıtı yenisinin üzerine yazmaz.
 *
 * "Dönem raporu" PDF ve Excel (grid-seferleri R) ekrandaki listeyi üreten son süzgeçle (durum, tarih aralığı, arama;
 * sayfasız, sunucuda en çok 1000 sefer, aşarsa 400 "Süzgeci daraltın") iner: gecikmeli arama henüz gitmeden basılırsa
 * rapor listede görünenle aynı kalır. Liste yüklenmemişken ya da tarih aralığı geçersizken düğmeler kapalıdır.
 */
@Component({
  selector: 'app-grid-seferleri',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    RouterLink,
    BreadcrumbComponent,
    ReadOnlyBannerComponent,
    ServerPagerComponent,
    TranslatePipe,
    GridSeferDuzenleComponent,
  ],
  templateUrl: './grid-seferleri.component.html',
  styleUrls: ['../ortak/tanim-listesi.scss', '../ortak/grid-sefer.scss', './grid-seferleri.component.scss'],
})
export class GridSeferleriComponent implements OnInit {
  private readonly api = inject(GridSeferService);
  private readonly toast = inject(ToastService);
  private readonly translation = inject(TranslationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly permissions = inject(PermissionService);
  readonly izin = YETKI.GRID_NAKLIYE;

  readonly SINIR = GRID_SEFER_SINIRI;
  readonly SAYFA_BOYUTLARI = SAYFA_BOYUTLARI;
  readonly DURUMLAR = SEFER_DURUM_SUZGECLERI.map((durum) => ({
    durum,
    anahtar: durum === null ? 'GRID_SEFER.TUMU' : gridSeferDurumEtiketi(durum).anahtar,
  }));

  readonly yazabilir = computed(() => this.permissions.canWrite(this.izin.GRID_SEFERLERI));
  /** Dönem raporu grid-seferleri R ister (ekranın kendi izni). */
  readonly raporIndirilebilir = computed(() => this.permissions.hasAccess(this.izin.GRID_SEFERLERI));
  /** Süren dönem raporu indirmesi; aynı anda ikincisi başlatılmaz. */
  readonly raporIndiriliyor = signal<GridSeferRaporBicimi | null>(null);
  /** Ekrandaki listeyi üreten son süzgeç (sayfasız); liste alınamadıysa null. Dönem raporu bununla iner. */
  readonly sonYuklenenSuzgec = signal<GridSeferRaporSuzgeci | null>(null);

  readonly durum = signal<GridSeferDurum | null>(null);
  readonly baslangic = signal('');
  readonly bitis = signal('');
  readonly arama = signal('');
  readonly sayfa = signal(1);
  readonly boyut = signal(SAYFA_BOYUTLARI[0]);
  readonly sonuc = signal<PaginatedList<GridSeferOzeti> | null>(null);
  readonly yukleniyor = signal(false);
  readonly hata = signal<string | null>(null);
  readonly tarihHatali = computed(() => tarihAraligiGecersiz(this.baslangic(), this.bitis()));
  /** Ekrandaki sonucu üreten süzgeç süzülmüş müydü (boş listenin açıklaması için). */
  private readonly sonucSuzuldu = signal(false);
  readonly bosAciklamasi = computed(() => (this.sonucSuzuldu() ? 'GRID_SEFER.BOS_SUZGEC' : 'GRID_SEFER.BOS_KAYIT_YOK'));

  readonly satirlar = computed<GridSeferSatiri[]>(() => {
    const dil = this.translation.currentLang();
    return (this.sonuc()?.items ?? []).map((sefer) => {
      const etiket = seferGorunenDurumu(sefer);
      const ilerleme = seferIlerlemesi(sefer);
      return {
        ...sefer,
        durumAnahtari: etiket.anahtar,
        durumTonu: etiket.ton,
        durumIpucuAnahtari: etiket.ipucuAnahtari,
        ilerlemeMetni: `${gridSeferMiktarMetni(ilerleme.teslimAlinan, dil)} / ${gridSeferMiktarMetni(ilerleme.toplam, dil)}`,
        ilerlemeYuzde: ilerleme.yuzde,
        soluk: sefer.durum === GridSeferDurum.Iptal,
      };
    });
  });

  readonly breadcrumb = computed(() => [
    { label: this.translation.translate('COMMON.DASHBOARD'), link: '/dashboard' },
    { label: this.translation.translate('MENU.GRID_SEFERLERI') },
  ]);

  /** "Yeni sefer" penceresi açık mı (listeden yalnız yeni sefer açılır; düzenleme detaydadır). */
  readonly yeniPencere = signal(false);

  private readonly istek = new Subject<GridSeferListeSuzgeci>();
  private readonly aramaAkisi = new Subject<void>();

  constructor() {
    this.istek
      .pipe(
        switchMap((suzgec) => this.api.liste(suzgec).pipe(map((yanit) => ({ yanit, suzgec })))),
        takeUntilDestroyed(),
      )
      .subscribe(({ yanit, suzgec }) => {
        this.yukleniyor.set(false);
        if (yanit.isSuccess && yanit.value) {
          this.sonuc.set(yanit.value);
          this.sayfa.set(yanit.value.pageNumber);
          this.sonucSuzuldu.set(!!(suzgec.durum || suzgec.baslangic || suzgec.bitis || suzgec.arama?.trim()));
          this.sonYuklenenSuzgec.set({
            durum: suzgec.durum ?? null,
            baslangic: suzgec.baslangic ?? null,
            bitis: suzgec.bitis ?? null,
            arama: suzgec.arama ?? '',
          });
          this.hata.set(null);
          return;
        }
        this.sonYuklenenSuzgec.set(null);
        this.sonuc.set(null);
        this.hata.set(yanit.error ?? '');
      });
    this.aramaAkisi.pipe(debounceTime(ARAMA_GECIKMESI_MS), takeUntilDestroyed()).subscribe(() => this.ilkSayfadanYukle());
  }

  ngOnInit(): void {
    this.yukle();
    if (this.route.snapshot.queryParamMap.get('yeni') === '1') {
      // Bağlantıyla gelindi: W varsa pencere açılır; sorgu parametresi adresten silinir (yenileyince tekrar açılmaz).
      if (this.yazabilir()) this.yeniPencere.set(true);
      void this.router.navigate([], { relativeTo: this.route, queryParams: { yeni: null }, replaceUrl: true });
    }
  }

  /** Geçerli süzgeç ve sayfayla listeyi çeker; tarih aralığı geçersizse istek gönderilmez (sunucu 400 verir). */
  yukle(): void {
    if (this.tarihHatali()) return;
    this.yukleniyor.set(true);
    this.istek.next({
      durum: this.durum(),
      baslangic: this.baslangic() || null,
      bitis: this.bitis() || null,
      arama: this.arama(),
      sayfa: this.sayfa(),
      boyut: this.boyut(),
    });
  }

  durumSec(durum: GridSeferDurum | null): void {
    if (this.durum() === durum) return;
    this.durum.set(durum);
    this.ilkSayfadanYukle();
  }

  baslangicDegisti(deger: string): void {
    this.baslangic.set(deger);
    this.ilkSayfadanYukle();
  }

  bitisDegisti(deger: string): void {
    this.bitis.set(deger);
    this.ilkSayfadanYukle();
  }

  aramaYazildi(metin: string): void {
    this.arama.set(metin);
    this.aramaAkisi.next();
  }

  sayfaDegisti(sayfa: number): void {
    this.sayfa.set(sayfa);
    this.yukle();
  }

  boyutDegisti(boyut: number): void {
    this.boyut.set(boyut);
    this.ilkSayfadanYukle();
  }

  yeni(): void {
    if (this.yazabilir()) this.yeniPencere.set(true);
  }

  /** Sefer açıldı: pencere kapanır ve sefer detayına gidilir (sevkler oradan izlenir). */
  acildi(detay: GridSeferDetayi): void {
    this.yeniPencere.set(false);
    void this.router.navigate(['/grid-seferleri', detay.id]);
  }

  /**
   * Dönem raporu, ekrandaki listeyi üreten son süzgeçle; geçersiz tarih aralığında ya da liste yokken istek gönderilmez.
   */
  donemRaporuIndir(bicim: GridSeferRaporBicimi): void {
    const suzgec = this.sonYuklenenSuzgec();
    if (!suzgec || !this.raporIndirilebilir() || this.tarihHatali() || this.raporIndiriliyor()) return;
    const varsayilanAd = `GridSeferleri_DonemRaporu.${bicim === 'pdf' ? 'pdf' : 'xlsx'}`;
    this.raporIndiriliyor.set(bicim);
    this.api
      .donemRaporu(bicim, suzgec)
      .pipe(finalize(() => this.raporIndiriliyor.set(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (yanit) =>
          dosyayiKaydet(yanit.body ?? new Blob(), dosyaAdiBasliktan(yanit.headers.get('Content-Disposition'), varsayilanAd)),
        error: async (hata: unknown) => {
          const durum = hata instanceof HttpErrorResponse ? hata.status : 0;
          const varsayilan = this.translation.translate(durum === 429 ? 'GRID_SEFER.INDIRME_SINIRI' : 'GRID_SEFER.RAPOR_HATA');
          this.toast.error(tcMaskele(await this.api.downloadErrorMessage(hata, varsayilan)));
        },
      });
  }

  private ilkSayfadanYukle(): void {
    this.sayfa.set(1);
    this.yukle();
  }
}
