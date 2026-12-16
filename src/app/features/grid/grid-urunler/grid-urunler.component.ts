import { Component, inject, signal, computed, OnInit, OnDestroy, ChangeDetectionStrategy, WritableSignal, HostListener } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { DatePipe, NgClass } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription, catchError, concat, distinctUntilChanged, map, of, switchMap, toArray } from 'rxjs';
import { TranslationService } from '../../../core/services/translation.service';
import { GridService } from '../../../core/services/grid.service';
import { SandikService } from '../../../core/services/sandik.service';
import { ProjeService } from '../../../core/services/proje.service';
import { ToastService } from '../../../core/services/toast.service';
import { ConfirmService, duzMetin } from '../../../core/services/confirm.service';
import { PdfService } from '../../../core/services/pdf.service';

import { BreadcrumbComponent } from '../../../shared/components/breadcrumb/breadcrumb.component';
import { StatCardComponent } from '../../../shared/components/stat-card/stat-card.component';
import { CanWriteDirective } from '../../../shared/directives/can-write.directive';
import { ReadOnlyBannerComponent } from '../../../shared/components/readonly-banner/readonly-banner.component';
import {
  UrunBilgisiDuzenleComponent, urunBilgisiKaydedilebilir, urunBilgisiKilitNedeni,
} from '../../../shared/components/urun-bilgisi-duzenle/urun-bilgisi-duzenle.component';
import {
  GridUrunDto, GridDurumGuncelleDto, ProjeDropdownDto, CekiSatiriAnaVeriGuncelleDto, SahaTamamlamaIzDto,
  GridSandikKapanisDurumuDto, SandikDto, SandikKaliteBaglami, onayaAlindi,
} from '../../../shared/models/index';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import {
  GridDurum, GridSevkDurum, ProjeTipi, SandikDurum, SurecDurum, UcKDurum, UrunAciklamaAlani,
} from '../../../core/constants/enums';
import { projeTipiBaglami, rotaProjeTipi } from '../../../core/constants/proje-tipi';
import { PermissionService } from '../../../core/services/permission.service';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { pdfMakeYukle } from '../../../core/services/pdfmake-yukleyici';
import { dosyayiKaydet } from '../../../core/services/dosya-kaydet';
import { TzSecenek, TzSeciciComponent } from '../../../shared/components/tz-secici/tz-secici.component';
import { GridDurumSeciciComponent } from '../grid-durum-secici/grid-durum-secici.component';
import { GridSeferRozetiComponent } from '../../../shared/components/grid-sefer-rozeti/grid-sefer-rozeti.component';
import {
  GRID_DURUM_TANIMLARI, KALITE_SECENEKLERI, SUREC_SECENEKLERI, TALEP_SUREC_SECENEKLERI, kaliteDurumRengi, kaliteEtiketi,
  surecDurumRengi, surecEtiketi, talepSurecGruplari,
} from '../ortak/grid-durumlari';
import {
  GridGorunum, gridGorunumuCoz, gridSandikKartlari, sandikNoAnahtari, sandikNoKarsilastir,
} from '../ortak/grid-sandik-gorunumu';
import { GridGorunumSeciciComponent } from '../grid-gorunum-secici/grid-gorunum-secici.component';
import { GridSandikKapatIstegi, GridSandiklarComponent } from '../grid-sandiklar/grid-sandiklar.component';


interface AmbarTalepItem {
  cekiSatiriId: number;
  barkodNo: string;
  aciklama: string;
  istenenMiktar: number;
  birim: string;
  /** Talep formunda bu satıra verilecek süreç; PDF'e yazılır ve form indirilince satıra atanır. */
  surecDurumId: number;
}

// ===== Durum tanımları =====
interface DurumSecenegi { id: number; value: string; label: string; color: string; bgClass: string; }

/** Grid durum tanımları modülün ortak dosyasındadır; sandık görünümü de aynı renkleri kullanır. */
const GRID_DURUMLARI = GRID_DURUM_TANIMLARI;

/** Seçili sandığın Grid'den kapatma şeridi; metinler ve karar sunucunun uygunluk yanıtından hazırlanır. */
export interface SandikKapanisGorunumu {
  sandikId: number;
  /** "Sandık 12" */
  baslik: string;
  kapatilabilir: boolean;
  /** Şerit rengi: kapatılabilir, zaten kapalı/sevkli ya da başka bir engel. */
  ton: 'uygun' | 'kapali' | 'engel';
  ikon: string;
  /** Sandığın şimdiki durumu (Hazırlanıyor, Kapandı…); bilinmeyen durumda boş. */
  durumMetni: string | null;
  /** Uygunsa kısa açıklama, değilse sunucunun nedeni. */
  aciklama: string | null;
}

/** Uygunluk sorgusunun sonucu: sunucu kararı ya da (403 dışı) sorgu hatası. */
type KapanisSorguSonucu =
  | { tur: 'durum'; sandikId: number; durum: GridSandikKapanisDurumuDto }
  | { tur: 'hata'; sandikId: number };

/** Sandık görünümünün toplu uygunluk sorgusu: projenin bütün sandıklarının kararı ya da (403 dışı) sorgu hatası. */
type TopluKapanisSonucu =
  | { tur: 'durum'; projeId: number; durumlar: GridSandikKapanisDurumuDto[] }
  | { tur: 'hata'; projeId: number };

const SANDIK_DURUM_ANAHTARLARI: Readonly<Record<number, string>> = {
  [SandikDurum.Bos]: 'DURUM_BOS',
  [SandikDurum.Hazirlaniyor]: 'DURUM_HAZIRLANIYOR',
  [SandikDurum.Hazir]: 'DURUM_KAPANDI',
  [SandikDurum.Sevkedildi]: 'DURUM_SEVK_EDILDI',
};

const SEVK_DURUMLARI: DurumSecenegi[] = [
  { id: GridSevkDurum.SevkEdildi, value: 'Sevk Edildi', label: 'SEVK EDİLDİ', color: '#25B003', bgClass: '' },
  { id: GridSevkDurum.Bekliyor, value: 'Bekliyor', label: 'BEKLİYOR', color: '#FD5812', bgClass: '' },
  { id: GridSevkDurum.SevkEdilmedi, value: 'Sevk Edilmedi', label: 'SEVK EDİLMEDİ', color: '#FF4023', bgClass: '' },
  { id: GridSevkDurum.YenidenSevkGerekli, value: 'Yeniden Sevk Gerekli', label: 'YENİDEN SEVK GEREKLİ', color: '#D97706', bgClass: '' },
];

