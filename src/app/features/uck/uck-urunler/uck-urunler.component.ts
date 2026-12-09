import { Component, inject, signal, computed, OnInit, OnDestroy, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { DatePipe, NgClass } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { TranslationService } from '../../../core/services/translation.service';
import { ToastService } from '../../../core/services/toast.service';
import { UcKService } from '../../../core/services/uck.service';
import { ProjeService } from '../../../core/services/proje.service';
import { GridService } from '../../../core/services/grid.service';
import { StokService } from '../../../core/services/stok.service';
import { SandikService } from '../../../core/services/sandik.service';
import { ConfirmService, duzMetin } from '../../../core/services/confirm.service';
import { PdfService } from '../../../core/services/pdf.service';
import { PermissionService } from '../../../core/services/permission.service';

import { BreadcrumbComponent } from '../../../shared/components/breadcrumb/breadcrumb.component';
import { StatCardComponent } from '../../../shared/components/stat-card/stat-card.component';
import { CanWriteDirective } from '../../../shared/directives/can-write.directive';
import { ReadOnlyBannerComponent } from '../../../shared/components/readonly-banner/readonly-banner.component';
import { GridSeferRozetiComponent } from '../../../shared/components/grid-sefer-rozeti/grid-sefer-rozeti.component';
import {
  URUN_BILGISI_EN_FAZLA, UrunBilgisiDuzenleComponent, urunBilgisiIstegi, urunBilgisiKaydedilebilir, urunBilgisiKilitNedeni,
} from '../../../shared/components/urun-bilgisi-duzenle/urun-bilgisi-duzenle.component';
import { UcKUrunDto, UcKDurumGuncelleDto, TopluTamGeldiDto, UcKTopluSecimDto, ProjeDropdownDto, ProjedenKarsilamaKaynakDto, StokKaydiDto, CekiSatiriAnaVeriGuncelleDto, SahaTamamlamaIzDto, onayaAlindi } from '../../../shared/models/index';
import { UcKDurum, GridSevkDurum, GridDurum, ProjeTipi, StokDurum, UrunAciklamaAlani } from '../../../core/constants/enums';
import { projeTipiBaglami, rotaProjeTipi } from '../../../core/constants/proje-tipi';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { dosyayiKaydet } from '../../../core/services/dosya-kaydet';

interface KarsilamaTipi { id: number; value: string; label: string; color: string; bgClass: string; }

const KARSILAMA_TIPLERI: KarsilamaTipi[] = [
  { id: UcKDurum.TamGeldi, value: 'Sevk Adeti Tam Geldi', label: 'SEVK ADETİ TAM GELDİ', color: '#25B003', bgClass: 'row-tam-geldi' },
  { id: UcKDurum.EksikGeldi, value: 'Sevk Adeti Eksik Geldi', label: 'SEVK ADETİ EKSİK GELDİ', color: '#FD5812', bgClass: 'row-eksik-geldi' },
  { id: UcKDurum.ProjedenKarsilandi, value: 'Projeden Karşılandı', label: 'PROJEDEN KARŞILANDI', color: '#3584FC', bgClass: 'row-projeden' },
  { id: UcKDurum.StoktanKarsilandi, value: 'Stoktan Karşılandı', label: 'STOKTAN KARŞILANDI', color: '#9C27B0', bgClass: 'row-stoktan' },
  { id: UcKDurum.TedarikcidenGeldi, value: 'Tedarikçiden Geldi', label: 'TEDARİKÇİDEN GELDİ', color: '#1B7D3A', bgClass: 'row-tedarikci' },
  { id: UcKDurum.Gelmedi, value: 'Gelmedi', label: 'GELMEDİ', color: '#FF4023', bgClass: 'row-gelmedi' },
  { id: UcKDurum.FazlaGeldi, value: 'Fazla Geldi', label: 'FAZLA GELDİ', color: '#0EA5E9', bgClass: 'row-fazla-geldi' },
  { id: UcKDurum.GeriGonderildi, value: 'Geri Gönderildi', label: 'GERİ GÖNDERİLDİ', color: '#D32F2F', bgClass: 'row-geri-gonderildi' },
];


@Component({
  selector: 'app-uck-urunler',
  standalone: true,
  imports: [NgClass, DatePipe, FormsModule, BreadcrumbComponent, StatCardComponent, CanWriteDirective, ReadOnlyBannerComponent, UrunBilgisiDuzenleComponent, GridSeferRozetiComponent],
  templateUrl: './uck-urunler.component.html',
  styleUrl: './uck-urunler.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UcKUrunlerComponent implements OnInit, OnDestroy {
  ts = inject(TranslationService);
  private route = inject(ActivatedRoute);
  private uckService = inject(UcKService);
  private toast = inject(ToastService);
  private projeService = inject(ProjeService);
  private gridService = inject(GridService);
  private stokService = inject(StokService);
  private sandikService = inject(SandikService);
  private confirmService = inject(ConfirmService);
  private pdfService = inject(PdfService);
  private permissions = inject(PermissionService);

  private sub: Subscription = new Subscription();
  private pendingFocusCekiSatiriId: number | null = null;
  private readonly sevkEdilmisSandikMesaji = 'Bu ürün sevk edilmiş sandıkta olduğu için işlem yapılamaz.';

  projeId = signal(0);
  sandikId = signal<number | null>(null);
  sandikNo = signal('');
  urunler = signal<UcKUrunDto[]>([]);
  filtered = signal<UcKUrunDto[]>([]);
  loading = signal(true);
  filterTip = signal('');
  searchTerm = signal('');

  // Side panel
  showPanel = signal(false);
  panelUrun = signal<UcKUrunDto | null>(null);
  panelTip = signal('');
  panelGelenAdet = signal<number>(0);
  panelKaynakHedef = signal('');
  panelAciklama = signal('');
  panelGeriGonderilmeSebebi = signal('');
  panelFazlaStogaAktar = signal(true);
  panelSaving = signal(false);
  panelError = signal('');
  panelUyari = signal('');
  // Ürün bilgisi (seri no, SKT, lot) karşılama hareketinden bağımsızdır; kendi düğmesiyle kaydedilir.
  // Karşılama Kaydet'iyle birleştirilmez: işlenmiş satırda yalnız bilgi girmek yeni hareket üretmemeli.
  panelUrunBilgisi = signal('');
  urunBilgisiSaving = signal(false);
  readonly urunBilgisiEnFazla = URUN_BILGISI_EN_FAZLA;
  /** Satırdaki ürün bilgisi düğmesinin penceresi; 3K paneli açılamayan satırlarda da kullanılır (Grid ile aynı). */
  urunBilgisiSatiri = signal<UcKUrunDto | null>(null);
  /** Satırdaki ürün bilgisi penceresi 3K ekranında 3K açıklamasını da düzenler (işlem sonrası not). */
  readonly urunAciklamaAlani = UrunAciklamaAlani.UcK;

  canEditCekiVerisi = computed(() => this.permissions.canWrite(YETKI.SANDIK.CEKI_VERISI_DUZENLE));
  canDeleteCekiVerisi = computed(() => this.permissions.canWrite(YETKI.SANDIK.CEKI_VERISI_SIL));
  canSahaAktarimGeriAl = computed(() => this.permissions.canWrite(YETKI.SAHA.AKTARIM_GERI_AL));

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
  anaVeriUrun = signal<UcKUrunDto | null>(null);
  anaSiraNo = signal(0);
  anaBarkodNo = signal('');
  anaOlcuResmiPozNo = signal('');
  anaAciklama = signal('');
  anaIstenenAdet = signal(0);
  anaBirimId = signal(1);
  anaSandikNo = signal('');
  anaSaving = signal(false);
  anaError = signal('');

  showTransferModal = signal(false);
  transferModalUrun = signal<UcKUrunDto | null>(null);
  showSahaIzModal = signal(false);
  sahaIzModalUrun = signal<UcKUrunDto | null>(null);
  sahaAktarimGeriAlSaving = signal<number | null>(null);

  // Checkbox + Toplu TamGeldi
  selectedRowKeys = signal<Set<string>>(new Set());
  showTopluModal = signal(false);
  topluAciklama = signal('');
  topluSaving = signal(false);

  // Toplu Tedarikçi
  showTopluTedarikciModal = signal(false);
  topluTedarikciAciklama = signal('');
  topluTedarikciSaving = signal(false);

  // Toplu Geri Al
  showTopluGeriAlModal = signal(false);
  topluGeriAlAciklama = signal('');
  topluGeriAlSaving = signal(false);

  // Toplu İşlemler Dropdown Menü
  showTopluIslemlerMenu = signal(false);

  // Proje ve Kaynak Ürün Dropdown State
  projeler = signal<ProjeDropdownDto[]>([]);
  mevcutProje = computed(() => this.projeler().find(p => p.id === this.projeId()) ?? null);
  projeBaslik = computed(() => {
    const proje = this.mevcutProje();
    return proje ? `${proje.projeNo} - ${proje.musteri}` : `Proje #${this.projeId()}`;
  });
  kaynakUrunler = signal<ProjedenKarsilamaKaynakDto[]>([]);
  /** Kaynak ürünler beklenirken "eşleşen ürün yok" bilgisi gösterilmez. */
  kaynakUrunlerYukleniyor = signal(false);
  /** Kaynak ürünler okunamadıysa sunucu mesajı; yetki/bağlantı hatası boş listeyle karıştırılmaz. */
  kaynakUrunHatasi = signal('');
  private kaynakUrunIstegi: Subscription | null = null;

  isProjeDropdownOpen = signal(false);
  isUrunDropdownOpen = signal(false);

  projeSearchTerm = signal('');
  urunSearchTerm = signal('');
  panelKaynakCekiSatiriId = signal<number | null>(null);

  // Stok Dropdown State
  stoklar = signal<StokKaydiDto[]>([]);
  stokListesiYukleniyor = signal(false);
  private stokListesiYuklendi = false;
  stokListesiGorebilir = computed(() => this.permissions.hasAccess(YETKI.STOK.KOK));
  isStokDropdownOpen = signal(false);
  stokSearchTerm = signal('');
  panelStokKaydiId = signal<number | null>(null);

  filteredProjeler = computed(() => {
    const term = this.projeSearchTerm().toLowerCase();
    const currentId = this.projeId();
    // Kendi projesi hariç — bir proje kendisinden ürün karşılayamaz
    let list = this.projeler().filter(p => p.id !== currentId);
    if (term) {
      list = list.filter(p =>
        p.projeNo?.toLowerCase().includes(term) ||
        p.musteri?.toLowerCase().includes(term)
      );
    }
    return list;
  });

  filteredKaynakUrunler = computed(() => {
    const term = this.urunSearchTerm().toLowerCase();
    const hedefUrun = this.panelUrun();
    let list = this.kaynakUrunler();

    // KURAL 1: İsim eşleşme — sadece hedef ürünle aynı isme sahip olanlar
    if (hedefUrun) {
      list = list.filter(u => this.aciklamaKelimeEslesiyor(hedefUrun.aciklama, u.aciklama));
    }

    // KURAL 2: 3K'ya gelmiş olma — gelenMiktar > 0
    list = list.filter(u => this.getKaynakNetKullanilabilir(u) > 0);

    // Arama filtresi
    if (term) {
      list = list.filter(u =>
        u.barkodNo.toLowerCase().includes(term) ||
        (u.olcuResmiPozNo ?? '').toLowerCase().includes(term) ||
        u.aciklama.toLowerCase().includes(term)
      );
    }
    return list;
  });

  filteredStoklar = computed(() => {
    const term = this.stokSearchTerm().toLowerCase();
    const list = this.stoklar();
    if (!term) return list;
    return list.filter(s =>
      (s.malzemeAdi && s.malzemeAdi.toLowerCase().includes(term)) ||
      (s.malzemeKodu && s.malzemeKodu.toLowerCase().includes(term)) ||
      (s.kaynakProje && s.kaynakProje.toLowerCase().includes(term))
    );
  });

  // Stats
  toplamUrun = computed(() => this.urunler().length);
  tamGeldi = computed(() => this.urunler().filter(u => u.ucKKarsilamaTipiMetni === 'Sevk Adeti Tam Geldi').length);
  eksikGeldi = computed(() => this.urunler().filter(u => u.ucKKarsilamaTipiMetni === 'Sevk Adeti Eksik Geldi').length);
  tamamlanan = computed(() => this.urunler().filter(u => u.kalan === 0).length);
  kalanlar = computed(() => this.urunler().filter(u => u.kalan > 0).length);
  get hasSelection(): boolean { return this.selectedRowKeys().size > 0; }
  get selectionCount(): number { return this.selectedRowKeys().size; }

  karsilamaTipleri = KARSILAMA_TIPLERI;
  breadcrumb: { label: string; link?: string }[] = [];

  private readonly projeTipi = projeTipiBaglami(rotaProjeTipi(this.route.snapshot));

  private get activeMenuKod(): string {
    return this.route.snapshot.data?.['menuKod'] || YETKI.SANDIK.UCK_MODULU;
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

  private getManuelIcerikUcKMesaji(): string {
    return `${this.manuelIcerikCogulAdi} sandık içeriğidir; 3K işlemi gerektirmez.`;
  }

  private getManuelIcerikYonetimMesaji(): string {
    return `${this.manuelIcerikCogulAdi} sandık detayı üzerinden yönetilir.`;
  }

  ngOnInit() {
    const id = Number(this.route.snapshot.paramMap.get('projeId'));
    const sNo = this.route.snapshot.paramMap.get('sandikNo') ?? '';
    const sandikIdParam = Number(
      this.route.snapshot.paramMap.get('sandikId') ??
      this.route.snapshot.queryParamMap.get('sandikId')
    );
    const focusParam = Number(this.route.snapshot.queryParamMap.get('focusCekiSatiriId'));
    const initialFocusCekiSatiriId = Number.isFinite(focusParam) && focusParam > 0 ? focusParam : null;
    this.projeId.set(id);
    this.sandikId.set(Number.isFinite(sandikIdParam) && sandikIdParam > 0 ? sandikIdParam : null);
    this.sandikNo.set(sNo);
    const projeTipi = this.projeTipi;
    this.breadcrumb = [
      { label: 'Ana Kontrol Paneli', link: '/dashboard' },
      { label: this.ts.translate(projeTipi.baslik.yonetim), link: projeTipi.yonetimRotasi },
      { label: projeTipi.tip === ProjeTipi.Yedek ? 'Yedek 3K Sandıklar' : '3K Sandıklar', link: `${projeTipi.ucKRotasi}/${id}` },
      { label: sNo || '3K Ürünler' },
    ];

    // Stok cross-tab update dinleyicisi
    this.sub.add(
      this.stokService.stokListesiGuncellendi$.subscribe(() => {
        // Liste eskidi; yalnız stok seçimi açıksa hemen tazele, değilse bir sonraki seçimde yüklenir.
        this.stokListesiYuklendi = false;
        if (this.showPanel() && this.panelTip() === 'Stoktan Karşılandı') {
          this.loadStokDropdownList();
        }
      })
    );

    // Grid ve 3K çapraz-sekme ürün güncelleme dinleyicileri
    this.sub.add(
      this.gridService.gridGuncellendi$.subscribe(() => {
        this.loadUrunler(false);
      })
    );
    this.sub.add(
      this.uckService.uckGuncellendi$.subscribe(() => {
        this.loadUrunler(false, this.consumePendingFocusCekiSatiriId());
      })
    );

    // Projeler dropdown'ı için projeleri çek
    // Hafif dropdown endpoint — Include yok, sadece Id/ProjeNo/Musteri
    this.projeService.getProjeDropdownListesi().subscribe(res => {
      if (res.isSuccess && res.value) {
        this.projeler.set(res.value);
      }
    });

    // Stok listesi sayfa açılışında değil, "Stoktan Karşılandı" seçilince yüklenir.
    this.loadUrunler(true, initialFocusCekiSatiriId);
  }

  ngOnDestroy() {
    this.sub.unsubscribe();
    this.kaynakUrunIstegi?.unsubscribe();
  }

  /** Panelde "Stoktan Karşılandı" seçiliyken liste henüz yüklenmediyse yükler. */
  stokListesiniGerekirseYukle() {
    if (this.stokListesiYuklendi || this.stokListesiYukleniyor()) return;
    this.loadStokDropdownList();
  }

  loadStokDropdownList() {
    // Stok listesi sunucuda stok:R ister; yetkisiz kullanıcıda istek atılmaz (gereksiz 403 log'u üretmesin).
    if (!this.stokListesiGorebilir()) {
      this.stoklar.set([]);
      return;
    }
    // 3K Dropdown'u için büyük bir sayfa boyutu ile aktif stokları çek
    // Yalnız aktif stoklar sunucuda filtrelenir; 500 kayıt sınırı tükenmiş kayıtlarla dolmaz (U-132/U-133).
    this.stokListesiYukleniyor.set(true);
    this.stokService.getStokListesi(undefined, 1, 500, StokDurum.Aktif).subscribe({
      next: (res: any) => {
        this.stokListesiYukleniyor.set(false);
        if (res.isSuccess && res.value) {
          // value is PaginatedList due to recent changes
          const m = res.value.items || res.value;
          this.stoklar.set(m.filter((s: StokKaydiDto) => s.miktar > 0 && s.durumId === StokDurum.Aktif));
          this.stokListesiYuklendi = true;
        }
      },
      error: () => this.stokListesiYukleniyor.set(false),
    });
  }

  loadUrunler(showLoader = true, focusCekiSatiriId: number | null = null, sonra?: (liste: UcKUrunDto[]) => void) {
    if (showLoader) {
      this.loading.set(true);
    }
    const scrollSnapshot = showLoader ? null : this.captureTableScroll();
    this.uckService.getUrunler(this.projeId(), this.sandikId(), this.sandikNo()).subscribe((res) => {
      if (showLoader) {
        this.loading.set(false);
      }
      if (res.isSuccess && res.value) {
        // Sadece bu sandıktaki ürünleri göster
        const sNo = this.sandikNo();
        const all = sNo ? res.value.filter(u => u.sandikNo === sNo) : res.value;
        this.urunler.set(all);
        this.applyFilter();
        this.restoreRowPosition(focusCekiSatiriId, scrollSnapshot);
        sonra?.(all);
      }
    });
  }

  getRowKey(urun: UcKUrunDto): string {
    return urun.sandikIcerikId
      ? `sandik-icerik-${urun.sandikIcerikId}`
      : `ceki-satiri-${urun.cekiSatiriId}`;
  }

  getRowDomId(urun: UcKUrunDto): string {
    return `uck-row-${this.getRowKey(urun)}`;
  }

  private rememberFocus(cekiSatiriId?: number | null) {
    this.pendingFocusCekiSatiriId = cekiSatiriId ?? null;
  }

  private consumePendingFocusCekiSatiriId(): number | null {
    const id = this.pendingFocusCekiSatiriId;
    this.pendingFocusCekiSatiriId = null;
    return id;
  }

  private captureTableScroll(): { top: number; left: number } | null {
    const container = document.querySelector<HTMLElement>('.module-table-scroll');
    return container ? { top: container.scrollTop, left: container.scrollLeft } : null;
  }

  private restoreRowPosition(focusCekiSatiriId: number | null, scrollSnapshot: { top: number; left: number } | null) {
    window.requestAnimationFrame(() => {
      const focusUrun = focusCekiSatiriId
        ? this.urunler().find(u => u.cekiSatiriId === focusCekiSatiriId)
        : null;
      const row = focusUrun ? document.getElementById(this.getRowDomId(focusUrun)) : null;
      if (row) {
        row.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
        row.classList.add('row-focus-flash');
        window.setTimeout(() => row.classList.remove('row-focus-flash'), 1400);
        return;
      }

      const container = document.querySelector<HTMLElement>('.module-table-scroll');
      if (container && scrollSnapshot) {
        container.scrollTop = scrollSnapshot.top;
        container.scrollLeft = scrollSnapshot.left;
      }
    });
  }

  applyFilter() {
    let list = this.urunler();
    const tip = this.filterTip();
    const term = this.searchTerm().toLowerCase();
    if (tip) list = list.filter(u => u.ucKKarsilamaTipiMetni === tip);
    if (term) list = list.filter(u =>
      u.aciklama.toLowerCase().includes(term) ||
      u.barkodNo.toLowerCase().includes(term) ||
      (u.olcuResmiPozNo ?? '').toLowerCase().includes(term) ||
      u.sandikNo.toLowerCase().includes(term)
    );
    this.filtered.set(list);
  }

  onSearch(event: Event) {
    this.searchTerm.set((event.target as HTMLInputElement).value);
    this.applyFilter();
  }

  // Grid Durumu Renkleri
  getGridDurumColor(value: string): string {
    const GRID_RENKLERI: Record<string, string> = {
      'Tam Geldi': '#25B003',
      'Eksik Geldi': '#FD5812',
      'Gelmedi': '#FF4023',
      'Trafo Sevk': '#00BCD4',
      'İptal': '#FFB200',
      'Siparişte': '#9C27B0',
    };
    return GRID_RENKLERI[value] || '#64748B';
  }

  getSevkDurumLabel(value?: string): string {
    return value ? value.toLocaleUpperCase('tr-TR') : '-';
  }

  getSevkDurumColor(value?: string): string {
    const SEVK_RENKLERI: Record<string, string> = {
      'Sevk Edildi': '#25B003',
      'Bekliyor': '#FD5812',
      'Sevk Edilmedi': '#FF4023',
      'Yeniden Sevk Gerekli': '#D97706',
    };
    return value ? (SEVK_RENKLERI[value] || '#64748B') : '#64748B';
  }

  // Kalite Durumu Renkleri
  getKaliteDurumColor(value?: string): string {
    if (!value) return '#94a3b8';
    return value === 'Onaylandı' ? '#25B003' : '#E65100';
  }

  // Süreç Durumu Renkleri
  getSurecDurumColor(value?: string): string {
    const renkler: Record<string, string> = {
      'Ambar': '#607D8B',
      'İmalat': '#3584FC',
      'Tedarik': '#9C27B0',
      'Tedarik 3K Teslim': '#1B7D3A',
      'Siparişte': '#D97706',
      'Tamamlandı': '#25B003',
    };
    return value ? (renkler[value] || '#94a3b8') : '#94a3b8';
  }

  onFilterTip(tip: string) {
    this.filterTip.set(this.filterTip() === tip ? '' : tip);
    this.applyFilter();
  }

  getRowClass(u: UcKUrunDto): string {
    const kalanClass = (u.kalan ?? 0) > 0 ? 'row-kalan-var' : 'row-kalan-yok';
    const manuelClass = this.isSahaManuelIcerik(u) ? ' row-saha-manuel' : '';
    return this.isSatirSevkKilidi(u) ? `${kalanClass} row-sevk-kilitli${manuelClass}` : `${kalanClass}${manuelClass}`;
  }

  isSahaManuelIcerik(u: UcKUrunDto): boolean {
    return u.isSahaManuelSandikIcerigi === true || (!!u.sandikIcerikId && u.cekiSatiriId <= 0);
  }

  hasSahaTamamlama(u: UcKUrunDto | null | undefined): boolean {
    return !!u?.sahaTamamlamalari?.length;
  }

  isSahayaAktarilmis(u: UcKUrunDto | null | undefined): boolean {
    return this.hasSahaTamamlama(u);
  }

  hasKaynakSahaIz(u: UcKUrunDto | null | undefined): boolean {
    return !!u?.kaynakCekiSatiriId && !!u?.kaynakProjeNo;
  }

  getKaynakSahaLabel(u: UcKUrunDto): string {
    const parts = [u.kaynakProjeNo ?? 'Kaynak proje'];
    if (u.kaynakSandikNo) parts.push(`Sandik ${u.kaynakSandikNo}`);
    if (u.kaynakSiraNo) parts.push(`#${u.kaynakSiraNo}`);
    return parts.join(' / ');
  }

  getSahaTamamlamaToplam(u: UcKUrunDto | null | undefined): number {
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

  openSahaIzModal(urun: UcKUrunDto, event?: MouseEvent): void {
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
          this.uckService.notifyUckUpdated();
          this.loadUrunler(false);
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

  private isSatirSevkKilidi(u: UcKUrunDto): boolean {
    return u.sandikSevkEdildiMi === true;
  }

  getTipLabel(value: string): string {
    return KARSILAMA_TIPLERI.find(t => t.value === value)?.label ?? value;
  }

  getTipColor(value: string): string {
    return KARSILAMA_TIPLERI.find(t => t.value === value)?.color ?? '#64748B';
  }

  // ===== Side Panel =====
  /** Satır tıklaması: checkbox/buton/input hariç tüm alanlarda düzenle panelini açar */
  onRowClick(urun: UcKUrunDto, event: MouseEvent) {
    const el = event.target as HTMLElement;
    // Checkbox, buton veya input elemanlarına tıklanmışsa yoksay
    if (el.closest('button, input, a, .form-check-input, .transfer-chain-link')) return;
    // Yazma yetkisi yoksa açma
    if (!this.canUcKWrite) return;
    // Disabled satır kontrolü
    if (this.isSahaManuelIcerik(urun)) return;
    if (this.isSahayaAktarilmis(urun)) return;
    if (this.isEditDisabled(urun)) return;
    this.openPanel(urun);
  }

  openPanel(urun: UcKUrunDto) {
    if (this.isSahaManuelIcerik(urun)) {
      this.toast.info(this.getManuelIcerikUcKMesaji());
      return;
    }

    this.panelUrun.set(urun);
    const mevcutTip = urun.ucKKarsilamaTipiMetni === 'Bekliyor' ? '' : urun.ucKKarsilamaTipiMetni;
    this.panelTip.set(mevcutTip);
    if (mevcutTip === 'Stoktan Karşılandı') this.stokListesiniGerekirseYukle();
    // Bu panel yeni bir hareket üretir; toplam gelen miktar yeni hareketin adedi
    // değildir. Önceden işlenmiş satır tekrar açıldığında aynı hareketin ikinci kez
    // yazılmasını önlemek için yalnız güvenli işlem varsayımlarını hazırla.
    this.panelGelenAdet.set(this.getPanelAcilisMiktari(urun, mevcutTip));
    const karsilamaKaynakProjesi = urun.projeKarsilanan > 0 ? urun.kaynakHedefProjeNo?.trim() ?? '' : '';
    this.panelKaynakHedef.set(karsilamaKaynakProjesi);
    this.kaynakUrunleriSifirla();
    this.panelStokKaydiId.set(null);
    this.panelFazlaStogaAktar.set(true);
    this.panelAciklama.set(urun.ucKAciklama ?? '');
    this.panelUrunBilgisi.set(urun.urunBilgisi ?? '');
    this.panelGeriGonderilmeSebebi.set(urun.geriGonderilmeSebebiId ? urun.geriGonderilmeSebebiId.toString() : '');
    this.panelError.set('');

    // Eğer önceden girilmiş bir proje varsa, kaynak ürünleri yükle
    if (karsilamaKaynakProjesi) {
      const selectedProje = this.projeler().find(p => p.projeNo === karsilamaKaynakProjesi);
      if (selectedProje) {
        this.onKaynakProjeChange(selectedProje.id.toString());
      }
    }

    this.recalcPanel();
    this.showPanel.set(true);
  }

  private getPanelAcilisMiktari(urun: UcKUrunDto, tip: string): number {
    switch (tip) {
      case 'Sevk Adeti Tam Geldi':
        return this.getTamGeldiOtomatikMiktari(urun);
      case 'Projeden Karşılandı':
        return urun.kalan > 0 ? urun.kalan : 0;
      default:
        // Eksik/Fazla/Geri gönderim ile stok/tedarikçi miktarları kümülatif
        // durum değil, bu kayıtta uygulanacak artış/azalış miktarıdır.
        return 0;
    }
  }

  closePanel() {
    this.showPanel.set(false);
    this.panelUrun.set(null);
    this.panelError.set('');
  }

  /** Ürün bilgisi gerçek sandık tahsisi olan, sevk kilidi bulunmayan satırda kaydedilir; sunucu ve Grid aynı kuralı uygular. */
  urunBilgisiKaydedilebilir(): boolean {
    return urunBilgisiKaydedilebilir(this.panelUrun(), this.canUcKWrite);
  }

  urunBilgisiKilitNedeni(): string {
    return urunBilgisiKilitNedeni(this.panelUrun(), this.canUcKWrite, this.ts);
  }

  urunBilgisiDegisti(): boolean {
    return this.panelUrunBilgisi().trim() !== (this.panelUrun()?.urunBilgisi ?? '').trim();
  }

  urunBilgisiKaydet() {
    const u = this.panelUrun();
    if (!u || this.urunBilgisiSaving() || !this.urunBilgisiKaydedilebilir()) return;
    const istek = urunBilgisiIstegi(this.projeId(), u, this.panelUrunBilgisi());
    if ((istek.urunBilgisi?.length ?? 0) > this.urunBilgisiEnFazla) {
      this.toast.error(this.ts.translate('MESSAGES.URUN_BILGISI_UZUN'));
      return;
    }

    this.urunBilgisiSaving.set(true);
    this.sandikService.icerikBilgisiGuncelle(istek).subscribe(res => {
      this.urunBilgisiSaving.set(false);
      if (!res.isSuccess) {
        this.toast.error(res.error ?? this.ts.translate('MESSAGES.URUN_BILGISI_KAYDEDILEMEDI'));
        if (res.statusCode === 409) this.urunBilgisiniTazele(u.sandikIcerikId!);
        return;
      }
      this.urunBilgisiniUygula(u.sandikIcerikId!, istek.urunBilgisi);
      this.toast.success(this.ts.translate('MESSAGES.URUN_BILGISI_KAYDEDILDI'));
    });
  }

  /** Kaydedilen bilgi yalnız bu sandık satırına aittir; bölünmüş üründe diğer sandık parçaları değişmez. */
  private urunBilgisiniUygula(sandikIcerikId: number, urunBilgisi: string | null) {
    const guncelle = (x: UcKUrunDto): UcKUrunDto => x.sandikIcerikId === sandikIcerikId ? { ...x, urunBilgisi } : x;
    this.urunler.update(list => list.map(guncelle));
    this.applyFilter();
    const acik = this.panelUrun();
    if (acik && acik.sandikIcerikId === sandikIcerikId) {
      this.panelUrun.set(guncelle(acik));
      this.panelUrunBilgisi.set(urunBilgisi ?? '');
    }
  }

  /** Bilgi arada başka biri tarafından (Grid veya 3K) değiştirildi: liste tazelenir, açık panel güncel değeri gösterir. */
  private urunBilgisiniTazele(sandikIcerikId: number) {
    this.loadUrunler(false, null, liste => {
      const taze = liste.find(x => x.sandikIcerikId === sandikIcerikId);
      const acik = this.panelUrun();
      if (!taze || !acik || acik.sandikIcerikId !== sandikIcerikId) return;
      this.panelUrun.set({ ...acik, urunBilgisi: taze.urunBilgisi ?? null });
      this.panelUrunBilgisi.set(taze.urunBilgisi ?? '');
    });
  }

  // ===== Satırdaki ürün bilgisi düğmesi (Grid ekranındakiyle aynı) =====
  // 3K paneli Grid İptal/Kapandı, Tadilatta veya tam trafo satırlarında açılmaz; ürün bilgisi bu kilitlere bağlı değildir.
  satirUrunBilgisiKaydedilebilir(u: UcKUrunDto): boolean {
    return urunBilgisiKaydedilebilir(u, this.canUcKWrite);
  }

  satirUrunBilgisiKilitNedeni(u: UcKUrunDto): string {
    return urunBilgisiKilitNedeni(u, this.canUcKWrite, this.ts);
  }

  urunBilgisiAc(u: UcKUrunDto) {
    if (!this.satirUrunBilgisiKaydedilebilir(u)) return;
    this.urunBilgisiSatiri.set(u);
  }

  urunBilgisiKapat() {
    this.urunBilgisiSatiri.set(null);
  }

  urunBilgisiKaydedildi(urunBilgisi: string | null) {
    const satir = this.urunBilgisiSatiri();
    this.urunBilgisiSatiri.set(null);
    if (satir?.sandikIcerikId) this.urunBilgisiniUygula(satir.sandikIcerikId, urunBilgisi);
  }

  urunBilgisiCakisti() {
    this.urunBilgisiSatiri.set(null);
    this.loadUrunler(false);
  }

  /** Açıklama çeki satırındadır: ürünün bütün sandık parçalarında aynı açıklama görünür. */
  urunAciklamasiKaydedildi(aciklama: string | null) {
    const cekiSatiriId = this.urunBilgisiSatiri()?.cekiSatiriId;
    if (!cekiSatiriId) return;
    const guncelle = (x: UcKUrunDto): UcKUrunDto =>
      x.cekiSatiriId === cekiSatiriId ? { ...x, ucKAciklama: aciklama ?? undefined } : x;
    this.urunler.update(list => list.map(guncelle));
    this.applyFilter();
  }

  onTipChange(tip: string) {
    const u = this.panelUrun()!;
    this.panelTip.set(tip);
    if (tip === 'Stoktan Karşılandı') this.stokListesiniGerekirseYukle();

    switch (tip) {
      case 'Sevk Adeti Tam Geldi':
        // Backend sözleşmesi varsa yalnız aktif sevk partisinin bekleyen miktarını al.
        this.panelGelenAdet.set(this.getTamGeldiOtomatikMiktari(u));
        this.panelKaynakHedef.set('');
        break;
      case 'Gelmedi':
        this.panelGelenAdet.set(0);
        this.panelKaynakHedef.set('');
        break;
      case 'Sevk Adeti Eksik Geldi':
        // Bu alan kümülatif 3K geleni değil, mevcut aktif partiden bu işlemde
        // teslim alınacak artış miktarını temsil eder.
        this.panelGelenAdet.set(0);
        this.panelKaynakHedef.set('');
        break;
      case 'Projeden Karşılandı':
        this.panelGelenAdet.set(u.kalan > 0 ? u.kalan : 0);
        break;
      case 'Stoktan Karşılandı':
      case 'Tedarikçiden Geldi':
        this.panelGelenAdet.set(0);
        this.panelKaynakHedef.set('');
        break;
      case 'Fazla Geldi':
        this.panelGelenAdet.set(0);
        this.panelKaynakHedef.set('');
        this.panelKaynakCekiSatiriId.set(null);
        this.panelStokKaydiId.set(null);
        this.panelFazlaStogaAktar.set(true);
        break;
      case 'Geri Gönderildi':
        this.panelGelenAdet.set(this.getGridGeriGonderilebilirMiktar(u));
        this.panelKaynakHedef.set('');
        break;
    }
    this.recalcPanel();
  }

  onKaynakProjeChange(projeIdStr: string) {
    // Önceki projenin listesi ve geç gelen yanıtı yeni seçime karışmamalı; aksi halde
    // kaynak proje metni ile seçili kaynak satır farklı projelere ait olabilir.
    this.kaynakUrunleriSifirla();
    if (!projeIdStr) {
      return;
    }
    const pId = Number(projeIdStr);
    const proje = this.projeler().find(p => p.id === pId);
    if (proje) {
      this.panelKaynakHedef.set(proje.projeNo);
    }

    // Kaynak listesi 3K karşılamasının parçasıdır: hedef projenin 3K yazma izniyle okunur,
    // kaynak projenin Grid ekranı izni istenmez.
    this.kaynakUrunlerYukleniyor.set(true);
    this.kaynakUrunIstegi = this.uckService.getProjedenKarsilamaKaynaklari(this.projeId(), pId).subscribe(res => {
      this.kaynakUrunlerYukleniyor.set(false);
      if (res.isSuccess && res.value) {
        this.kaynakUrunler.set(res.value);
      } else {
        this.kaynakUrunHatasi.set(res.error || 'Kaynak projenin ürünleri alınamadı.');
      }
    });
  }

  private kaynakUrunleriSifirla() {
    this.kaynakUrunIstegi?.unsubscribe();
    this.kaynakUrunIstegi = null;
    this.kaynakUrunler.set([]);
    this.panelKaynakCekiSatiriId.set(null);
    this.kaynakUrunlerYukleniyor.set(false);
    this.kaynakUrunHatasi.set('');
  }

  get selectedKaynakProjeText(): string {
    const pNo = this.panelKaynakHedef();
    if (!pNo) return 'Proje Seçiniz...';
    const p = this.projeler().find(x => x.projeNo === pNo);
    return p ? `${p.projeNo} - ${p.musteri}` : 'Proje Seçiniz...';
  }

  get selectedKaynakUrunText(): string {
    const uId = this.panelKaynakCekiSatiriId();
    if (!uId) return 'Ürün Seçiniz...';
    const u = this.kaynakUrunler().find(x => x.cekiSatiriId === uId);
    if (!u) return 'Ürün Seçiniz...';
    return `${u.siraNo} - ${u.barkodNo} (${u.aciklama}) | Kullanilabilir: ${this.getKaynakNetKullanilabilir(u)}`;
  }

  getKaynakNetKullanilabilir(u: ProjedenKarsilamaKaynakDto): number {
    return Math.max(u.netKullanilabilir ?? 0, 0);
  }

  openTransferModal(urun: UcKUrunDto) {
    this.transferModalUrun.set(urun);
    this.showTransferModal.set(true);
  }

  closeTransferModal() {
    this.showTransferModal.set(false);
    this.transferModalUrun.set(null);
  }

  getTransferYonClass(yon: string): string {
    return yon === 'Gelen' ? 'transfer-in' : 'transfer-out';
  }

  getTransferTipLabel(tip: string): string {
    return tip === 'Telafi' ? 'Telafi' : 'Karşılama';
  }

  getTransferZincirOzetleri(urun: UcKUrunDto): string[] {
    const transferler = urun.transferZinciri ?? [];
    const gelenler = transferler.filter(t => t.yon === 'Gelen');
    const gidenler = transferler.filter(t => t.yon !== 'Gelen');
    const ozetler: string[] = [];

    if (gelenler.length > 0) {
      const projeler = this.formatProjeListesi(gelenler.map(t => t.kaynakProjeNo));
      ozetler.push(`${projeler} projesinden bu ürün için toplam ${urun.projeKarsilanan} ${urun.birim} alındı.`);
    }

    if (gidenler.length > 0) {
      const projeler = this.formatProjeListesi(gidenler.map(t => t.hedefProjeNo));
      ozetler.push(`Bu üründen ${projeler} projesine toplam ${urun.projeGonderilen} ${urun.birim} verildi.`);
    }

    if (urun.netKullanilabilir > 0) {
      ozetler.push(`Şu an bu satırda kullanılabilir net miktar ${urun.netKullanilabilir} ${urun.birim}.`);
    } else if (urun.projeGonderilen > 0 && urun.kalan > 0) {
      ozetler.push(`Bu satırda kullanılabilir net miktar kalmadı; kalan ${urun.kalan} ${urun.birim} için Grid tarafı yeniden sevk etmelidir.`);
    } else if (urun.kalan <= 0) {
      ozetler.push(`Bu satırın ihtiyacı karşılanmış durumda; ek sevk gerekmiyor.`);
    } else {
      ozetler.push(`Bu satırda kullanılabilir net miktar bulunmuyor.`);
    }

    return ozetler;
  }

  getSandikMiktari(urun: UcKUrunDto): number {
    return Math.max(Number(urun.sandikMiktari ?? urun.istenenAdet ?? 0), 0);
  }

  getGuncelMiktar(urun: UcKUrunDto): number {
    return urun.sandikBazliDagitim
      ? this.getSandikMiktari(urun)
      : this.getAnaIstenenAdet(urun);
  }

  getAnaIstenenAdet(urun: UcKUrunDto): number {
    return Math.max(Number(urun.anaIstenenAdet ?? urun.istenenAdet ?? 0), 0);
  }

  hasMiktarDuzenlemesi(urun: UcKUrunDto): boolean {
    const orijinal = urun.orijinalIstenenAdet;
    return typeof orijinal === 'number' && Number.isFinite(orijinal);
  }

  hasAnaToplamFarki(urun: UcKUrunDto): boolean {
    return Math.abs(this.getAnaIstenenAdet(urun) - this.getSandikMiktari(urun)) > 0.0001;
  }

  getSandikTransferOzeti(urun: UcKUrunDto): string {
    const apiOzeti = urun.sandikTransferOzeti?.trim();
    if (apiOzeti) return apiOzeti;

    const giris = Math.max(Number(urun.sandikAktarilanGiris ?? 0), 0);
    const cikis = Math.max(Number(urun.sandikAktarilanCikis ?? 0), 0);
    const ozetler: string[] = [];
    if (giris > 0) ozetler.push(`${this.formatMiktar(giris)} giriş`);
    if (cikis > 0) ozetler.push(`${this.formatMiktar(cikis)} çıkış`);
    return ozetler.join(' · ');
  }

  getProjedenAlinanProjeOzeti(urun: UcKUrunDto): string {
    const projeNolari = (urun.transferZinciri ?? [])
      .filter(transfer => transfer.yon === 'Gelen')
      .map(transfer => transfer.kaynakProjeNo);

    return this.formatProjeListesi(projeNolari) || urun.kaynakHedefProjeNo?.trim() || '-';
  }

  getProjeyeVerilenProjeOzeti(urun: UcKUrunDto): string {
    const projeNolari = (urun.transferZinciri ?? [])
      .filter(transfer => transfer.yon !== 'Gelen')
      .map(transfer => transfer.hedefProjeNo);

    return this.formatProjeListesi(projeNolari) || urun.kaynakHedefProjeNo?.trim() || '-';
  }

  private formatProjeListesi(projeler: string[]): string {
    const tekilProjeler = Array.from(new Set(projeler.filter(Boolean)));
    if (tekilProjeler.length <= 2) return tekilProjeler.join(' ve ');
    return `${tekilProjeler.slice(0, -1).join(', ')} ve ${tekilProjeler[tekilProjeler.length - 1]}`;
  }

  toggleProjeDropdown() {
    this.isProjeDropdownOpen.set(!this.isProjeDropdownOpen());
    if (this.isProjeDropdownOpen()) this.isUrunDropdownOpen.set(false);
  }

  toggleUrunDropdown() {
    this.isUrunDropdownOpen.set(!this.isUrunDropdownOpen());
    if (this.isUrunDropdownOpen()) this.isProjeDropdownOpen.set(false);
  }

  selectProjeItem(pId: string) {
    this.onKaynakProjeChange(pId);
    this.isProjeDropdownOpen.set(false);
  }

  toggleStokDropdown() {
    this.isStokDropdownOpen.set(!this.isStokDropdownOpen());
    if (this.isStokDropdownOpen()) {
      this.isProjeDropdownOpen.set(false);
      this.isUrunDropdownOpen.set(false);
    }
  }

  selectStokItem(stokId: number) {
    this.panelStokKaydiId.set(stokId);
    this.isStokDropdownOpen.set(false);
  }

  get selectedStokText(): string {
    const sId = this.panelStokKaydiId();
    if (!sId) return 'Stok Arayın veya Seçiniz...';
    const s = this.stoklar().find(x => x.id === sId);
    if (!s) return 'Stok Arayın veya Seçiniz...';
    return `${s.malzemeAdi} (Projeden Kalan: ${s.kaynakProje}) | Bakiye: ${s.miktar} ${s.birimMetni}`;
  }

  selectUrunItem(uId: number) {
    this.panelKaynakCekiSatiriId.set(uId);
    this.isUrunDropdownOpen.set(false);
  }

  /** Açıklama alanını normalize eder — ters slash temizler, fazla boşlukları kaldırır, küçük harfe çevirir */
  private normalizeAciklama(str: string): string {
    if (!str) return '';
    return str.replace(/\\/g, '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('tr-TR');
  }

  private aciklamaKelimeEslesiyor(hedefAciklama: string, kaynakAciklama: string): boolean {
    const hedef = this.normalizeAciklama(hedefAciklama);
    const kaynak = this.normalizeAciklama(kaynakAciklama);
    if (!hedef || !kaynak) return false;
    if (kaynak.includes(hedef)) return true;

    const kelimeler = hedef.match(/[a-zçğıöşü0-9]+/g) ?? [];
    const anlamliKelimeler = kelimeler.filter(k => k.length >= 3);
    const aranacakKelimeler = anlamliKelimeler.length > 0 ? anlamliKelimeler : kelimeler;

    return aranacakKelimeler.some(kelime => kaynak.includes(kelime));
  }

  getProjeIdByNo(projeNo: string): string {
    const p = this.projeler().find(x => x.projeNo === projeNo);
    return p ? p.id.toString() : '';
  }

  recalcPanel() {
    const tip = this.panelTip();
    let uyari = '';
    switch (tip) {
      case 'Sevk Adeti Tam Geldi': uyari = 'SANDIK İÇERİĞİ TAM — SEVK MİKTARI KADAR TESLİM ALINACAK'; break;
      case 'Sevk Adeti Eksik Geldi': uyari = 'EKSİK GELDİ MİKTAR GİRİN'; break;
      case 'Projeden Karşılandı': uyari = 'LÜTFEN BİR PROJE VE ÜRÜN SEÇİNİZ'; break;
      case 'Stoktan Karşılandı': uyari = 'DEPO STOĞUNDAN KARŞILANACAKTIR'; break;
      case 'Tedarikçiden Geldi': uyari = 'TEDARİKÇİDEN DİREKT GELDİ'; break;
      case 'Gelmedi': uyari = 'GELMEDİ OLARAK İŞARETLENECEK'; break;
      case 'Fazla Geldi': uyari = 'FAZLA TESLİM STOKA AKTARILACAK'; break;
      case 'Geri Gönderildi': uyari = 'GERİ GÖNDERİLECEK — SEBEP SEÇİN VE ADET GİRİN'; break;
    };
    this.panelUyari.set(uyari || 'BEKLİYOR');
    this.panelError.set('');
  }

  get isGelenAdetAktif(): boolean {
    const t = this.panelTip();
    return t !== 'Sevk Adeti Tam Geldi' && t !== 'Gelmedi' && t !== '';
  }

  private getTipId(tip: string): number {
    return KARSILAMA_TIPLERI.find(t => t.value === tip)?.id ?? 0;
  }

  private isKaynakKarsilamaTip(tip: string): boolean {
    const tipId = this.getTipId(tip);
    return tipId === UcKDurum.ProjedenKarsilandi ||
      tipId === UcKDurum.StoktanKarsilandi ||
      tipId === UcKDurum.TedarikcidenGeldi;
  }

  private isFizikselSevkTip(tip: string): boolean {
    const tipId = this.getTipId(tip);
    return tipId === UcKDurum.TamGeldi ||
      tipId === UcKDurum.EksikGeldi ||
      tipId === UcKDurum.Gelmedi ||
      tipId === UcKDurum.FazlaGeldi;
  }

  private hasAktifGridSevkPartisiSozlesmesi(u: UcKUrunDto): boolean {
    return typeof u.aktifGridSevkPartisiTeslimeAcikMi === 'boolean';
  }

  private getAktifGridSevkPartisiKalanMiktari(u: UcKUrunDto): number {
    const kalan = Number(u.aktifGridSevkPartisiKalanMiktari ?? 0);
    return Number.isFinite(kalan) ? Math.max(kalan, 0) : 0;
  }

  isAktifGridSevkPartisiTeslimeAcik(u: UcKUrunDto): boolean {
    return this.hasAktifGridSevkPartisiSozlesmesi(u) &&
      u.aktifGridSevkPartisiTeslimeAcikMi === true &&
      this.getAktifGridSevkPartisiKalanMiktari(u) > 0;
  }

  getTamGeldiOtomatikMiktari(u: UcKUrunDto): number {
    if (this.hasAktifGridSevkPartisiSozlesmesi(u)) {
      return this.isAktifGridSevkPartisiTeslimeAcik(u)
        ? this.getAktifGridSevkPartisiKalanMiktari(u)
        : 0;
    }

    return Math.max(u.gridSevkMiktari ?? u.istenenAdet, 0);
  }

  private isKismiFizikselSevkTeslimeAcik(u: UcKUrunDto): boolean {
    if (this.hasAktifGridSevkPartisiSozlesmesi(u)) {
      return this.isAktifGridSevkPartisiTeslimeAcik(u);
    }

    return u.gridSevkDurumuId === GridSevkDurum.SevkEdildi &&
      (u.gridSevkMiktari ?? 0) > 0;
  }

  private hasAktifGridSevkPartisiFazlaTeslimSozlesmesi(u: UcKUrunDto): boolean {
    return typeof u.aktifGridSevkPartisiFazlaTeslimeAcikMi === 'boolean';
  }

  isAktifGridSevkPartisiFazlaTeslimeAcik(u: UcKUrunDto): boolean {
    if (this.hasAktifGridSevkPartisiFazlaTeslimSozlesmesi(u)) {
      return u.aktifGridSevkPartisiFazlaTeslimeAcikMi === true;
    }

    // Ayrı backend kararını göndermeyen sürümler için eski davranış.
    return u.gridSevkDurumuId === GridSevkDurum.SevkEdildi &&
      (u.gridSevkMiktari ?? 0) > 0;
  }

  private hasGridGeriGonderimSozlesmesi(u: UcKUrunDto): boolean {
    // Alanlardan biri geldiyse yeni sözleşme başlamıştır; eksik/bozuk yarım
    // payload'ı legacy kabul edip aksiyon açmak yerine güvenli biçimde kapatırız.
    return typeof u.gridGeriGonderimeAcikMi === 'boolean' ||
      typeof u.gridGeriGonderilebilirMiktar === 'number';
  }

  getGridGeriGonderilebilirMiktar(u: UcKUrunDto): number {
    if (this.hasGridGeriGonderimSozlesmesi(u)) {
      const miktar = Number(u.gridGeriGonderilebilirMiktar);
      return Number.isFinite(miktar) ? Math.max(miktar, 0) : 0;
    }

    // Eski backend sürümüyle kısa dağıtım geçişinde mevcut davranışı korur.
    return Math.max(Number(u.gelenMiktar) || 0, 0);
  }

  isGridGeriGonderimeAcik(u: UcKUrunDto): boolean {
    if (this.hasGridGeriGonderimSozlesmesi(u)) {
      return u.gridGeriGonderimeAcikMi === true &&
        this.getGridGeriGonderilebilirMiktar(u) > 0;
    }

    return this.getGridGeriGonderilebilirMiktar(u) > 0;
  }

  private isGridKaynakKarsilamaAcik(u: UcKUrunDto): boolean {
    return u.gridDurumuId === GridDurum.EksikGeldi ||
      u.gridDurumuId === GridDurum.Gelmedi ||
      u.gridDurumuId === GridDurum.TrafoSevk;
  }

  private isGeriGonderimSonrasiKaynakAcik(u: UcKUrunDto): boolean {
    return u.kalan > 0 &&
      (u.ucKKarsilamaTipiId === UcKDurum.GeriGonderildi ||
        (u.geriGonderilenMiktar ?? 0) > 0 ||
        u.gridSevkDurumuId === GridSevkDurum.YenidenSevkGerekli);
  }

  private isProjeTransferTelafiAcik(u: UcKUrunDto, tip: string): boolean {
    return this.getTipId(tip) === UcKDurum.ProjedenKarsilandi &&
      u.kalan > 0 &&
      (u.projeGonderilen ?? 0) > 0;
  }

  isKarsilamaTipiDisabled(tip: string): boolean {
    const u = this.panelUrun();
    if (!u) return false;

    // Grid İptal → tüm seçenekler kapalı
    if (u.gridDurumuId === GridDurum.Iptal) return true;

    if (u.gridDurumuId === GridDurum.TrafoSevk) {
      const fizikselTip = this.isFizikselSevkTip(tip);
      const kaynakTip = this.isKaynakKarsilamaTip(tip);
      const fizikselSevkAcik = tip === 'Fazla Geldi'
        ? this.isAktifGridSevkPartisiFazlaTeslimeAcik(u)
        : this.isKismiFizikselSevkTeslimeAcik(u);

      if (fizikselTip) return !fizikselSevkAcik;
      if (kaynakTip) return u.kalan <= 0;
      if (tip === 'Geri Gönderildi') return !this.isGridGeriGonderimeAcik(u);
      return true;
    }

    // Grid Gelmedi → yalnızca Projeden/Stoktan/Tedarikçi açık
    if (u.gridDurumuId === GridDurum.Gelmedi) {
      return !this.isKaynakKarsilamaTip(tip);
    }

    if (tip === 'Geri Gönderildi') {
      return !this.isGridGeriGonderimeAcik(u);
    }

    if (tip === 'Fazla Geldi') {
      return !this.isAktifGridSevkPartisiFazlaTeslimeAcik(u);
    }

    // Yeni backend sözleşmesi fiziksel parti uygunluğunda tek otoritedir.
    if (this.hasAktifGridSevkPartisiSozlesmesi(u) && this.isFizikselSevkTip(tip)) {
      return !this.isAktifGridSevkPartisiTeslimeAcik(u);
    }

    // Legacy backend fallback'i: mevcut enum tabanlı davranış aynen korunur.

    // Sevk Adeti Tam Geldi → Grid sevk edilmiş olmalı
    if (tip === 'Sevk Adeti Tam Geldi' && u.gridSevkDurumuId !== GridSevkDurum.SevkEdildi) return true;
    // Projeden/Stoktan/Tedarikçi → Grid eksik/gelmedi/trafo veya 3K geri gönderim sonrası kalan açık olmalı
    if (this.isKaynakKarsilamaTip(tip)) {
      return !this.isGridKaynakKarsilamaAcik(u) &&
        !this.isGeriGonderimSonrasiKaynakAcik(u) &&
        !this.isProjeTransferTelafiAcik(u, tip);
    }

    return false;
  }

  get isKaynakHedefZorunlu(): boolean {
    const t = this.panelTip();
    return t === 'Projeden Karşılandı';
  }

  get isAciklamaZorunlu(): boolean {
    return false;
  }

  // KURAL 3 (Dumb UI): Kalan miktar backend'den gelir, frontend hesaplama yapmaz.
  // Panel açıkken de backend'in son hesapladığı değer gösterilir.
  // Kayıt sonrası loadUrunler() ile güncel değer çekilir.
  get panelKalan(): number {
    const u = this.panelUrun();
    if (!u) return 0;
    return u.kalan;
  }

  get panelAdetUstSiniri(): number | null {
    const u = this.panelUrun();
    // K-061: tedarikçi teslimi kalanı aşabilir; aşan adet fazla teslim olarak stoka aktarılır.
    if (!u || this.panelTip() === 'Fazla Geldi' || this.panelTip() === 'Tedarikçiden Geldi') return null;
    if (this.panelTip() === 'Geri Gönderildi') {
      return this.getGridGeriGonderilebilirMiktar(u);
    }
    if (this.hasAktifGridSevkPartisiSozlesmesi(u) && this.isFizikselSevkTip(this.panelTip())) {
      return this.getAktifGridSevkPartisiKalanMiktari(u);
    }
    return u.kalan;
  }

  getGridSevkGorunum(u: UcKUrunDto): number {
    const aktifSevk = Math.max(u.gridSevkMiktari ?? 0, 0);
    const gelen = Math.max(u.gelenMiktar ?? 0, 0);

    if (aktifSevk <= 0) return 0;

    if (this.hasAktifGridSevkPartisiSozlesmesi(u)) {
      return this.isAktifGridSevkPartisiTeslimeAcik(u)
        ? gelen + this.getAktifGridSevkPartisiKalanMiktari(u)
        : Math.max(gelen, aktifSevk);
    }

    if (u.ucKKarsilamaTipiId === UcKDurum.Bekliyor && u.gridSevkDurumuId === GridSevkDurum.SevkEdildi) {
      return gelen + aktifSevk;
    }

    return Math.max(gelen, aktifSevk);
  }

  /**
   * K-061 ön izlemesi: tedarikçi teslimi ekrandaki sandık kalanını aşarsa aşan adet stoka aktarılacak gösterilir.
   * Kesin ayrımı sunucu satır kalanı ve sandık kapasitesiyle yapar.
   */
  get tedarikciFazlaOnizleme(): number {
    const u = this.panelUrun();
    if (!u || this.panelTip() !== 'Tedarikçiden Geldi') return 0;
    const fazla = Number(this.panelGelenAdet() || 0) - Math.max(u.kalan, 0);
    return fazla > 0 ? Math.round(fazla * 10_000) / 10_000 : 0;
  }

  validatePanel(): string | null {
    const u = this.panelUrun()!;
    const tip = this.panelTip();
    if (!tip) return 'Karşılama tipi seçilmelidir.';

    // Grid İptal blokajı
    if (u.gridDurumuId === GridDurum.Iptal) return 'Bu ürün Grid tarafından iptal edildiği için işlem yapılamaz.';
    if (u.gridDurumuId === GridDurum.GridKapandi) return 'Bu ürün Grid tarafından kapatıldığı için işlem yapılamaz.';

    if (u.gridDurumuId === GridDurum.TrafoSevk) {
      const fizikselTip = this.isFizikselSevkTip(tip);
      const kaynakTip = this.isKaynakKarsilamaTip(tip);
      const fizikselSevkAcik = tip === 'Fazla Geldi'
        ? this.isAktifGridSevkPartisiFazlaTeslimeAcik(u)
        : this.isKismiFizikselSevkTeslimeAcik(u);

      if (fizikselTip && !fizikselSevkAcik) {
        return 'Trafo sevk satırında 3K işlemi için Grid gelen miktar önce 3K’ya sevk edilmelidir.';
      }
      if (kaynakTip && u.kalan <= 0) {
        return 'Bu trafo sevk satırında karşılanacak kalan miktar yok.';
      }
    }

    // Grid Gelmedi → sadece Projeden/Stoktan/Tedarikçi
    if (u.gridDurumuId === GridDurum.Gelmedi) {
      if (!this.isKaynakKarsilamaTip(tip)) {
        return 'Grid "Gelmedi" durumunda yalnızca Projeden, Stoktan veya Tedarikçiden karşılama yapılabilir.';
      }
    }

    if (tip === 'Fazla Geldi' && !this.isAktifGridSevkPartisiFazlaTeslimeAcik(u)) {
      return 'Fazla teslim için backend tarafından işleme açık bir Grid sevk partisi bulunmuyor.';
    }

    if (tip !== 'Fazla Geldi' &&
      this.hasAktifGridSevkPartisiSozlesmesi(u) &&
      this.isFizikselSevkTip(tip) &&
      !this.isAktifGridSevkPartisiTeslimeAcik(u)) {
      return '3K teslimine açık, bekleyen miktarı bulunan aktif bir Grid sevk partisi yok.';
    }

    // Legacy backend fallback'i: yeni alanlar henüz gönderilmiyorsa mevcut enum
    // tabanlı doğrulama aynen korunur. Yeni sözleşmede backend kararı otoritedir.
    if (!this.hasAktifGridSevkPartisiSozlesmesi(u)) {
      if (tip === 'Sevk Adeti Tam Geldi' && u.gridSevkDurumuId !== GridSevkDurum.SevkEdildi) {
        return 'Grid tarafından eksiksiz sevk edilmeden "Sevk Adeti Tam Geldi" olarak işaretlenemez.';
      }
    }

    // Hatalı Ürün → Grid sevk edilmiş olmalı
    if (tip === 'Hatalı Ürün' && u.gridSevkDurumuId !== GridSevkDurum.SevkEdildi) {
      return 'Grid tarafından sevk edilmeden "Hatalı Ürün" işaretlenemez.';
    }

    if (this.isKaynakKarsilamaTip(tip)) {
      if (!this.isGridKaynakKarsilamaAcik(u) &&
        !this.isGeriGonderimSonrasiKaynakAcik(u) &&
        !this.isProjeTransferTelafiAcik(u, tip)) {
        return 'Bu işlem yalnızca ürün Grid tarafında eksik/gelmedi olduğunda, kısmi trafo sevk olduğunda veya 3K geri gönderim sonrası kalan açık olduğunda yapılabilir. Proje transfer telafisi yalnızca Projeden Karşılandı için geçerlidir.';
      }
    }

    if (tip === 'Sevk Adeti Eksik Geldi') {
      if (this.panelGelenAdet() <= 0) return 'Gelen adet girilmelidir.';
      if (this.panelGelenAdet() >= u.istenenAdet) return 'Gelen adet miktardan küçük olmalıdır.';
      if (this.hasAktifGridSevkPartisiSozlesmesi(u) &&
        this.panelGelenAdet() > this.getAktifGridSevkPartisiKalanMiktari(u)) {
        return 'Gelen adet aktif Grid sevk partisinde bekleyen miktardan büyük olamaz.';
      }
    }
    if (tip === 'Projeden Karşılandı') {
      if (this.panelGelenAdet() <= 0) return 'Karşılanan adet girilmelidir.';
      if (!this.panelKaynakHedef()) return 'Kaynak proje girilmelidir.';
      if (!this.panelKaynakCekiSatiriId()) return 'Kaynak ürün girilmelidir.';
      // KURAL 3: Stok yeterliliği — karşılama adedi ≤ kaynak ürünün gelenMiktar'ı
      const kaynakUrun = this.kaynakUrunler().find(x => x.cekiSatiriId === this.panelKaynakCekiSatiriId());
      const kullanilabilir = kaynakUrun ? this.getKaynakNetKullanilabilir(kaynakUrun) : 0;
      if (kaynakUrun && this.panelGelenAdet() > kullanilabilir) {
        return `Kaynak üründe yeterli miktar yok. (Kullanılabilir: ${kullanilabilir})`;
      }
    }
    if (tip === 'Stoktan Karşılandı') {
      if (this.panelGelenAdet() <= 0) return 'Gelen adet girilmelidir.';
      if (!this.panelStokKaydiId()) return 'Kullanılacak stok seçilmelidir (Malzeme Adı veya Barkod arayın).';

      const s = this.stoklar().find(x => x.id === this.panelStokKaydiId());
      if (s) {
        const normalizeStr = (str: string) => {
          if (!str) return '';
          return str.replace(/[^\p{L}0-9\s]/gu, '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('tr-TR');
        };
        if (normalizeStr(s.malzemeAdi) !== normalizeStr(u.aciklama)) {
          return `Seçilen stok adı (${s.malzemeAdi}) ile proje ürün adı (${u.aciklama}) eşleşmelidir!`;
        }
        if (this.panelGelenAdet() > s.miktar) {
          return `Seçtiğiniz stokta yeterli miktar yok. (Stokta: ${s.miktar})`;
        }
      }
    }
    if (tip === 'Tedarikçiden Geldi') {
      if (this.panelGelenAdet() <= 0) return 'Gelen adet girilmelidir.';
    }
    if (tip === 'Fazla Geldi') {
      if (this.panelGelenAdet() <= 0) return 'Fazla gelen adet girilmelidir.';
      if (!this.panelFazlaStogaAktar()) return 'Fazla gelen adet stoka aktarılmalıdır.';
    }
    if (tip === 'Geri Gönderildi') {
      if (!this.isGridGeriGonderimeAcik(u)) {
        return 'Bu ürün için geri gönderime açık, fiziksel olarak teslim alınmış bir Grid miktarı bulunmuyor veya aktif sevk partisi henüz tamamlanmadı.';
      }
      if (!this.panelGeriGonderilmeSebebi()) return 'Geri gönderilme sebebi seçilmelidir.';
      if (this.panelGelenAdet() <= 0) return 'Geri gönderilen adet girilmelidir.';
      const geriGonderilebilir = this.getGridGeriGonderilebilirMiktar(u);
      if (this.panelGelenAdet() > geriGonderilebilir) {
        return `Geri gönderilen adet (${this.panelGelenAdet()}), seçili sandıktaki geri gönderilebilir Grid miktarından (${geriGonderilebilir}) büyük olamaz.`;
      }
    }

    // KURAL 3 (Dumb UI): Overflow kontrolü backend'de yapılır.
    // Frontend sadece basit validasyonları (boş alan kontrolü) yapar.
    if (tip === 'Tedarikçiden Geldi' && this.tedarikciFazlaOnizleme > 0 && !this.panelFazlaStogaAktar()) {
      return 'Fazla gelen adet stoka aktarılmalıdır.';
    }
    if (this.panelGelenAdet() > u.kalan && tip !== 'Sevk Adeti Tam Geldi' && tip !== 'Geri Gönderildi' && tip !== 'Fazla Geldi'
      && tip !== 'Tedarikçiden Geldi') return 'Gelen adet kalandan büyük olamaz.';

    return null;
  }

  savePanel() {
    const err = this.validatePanel();
    if (err) { this.panelError.set(err); return; }

    const u = this.panelUrun()!;
    const tip = this.panelTip();
    this.panelSaving.set(true);
    this.panelError.set('');

    const _aciklama = tip === 'Geri Gönderildi' ? this.panelAciklama() : this.panelAciklama();
    const dto: UcKDurumGuncelleDto = {
      cekiSatiriId: u.cekiSatiriId,
      sandikIcerikId: u.sandikIcerikId,
      projeId: this.projeId(),
      karsilamaTipiId: KARSILAMA_TIPLERI.find(t => t.value === tip)?.id ?? 0,
      gelenAdet: this.panelGelenAdet(),
      kaynakHedefProjeNo: this.panelKaynakHedef()?.trim(),
      kaynakCekiSatiriId: this.panelKaynakCekiSatiriId() || undefined,
      stokKaydiId: this.panelStokKaydiId() || undefined,
      aciklama: _aciklama ? _aciklama.trim() : '',
      geriGonderilmeSebebiId: tip === 'Geri Gönderildi' ? +this.panelGeriGonderilmeSebebi() : undefined,
      // Tedarikçide onay yalnız kullanıcı aşan adedi ekranda gördüğünde gönderilir; sunucu fazlayı farklı hesaplarsa reddeder.
      stogaAktar: tip === 'Fazla Geldi'
        ? this.panelFazlaStogaAktar()
        : tip === 'Tedarikçiden Geldi' ? this.tedarikciFazlaOnizleme > 0 && this.panelFazlaStogaAktar() : undefined,
      urunAdi: u.aciklama || u.barkodNo,
      mevcutProjeNo: this.projeler().find(p => p.id === this.projeId())?.projeNo || this.projeId().toString(),
      mevcutSandikNo: u.sandikNo || this.sandikNo(),
      kaynakUrunAdi: this.panelTip() === 'Projeden Karşılandı' && this.panelKaynakCekiSatiriId() ?
        this.kaynakUrunler().find(cu => cu.cekiSatiriId === this.panelKaynakCekiSatiriId())?.aciklama : undefined
    };

    this.uckService.durumGuncelle(dto).subscribe({
      next: (res) => {
        this.panelSaving.set(false);
        if (res.isSuccess) {
          if (onayaAlindi(res)) {
            this.toast.info('İşleminiz yetkili onayına sunulmuştur.');
          } else {
            this.toast.success('3K durumu başarıyla güncellendi.');
          }
          this.rememberFocus(u.cekiSatiriId);
          this.closePanel();
          this.uckService.notifyUckUpdated();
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
  hasUcKResetState(u?: UcKUrunDto | null): boolean {
    if (!u) return false;

    return u.ucKKarsilamaTipiMetni !== 'Bekliyor'
      || u.gelenMiktar > 0
      || u.karsilananMiktar > 0
      || u.projeGonderilen > 0
      || u.hataliMiktar > 0
      || u.geriGonderilenMiktar > 0
      || u.kaliteDurumId != null
      || u.surecDurumId != null;
  }

  async durumSifirla(urun?: UcKUrunDto) {
    const u = urun ?? this.panelUrun();
    if (!u) return;

    const onay = await this.confirmService.ask({
      title: '3K Durumunu Sıfırla',
      message: `<strong>${duzMetin(u.aciklama)}</strong> ürününün 3K karşılama durumunu sıfırlamak istediğinize emin misiniz?<br><br>3K alanları sıfırlanacak; ürünün toplam 3K hareketi başlangıç seviyesine dönerse Kalite ve Süreç durumları da temizlenecektir. Diğer sandıklarda devam eden hareketler varsa bu iki durum korunur.<br><br><small class="text-muted">Bu işlem geri alınamaz.</small>`,
      confirmText: 'Evet, Sıfırla',
      cancelText: 'Vazgeç',
      type: 'danger'
    });

    if (!onay) return;

    this.panelSaving.set(true);
    this.panelError.set('');

    this.uckService.durumSifirla({
      cekiSatiriId: u.cekiSatiriId,
      sandikIcerikId: u.sandikIcerikId,
      projeId: this.projeId(),
    }).subscribe({
      next: (res) => {
        this.panelSaving.set(false);
        if (res.isSuccess) {
          this.toast.success('3K durumu başarıyla sıfırlandı.');
          this.rememberFocus(u.cekiSatiriId);
          this.closePanel();
          this.uckService.notifyUckUpdated();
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

  // ===== Checkbox Selection =====
  toggleSelect(urun: UcKUrunDto) {
    if (!this.canSelectRows) return;

    if (this.isCheckboxDisabled(urun)) return;

    const key = this.getRowKey(urun);
    const s = new Set(this.selectedRowKeys());
    s.has(key) ? s.delete(key) : s.add(key);
    this.selectedRowKeys.set(s);
  }
  toggleSelectAll() {
    if (!this.canSelectRows) return;

    const selectable = this.filtered().filter(u => !this.isCheckboxDisabled(u));
    if (selectable.length === 0) {
      this.selectedRowKeys.set(new Set());
      return;
    }

    const s = new Set(this.selectedRowKeys());
    if (selectable.every(u => s.has(this.getRowKey(u)))) {
      selectable.forEach(u => s.delete(this.getRowKey(u)));
    } else {
      selectable.forEach(u => s.add(this.getRowKey(u)));
    }
    this.selectedRowKeys.set(s);
  }
  isSelected(urun: UcKUrunDto): boolean { return this.selectedRowKeys().has(this.getRowKey(urun)); }
  get allSelected(): boolean {
    const selectable = this.filtered().filter(u => !this.isCheckboxDisabled(u));
    return selectable.length > 0 && selectable.every(u => this.selectedRowKeys().has(this.getRowKey(u)));
  }

  private getSelectedUrunler(): UcKUrunDto[] {
    const keys = this.selectedRowKeys();
    return this.urunler().filter(u => keys.has(this.getRowKey(u)));
  }

  private getSelectedCekiSatiriIds(): number[] {
    return Array.from(new Set(
      this.getSelectedUrunler()
        .map(u => u.cekiSatiriId)
        .filter(id => id > 0)
    ));
  }

  private getSelectedSecimler(): UcKTopluSecimDto[] {
    return this.getSelectedUrunler()
      .filter(u => u.cekiSatiriId > 0)
      .map(u => ({
        cekiSatiriId: u.cekiSatiriId,
        sandikIcerikId: u.sandikIcerikId
      }));
  }

  private hasSevkKilitliSecim(): boolean {
    const kilitliSayisi = this.getSelectedUrunler().filter(u => this.isSatirSevkKilidi(u)).length;
    if (kilitliSayisi === 0) return false;

    this.toast.error(`${kilitliSayisi} seçili ürün sevk edilmiş sandıkta olduğu için işlem yapılamaz.`);
    return true;
  }

  // ===== Toplu Tam Geldi Modal =====
  openTopluTamGeldi() {
    if (this.hasSevkKilitliSecim()) return;
    if (!this.isTopluTamGeldiAllowed) {
      this.toast.error('Seçili ürünlerin tamamında 3K teslimine açık, bekleyen miktarı bulunan bir Grid sevk partisi olmalıdır.');
      return;
    }
    this.topluAciklama.set('');
    this.showTopluModal.set(true);
  }
  closeTopluTamGeldi() { this.showTopluModal.set(false); }

  confirmTopluTamGeldi() {
    if (this.hasSevkKilitliSecim()) return;
    this.topluSaving.set(true);
    const dto: TopluTamGeldiDto = {
      projeId: this.projeId(),
      cekiSatiriIdler: this.getSelectedCekiSatiriIds(),
      secimler: this.getSelectedSecimler(),
      aciklama: this.topluAciklama() || undefined,
    };
    this.uckService.topluTamGeldi(dto).subscribe({
      next: (res) => {
        this.topluSaving.set(false);
        if (res.isSuccess) {
          this.toast.success(`${dto.cekiSatiriIdler.length} ürün Sevk Adeti Tam Geldi olarak işaretlendi.`);
          this.rememberFocus(dto.cekiSatiriIdler[0]);
          this.closeTopluTamGeldi();
          this.selectedRowKeys.set(new Set());
          this.uckService.notifyUckUpdated();
        } else {
          this.toast.error(res.error ?? 'Toplu güncelleme başarısız.');
        }
      },
      error: () => {
        this.topluSaving.set(false);
        this.toast.error('Sunucu ile iletişim kurulamadı.');
      },
    });
  }

  // ===== Toplu Tedarikçiden Karşıla Modal =====
  openTopluTedarikci() {
    const selected = this.getSelectedUrunler();
    const uygunsuzlar = selected.filter(u => !this.isTopluTedarikciyeUygun(u));

    if (uygunsuzlar.length > 0) {
      this.toast.error(`${uygunsuzlar.length} ürün Tedarikçiden Karşıla için uygun değil. Tekil işlemde kapalı olan satırlar toplu işlemle de karşılanamaz.`);
      return;
    }

    this.topluTedarikciAciklama.set('');
    this.showTopluTedarikciModal.set(true);
  }
  closeTopluTedarikci() { this.showTopluTedarikciModal.set(false); }

  confirmTopluTedarikci() {
    if (this.hasSevkKilitliSecim()) return;
    this.topluTedarikciSaving.set(true);
    const dto: TopluTamGeldiDto = {
      projeId: this.projeId(),
      cekiSatiriIdler: this.getSelectedCekiSatiriIds(),
      secimler: this.getSelectedSecimler(),
      aciklama: this.topluTedarikciAciklama() || undefined,
    };
    this.uckService.topluTedarikci(dto).subscribe({
      next: (res) => {
        this.topluTedarikciSaving.set(false);
        if (res.isSuccess) {
          this.toast.success(`${dto.cekiSatiriIdler.length} ürün Tedarikçiden Karşılandı olarak işaretlendi.`);
          this.rememberFocus(dto.cekiSatiriIdler[0]);
          this.closeTopluTedarikci();
          this.selectedRowKeys.set(new Set());
          this.uckService.notifyUckUpdated();
        } else {
          this.toast.error(res.error ?? 'Toplu güncelleme başarısız.');
        }
      },
      error: () => {
        this.topluTedarikciSaving.set(false);
        this.toast.error('Sunucu ile iletişim kurulamadı.');
      },
    });
  }

  private isTopluTedarikciyeUygun(u: UcKUrunDto): boolean {
    if (this.isSatirSevkKilidi(u)) return false;
    if (u.kalan <= 0) return false;
    if (u.gridDurumuId === GridDurum.Iptal || u.gridDurumuId === GridDurum.GridKapandi) return false;

    return this.isGridKaynakKarsilamaAcik(u) ||
      this.isGeriGonderimSonrasiKaynakAcik(u);
  }

  // ===== Checkbox [disabled] — sadece kesin blokaj durumları =====
  get canUcKWrite(): boolean {
    return this.permissions.canWrite(this.activeMenuKod);
  }

  get canSelectRows(): boolean {
    return this.canUcKWrite || this.canDeleteCekiVerisi();
  }

  openAnaVeriPanel(urun: UcKUrunDto) {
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
          this.uckService.notifyUckUpdated();
          this.loadUrunler(false, urun.cekiSatiriId);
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
          this.uckService.notifyUckUpdated();
          this.gridService.notifyGridUpdated();
          this.loadUrunler(false);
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

  isEditDisabled(u: UcKUrunDto): boolean {
    if (this.isUcKResetBlocked(u)) return true;
    return this.isTadilatta(u);
  }

  isTadilatta(u: UcKUrunDto): boolean {
    return u.kaliteDurumMetni === 'Tadilatta';
  }

  isUcKResetBlocked(u: UcKUrunDto): boolean {
    if (this.isSahaManuelIcerik(u)) return true;
    if (this.isSahayaAktarilmis(u)) return true;
    if (this.isSatirSevkKilidi(u)) return true;
    if (u.gridDurumuId === GridDurum.Iptal || u.gridDurumuId === GridDurum.GridKapandi) return true;

    if (u.gridDurumuId === GridDurum.TrafoSevk) {
      const gridSevkVar = this.isKismiFizikselSevkTeslimeAcik(u) ||
        this.isAktifGridSevkPartisiFazlaTeslimeAcik(u) ||
        this.isGridGeriGonderimeAcik(u);
      const kaynaklaKarsilanacakKalanVar = u.kalan > 0;
      return !gridSevkVar && !kaynaklaKarsilanacakKalanVar;
    }

    return false;
  }

  getEditDisabledReason(u: UcKUrunDto): string {
    if (!this.isEditDisabled(u)) return '';
    if (this.isSahaManuelIcerik(u)) return this.getManuelIcerikUcKMesaji();
    if (this.isSahayaAktarilmis(u)) return 'Bu ürün sahaya aktarıldığı için işlem saha projesinde yürütülmelidir.';
    if (this.isSatirSevkKilidi(u)) return this.sevkEdilmisSandikMesaji;
    if (this.isTadilatta(u)) return 'Kalite Tadilatta olduğu için işlem yapılamaz.';
    if (u.gridDurumuId === GridDurum.Iptal) return 'Grid iptal ettiği için işlem yapılamaz.';
    if (u.gridDurumuId === GridDurum.GridKapandi) return 'Grid kapandığı için işlem yapılamaz.';
    if (u.gridDurumuId === GridDurum.TrafoSevk) return 'Tamamı trafoda sevk edildiği için 3K fiziksel işlem yok.';
    return '';
  }

  isCheckboxDisabled(u: UcKUrunDto): boolean {
    if (this.isSahaManuelIcerik(u)) return true;
    if (this.isSahayaAktarilmis(u)) return true;
    return this.isSatirSevkKilidi(u);
  }

  // ===== Toplu Tam Geldi butonu aktif mi? =====
  // Seçili ürünlerin TÜMÜ Grid tarafından sevk edilmiş olmalı
  get isTopluTamGeldiAllowed(): boolean {
    if (this.selectedRowKeys().size === 0) return false;
    const selected = this.getSelectedUrunler();
    return selected.length > 0 && selected.every(u => {
      if (this.isSatirSevkKilidi(u)) return false;

      if (this.hasAktifGridSevkPartisiSozlesmesi(u)) {
        return this.isAktifGridSevkPartisiTeslimeAcik(u);
      }

      return u.gridSevkDurumuId === GridSevkDurum.SevkEdildi &&
        u.ucKKarsilamaTipiId !== UcKDurum.TamGeldi &&
        (u.gridDurumuId !== GridDurum.TrafoSevk || (u.gridSevkMiktari ?? 0) > 0);
    });
  }

  // ===== Eksik Ürünler Raporu İndirme =====
  eksikUrunlerRaporuIndir() {
    this.toast.info('Rapor hazırlanıyor...');
    this.pdfService.eksikUrunlerPdf(this.projeId()).subscribe({
      next: (blob) => {
        dosyayiKaydet(blob, `EksikUrunlerRaporu_${this.projeId()}.pdf`);
        this.toast.success('Rapor indirildi.');
      },
      error: () => this.toast.error('Rapor indirilemedi.')
    });
  }

  // ===== Manuel Ürün Silme =====
  async manuelUrunSil(u: UcKUrunDto) {
    if (this.isSahaManuelIcerik(u)) {
      this.toast.info(`${this.manuelIcerikCogulAdi} sandık detayı üzerinden silinir.`);
      return;
    }
    if (this.isSatirSevkKilidi(u)) {
      this.toast.error(this.sevkEdilmisSandikMesaji);
      return;
    }

    const onay = await this.confirmService.ask({
      title: 'Manuel Ürün Sil',
      message: `<strong>${duzMetin(u.aciklama)}</strong> ürününü silmek istediğinize emin misiniz?<br><br><small class="text-muted">Bu işlem geri alınamaz.</small>`,
      confirmText: 'Evet, Sil',
      cancelText: 'Vazgeç',
      type: 'danger'
    });

    if (onay) {
      this.sandikService.manuelUrunSil(this.projeId(), u.cekiSatiriId).subscribe({
        next: (res) => {
          if (res.isSuccess) {
            this.toast.success('Ürün başarıyla silindi.');
            this.loadUrunler(false);
          } else {
            this.toast.error(res.error ?? 'Ürün silinemedi.');
          }
        },
        error: () => this.toast.error('Silme sırasında hata oluştu.')
      });
    }
  }

  // ===== Toplu Geri Al =====
  openTopluGeriAl() {
    if (this.hasSevkKilitliSecim()) return;
    this.topluGeriAlAciklama.set('');
    this.showTopluGeriAlModal.set(true);
  }
  closeTopluGeriAl() { this.showTopluGeriAlModal.set(false); }

  confirmTopluGeriAl() {
    const ids = this.getSelectedCekiSatiriIds();
    if (ids.length === 0) return;
    if (this.hasSevkKilitliSecim()) return;

    this.topluGeriAlSaving.set(true);
    this.uckService.topluSifirla({
      projeId: this.projeId(),
      cekiSatiriIdler: ids,
      secimler: this.getSelectedSecimler(),
      aciklama: this.topluGeriAlAciklama() || undefined,
    }).subscribe({
      next: (res) => {
        this.topluGeriAlSaving.set(false);
        if (res.isSuccess) {
          this.toast.success('Seçili ürünlerin 3K durumları başarıyla sıfırlandı.');
          this.rememberFocus(ids[0]);
          this.closeTopluGeriAl();
          this.selectedRowKeys.set(new Set());
          this.uckService.notifyUckUpdated();
        } else {
          this.toast.error(res.error ?? 'Toplu geri alma başarısız.');
        }
      },
      error: () => {
        this.topluGeriAlSaving.set(false);
        this.toast.error('Sunucu ile iletişim kurulamadı.');
      },
    });
  }
}