@Component({
  selector: 'app-grid-urunler',
  standalone: true,
  imports: [NgClass, DatePipe, FormsModule, BreadcrumbComponent, StatCardComponent, CanWriteDirective, ReadOnlyBannerComponent, TzSeciciComponent, UrunBilgisiDuzenleComponent, GridDurumSeciciComponent, GridSeferRozetiComponent, GridGorunumSeciciComponent, GridSandiklarComponent, TranslatePipe],
  templateUrl: './grid-urunler.component.html',
  styleUrl: './grid-urunler.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GridUrunlerComponent implements OnInit, OnDestroy {
  readonly GridDurum = GridDurum;

  ts = inject(TranslationService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private gridService = inject(GridService);
  private sandikService = inject(SandikService);
  private projeService = inject(ProjeService);
  private toast = inject(ToastService);
  private confirmService = inject(ConfirmService);
  private pdfService = inject(PdfService);
  permissions = inject(PermissionService);
  private readonly sevkEdilmisSandikMesaji = 'Bu ürün sevk edilmiş sandıkta olduğu için Grid işlemi yapılamaz.';
  private readonly tamamlanmisSurecMesaji = 'Süreci tamamlanan ürünlerin süreç durumu değiştirilemez.';

  projeId = signal(0);
  mevcutProje = signal<ProjeDropdownDto | null>(null);
  urunler = signal<GridUrunDto[]>([]);
  filtered = signal<GridUrunDto[]>([]);
  mevcutSandikNolari = signal<string[]>([]);
  /** Projenin sandıkları; süzgeçte seçilen sandığın kimliği buradan bulunur (Grid kapatma). */
  mevcutSandiklar = signal<SandikDto[]>([]);
  loading = signal(true);
  selectedRowKeys = signal<Set<string>>(new Set());
  filterDurum = signal('');
  searchTerm = signal('');
  selectedSandikNo = signal('');
  focusCekiSatiriId = signal<number | null>(null);

  /** Rotanın sorgu parametreleri; görünüm ve sandık süzgeci buradan okunur (aynı rota, bileşen yeniden kurulmaz). */
  private readonly sorguParametreleri = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });
  /** Açık görünüm; null ise sayfa içi seçim paneli gösterilir (seçim hatırlanmaz, her açılışta sorulur). */
  readonly gorunum = computed<GridGorunum | null>(() => gridGorunumuCoz(this.sorguParametreleri()));

  // Side panel state
  showPanel = signal(false);
  panelUrun = signal<GridUrunDto | null>(null);
  panelDurum = signal('');
  panelGelenAdet = signal<number>(0);
  panelTrafoSevkAdet = signal<number>(0);
  panelSevkDurumu = signal('Sevk Edilmedi');
  panelSevkAdet = signal<number>(0);
  panelAciklama = signal('');
  panelSaving = signal(false);
  panelError = signal('');
  panelUyari = signal('');
  /** Ürün bilgisi penceresi açık olan sandık satırı; Grid durum panelinden bağımsızdır. */
  urunBilgisiSatiri = signal<GridUrunDto | null>(null);
  /** Satırdaki ürün bilgisi penceresi Grid ekranında Grid açıklamasını da düzenler. */
  readonly urunAciklamaAlani = UrunAciklamaAlani.Grid;

  canEditCekiVerisi = computed(() => this.permissions.canWrite(YETKI.SANDIK.CEKI_VERISI_DUZENLE));
  canDeleteCekiVerisi = computed(() => this.permissions.canWrite(YETKI.SANDIK.CEKI_VERISI_SIL));
  canSahaAktarimGeriAl = computed(() => this.permissions.canWrite(YETKI.SAHA.AKTARIM_GERI_AL));
  canSeeEksikRapor = computed(() =>
    this.projeTipi.tip === ProjeTipi.Normal &&
    this.mevcutProje()?.projeTipiId === ProjeTipi.Normal &&
    this.permissions.hasAccess(YETKI.SANDIK.EKSIK_RAPORU)
  );
  showEksikRaporMenu = signal(false);
  eksikRaporDownloading = signal<'pdf' | 'excel' | null>(null);

  readonly birimSecenekleri = [
    { id: 1, label: 'Adet' },
    { id: 2, label: 'Set' },
    { id: 3, label: 'Metre' },
    { id: 4, label: 'Kg' },
    { id: 5, label: 'Litre' },
    { id: 6, label: 'Takim' },
    { id: 7, label: 'Paket' },
    { id: 8, label: 'Ton' },
    { id: 9, label: 'Metrekare' },
    { id: 10, label: 'Metrekup' },
  ];

  showAnaVeriPanel = signal(false);
  anaVeriUrun = signal<GridUrunDto | null>(null);
  anaSiraNo = signal(0);
  anaBarkodNo = signal('');
  anaOlcuResmiPozNo = signal('');
  anaAciklama = signal('');
  anaIstenenAdet = signal(0);
  anaBirimId = signal(1);
  anaSandikNo = signal('');
  anaSaving = signal(false);
  anaError = signal('');

  showSahaIzModal = signal(false);
  sahaIzModalUrun = signal<GridUrunDto | null>(null);
  sahaAktarimGeriAlSaving = signal<number | null>(null);

  // Toplu Sevk Modal
  showTopluSevkModal = signal(false);
  topluSevkAciklama = signal('');
  topluSevkSaving = signal(false);

  // Kalite & Süreç toplu atama
  showKaliteModal = signal(false);
  kaliteDurumSecim = signal(0);
  kaliteSaving = signal(false);
  showSurecModal = signal(false);
  surecDurumSecim = signal(0);
  surecSaving = signal(false);
  readonly surecSecenekleri = SUREC_SECENEKLERI;
  readonly kaliteSecenekleri = KALITE_SECENEKLERI;
  /** Satır içi kalite ataması süren çeki satırı; aynı anda tek satır kaydedilir. */
  kaliteKaydedilenSatir = signal<number | null>(null);
  readonly talepSurecSecenekleri = TALEP_SUREC_SECENEKLERI;
  /** Satır içi süreç ataması süren çeki satırı; aynı anda tek satır kaydedilir. */
  surecKaydedilenSatir = signal<number | null>(null);

  // Toplu İşlemler Dropdown Menü
  showTopluIslemlerMenu = signal(false);

  // Toplu İşlem Modal (Tam Geldi / Grid Kapandı / İptal / Geri Al)
  showTopluIslemModal = signal(false);
  topluIslemTipi = signal<'tamGeldi' | 'gridKapandi' | 'iptal' | 'geriAl'>('tamGeldi');
  topluIslemAciklama = signal('');
  topluIslemSaving = signal(false);

  // Talep Formu
  showAmbarTalepModal = signal(false);
  ambarTalepItems: WritableSignal<AmbarTalepItem[]> = signal([]);
  ambarTalepGenerating = signal(false);
  talepKaynakSecim = signal(1);

  // Manuel Ürün Ekle
  showManuelEkleModal = signal(false);
  yeniBarkod = signal('');
  yeniSandikNo = signal('');
  yeniAciklama = signal('');
  yeniAdet = signal(1);
  yeniBirim = signal(1); // Birim enum
  yeniNeden = signal('');
  yeniSandikIsmi = signal('');
  manuelSaving = signal(false);

  mevcutManuelSandikNo = computed(() => {
    const sandikNo = this.normalizeSandikNo(this.yeniSandikNo());
    if (!sandikNo) return null;

    const sandikNolari = [
      ...this.mevcutSandikNolari(),
      ...this.urunler().map(u => u.sandikNo),
    ];

    return sandikNolari.find(no => this.normalizeSandikNo(no) === sandikNo) ?? null;
  });

  sandikIsmiKilitli = computed(() => this.mevcutManuelSandikNo() !== null);

  // Stats
  toplamUrun = computed(() => this.urunler().length);
  tamGeldi = computed(() => this.urunler().filter(u => u.gridDurumuMetni === 'Tam Geldi').length);
  eksikGeldi = computed(() => this.urunler().filter(u => u.gridDurumuMetni === 'Eksik Geldi').length);
  gelmedi = computed(() => this.urunler().filter(u => u.gridDurumuMetni === 'Gelmedi').length);
  trafoSevk = computed(() => this.urunler().filter(u => u.gridDurumuMetni === 'Trafo Sevk').length);
  iptal = computed(() => this.urunler().filter(u => u.gridDurumuMetni === 'İptal').length);

  bekliyor = computed(() => this.urunler().filter(u => u.gridDurumuMetni === 'Bekliyor').length);
  sandikFilterOptions = computed(() => {
    const byKey = new Map<string, string>();

    for (const urun of this.urunler()) {
      const sandikNo = (urun.sandikNo ?? '').trim();
      if (!sandikNo) continue;

      const key = this.normalizeSandikNo(sandikNo);
      if (!byKey.has(key)) {
        byKey.set(key, sandikNo);
      }
    }

    return Array.from(byKey.values()).sort((a, b) => this.compareSandikNo(a, b));
  });
  /** Sandık seçicisi: her sandık, listede o sandıkta görünen ürün satırı sayısıyla. */
  sandikSecenekleri = computed<TzSecenek[]>(() => {
    const sayilar = new Map<string, number>();
    for (const urun of this.urunler()) {
      const key = this.normalizeSandikNo(urun.sandikNo ?? '');
      if (key) sayilar.set(key, (sayilar.get(key) ?? 0) + 1);
    }
    return this.sandikFilterOptions().map(sandikNo => ({
      deger: sandikNo,
      etiket: `Sandık ${sandikNo}`,
      sayi: sayilar.get(this.normalizeSandikNo(sandikNo)) ?? 0,
    }));
  });
  // ===== Grid'den sandık kapatma =====
  /**
   * Sunucu iki izin ister: projenin tipinin Grid R'si (rota menü kodu) ve grid-sandik-kapat W. Biri yoksa uygunluk
   * sorgusu da gönderilmez.
   */
  canSandikKapat = computed(() =>
    this.permissions.hasAccess(this.activeMenuKod) && this.permissions.canWrite(YETKI.SANDIK.GRID_SANDIK_KAPAT));
  // ===== Grid'den sandık kalite kontrolü (C-23) =====
  /**
   * Sandık kartlarındaki Kalite Kontrol penceresinin bağlamı: okuma tipin Grid R'sini (rota menü kodu) ister; yoksa
   * düğme yok.
   */
  sandikKaliteBaglami = computed<SandikKaliteBaglami | null>(() =>
    this.permissions.hasAccess(this.activeMenuKod)
      ? { tur: 'grid', projeId: this.projeId(), gridMenuKod: this.activeMenuKod }
      : null);
  /**
   * Sonuç verme ve onay: tipin Grid R'si ve grid-sandik-kalite-onayi W (sunucunun komut izni); sandığı Grid'in
   * kapatması ayrıca kartta ve pencerede denetlenir.
   */
  canSandikKaliteOnayla = computed(() =>
    this.permissions.hasAccess(this.activeMenuKod) &&
    this.permissions.canWrite(YETKI.SANDIK.GRID_SANDIK_KALITE_ONAYI));
  /** Süzgeçte seçili sandık; kimlik numarayla değil projenin sandık listesinden bulunur. */
  seciliSandik = computed(() => {
    const sandikNo = this.normalizeSandikNo(this.selectedSandikNo());
    if (!sandikNo) return null;
    return this.mevcutSandiklar().find(s => this.normalizeSandikNo(s.sandikNo) === sandikNo) ?? null;
  });
  /**
   * Sunucunun son uygunluk yanıtı ya da sorgu hatası (403 dışı); seçili sandığa ait değilse gösterilmez. Kapatma
   * yanıtı gelince boşaltılır: eski "kapatılabilir" kararı düğmeyi yeniden etkin göstermez.
   */
  kapanisDurumu = signal<KapanisSorguSonucu | null>(null);
  /** Kapatma isteği süren sandık (şerit ya da kart); sürerken başka kapatma başlatılmaz. */
  kapatilanSandikId = signal<number | null>(null);
  sandikKapatiliyor = computed(() => this.kapatilanSandikId() !== null);
  /**
   * Sandık görünümünün toplu uygunluk yanıtı (kartlardaki "Sandığı kapat"). Yalnız sandık görünümünde ve iki izin
   * varken sorulur; kapatma yanıtı gelince o sandığın kararı düşürülür.
   */
  topluKapanis = signal<TopluKapanisSonucu | null>(null);
  /** Kartlara giden kararlar; yanıt başka projeye aitse ya da hata varsa boş. */
  kapanisDurumlari = computed<GridSandikKapanisDurumuDto[] | null>(() => {
    const sonuc = this.topluKapanis();
    return sonuc?.tur === 'durum' && sonuc.projeId === this.projeId() ? sonuc.durumlar : null;
  });
  kapanisDurumlariAlinamadi = computed(() => this.topluKapanis()?.tur === 'hata');
  /** Her kapatma isteğinde artar; daha önce gönderilmiş toplu uygunluk sorgusunun yanıtı bununla elenir. */
  private kapatmaNesli = 0;
  /** Seçim panelindeki "{n} sandık": sandık görünümündeki kart sayısıyla aynı hesap. */
  sandikKartSayisi = computed(() =>
    gridSandikKartlari(this.mevcutSandiklar(), this.urunler(), this.kapanisDurumlari()).length);
  /** Ürün listesi sunucudan her yüklendiğinde artar; yerel satır güncellemeleri uygunluğu yeniden sormaz. */
  urunListesiSurumu = signal(0);
  /** Aynı proje ve sandık için yeni nesne üretilse de (sandık listesi yeniden yüklenince) istek tekrarlanmaz. */
  private readonly kapanisIstegi = computed(() => {
    const sandik = this.canSandikKapat() && this.gorunum() === 'liste' ? this.seciliSandik() : null;
    return sandik ? { projeId: this.projeId(), sandikId: sandik.id } : null;
  }, { equal: (a, b) => a?.projeId === b?.projeId && a?.sandikId === b?.sandikId });
  /**
   * Uygunluk; sandık seçimi değişince ve ürün listesi sunucudan yeniden yüklenince (Grid durumu değişikliklerinden
   * sonra liste yeniden yüklenir) tazelenir.
   */
  private readonly kapanisTetigi = computed(() => ({ istek: this.kapanisIstegi(), surum: this.urunListesiSurumu() }));
  /**
   * Toplu uygunluk: sandık görünümüne geçince ve ürün listesi sunucudan yeniden yüklenince (kapatma ve Grid durumu
   * değişikliklerinden sonra) sorulur; ürünler gelmeden sorulmaz.
   */
  private readonly topluKapanisTetigi = computed(() => {
    const surum = this.urunListesiSurumu();
    const istek = this.canSandikKapat() && this.gorunum() === 'sandik' && surum > 0 ? this.projeId() : null;
    return { projeId: istek, surum };
  });
  sandikKapanis = computed<SandikKapanisGorunumu | null>(() => {
    const istek = this.kapanisIstegi();
    const sonuc = this.kapanisDurumu();
    if (!istek || !sonuc || sonuc.sandikId !== istek.sandikId) return null;
    if (sonuc.tur === 'hata') {
      return {
        sandikId: sonuc.sandikId,
        baslik: this.kapanisMetni('SANDIK').replace('{no}', this.seciliSandik()?.sandikNo ?? ''),
        kapatilabilir: false,
        ton: 'engel',
        ikon: 'ri-error-warning-line',
        durumMetni: null,
        aciklama: this.kapanisMetni('DURUM_ALINAMADI'),
      };
    }

    const durum = sonuc.durum;

    const kapali = durum.durumId === SandikDurum.Hazir || durum.durumId === SandikDurum.Sevkedildi;
    const ton = durum.kapatilabilir ? 'uygun' : kapali ? 'kapali' : 'engel';
    const durumAnahtari = SANDIK_DURUM_ANAHTARLARI[durum.durumId];
    return {
      sandikId: durum.sandikId,
      baslik: this.kapanisMetni('SANDIK').replace('{no}', durum.sandikNo),
      kapatilabilir: durum.kapatilabilir,
      ton,
      ikon: ton === 'uygun' ? 'ri-checkbox-circle-line' : ton === 'kapali' ? 'ri-lock-2-line' : 'ri-error-warning-line',
      durumMetni: durumAnahtari ? this.kapanisMetni(durumAnahtari) : null,
      aciklama: durum.kapatilabilir ? this.kapanisMetni('UYGUN') : durum.neden?.trim() || null,
    };
  });

  projeBaslik = computed(() => {
    const proje = this.mevcutProje();
    return proje ? `${proje.projeNo} - ${proje.musteri}` : `Proje #${this.projeId()}`;
  });

  selectedUrunler = computed(() => {
    const keys = this.selectedRowKeys();
    return this.urunler().filter(u => keys.has(this.getRowKey(u)));
  });
  selectedSurecTamamlandiCount = computed(() =>
    this.selectedUrunler().filter(u => this.isSurecTamamlandi(u)).length
  );
  selectedTadilattaCount = computed(() => this.selectedUrunler().filter(u => this.isTadilatta(u)).length);
  topluSevkKilitMesaji = computed(() => {
    const count = this.selectedTadilattaCount();
    return count > 0 ? `${count} ürün Kalite: Tadilatta durumunda. Tadilattaki ürünler toplu sevk edilemez.` : '';
  });

  gridDurumlari = GRID_DURUMLARI;
  sevkDurumlari = SEVK_DURUMLARI.filter(d => d.id !== GridSevkDurum.YenidenSevkGerekli);

  breadcrumb: { label: string; link?: string }[] = [];

  private readonly projeTipi = projeTipiBaglami(rotaProjeTipi(this.route.snapshot));

  private get activeMenuKod(): string {
    return this.route.snapshot.data?.['menuKod'] || YETKI.SANDIK.GRID_MODULU;
  }

  get manuelIcerikTekilAdi(): string {
    return this.projeTipi.tip === ProjeTipi.Yedek
      ? 'manuel yedek malzemesi'
      : 'manuel saha ürünü';
  }

  private get manuelIcerikCogulAdi(): string {
    return this.projeTipi.tip === ProjeTipi.Yedek
      ? 'Manuel yedek malzemeleri'
      : 'Manuel saha ürünleri';
  }

  private getManuelIcerikGridMesaji(): string {
    return `${this.manuelIcerikCogulAdi} sandık içeriğidir; Grid işlemi gerektirmez.`;
  }

  private getManuelIcerikYonetimMesaji(): string {
    return `${this.manuelIcerikCogulAdi} sandık detayı üzerinden yönetilir.`;
  }

  private syncSub?: Subscription;

  constructor() {
    // Yeni seçim eski sandığın geç gelen yanıtını ezmesin diye switchMap; izin ya da seçim yoksa istek gitmez.
    toObservable(this.kapanisTetigi).pipe(
      map(tetik => tetik.istek),
      switchMap(istek => istek
        ? this.gridService.sandikKapanisDurumu(istek.projeId, istek.sandikId).pipe(
          map((res): KapanisSorguSonucu | null => {
            if (res.isSuccess && res.value) return { tur: 'durum', sandikId: res.value.sandikId, durum: res.value };
            // 403: izin yok, şerit gizli kalır; diğer hatalarda kısa bilgi gösterilir.
            return res.statusCode === 403 ? null : { tur: 'hata', sandikId: istek.sandikId };
          }),
          catchError(() => of<KapanisSorguSonucu>({ tur: 'hata', sandikId: istek.sandikId })))
        : of(null)),
      takeUntilDestroyed(),
    ).subscribe(durum => this.kapanisDurumu.set(durum));

    // Sandık görünümünün kartları için tek istek; 403'te karar yoktur (düğme çıkmaz), diğer hatalarda kısa uyarı.
    // İstek kapatma başlamadan önce gönderildiyse yanıtı yok sayılır (eski "kapatılabilir" kararı geri gelmesin).
    toObservable(this.topluKapanisTetigi).pipe(
      map(tetik => tetik.projeId),
      switchMap(projeId => {
        const nesil = this.kapatmaNesli;
        const sonuc$ = projeId
          ? this.gridService.sandikKapanisDurumlari(projeId).pipe(
            map((res): TopluKapanisSonucu | null => {
              if (res.isSuccess && res.value) return { tur: 'durum', projeId, durumlar: res.value };
              return res.statusCode === 403 ? null : { tur: 'hata', projeId };
            }),
            catchError(() => of<TopluKapanisSonucu>({ tur: 'hata', projeId })))
          : of(null);
        return sonuc$.pipe(map(sonuc => ({ sonuc, nesil })));
      }),
      takeUntilDestroyed(),
    ).subscribe(({ sonuc, nesil }) => {
      if (nesil === this.kapatmaNesli) this.topluKapanis.set(sonuc);
    });

    // Adres çubuğundaki sandık süzgeci (karta tıklama, "Sandıklara dön", geri tuşu) listedeki süzgece yansır.
    this.route.queryParamMap.pipe(
      map(p => (p.get('sandik') ?? '').trim()),
      distinctUntilChanged(),
      takeUntilDestroyed(),
    ).subscribe(sandikNo => {
      if (sandikNo === this.selectedSandikNo()) return;
      this.selectedSandikNo.set(sandikNo);
      this.applyFilter();
    });
  }

  ngOnInit() {
    const id = Number(this.route.snapshot.paramMap.get('projeId'));
    this.projeId.set(id);
    const focusCekiSatiriId = Number(this.route.snapshot.queryParamMap.get('focusCekiSatiriId'));
    this.focusCekiSatiriId.set(Number.isInteger(focusCekiSatiriId) && focusCekiSatiriId > 0 ? focusCekiSatiriId : null);
    this.breadcrumb = [
      { label: 'Ana Kontrol Paneli', link: '/dashboard' },
      { label: this.ts.translate(this.projeTipi.baslik.yonetim), link: this.projeTipi.yonetimRotasi },
      { label: this.ts.translate(this.projeTipi.baslik.grid) },
    ];
    this.loadProjeBilgisi();
    this.loadUrunler();
    this.loadSandiklar();

    // Diğer sekmelerden gelen grid güncelleme sinyallerini dinle
    this.syncSub = this.gridService.gridGuncellendi$.subscribe(() => {
      this.loadUrunler(false);
    });
  }

  ngOnDestroy() {
    if (this.syncSub) {
      this.syncSub.unsubscribe();
    }
  }

  @HostListener('document:click')
  closeEksikRaporMenu() {
    this.showEksikRaporMenu.set(false);
  }

  toggleEksikRaporMenu() {
    if (this.eksikRaporDownloading() !== null) return;
    this.showEksikRaporMenu.update(value => !value);
  }

  indirEksikRapor(format: 'pdf' | 'excel') {
    if (!this.canSeeEksikRapor() || this.eksikRaporDownloading() !== null || this.projeId() <= 0) return;

    this.showEksikRaporMenu.set(false);
    this.eksikRaporDownloading.set(format);

    const request$ = format === 'pdf'
      ? this.pdfService.eksikUrunlerPdf(this.projeId())
      : this.pdfService.eksikUrunlerExcel(this.projeId());

    request$.subscribe({
      next: (blob) => {
        this.eksikRaporDownloading.set(null);
        const projeNo = this.safeFileName(this.mevcutProje()?.projeNo || `Proje_${this.projeId()}`);
        this.downloadBlob(blob, `${projeNo}_EksikRaporu.${format === 'pdf' ? 'pdf' : 'xlsx'}`);
        this.toast.success(`Eksik ürünler ${format === 'pdf' ? 'PDF' : 'Excel'} raporu indirildi.`);
      },
      error: () => {
        this.eksikRaporDownloading.set(null);
        this.toast.error('Eksik ürünler raporu indirilirken bir hata oluştu.');
      },
    });
  }

  private downloadBlob(blob: Blob, fileName: string) {
    dosyayiKaydet(blob, fileName);
  }

  private safeFileName(value: string): string {
    return value.replace(/[<>:"/\\|?*\u0000-\u001F]/g, '_').trim() || 'Proje';
  }

  loadUrunler(showLoader = true) {
    if (showLoader) {
      this.loading.set(true);
    }
    this.gridService.getUrunler(this.projeId()).subscribe((res) => {
      if (showLoader) {
        this.loading.set(false);
      }
      if (res.isSuccess && res.value) {
        const sorted = [...res.value].sort((a, b) => {
          const na = parseInt(a.sandikNo.replace(/\D/g, '') || '0', 10);
          const nb = parseInt(b.sandikNo.replace(/\D/g, '') || '0', 10);
          return na - nb || a.siraNo - b.siraNo;
        });
        this.urunler.set(sorted);
        this.urunListesiSurumu.update(s => s + 1);
        this.temizleSevkKilitliSecimler();
        this.applyFilter();
        this.scrollToFocusedRow();
      }
    });
  }

  isFocusedFromWorkList(urun: GridUrunDto): boolean {
    return this.focusCekiSatiriId() === urun.cekiSatiriId;
  }

  private scrollToFocusedRow(): void {
    const cekiSatiriId = this.focusCekiSatiriId();
    if (!cekiSatiriId) return;

    window.setTimeout(() => {
      document
        .querySelector<HTMLElement>(`tr[data-ceki-satiri-id="${cekiSatiriId}"]`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    }, 0);
  }

  applyFilter() {
    let list = this.urunler();
    const durum = this.filterDurum();
    const term = this.searchTerm().toLowerCase();
    const sandikNo = this.selectedSandikNo();
    if (durum) list = list.filter(u => u.gridDurumuMetni === durum);
    if (sandikNo) list = list.filter(u => this.normalizeSandikNo(u.sandikNo) === this.normalizeSandikNo(sandikNo));
    if (term) list = list.filter(u =>
      u.aciklama.toLowerCase().includes(term) ||
      u.barkodNo.toLowerCase().includes(term) ||
      (u.olcuResmiPozNo ?? '').toLowerCase().includes(term) ||
      u.sandikNo.toLowerCase().includes(term)
    );
    this.filtered.set(list);
  }

  loadSandiklar() {
    this.sandikService.getSandiklar(this.projeId()).subscribe((res) => {
      if (res.isSuccess && res.value) {
        this.mevcutSandikNolari.set(res.value.map(s => s.sandikNo));
        this.mevcutSandiklar.set(res.value);
      }
    });
  }

  private kapanisMetni(anahtar: string): string {
    return this.ts.translate(`GRID_SANDIK_KAPANIS.${anahtar}`);
  }

  /**
   * Seçili sandığı Grid'den kapatır (3K'nın normal Kapandı durumu). Düğme yalnız sunucu "kapatılabilir" dediğinde
   * görünür; arada veri değişirse sunucu yine reddeder. Grid'den geri açma yoktur.
   */
  async sandigiKapat(): Promise<void> {
    const kapanis = this.sandikKapanis();
    if (!kapanis?.kapatilabilir) return;
    await this.sandikKapat(kapanis.sandikId, kapanis.baslik);
  }

  /**
   * Sandık görünümündeki kartın "Kapat" düğmesi. Sunucu "kapatılabilir" dediyse listedeki şeritle aynı onay ve
   * kapatma akışı çalışır; demediyse istek gitmez, nedeni uyarı olarak gösterilir (kartta neden yazılmaz).
   */
  async sandikKartiniKapat(istek: GridSandikKapatIstegi): Promise<void> {
    if (!this.canSandikKapat()) return;
    const baslik = this.kapanisMetni('SANDIK').replace('{no}', istek.sandikNo);
    const karar = this.kapanisDurumlari()?.find(d => d.sandikId === istek.sandikId);
    if (!karar) {
      // Toplu karar alınamadıysa kapatma denenmez; yüklenirken düğme zaten pasiftir.
      if (this.kapanisDurumlariAlinamadi()) {
        this.toast.warning(`${baslik}: ${this.kapanisMetni('DURUM_ALINAMADI')}`);
      }
      return;
    }
    if (!karar.kapatilabilir) {
      const kapatilamaz = this.ts.translate('GRID_GORUNUM.KAPATILAMAZ').replace('{no}', istek.sandikNo);
      const neden = karar.neden?.trim();
      this.toast.warning(neden ? `${kapatilamaz}: ${neden}` : kapatilamaz, 6000);
      return;
    }
    await this.sandikKapat(istek.sandikId, baslik);
  }

  /**
   * Liste şeridi ve sandık kartı için tek kapatma akışı: onay penceresi, istek, 202 (onaya alındı), hata ve başarıda
   * yenileme. Arada veri değişirse sunucu yine reddeder.
   */
  async sandikKapat(sandikId: number, baslik: string): Promise<void> {
    if (this.sandikKapatiliyor()) return;

    const onay = await this.confirmService.ask({
      title: this.kapanisMetni('ONAY_BASLIK'),
      message: this.kapanisMetni('ONAY_MESAJ').replace('{no}', `<strong>${duzMetin(baslik)}</strong>`)
        + `<br><br><small class="text-muted">${duzMetin(this.kapanisMetni('ONAY_UYARI'))}</small>`,
      confirmText: this.kapanisMetni('ONAY_DUGME'),
      cancelText: this.kapanisMetni('VAZGEC'),
      type: 'warning',
    });
    if (!onay || this.sandikKapatiliyor()) return;

    this.kapatilanSandikId.set(sandikId);
    this.kapatmaNesli++;
    this.gridService.sandikKapat(this.projeId(), sandikId).subscribe({
      next: (res) => {
        this.kapatilanSandikId.set(null);
        // Hangi yanıt gelirse gelsin eski karar geçersizdir; yeni karar gelene kadar düğme görünmez.
        this.kapanisKarariniDusur(sandikId);
        if (!res.isSuccess) {
          this.toast.error(res.error ?? this.kapanisMetni('HATA'));
          // Ret, ekranın gördüğünden farklı bir duruma dayanır; liste ve uygunluk güncellenir.
          this.loadUrunler(false);
          return;
        }
        if (onayaAlindi(res)) {
          this.toast.info(this.kapanisMetni('ONAYA_ALINDI').replace('{no}', baslik));
          return;
        }
        this.toast.success(this.kapanisMetni('BASARILI').replace('{no}', baslik));
        // notifyGridUpdated bu sekmede de gridGuncellendi$ yayar; ngOnInit aboneliği ürünleri (ve uygunluğu) bir kez
        // yeniden yükler. Ayrıca loadUrunler çağrılmaz, yoksa uygunluk iki kez sorulurdu.
        this.gridService.notifyGridUpdated();
        this.loadSandiklar();
      },
      error: () => {
        this.kapatilanSandikId.set(null);
        this.kapanisKarariniDusur(sandikId);
        this.toast.error(this.kapanisMetni('SUNUCU_HATASI'));
      },
    });
  }

  /** Şeridin kararı ve kartlardaki o sandığın kararı silinir; yeni karar gelene kadar düğme görünmez. */
  private kapanisKarariniDusur(sandikId: number): void {
    this.kapanisDurumu.set(null);
    const toplu = this.topluKapanis();
    if (toplu?.tur === 'durum') {
      this.topluKapanis.set({ ...toplu, durumlar: toplu.durumlar.filter(d => d.sandikId !== sandikId) });
    }
  }

  loadProjeBilgisi() {
    this.projeService.getProjeDropdownListesi().subscribe((res) => {
      if (res.isSuccess && res.value) {
        this.mevcutProje.set(res.value.find(p => p.id === this.projeId()) ?? null);
      }
    });
  }

  /** Sandık süzgecinin anahtarı; sandık görünümünün gruplamasıyla aynı (ortak yardımcı). */
  private normalizeSandikNo(value: string | null | undefined): string {
    return sandikNoAnahtari(value);
  }

  private compareSandikNo(a: string, b: string): number {
    return sandikNoKarsilastir(a, b);
  }

  onSearch(event: Event) {
    this.searchTerm.set((event.target as HTMLInputElement).value);
    this.applyFilter();
  }

  /**
   * Listedeki sandık seçicisi: süzgeç hemen uygulanır, adres çubuğundaki `sandik` parametresi de güncellenir (geçmişe
   * yeni adım eklenmez); böylece görünüm geçişi ve "Sandıklara dön" aynı süzgeci bilir.
   */
  onSandikFilterChange(sandikNo: string) {
    this.selectedSandikNo.set(sandikNo);
    this.applyFilter();
    if (this.gorunum() === 'liste') {
      void this.router.navigate([], {
        // gorunum da yazılır: "Tüm sandıklar" seçilip sandik parametresi kalkınca seçim paneline düşülmez.
        relativeTo: this.route, queryParams: { gorunum: 'liste', sandik: sandikNo || null }, queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    }
  }

  // ===== Görünüm (Liste / Sandık) =====
  /** Seçim panelinden ya da başlıktaki geçişten görünüm seçer; ürünler yeniden yüklenmez, geri tuşu öncekine döner. */
  gorunumSec(gorunum: GridGorunum) {
    if (gorunum === this.gorunum()) return;
    void this.router.navigate([], {
      relativeTo: this.route, queryParams: { gorunum, sandik: null }, queryParamsHandling: 'merge',
    });
  }

  /** Sandık kartına tıklama: Liste görünümü o sandığa süzülü açılır; Grid'den kapatma şeridi orada da çalışır. */
  sandigiListedeAc(sandikNo: string) {
    // Eski satır seçimi temizlenir: toplu işlem ekranda görünmeyen sandığın satırlarına uygulanmasın.
    this.selectedRowKeys.set(new Set());
    void this.router.navigate([], {
      relativeTo: this.route, queryParams: { gorunum: 'liste', sandik: sandikNo }, queryParamsHandling: 'merge',
    });
  }

  sandiklaraDon() {
    this.selectedRowKeys.set(new Set());
    this.gorunumSec('sandik');
  }

  onFilterDurum(durum: string) {
    this.filterDurum.set(this.filterDurum() === durum ? '' : durum);
    this.applyFilter();
  }

  // ===== Checkbox =====
  getRowKey(urun: GridUrunDto): string {
    return urun.sandikIcerikId
      ? `sandik-icerik-${urun.sandikIcerikId}`
      : `ceki-satiri-${urun.cekiSatiriId}`;
  }

  toggleSelect(urun: GridUrunDto) {
    if (!this.canSelectRows) return;
    if (this.isSahaManuelIcerik(urun)) return;
    if (this.isSatirSevkKilidi(urun)) {
      this.toast.error(this.sevkEdilmisSandikMesaji);
      return;
    }

    const key = this.getRowKey(urun);
    const s = new Set(this.selectedRowKeys());
    s.has(key) ? s.delete(key) : s.add(key);
    this.selectedRowKeys.set(s);
  }
  toggleSelectAll() {
    if (!this.canSelectRows) return;

    const selectable = this.filtered().filter(u => !this.isCheckboxDisabled(u));
    const current = new Set(this.selectedRowKeys());

    if (selectable.length === 0) {
      this.selectedRowKeys.set(new Set());
      return;
    }

    if (selectable.every(u => current.has(this.getRowKey(u)))) {
      selectable.forEach(u => current.delete(this.getRowKey(u)));
    } else {
      selectable.forEach(u => current.add(this.getRowKey(u)));
    }

    this.selectedRowKeys.set(current);
  }
  isSelected(urun: GridUrunDto): boolean { return this.selectedRowKeys().has(this.getRowKey(urun)); }
  get allSelected(): boolean {
    const selectable = this.filtered().filter(u => !this.isCheckboxDisabled(u));
    return selectable.length > 0 && selectable.every(u => this.selectedRowKeys().has(this.getRowKey(u)));
  }
  get hasSelection(): boolean { return this.selectedRowKeys().size > 0; }
  get hasSelectableRows(): boolean { return this.filtered().some(u => !this.isCheckboxDisabled(u)); }

  private getSelectedCekiSatiriIds(): number[] {
    return Array.from(new Set(
      this.selectedUrunler()
        .map(u => u.cekiSatiriId)
        .filter(id => id > 0)
    ));
  }

  // ===== Satır rengi =====
  getRowClass(u: GridUrunDto): string {
    const kalanClass = (u.kalanMiktar ?? 0) > 0 ? 'row-kalan-var' : 'row-kalan-yok';
    const manuelClass = this.isSahaManuelIcerik(u) ? ' row-saha-manuel' : '';
    return this.isSatirSevkKilidi(u) ? `${kalanClass} row-sevk-kilitli${manuelClass}` : `${kalanClass}${manuelClass}`;
  }

  isSahaManuelIcerik(u: GridUrunDto): boolean {
    return u.isSahaManuelSandikIcerigi === true || (!!u.sandikIcerikId && u.cekiSatiriId <= 0);
  }

  hasSahaTamamlama(u: GridUrunDto | null | undefined): boolean {
    return !!u?.sahaTamamlamalari?.length;
  }

  isSahayaAktarilmis(u: GridUrunDto | null | undefined): boolean {
    return this.hasSahaTamamlama(u);
  }

  hasKaynakSahaIz(u: GridUrunDto | null | undefined): boolean {
    return !!u?.kaynakCekiSatiriId && !!u?.kaynakProjeNo;
  }

  getKaynakSahaLabel(u: GridUrunDto): string {
    const parts = [u.kaynakProjeNo ?? 'Kaynak proje'];
    if (u.kaynakSandikNo) parts.push(`Sandik ${u.kaynakSandikNo}`);
    if (u.kaynakSiraNo) parts.push(`#${u.kaynakSiraNo}`);
    return parts.join(' / ');
  }

  getSahaTamamlamaToplam(u: GridUrunDto | null | undefined): number {
    return (u?.sahaTamamlamalari ?? []).reduce((sum, iz) => sum + (Number(iz.miktar) || 0), 0);
  }

  formatMiktar(value: number | null | undefined): string {
    const numericValue = Number(value ?? 0);
    const fractionDigits = Number.isInteger(numericValue) ? 0 : 3;
    return numericValue.toLocaleString('tr-TR', {
      minimumFractionDigits: 0,
      maximumFractionDigits: fractionDigits
    });
  }

  openSahaIzModal(urun: GridUrunDto, event?: MouseEvent): void {
    event?.stopPropagation();
    if (!this.hasSahaTamamlama(urun)) return;
    this.sahaIzModalUrun.set(urun);
    this.showSahaIzModal.set(true);
  }

  closeSahaIzModal(): void {
    this.showSahaIzModal.set(false);
    this.sahaIzModalUrun.set(null);
  }

  async sahaAktarimGeriAl(iz: SahaTamamlamaIzDto, event?: MouseEvent): Promise<void> {
    event?.stopPropagation();

    if (iz.sevkEdildiMi) {
      this.toast.error('Sevk edilmiş saha aktarımı geri alınamaz.');
      return;
    }

    const onay = await this.confirmService.ask({
      title: 'Saha Aktarımını Geri Al',
      message: `${duzMetin(iz.sahaProjeNo)} / Sandık ${duzMetin(iz.sahaSandikNo)} içindeki ${this.formatMiktar(iz.miktar)} ${duzMetin(iz.birim)} aktarım kaynak projeye geri dönecek. Devam edilsin mi?`,
      confirmText: 'Geri Al',
      cancelText: 'Vazgeç',
      type: 'warning'
    });

    if (!onay) return;

    this.sahaAktarimGeriAlSaving.set(iz.sahaCekiSatiriId);
    this.projeService.sahaAktarimGeriAl(iz.sahaCekiSatiriId, 'Saha aktarımı kullanıcı tarafından geri alındı.').subscribe({
      next: (res) => {
        this.sahaAktarimGeriAlSaving.set(null);
        if (res.isSuccess) {
          this.toast.success('Saha aktarımı geri alındı.');
          this.closeSahaIzModal();
          this.gridService.notifyGridUpdated();
          this.loadUrunler(false);
          this.loadSandiklar();
        } else {
          this.toast.error(res.error ?? 'Saha aktarımı geri alınamadı.');
        }
      },
      error: () => {
        this.sahaAktarimGeriAlSaving.set(null);
        this.toast.error('Saha aktarımı geri alınırken sunucu hatası oluştu.');
      }
    });
  }

  getDurumLabel(value: string): string {
    return GRID_DURUMLARI.find(d => d.value === value)?.label ?? value;
  }

  getSevkDurumLabel(value: string): string {
    return SEVK_DURUMLARI.find(d => d.value === value)?.label ?? value;
  }

  getDurumColor(value: string): string {
    return GRID_DURUMLARI.find(d => d.value === value)?.color ?? '#64748B';
  }

  getSevkDurumColor(value: string): string {
    return SEVK_DURUMLARI.find(d => d.value === value)?.color ?? '#64748B';
  }

  // 3K Karşılama Tipi Renkleri
  getUckDurumColor(value: string): string {
    const KARSILAMA_RENKLERI: Record<string, string> = {
      'Sevk Adeti Tam Geldi': '#25B003',
      'Sevk Adeti Eksik Geldi': '#FD5812',
      'Projeden Karşılandı': '#3584FC',
      'Stoktan Karşılandı': '#9C27B0',
      'Tedarikçiden Geldi': '#1B7D3A',
      'Gelmedi': '#FF4023',
      'Geri Gönderildi': '#D32F2F',
      'Hatalı Ürün': '#E65100',
      'Bekliyor': '#64748B',
    };
    return KARSILAMA_RENKLERI[value] || '#64748B';
  }

  // ===== Side Panel — Durum Güncelle =====
  /** Satır tıklaması: checkbox/buton/input hariç tüm alanlarda düzenle panelini açar */
  onRowClick(urun: GridUrunDto, event: MouseEvent) {
    const el = event.target as HTMLElement;
    // Checkbox, buton veya input elemanlarına tıklanmışsa yoksay
    if (el.closest('button, input, a, .form-check-input')) return;
    // Yazma yetkisi yoksa açma
    if (!this.canGridWrite) return;
    // Kilitli satır kontrolü
    if (this.isSahaManuelIcerik(urun) || this.isSahayaAktarilmis(urun) || this.isSatirSevkKilidi(urun) || this.isUcKIslemYapilmis(urun) || this.isTadilatta(urun)) return;
    this.openPanel(urun);
  }

  openPanel(urun: GridUrunDto) {
    if (this.isSahaManuelIcerik(urun)) {
      this.toast.info(this.getManuelIcerikGridMesaji());
      return;
    }

    if (this.isSahayaAktarilmis(urun)) {
      this.toast.info('Bu ürün sahaya aktarıldığı için işlem saha projesinde yürütülmelidir.');
      return;
    }

    if (this.isSatirSevkKilidi(urun)) {
      this.toast.error(this.sevkEdilmisSandikMesaji);
      return;
    }

    this.panelUrun.set(urun);
    if (this.isGridYenidenSevkAcikUrun(urun) &&
      (this.isParcaliEksikYenidenSevkUrun(urun) || this.isGeriGonderimleGridBekleyenUrun(urun))) {
      this.panelDurum.set('Tam Geldi');
      this.panelGelenAdet.set(this.getAnaIstenenAdet(urun));
      this.panelTrafoSevkAdet.set(0);
    } else {
      this.panelDurum.set(urun.gridDurumuMetni);
      this.panelGelenAdet.set(urun.gridGelenAdet);
      this.panelTrafoSevkAdet.set(urun.trafoSevkAdet);
    }
    if (this.isGeriGonderimYenidenSevkUrun(urun)) {
      // Geri gönderilen ürün fabrikadan dönünce sevk edilir: panel öbür satırlar gibi Sevk Edilmedi açılır,
      // Sevk Edildi seçilince adet yeniden sevk gereken miktarla dolar (onSevkDurumChange).
      this.panelSevkDurumu.set('Sevk Edilmedi');
      this.panelSevkAdet.set(0);
    } else if (this.isGridYenidenSevkAcikUrun(urun)) {
      this.panelSevkDurumu.set('Sevk Edildi');
      this.panelSevkAdet.set(this.getYenidenSevkLimit(urun));
    } else {
      this.panelSevkDurumu.set(urun.gridSevkDurumuMetni);
      this.panelSevkAdet.set(urun.gridSevkMiktari ?? 0);
    }
    this.panelAciklama.set(urun.gridAciklama ?? '');
    this.panelError.set('');
    this.recalcPanel();
    this.showPanel.set(true);
  }

  closePanel() {
    this.showPanel.set(false);
    this.panelUrun.set(null);
    this.panelError.set('');
  }

  // ===== Ürün bilgisi (seri no, SKT, lot) =====
  // 3K ekranıyla aynı alan ve aynı kural; Grid işlem kilitleri (3K işlemi yapılmış, Tadilatta, sahaya aktarılmış)
  // ürün bilgisini kilitlemez. Kayıt sandık satırına aittir; bölünmüş üründe her sandık parçası ayrı bilgi taşır.
  satirUrunBilgisiKaydedilebilir(u: GridUrunDto): boolean {
    return urunBilgisiKaydedilebilir(u, this.canGridWrite);
  }

  satirUrunBilgisiKilitNedeni(u: GridUrunDto): string {
    return urunBilgisiKilitNedeni(u, this.canGridWrite, this.ts);
  }

  urunBilgisiAc(u: GridUrunDto) {
    if (!this.satirUrunBilgisiKaydedilebilir(u)) return;
    this.urunBilgisiSatiri.set(u);
  }

  urunBilgisiKapat() {
    this.urunBilgisiSatiri.set(null);
  }

  urunBilgisiKaydedildi(urunBilgisi: string | null) {
    const satir = this.urunBilgisiSatiri();
    this.urunBilgisiSatiri.set(null);
    if (!satir?.sandikIcerikId) return;
    this.urunler.update(list => list.map(x => x.sandikIcerikId === satir.sandikIcerikId ? { ...x, urunBilgisi } : x));
    this.applyFilter();
  }

  /** Açıklama çeki satırındadır: ürünün bütün sandık parçalarında aynı açıklama görünür. */
  urunAciklamasiKaydedildi(aciklama: string | null) {
    const cekiSatiriId = this.urunBilgisiSatiri()?.cekiSatiriId;
    if (!cekiSatiriId) return;
    this.urunler.update(list => list.map(x => x.cekiSatiriId === cekiSatiriId ? { ...x, gridAciklama: aciklama ?? undefined } : x));
  }

  /** Bilgi arada başka biri tarafından (Grid veya 3K) değiştirildi: güncel değer görünsün diye liste tazelenir. */
  urunBilgisiCakisti() {
    this.urunBilgisiSatiri.set(null);
    this.loadUrunler(false);
  }

  onDurumChange(durum: string) {
    const u = this.panelUrun()!;
    this.panelDurum.set(durum);

    switch (durum) {
      case 'Tam Geldi':
        // Grid komutu satır bazlıdır; çok sandıklı üründe sandık payı değil satır toplamı gelir.
        this.panelGelenAdet.set(this.getAnaIstenenAdet(u));
        this.panelTrafoSevkAdet.set(0);
        break;
      case 'Eksik Geldi':
        this.panelGelenAdet.set(u.gridGelenAdet > 0 ? u.gridGelenAdet : 0);
        this.panelTrafoSevkAdet.set(0);
        break;
      case 'Gelmedi':
        this.panelGelenAdet.set(0);
        this.panelTrafoSevkAdet.set(0);
        this.panelSevkDurumu.set('Sevk Edilmedi');
        this.panelSevkAdet.set(0);
        break;
      case 'Trafo Sevk':
        this.panelTrafoSevkAdet.set(u.trafoSevkAdet > 0 ? u.trafoSevkAdet : 0);
        break;
      case 'İptal':
        this.panelGelenAdet.set(0);
        this.panelTrafoSevkAdet.set(0);
        this.panelSevkDurumu.set('Sevk Edilmedi');
        this.panelSevkAdet.set(0);
        break;
    }
    this.recalcPanel();
  }

  recalcPanel() {
    const u = this.panelUrun();
    if (!u) return;
    const durum = this.panelDurum();
    let uyari = '';

    if (this.isGridYenidenSevkAcik) {
      const mesaj = this.isParcaliEksikYenidenSevk
        ? `KALAN SEVK EDİLEBİLİR: ${this.maxSevkAdet} ${u.birim}`
        : `YENİDEN SEVK GEREKLİ: ${this.maxSevkAdet} ${u.birim}`;
      this.panelUyari.set(mesaj);
      this.panelError.set('');
      return;
    }

    switch (durum) {
      case 'Tam Geldi': uyari = 'TAM GELDİ'; break;
      case 'Eksik Geldi': uyari = 'EKSİK GELDİ'; break;
      case 'Gelmedi': uyari = 'GELMEDİ'; break;
      case 'Trafo Sevk':
        const ta = this.panelTrafoSevkAdet();
        const ga = this.panelGelenAdet();
        if (ta > 0 && ga > 0) uyari = `KISMİ TRAFO SEVK + KISMİ GELİŞ`;
        else if (ta > 0) uyari = `TRAFODA SEVK: ${ta} ADET`;
        else uyari = 'TRAFO SEVK';
        break;
      case 'İptal': uyari = 'İPTAL'; break;
    }
    this.panelUyari.set(uyari);
    this.panelError.set('');
  }

  // Alan aktiflik kontrolleri
  get isGelenAdetAktif(): boolean {
    const d = this.panelDurum();
    return d === 'Eksik Geldi' || d === 'Trafo Sevk';
  }

  get isTrafoAktif(): boolean {
    return this.panelDurum() === 'Trafo Sevk';
  }

  get isSevkAktif(): boolean {
    if (this.isGridYenidenSevkAcik) return true;
    const d = this.panelDurum();
    return d === 'Tam Geldi' || d === 'Eksik Geldi' || (d === 'Trafo Sevk' && this.panelGelenAdet() > 0);
  }

  get maxSevkAdet(): number {
    const u = this.panelUrun();
    if (this.isGridYenidenSevkAcik && u) {
      return this.getYenidenSevkLimit(u);
    }
    return Math.max(this.panelGelenAdet(), 0);
  }

  onSevkDurumChange(durum: string) {
    this.panelSevkDurumu.set(durum);
    if (durum === 'Sevk Edildi' && this.panelSevkAdet() <= 0) {
      this.panelSevkAdet.set(this.maxSevkAdet);
    }
  }

  get panelEksik(): number {
    const u = this.panelUrun();
    if (!u) return 0;
    if (this.panelDurum() === 'İptal') return 0;
    return this.getAnaIstenenAdet(u) - this.panelGelenAdet() - this.panelTrafoSevkAdet();
  }

  // Validasyon
  validatePanel(): string | null {
    const u = this.panelUrun()!;
    const d = this.panelDurum();
    const satirIstenen = this.getAnaIstenenAdet(u);

    if (this.isGeriGonderimYenidenSevkUrun(u) && this.panelSevkDurumu() !== 'Sevk Edildi') {
      return 'Yeniden sevk için Grid sevk durumu Sevk Edildi seçilmelidir.';
    }

    if (d === 'Eksik Geldi') {
      if (this.panelGelenAdet() <= 0) return 'Gelen adet girilmelidir.';
      if (this.panelGelenAdet() >= satirIstenen) return 'Gelen adet, toplam miktardan küçük olmalıdır.';
    }

    if (d === 'Trafo Sevk') {
      if (this.panelTrafoSevkAdet() <= 0) return 'Trafo sevk adeti girilmelidir.';
      if (this.panelTrafoSevkAdet() > satirIstenen) return 'Trafo sevk adeti miktardan büyük olamaz.';
      const toplam = this.panelGelenAdet() + this.panelTrafoSevkAdet();
      if (toplam > satirIstenen) return 'Toplam adet, çeki miktarını aşamaz.';
    }

    if (this.panelSevkAdet() > 0 && this.panelSevkDurumu() !== 'Sevk Edildi') {
      return 'Sevk adeti girildiyse Grid sevk durumu Sevk Edildi seçilmelidir.';
    }

    if (this.panelSevkDurumu() === 'Sevk Edildi') {
      if (d !== 'Tam Geldi' && d !== 'Eksik Geldi' && !(d === 'Trafo Sevk' && this.panelGelenAdet() > 0)) return 'Sevk için durum Tam Geldi, Eksik Geldi veya Grid gelen adedi olan Trafo Sevk olmalıdır.';
      if (this.panelSevkAdet() <= 0) return 'Sevk edilen miktar girilmelidir.';
      if (this.panelSevkAdet() > this.maxSevkAdet) {
        return this.isGridYenidenSevkAcik
          ? 'Sevk edilen miktar yeniden sevk gerekli adetten büyük olamaz.'
          : 'Sevk edilen miktar Grid gelen adetten büyük olamaz.';
      }
    }

    return null;
  }

  savePanel() {
    const u = this.panelUrun();
    if (!u) return;
    if (this.isSatirSevkKilidi(u)) {
      this.panelError.set(this.sevkEdilmisSandikMesaji);
      this.toast.error(this.sevkEdilmisSandikMesaji);
      return;
    }

    const err = this.validatePanel();
    if (err) { this.panelError.set(err); return; }

    this.panelSaving.set(true);
    this.panelError.set('');

    const dto: GridDurumGuncelleDto = {
      cekiSatiriId: u.cekiSatiriId,
      projeId: this.projeId(),
      yeniDurumId: GRID_DURUMLARI.find(d => d.value === this.panelDurum())?.id ?? 0,
      gridGelenAdet: this.panelGelenAdet(),
      trafoSevkAdet: this.panelTrafoSevkAdet(),
      gridSevkDurumuId: SEVK_DURUMLARI.find(d => d.value === this.panelSevkDurumu())?.id,
      sevkMiktari: this.isSevkAktif ? this.panelSevkAdet() : undefined,
      aciklama: this.panelAciklama() || undefined,
    };

    this.gridService.durumGuncelle(dto).subscribe({
      next: (res) => {
        this.panelSaving.set(false);
        if (res.isSuccess) {
          this.toast.success('Ürün durumu başarıyla güncellendi.');
          this.gridService.notifyGridUpdated();
          this.closePanel();
          this.loadUrunler(false);
        } else {
          const msg = res.error ?? 'Kayıt başarısız.';
          this.panelError.set(msg);
          this.toast.error(msg);
        }
      },
      error: () => {
        this.panelSaving.set(false);
        this.panelError.set('Bir hata oluştu.');
        this.toast.error('Sunucu ile iletişim kurulamadı.');
      },
    });
  }

  // ===== Durum Sıfırlama (Geri Alma) =====
  hasGridResetState(u?: GridUrunDto | null): boolean {
    if (!u) return false;

    return (u.gridDurumuMetni !== 'Bekliyor' && u.gridDurumuMetni !== 'Gelmedi')
      || u.kaliteDurumId != null
      || u.surecDurumId != null;
  }

  async durumSifirla(urun?: GridUrunDto) {
    const u = urun ?? this.panelUrun();
    if (!u) return;
    if (this.isSatirSevkKilidi(u)) {
      this.panelError.set(this.sevkEdilmisSandikMesaji);
      this.toast.error(this.sevkEdilmisSandikMesaji);
      return;
    }

    const onay = await this.confirmService.ask({
      title: 'Grid Durumunu Sıfırla',
      message: `<strong>${duzMetin(u.aciklama)}</strong> ürününün Grid durumunu sıfırlamak istediğinize emin misiniz?<br><br>Grid alanlarıyla birlikte Kalite ve Süreç durumları da temizlenecek; ürün çeki yüklendiğindeki ham durumuna dönecektir.<br><br><small class="text-muted">Bu işlem geri alınamaz.</small>`,
      confirmText: 'Evet, Sıfırla',
      cancelText: 'Vazgeç',
      type: 'danger'
    });

    if (!onay) return;

    this.panelSaving.set(true);
    this.panelError.set('');

    this.gridService.durumSifirla({
      cekiSatiriId: u.cekiSatiriId,
      projeId: this.projeId(),
    }).subscribe({
      next: (res) => {
        this.panelSaving.set(false);
        if (res.isSuccess) {
          this.toast.success('Grid durumu başarıyla sıfırlandı.');
          this.gridService.notifyGridUpdated();
          this.closePanel();
          this.loadUrunler(false);
        } else {
          const msg = res.error ?? 'Sıfırlama başarısız.';
          this.panelError.set(msg);
          this.toast.error(msg);
        }
      },
      error: () => {
        this.panelSaving.set(false);
        this.panelError.set('Bir hata oluştu.');
        this.toast.error('Sunucu ile iletişim kurulamadı.');
      },
    });
  }

  // ===== Toplu Sevk =====
  openTopluSevk() {
    if (this.hasSevkKilitliSecim()) return;

    if (this.selectedTadilattaCount() > 0) {
      this.toast.error(this.topluSevkKilitMesaji());
      return;
    }

    this.topluSevkAciklama.set('');
    this.showTopluSevkModal.set(true);
  }
  closeTopluSevk() { this.showTopluSevkModal.set(false); }

  confirmTopluSevk() {
    if (this.hasSevkKilitliSecim()) return;

    if (this.selectedTadilattaCount() > 0) {
      this.toast.error(this.topluSevkKilitMesaji());
      return;
    }

    this.topluSevkSaving.set(true);
    this.gridService.topluSevk({
      projeId: this.projeId(),
      cekiSatiriIdler: this.getSelectedCekiSatiriIds(),
      aciklama: this.topluSevkAciklama() || undefined,
    }).subscribe({
      next: (res) => {
        this.topluSevkSaving.set(false);
        if (res.isSuccess) {
          this.toast.success('Seçili ürünler başarıyla sevk edildi.');
          this.gridService.notifyGridUpdated();
          this.closeTopluSevk();
          this.selectedRowKeys.set(new Set());
          this.loadUrunler(false);
        } else {
          this.toast.error(res.error ?? 'Toplu sevk işlemi başarısız.');
        }
      },
      error: () => {
        this.topluSevkSaving.set(false);
        this.toast.error('Gelen hata nedeniyle toplu sevk yapılamadı.');
      },
    });
  }
  // ===== Manuel Ürün Ekle =====
  openManuelEkleModal() {
    this.yeniBarkod.set('');
    this.yeniSandikNo.set('');
    this.yeniSandikIsmi.set('');
    this.yeniAciklama.set('');
    this.yeniAdet.set(1);
    this.yeniBirim.set(1);
    this.yeniNeden.set('');
    this.showManuelEkleModal.set(true);
  }

  closeManuelEkleModal() {
    this.showManuelEkleModal.set(false);
  }

  onYeniSandikNoChange(value: string) {
    this.yeniSandikNo.set(value);
    if (this.sandikIsmiKilitli()) {
      this.yeniSandikIsmi.set('');
    }
  }

  kaydetManuelUrun() {
    if (!this.yeniSandikNo().trim()) {
      this.toast.error('Sandık numarası zorunludur.');
      return;
    }
    if (!this.yeniAciklama().trim()) {
      this.toast.error('Açıklama alanı zorunludur.');
      return;
    }
    if (this.yeniAdet() <= 0) {
      this.toast.error('Adet 0\'dan büyük olmalıdır.');
      return;
    }

    this.manuelSaving.set(true);
    this.gridService.manuelUrunEkle({
      projeId: this.projeId(),
      sandikNo: this.yeniSandikNo().trim(),
      sandikIsmi: this.sandikIsmiKilitli() ? undefined : (this.yeniSandikIsmi().trim() || undefined),
      barkodNo: this.yeniBarkod().trim() || 'MANUEL',
      aciklama: this.yeniAciklama().trim(),
      istenenAdet: this.yeniAdet(),
      birimId: this.yeniBirim(),
      eklemeNedeni: this.yeniNeden().trim() || undefined
    }).subscribe({
      next: (res) => {
        this.manuelSaving.set(false);
        if (res.isSuccess) {
          this.toast.success('Manuel ürün başarıyla eklendi.');
          this.gridService.notifyGridUpdated();
          this.closeManuelEkleModal();
          this.loadUrunler(false);
          this.loadSandiklar();
        } else {
          this.toast.error(res.error ?? 'Ürün eklenemedi.');
        }
      },
      error: () => {
        this.manuelSaving.set(false);
        this.toast.error('Sunucu hatası oluştu.');
      }
    });
  }

  // ===== 3K İşlem Blokajı =====
  isSatirSevkKilidi(u: GridUrunDto): boolean {
    return u.sandikSevkEdildiMi === true;
  }

  isCheckboxDisabled(u: GridUrunDto): boolean {
    if (this.isSahaManuelIcerik(u)) return true;
    if (this.isSahayaAktarilmis(u)) return true;
    return this.isSatirSevkKilidi(u);
  }

  private temizleSevkKilitliSecimler() {
    const secilebilirSatirlar = new Set(this.urunler()
      .filter(u => !this.isCheckboxDisabled(u))
      .map(u => this.getRowKey(u)));
    const temizSecim = Array.from(this.selectedRowKeys()).filter(key => secilebilirSatirlar.has(key));
    if (temizSecim.length !== this.selectedRowKeys().size) {
      this.selectedRowKeys.set(new Set(temizSecim));
    }
  }

  private hasSevkKilitliSecim(): boolean {
    const kilitliSayisi = this.selectedUrunler().filter(u => this.isSatirSevkKilidi(u)).length;
    if (kilitliSayisi === 0) return false;

    this.toast.error(`${kilitliSayisi} seçili ürün sevk edilmiş sandıkta olduğu için Grid işlemi yapılamaz.`);
    return true;
  }

  /** 3K tarafında işlem yapılmışsa Grid düzenleme yapamaz */
  isUcKIslemYapilmis(u: GridUrunDto): boolean {
    if (this.isTamamlanmisParcaliEksikSevkUrun(u)) return false;
    if (this.isGridYenidenSevkAcikUrun(u)) return false;
    return u.ucKDurumuId !== UcKDurum.Bekliyor || this.getSatirGelen(u) > 0;
  }

  /**
   * Grid sayaçları (aktif sevk, borç) satır bazlıdır; onlarla karşılaştırılan 3K geleni ve
   * kalan da satır toplamı olmalıdır. Çok sandıklı satırda sandık değerleri farklı ölçektedir.
   */
  getSatirGelen(u: GridUrunDto): number {
    return Math.max(Number(u.sandikBazliDagitim ? (u.toplamUcKGelenMiktar ?? u.gelenMiktar) : u.gelenMiktar) || 0, 0);
  }

  getSatirKalan(u: GridUrunDto): number {
    return Math.max(Number(u.sandikBazliDagitim ? (u.toplamKalanMiktar ?? u.kalanMiktar) : u.kalanMiktar) || 0, 0);
  }

  isYenidenSevkGerekliUrun(u: GridUrunDto | null | undefined): boolean {
    return !!u && u.gridSevkDurumuId === GridSevkDurum.YenidenSevkGerekli && (u.yenidenSevkGerekliAdet ?? 0) > 0;
  }

  isProjeGonderilenYenidenSevkUrun(u: GridUrunDto | null | undefined): boolean {
    return !!u &&
      u.gridSevkDurumuId === GridSevkDurum.SevkEdildi &&
      (u.gridSevkMiktari ?? 0) > 0 &&
      (u.projeGonderilen ?? 0) > 0 &&
      this.getSatirKalan(u) > 0;
  }

  isParcaliEksikYenidenSevkUrun(u: GridUrunDto | null | undefined): boolean {
    return !!u &&
      u.gridDurumuId === GridDurum.EksikGeldi &&
      u.gridSevkDurumuId === GridSevkDurum.SevkEdildi &&
      (u.gridSevkMiktari ?? 0) > 0 &&
      this.getSatirKalan(u) > 0;
  }

  /**
   * Geri gönderimle bütün Grid payı fabrikaya dönmüş satır: Grid durumu Bekliyor, yeniden sevk borcu açık. Sevk
   * için panel Tam Geldi ile açılır; Grid'e geleni ve durumu sunucu yeniden sevke göre kendisi kurar.
   */
  /**
   * 3K'nın geri gönderdiği ürünün yeniden sevki: backend yeniden sevke açmış, borç Yeniden Sevk Gerekli ve satırda
   * geri gönderim var. Yalnız bu satırda panel Sevk Edilmedi ile açılır; öbür yeniden sevk türleri değişmez.
   */
  isGeriGonderimYenidenSevkUrun(u: GridUrunDto | null | undefined): boolean {
    return this.isGridYenidenSevkAcikUrun(u) &&
      this.isYenidenSevkGerekliUrun(u) &&
      (u?.geriGonderilenMiktar ?? 0) > 0;
  }

  isGeriGonderimleGridBekleyenUrun(u: GridUrunDto | null | undefined): boolean {
    return !!u &&
      u.gridDurumuId === GridDurum.Bekliyor &&
      (u.yenidenSevkGerekliAdet ?? 0) > 0;
  }

  isBackendYenidenSevkAcikUrun(u: GridUrunDto | null | undefined): boolean {
    return !!u &&
      u.gridYenidenSevkEdilebilirMi === true &&
      (u.gridYenidenSevkUstSiniri ?? 0) > 0;
  }

  private hasBackendYenidenSevkKarari(u: GridUrunDto | null | undefined): boolean {
    return !!u && typeof u.gridYenidenSevkEdilebilirMi === 'boolean';
  }

  isTamamlanmisParcaliEksikSevkUrun(u: GridUrunDto | null | undefined): boolean {
    return !!u &&
      u.gridDurumuId === GridDurum.TamGeldi &&
      u.gridSevkDurumuId === GridSevkDurum.SevkEdildi &&
      (u.gridSevkMiktari ?? 0) > 0 &&
      this.getSatirGelen(u) > (u.gridSevkMiktari ?? 0) &&
      this.getSatirKalan(u) === 0;
  }

  isGridYenidenSevkAcikUrun(u: GridUrunDto | null | undefined): boolean {
    if (this.hasBackendYenidenSevkKarari(u)) {
      return this.isBackendYenidenSevkAcikUrun(u);
    }

    return this.isYenidenSevkGerekliUrun(u) ||
      this.isProjeGonderilenYenidenSevkUrun(u) ||
      this.isParcaliEksikYenidenSevkUrun(u);
  }

  getYenidenSevkLimit(u: GridUrunDto): number {
    if (this.hasBackendYenidenSevkKarari(u)) {
      return this.isBackendYenidenSevkAcikUrun(u)
        ? Math.max(u.gridYenidenSevkUstSiniri ?? 0, 0)
        : 0;
    }
    if (this.isYenidenSevkGerekliUrun(u)) {
      return Math.max(u.yenidenSevkGerekliAdet ?? 0, 0);
    }
    if (this.isProjeGonderilenYenidenSevkUrun(u)) {
      return Math.max(Math.min(u.projeGonderilen ?? 0, this.getSatirKalan(u)), 0);
    }
    if (this.isParcaliEksikYenidenSevkUrun(u)) {
      return this.getSatirKalan(u);
    }
    return 0;
  }

  getGridSevkGorunum(u: GridUrunDto): number {
    const aktifSevk = Math.max(u.gridSevkMiktari ?? 0, 0);
    const gelen = this.getSatirGelen(u);

    if (aktifSevk <= 0) return 0;

    if (u.ucKDurumuId === UcKDurum.Bekliyor && u.gridSevkDurumuId === GridSevkDurum.SevkEdildi) {
      return gelen + aktifSevk;
    }

    return Math.max(gelen, aktifSevk);
  }

  get isYenidenSevkGerekli(): boolean {
    return this.isYenidenSevkGerekliUrun(this.panelUrun());
  }

  get isParcaliEksikYenidenSevk(): boolean {
    return this.isGridYenidenSevkAcik && this.isParcaliEksikYenidenSevkUrun(this.panelUrun());
  }

  get isGridYenidenSevkAcik(): boolean {
    return this.isGridYenidenSevkAcikUrun(this.panelUrun());
  }

  getUcKBlokajMesaji(u: GridUrunDto): string {
    if (this.isSahaManuelIcerik(u)) {
      return this.getManuelIcerikGridMesaji();
    }
    if (this.isSatirSevkKilidi(u)) {
      return this.sevkEdilmisSandikMesaji;
    }
    if (this.isTadilatta(u)) {
      return 'Kalite: Tadilatta — düzenleme kilitli';
    }
    if (this.isUcKIslemYapilmis(u)) {
      return '3K tarafında işlem yapılmış. Grid durumu değiştirilemez.';
    }
    return '';
  }

  /** Kalite = Tadilatta ise Grid düzenleme kilitlenir */
  isTadilatta(u: GridUrunDto): boolean {
    return u.kaliteDurumMetni === 'Tadilatta';
  }

  isGridResetBlocked(u: GridUrunDto): boolean {
    return this.isSahaManuelIcerik(u)
      || this.isSahayaAktarilmis(u)
      || this.isSatirSevkKilidi(u)
      || this.isUcKIslemYapilmis(u);
  }

  /** Menü bazlı kontrol - Kalite butonlarını görme yetkisi */
  get canKalite(): boolean {
    return this.permissions.canWrite(YETKI.SANDIK.KALITE_MODULU);
  }

  /** Menü bazlı kontrol - Süreç butonlarını görme yetkisi */
  get canSurec(): boolean {
    return this.permissions.canWrite(YETKI.SANDIK.SUREC_MODULU);
  }

  get canGridWrite(): boolean {
    return this.permissions.canWrite(this.activeMenuKod);
  }

  get canSelectRows(): boolean {
    return this.canGridWrite || this.canKalite || this.canSurec || this.canDeleteCekiVerisi();
  }

  openAnaVeriPanel(urun: GridUrunDto) {
    if (!this.canEditCekiVerisi()) return;
    if (this.isSahaManuelIcerik(urun)) {
      this.toast.info(this.getManuelIcerikYonetimMesaji());
      return;
    }
    if (this.isSatirSevkKilidi(urun)) {
      this.toast.error(this.sevkEdilmisSandikMesaji);
      return;
    }

    this.anaVeriUrun.set(urun);
    this.anaSiraNo.set(urun.siraNo);
    this.anaBarkodNo.set(urun.barkodNo ?? '');
    this.anaOlcuResmiPozNo.set(urun.olcuResmiPozNo ?? '');
    this.anaAciklama.set(urun.aciklama ?? '');
    this.anaIstenenAdet.set(this.getAnaIstenenAdet(urun));
    this.anaBirimId.set(urun.birimId ?? this.mapBirimId(urun.birim));
    this.anaSandikNo.set(urun.sandikNo ?? '');
    this.anaError.set('');
    this.showAnaVeriPanel.set(true);
  }

  closeAnaVeriPanel() {
    this.showAnaVeriPanel.set(false);
    this.anaVeriUrun.set(null);
    this.anaError.set('');
    this.anaSaving.set(false);
  }

  saveAnaVeriPanel() {
    const urun = this.anaVeriUrun();
    if (!urun || this.anaSaving()) return;
    if (this.isSahaManuelIcerik(urun)) {
      this.anaError.set(this.getManuelIcerikYonetimMesaji());
      return;
    }
    if (this.isSatirSevkKilidi(urun)) {
      this.anaError.set(this.sevkEdilmisSandikMesaji);
      this.toast.error(this.sevkEdilmisSandikMesaji);
      return;
    }

    const dto: CekiSatiriAnaVeriGuncelleDto = {
      cekiSatiriId: urun.cekiSatiriId,
      siraNo: this.toNumber(this.anaSiraNo()),
      olcuResmiPozNo: this.anaOlcuResmiPozNo().trim() || null,
      barkodNo: this.anaBarkodNo().trim(),
      aciklama: this.anaAciklama().trim(),
      istenenAdet: this.toNumber(this.anaIstenenAdet()),
      birimId: this.toNumber(this.anaBirimId()),
      sandikNo: this.anaSandikNo().trim(),
    };

    const validation = this.validateAnaVeri(dto);
    if (validation) {
      this.anaError.set(validation);
      return;
    }

    this.anaSaving.set(true);
    this.sandikService.cekiSatiriAnaVeriGuncelle(dto).subscribe({
      next: (res) => {
        this.anaSaving.set(false);
        if (res.isSuccess) {
          this.toast.success('Ceki verisi guncellendi.');
          this.closeAnaVeriPanel();
          this.gridService.notifyGridUpdated();
          this.loadUrunler(false);
          this.loadSandiklar();
        } else {
          const message = res.error ?? 'Ceki verisi guncellenemedi.';
          this.anaError.set(message);
          this.toast.error(message);
        }
      },
      error: () => {
        this.anaSaving.set(false);
        const message = 'Sunucu ile iletisim kurulamadi.';
        this.anaError.set(message);
        this.toast.error(message);
      },
    });
  }

  async deleteSelectedCekiSatirlari() {
    const ids = this.getSelectedCekiSatiriIds();
    if (!this.canDeleteCekiVerisi() || ids.length === 0) return;
    if (this.hasSevkKilitliSecim()) return;

    const onay = await this.confirmService.ask({
      title: 'Çeki Satırlarını Sil',
      message: `<strong>${ids.length}</strong> seçili çeki satırı silinecek.<br><br><small class="text-muted">İlgili sandık içeriği, stok hareketi ve uygun transfer bağlantıları da temizlenir. Bu işlem geri alınamaz.</small>`,
      confirmText: 'Evet, Sil',
      cancelText: 'Vazgeç',
      type: 'danger'
    });

    if (!onay) return;

    this.sandikService.cekiSatirlariSil(ids).subscribe({
      next: (res) => {
        if (res.isSuccess) {
          const silinen = res.value?.silinenSatirSayisi ?? ids.length;
          this.toast.success(`${silinen} çeki satırı silindi.`);
          this.selectedRowKeys.set(new Set());
          this.gridService.notifyGridUpdated();
          this.loadUrunler(false);
          this.loadSandiklar();
        } else {
          this.toast.error(res.error ?? 'Çeki satırları silinemedi.');
        }
      },
      error: () => this.toast.error('Silme sırasında sunucu ile iletişim kurulamadı.'),
    });
  }

  private validateAnaVeri(dto: CekiSatiriAnaVeriGuncelleDto): string | null {
    if (dto.siraNo <= 0) return 'Sira no sifirdan buyuk olmalidir.';
    if (!dto.barkodNo) return 'Barkod zorunludur.';
    if (!dto.aciklama) return 'Tanim zorunludur.';
    if (dto.istenenAdet <= 0) return 'Miktar sifirdan buyuk olmalidir.';
    if (!dto.sandikNo) return 'Sandik no zorunludur.';
    return null;
  }

  private toNumber(value: unknown): number {
    const parsed = typeof value === 'number' ? value : Number(String(value ?? '').replace(',', '.'));
    return Number.isFinite(parsed) ? parsed : 0;
  }

  private mapBirimId(birim?: string | null): number {
    const value = (birim ?? '').trim().toLocaleLowerCase('tr-TR');
    const item = this.birimSecenekleri.find(x => x.label.toLocaleLowerCase('tr-TR') === value);
    return item?.id ?? 1;
  }

  /** Kalite durumu rengi */
  getKaliteDurumColor(value?: string): string {
    return kaliteDurumRengi(value);
  }

  /** Süreç durumu rengi */
  getSurecDurumColor(value?: string): string {
    return surecDurumRengi(value);
  }

  /**
   * Süreç durumu gösterimi — Grid eksik miktarı 0 ise (ürünler tam geldiyse)
   * otomatik olarak "Tamamlandı" gösterilir; iptal satırlarında süreç atanmaz.
   */
  getEffectiveSurecDurum(u: GridUrunDto): string | undefined {
    if (u.gridDurumuId !== GridDurum.Iptal && u.gridEksikMiktar === 0) {
      return 'Tamamlandı';
    }
    return u.surecDurumMetni ?? undefined;
  }

  getSandikMiktari(urun: GridUrunDto): number {
    return Math.max(Number(urun.sandikMiktari ?? urun.istenenAdet ?? 0), 0);
  }

  getGuncelMiktar(urun: GridUrunDto): number {
    return Math.max(Number(urun.istenenAdet ?? 0), 0);
  }

  getAnaIstenenAdet(urun: GridUrunDto): number {
    return Math.max(Number(urun.anaIstenenAdet ?? urun.istenenAdet ?? 0), 0);
  }

  hasMiktarDuzenlemesi(urun: GridUrunDto): boolean {
    const orijinal = urun.orijinalIstenenAdet;
    return typeof orijinal === 'number' && Number.isFinite(orijinal);
  }

  hasAnaToplamFarki(urun: GridUrunDto): boolean {
    return Math.abs(this.getAnaIstenenAdet(urun) - this.getSandikMiktari(urun)) > 0.0001;
  }

  getSandikTransferOzeti(urun: GridUrunDto): string {
    const apiOzeti = urun.sandikTransferOzeti?.trim();
    if (apiOzeti) return apiOzeti;

    const giris = Math.max(Number(urun.sandikAktarilanGiris ?? 0), 0);
    const cikis = Math.max(Number(urun.sandikAktarilanCikis ?? 0), 0);
    const ozetler: string[] = [];
    if (giris > 0) ozetler.push(`${this.formatMiktar(giris)} giriş`);
    if (cikis > 0) ozetler.push(`${this.formatMiktar(cikis)} çıkış`);
    return ozetler.join(' · ');
  }

  isSurecTamamlandi(u: GridUrunDto): boolean {
    return u.surecDurumId === SurecDurum.Tamamlandi || this.getEffectiveSurecDurum(u) === 'Tamamlandı';
  }

  hasSurecTamamlandiSecim(): boolean {
    const count = this.selectedSurecTamamlandiCount();
    if (count === 0) return false;

    this.toast.warning(`${count} ürünün süreci tamamlandı. ${this.tamamlanmisSurecMesaji}`);
    return true;
  }

  // ===== Toplu Kalite Atama =====
  openKaliteModal() {
    if (this.hasSevkKilitliSecim()) return;

    this.kaliteDurumSecim.set(0);
    this.showKaliteModal.set(true);
  }
  closeKaliteModal() { this.showKaliteModal.set(false); }

  /**
   * Satır içi kalite seçimi, toplu kalite atamasının satır koşullarıyla açılır: kalite yazma izni ve satırın
   * seçilebilir olması (saha manuel içeriği, sahaya aktarılmış veya sevk edilmiş sandıktaki satır değil).
   * Sunucu aynı kuralları ayrıca denetler.
   */
  kaliteSatirdanDegistirilebilir(u: GridUrunDto): boolean {
    return this.canKalite && u.cekiSatiriId > 0 && !this.isCheckboxDisabled(u);
  }

  /** Satırdan seçilen kaliteyi toplu atamayla aynı uca (`kalite-durum`) tek çeki satırı için gönderir. */
  satirKaliteAta(u: GridUrunDto, kaliteDurumId: number): void {
    if (!this.kaliteSatirdanDegistirilebilir(u) || this.kaliteKaydedilenSatir() !== null) return;
    if (u.kaliteDurumId === kaliteDurumId) return;

    const kaliteAdi = kaliteEtiketi(kaliteDurumId);
    this.kaliteKaydedilenSatir.set(u.cekiSatiriId);
    this.gridService.kaliteDurumGuncelle({
      projeId: this.projeId(),
      cekiSatiriIdler: [u.cekiSatiriId],
      kaliteDurumId,
    }).subscribe({
      next: (res) => {
        this.kaliteKaydedilenSatir.set(null);
        if (res.isSuccess) {
          this.toast.success(`Kalite durumu "${kaliteAdi}" olarak güncellendi.`);
          this.gridService.notifyGridUpdated();
          this.loadUrunler(false);
        } else {
          this.toast.error(res.error ?? 'Kalite güncelleme başarısız.');
        }
      },
      error: () => {
        this.kaliteKaydedilenSatir.set(null);
        this.toast.error('Sunucu hatası oluştu.');
      },
    });
  }

  confirmKalite() {
    if (this.hasSevkKilitliSecim()) return;

    if (!this.kaliteDurumSecim()) { this.toast.error('Kalite durumu seçiniz.'); return; }
    this.kaliteSaving.set(true);
    this.gridService.kaliteDurumGuncelle({
      projeId: this.projeId(),
      cekiSatiriIdler: this.getSelectedCekiSatiriIds(),
      kaliteDurumId: this.kaliteDurumSecim(),
    }).subscribe({
      next: (res) => {
        this.kaliteSaving.set(false);
        if (res.isSuccess) {
          this.toast.success('Kalite durumu başarıyla güncellendi.');
          this.gridService.notifyGridUpdated();
          this.closeKaliteModal();
          this.selectedRowKeys.set(new Set());
          this.loadUrunler(false);
        } else {
          this.toast.error(res.error ?? 'Kalite güncelleme başarısız.');
        }
      },
      error: () => {
        this.kaliteSaving.set(false);
        this.toast.error('Sunucu hatası oluştu.');
      },
    });
  }

  // ===== Toplu Süreç Atama =====
  openSurecModal() {
    if (this.hasSevkKilitliSecim()) return;
    if (this.hasSurecTamamlandiSecim()) return;

    this.surecDurumSecim.set(0);
    this.showSurecModal.set(true);
  }
  closeSurecModal() { this.showSurecModal.set(false); }

  /**
   * Satır içi süreç seçimi, toplu atamanın satır koşullarıyla açılır: süreç yazma izni, satırın seçilebilir
   * olması (saha manuel içeriği, sahaya aktarılmış veya sevk edilmiş sandıktaki satır değil) ve tamamlanmamış
   * süreç. Sunucu aynı kuralları ayrıca denetler.
   */
  surecSatirdanDegistirilebilir(u: GridUrunDto): boolean {
    return this.canSurec && u.cekiSatiriId > 0 && !this.isCheckboxDisabled(u) && !this.isSurecTamamlandi(u);
  }

  /** Satırdan seçilen süreci toplu atamayla aynı uca (`surec-durum`) tek çeki satırı için gönderir. */
  async satirSurecAta(u: GridUrunDto, surecDurumId: number): Promise<void> {
    if (!this.surecSatirdanDegistirilebilir(u) || this.surecKaydedilenSatir() !== null) return;
    if (u.surecDurumId === surecDurumId) return;

    if (surecDurumId === SurecDurum.Tamamlandi) {
      const onay = await this.confirmService.ask({
        title: 'Süreci Tamamla',
        message: `<strong>${duzMetin(u.aciklama)}</strong> ürününün süreci <strong>Tamamlandı</strong> olarak işaretlenecek.<br><br><small class="text-muted">Tamamlanan süreç kilitlenir ve sonradan güncellenemez.</small>`,
        confirmText: 'Tamamlandı Yap',
        cancelText: 'Vazgeç',
        type: 'warning',
      });
      if (!onay) return;
    }

    const surecAdi = surecEtiketi(surecDurumId);
    this.surecKaydedilenSatir.set(u.cekiSatiriId);
    this.gridService.surecDurumGuncelle({
      projeId: this.projeId(),
      cekiSatiriIdler: [u.cekiSatiriId],
      surecDurumId,
    }).subscribe({
      next: (res) => {
        this.surecKaydedilenSatir.set(null);
        if (res.isSuccess) {
          this.toast.success(`Süreç durumu "${surecAdi}" olarak güncellendi.`);
          this.gridService.notifyGridUpdated();
          this.loadUrunler(false);
        } else {
          this.toast.error(res.error ?? 'Süreç güncelleme başarısız.');
        }
      },
      error: () => {
        this.surecKaydedilenSatir.set(null);
        this.toast.error('Sunucu hatası oluştu.');
      },
    });
  }

  confirmSurec() {
    if (this.hasSevkKilitliSecim()) return;
    if (this.hasSurecTamamlandiSecim()) return;

    if (!this.surecDurumSecim()) { this.toast.error('Süreç durumu seçiniz.'); return; }
    this.surecSaving.set(true);
    this.gridService.surecDurumGuncelle({
      projeId: this.projeId(),
      cekiSatiriIdler: this.getSelectedCekiSatiriIds(),
      surecDurumId: this.surecDurumSecim(),
    }).subscribe({
      next: (res) => {
        this.surecSaving.set(false);
        if (res.isSuccess) {
          this.toast.success('Süreç durumu başarıyla güncellendi.');
          this.gridService.notifyGridUpdated();
          this.closeSurecModal();
          this.selectedRowKeys.set(new Set());
          this.loadUrunler(false);
        } else {
          this.toast.error(res.error ?? 'Süreç güncelleme başarısız.');
        }
      },
      error: () => {
        this.surecSaving.set(false);
        this.toast.error('Sunucu hatası oluştu.');
      },
    });
  }

  // ===== Talep Formu =====
  openAmbarTalepModal() {
    if (this.hasSevkKilitliSecim()) return;
    if (this.hasSurecTamamlandiSecim()) return;

    const selected = this.selectedUrunler();
    if (selected.length === 0) {
      this.toast.error('Lütfen en az bir ürün seçiniz.');
      return;
    }
    const items: AmbarTalepItem[] = selected.map(u => ({
      cekiSatiriId: u.cekiSatiriId,
      barkodNo: u.barkodNo,
      aciklama: u.aciklama,
      istenenMiktar: u.istenenAdet,
      birim: u.birim,
      surecDurumId: 1,
    }));
    this.ambarTalepItems.set(items);
    this.talepKaynakSecim.set(1);
    this.showAmbarTalepModal.set(true);
  }

  /** Talep kaynağı bütün satırların sürecini kaynağın karşılığına çeker; satırlar sonra tek tek değiştirilebilir. */
  setTalepKaynak(value: number) {
    this.talepKaynakSecim.set(value);
    this.ambarTalepItems.update(items => items.map(item => ({ ...item, surecDurumId: value })));
  }

  /**
   * Satırın talep sürecini değiştirir. Süreç çeki satırına atanır; aynı çeki satırının başka sandıktaki
   * satırları da aynı süreci alır, aksi hâlde aynı ürüne iki farklı süreç gönderilirdi.
   */
  updateTalepSurec(index: number, value: number) {
    const cekiSatiriId = this.ambarTalepItems()[index]?.cekiSatiriId;
    if (cekiSatiriId == null) return;
    this.ambarTalepItems.update(items =>
      items.map(item => (item.cekiSatiriId === cekiSatiriId ? { ...item, surecDurumId: value } : item)));
  }

  /** PDF'teki "Talep Kaynağı": bütün satırlar kaynağın sürecindeyse kaynak adı, değilse satır bazındadır. */
  getTalepKaynakMetni(items: AmbarTalepItem[]): string {
    const kaynak = this.talepKaynakSecim();
    return items.every(item => item.surecDurumId === kaynak)
      ? this.getTalepKaynakLabel(kaynak)
      : 'Satır bazında (Süreç sütunu)';
  }

  closeAmbarTalepModal() {
    this.showAmbarTalepModal.set(false);
  }

  updateTalepMiktar(index: number, value: number) {
    const items = [...this.ambarTalepItems()];
    items[index] = { ...items[index], istenenMiktar: value };
    this.ambarTalepItems.set(items);
  }

  removeTalepItem(index: number) {
    const items = [...this.ambarTalepItems()];
    items.splice(index, 1);
    this.ambarTalepItems.set(items);
    if (items.length === 0) this.closeAmbarTalepModal();
  }

  async generateAmbarTalepPdf(): Promise<void> {
    const items = this.ambarTalepItems();
    if (items.length === 0) return;
    this.ambarTalepGenerating.set(true);

    try {
      const now = new Date();
      const dateStr = now.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' });
      const timeStr = now.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
      const talepKaynak = this.getTalepKaynakMetni(items);
      const projeText = this.projeBaslik();

      const tableBody: any[][] = items.map((item, i) => [
        { text: (i + 1).toString(), alignment: 'center' },
        { text: item.barkodNo, alignment: 'center', bold: true },
        { text: item.aciklama },
        { text: `${item.istenenMiktar} ${item.birim}`, alignment: 'center' },
        { text: surecEtiketi(item.surecDurumId), alignment: 'center' },
      ]);

      const docDefinition: any = {
        pageSize: 'A4',
        pageMargins: [30, 100, 30, 60],
        header: () => ({
          stack: [
            {
              canvas: [
                { type: 'rect', x: 0, y: 0, w: 595.28, h: 85, color: '#1e3a5f' },
                { type: 'rect', x: 0, y: 85, w: 595.28, h: 4, color: '#3b82f6' },
              ],
            },
            {
              text: 'TALEP FORMU',
              fontSize: 22,
              bold: true,
              color: '#ffffff',
              alignment: 'center',
              margin: [0, -75, 0, 0],
            },
            {
              text: `Tarih: ${dateStr}  |  Saat: ${timeStr}`,
              fontSize: 10,
              color: '#cbd5e1',
              alignment: 'center',
              margin: [0, 6, 0, 0],
            },
            {
              text: `Toplam ${items.length} kalem`,
              fontSize: 9,
              color: '#94a3b8',
              alignment: 'center',
              margin: [0, 4, 0, 0],
            },
          ],
        }),
        content: [
          {
            table: {
              widths: ['*', '*'],
              body: [
                [
                  { text: 'Talep Kaynağı', style: 'infoLabel' },
                  { text: talepKaynak, style: 'infoValue' },
                ],
                [
                  { text: 'Proje', style: 'infoLabel' },
                  { text: projeText, style: 'infoValue' },
                ],
              ],
            },
            layout: {
              hLineWidth: () => 0.5,
              vLineWidth: () => 0.5,
              hLineColor: () => '#dbeafe',
              vLineColor: () => '#dbeafe',
              fillColor: () => '#f8fafc',
              paddingLeft: () => 8,
              paddingRight: () => 8,
              paddingTop: () => 6,
              paddingBottom: () => 6,
            },
            margin: [0, 0, 0, 14],
          },
          {
            table: {
              headerRows: 1,
              widths: [25, 80, '*', 70, 75],
              body: [
                [
                  { text: '#', style: 'tableHeader', alignment: 'center' },
                  { text: 'BARKOD', style: 'tableHeader', alignment: 'center' },
                  { text: '\u00dcR\u00dcN A\u00c7IKLAMASI', style: 'tableHeader' },
                  { text: '\u0130STENEN M\u0130KTAR', style: 'tableHeader', alignment: 'center' },
                  { text: 'S\u00dcRE\u00c7', style: 'tableHeader', alignment: 'center' },
                ],
                ...tableBody,
              ],
            },
            layout: {
              hLineWidth: () => 0.5,
              vLineWidth: () => 0.5,
              hLineColor: (i: number) => i === 1 ? '#3b82f6' : '#e2e8f0',
              vLineColor: () => '#e2e8f0',
              fillColor: (rowIndex: number) => {
                if (rowIndex === 0) return '#1e3a5f';
                return rowIndex % 2 === 0 ? '#f5f7fa' : null;
              },
              paddingLeft: () => 8,
              paddingRight: () => 8,
              paddingTop: () => 6,
              paddingBottom: () => 6,
            },
          },
        ],
        footer: (currentPage: number, pageCount: number) => ({
          columns: [
            { text: 'Bu form sistem taraf\u0131ndan otomatik olu\u015fturulmu\u015ftur.', fontSize: 7, color: '#9ca3af', margin: [30, 0, 0, 0] },
            { text: `Sayfa ${currentPage} / ${pageCount}`, fontSize: 7, color: '#9ca3af', alignment: 'right', margin: [0, 0, 30, 0] },
          ],
        }),
        styles: {
          tableHeader: {
            bold: true,
            fontSize: 9,
            color: '#ffffff',
          },
          infoLabel: {
            bold: true,
            fontSize: 9,
            color: '#64748b',
          },
          infoValue: {
            bold: true,
            fontSize: 9,
            color: '#111827',
          },
        },
        defaultStyle: {
          fontSize: 9,
          color: '#1e1e1e',
        },
      };

      const fileName = `Talep_Formu_${dateStr.replace(/\./g, '-')}_${timeStr.replace(':', '')}`;
      const pdfMake = await pdfMakeYukle();
      await pdfMake.createPdf(docDefinition).download(`${fileName}.pdf`);
      this.toast.success('Talep Formu PDF olarak indirildi.');

      // Seçili ürünlerin süreci satırda seçilen sürece göre atanır: her süreç için toplu atamayla aynı uca
      // (surec-durum) bir istek gider; istekler sırayla çalışır.
      const gruplar = talepSurecGruplari(items);
      const tekSurecAdi = gruplar.length === 1
        ? (gruplar[0].surecDurumId === this.talepKaynakSecim()
          ? this.getTalepKaynakLabel(gruplar[0].surecDurumId)
          : surecEtiketi(gruplar[0].surecDurumId))
        : null;
      concat(...gruplar.map(grup => this.gridService.surecDurumGuncelle({
        projeId: this.projeId(),
        cekiSatiriIdler: grup.cekiSatiriIdler,
        surecDurumId: grup.surecDurumId,
      }))).pipe(toArray()).subscribe({
        next: (sonuclar) => {
          const hata = sonuclar.find(res => !res.isSuccess);
          if (hata) {
            this.toast.error(hata.error ?? 'Süreç durumu güncellenemedi.');
          } else {
            this.toast.success(tekSurecAdi
              ? `Seçili ürünlerin süreç durumu "${tekSurecAdi}" olarak güncellendi.`
              : 'Seçili ürünlerin süreç durumları satır bazında güncellendi.');
          }
          // Bir grup başarısız olsa da diğerleri uygulanmış olabilir; liste sunucudan yenilenir.
          if (sonuclar.some(res => res.isSuccess)) {
            this.gridService.notifyGridUpdated();
            this.selectedRowKeys.set(new Set());
            this.loadUrunler(false);
          }
        },
        error: () => this.toast.error('Süreç durumu güncellenirken hata oluştu.'),
      });

      this.closeAmbarTalepModal();
    } catch (e) {
      console.error('PDF olu\u015fturma hatas\u0131:', e);
      this.toast.error('PDF olu\u015fturulurken bir hata olu\u015ftu.');
    } finally {
      this.ambarTalepGenerating.set(false);
    }
  }

  // ===== Toplu İşlem Modal Yönetimi =====
  getTalepKaynakLabel(value: number): string {
    switch (Number(value)) {
      case 2:
        return 'Üretim';
      case 3:
        return 'Tedarikçi';
      default:
        return 'Ambar';
    }
  }

  // ===== Toplu İşlem Modal Yönetimi =====
  private readonly topluIslemConfig: Record<string, { baslik: string; icon: string; renk: string; aciklama: string; onay: string }> = {
    tamGeldi: { baslik: 'Toplu Tam Geldi', icon: 'ri-checkbox-circle-line', renk: '#25B003', aciklama: 'Seçili ürünler Tam Geldi olarak işaretlenecek.', onay: 'Tam Geldi Yap' },
    gridKapandi: { baslik: 'Toplu Grid Kapandı', icon: 'ri-lock-line', renk: '#37474F', aciklama: 'Seçili ürünler Grid Kapandı olarak işaretlenecek.', onay: 'Grid Kapandı Yap' },
    iptal: { baslik: 'Toplu İptal', icon: 'ri-close-circle-line', renk: '#FFB200', aciklama: 'Seçili ürünler İptal olarak işaretlenecek.', onay: 'İptal Et' },
    geriAl: { baslik: 'Toplu Geri Al', icon: 'ri-arrow-go-back-line', renk: '#D32F2F', aciklama: 'Seçili ürünlerin Grid, Kalite ve Süreç durumları sıfırlanacak. 3K işlem yapılmış ürünler atlanacaktır.', onay: 'Geri Al' },
  };

  topluIslemBaslik = computed(() => this.topluIslemConfig[this.topluIslemTipi()]?.baslik ?? '');
  topluIslemIcon = computed(() => this.topluIslemConfig[this.topluIslemTipi()]?.icon ?? '');
  topluIslemRenk = computed(() => this.topluIslemConfig[this.topluIslemTipi()]?.renk ?? '#333');
  topluIslemAciklamaMetni = computed(() => this.topluIslemConfig[this.topluIslemTipi()]?.aciklama ?? '');
  topluIslemOnayMetni = computed(() => this.topluIslemConfig[this.topluIslemTipi()]?.onay ?? '');

  openTopluIslemModal(tip: 'tamGeldi' | 'gridKapandi' | 'iptal' | 'geriAl') {
    if (this.hasSevkKilitliSecim()) return;

    this.topluIslemTipi.set(tip);
    this.topluIslemAciklama.set('');
    this.showTopluIslemModal.set(true);
  }
  closeTopluIslemModal() { this.showTopluIslemModal.set(false); }

  confirmTopluIslem() {
    if (this.hasSevkKilitliSecim()) return;

    const tip = this.topluIslemTipi();
    const ids = this.getSelectedCekiSatiriIds();
    if (ids.length === 0) return;

    this.topluIslemSaving.set(true);

    if (tip === 'geriAl') {
      this.gridService.topluSifirla({
        projeId: this.projeId(),
        cekiSatiriIdler: ids,
        aciklama: this.topluIslemAciklama() || undefined,
      }).subscribe({
        next: (res) => this.handleTopluIslemResult(res),
        error: () => this.handleTopluIslemError(),
      });
    } else {
      const durumMap: Record<string, number> = {
        tamGeldi: GridDurum.TamGeldi,
        gridKapandi: GridDurum.GridKapandi,
        iptal: GridDurum.Iptal,
      };
      this.gridService.topluDurumGuncelle({
        projeId: this.projeId(),
        cekiSatiriIdler: ids,
        hedefDurumId: durumMap[tip],
        aciklama: this.topluIslemAciklama() || undefined,
      }).subscribe({
        next: (res) => this.handleTopluIslemResult(res),
        error: () => this.handleTopluIslemError(),
      });
    }
  }

  private handleTopluIslemResult(res: any) {
    this.topluIslemSaving.set(false);
    if (res.isSuccess) {
      this.toast.success(`${this.topluIslemBaslik()} işlemi başarıyla tamamlandı.`);
      this.gridService.notifyGridUpdated();
      this.closeTopluIslemModal();
      this.selectedRowKeys.set(new Set());
      this.loadUrunler(false);
    } else {
      this.toast.error(res.error ?? 'Toplu işlem başarısız.');
    }
  }

  private handleTopluIslemError() {
    this.topluIslemSaving.set(false);
    this.toast.error('Sunucu ile iletişim kurulamadı.');
  }
}
