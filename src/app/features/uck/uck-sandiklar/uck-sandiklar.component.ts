import { Component, inject, signal, computed, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, of, switchMap } from 'rxjs';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NgClass } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TranslationService } from '../../../core/services/translation.service';
import { SandikService } from '../../../core/services/sandik.service';
import { ProjeService } from '../../../core/services/proje.service';
import { ConfirmService, duzMetin } from '../../../core/services/confirm.service';
import { ToastService } from '../../../core/services/toast.service';
import { PermissionService } from '../../../core/services/permission.service';
import { LookupService } from '../../../core/services/lookup.service';
import { PdfService } from '../../../core/services/pdf.service';
import {
  ProjeTipi, SandikDurum, SandikKaliteDurumu, SevkiyatKilitAcmaTipi,
} from '../../../core/constants/enums';
import { projeTipiBaglami, rotaProjeTipi } from '../../../core/constants/proje-tipi';
import { BreadcrumbComponent } from '../../../shared/components/breadcrumb/breadcrumb.component';
import { IslemlerMenusuComponent } from '../../../shared/components/islemler-menusu/islemler-menusu.component';
import { StatCardComponent } from '../../../shared/components/stat-card/stat-card.component';
import {
  ApiResult, SandikDto, LookupResponse, ProjeDropdownDto, aktifSahaProjeleri, birNumaraliSandikMi, onayaAlindi, sandikEksikMetni,
  sandikKaliteOnayMetni, sandikKaliteOnayiBekliyorMu, sandikTarihMetni, hataSorunMetinleri,
  SANDIK_KALITE_TOPLU_EN_FAZLA
} from '../../../shared/models/index';
import { SandikGeriAcComponent } from '../../../shared/components/sandik-geri-ac/sandik-geri-ac.component';
import { SandikMalzemeleriPenceresiComponent } from '../../../shared/components/sandik-malzemeleri-penceresi/sandik-malzemeleri-penceresi.component';
import {
  KaliteKontrolSonucu, SandikKaliteKontrolPenceresiComponent,
} from '../../../shared/components/sandik-kalite-kontrol-penceresi/sandik-kalite-kontrol-penceresi.component';
import { KaliteRozetiComponent } from '../../../shared/components/kalite-rozeti/kalite-rozeti.component';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { dosyaAdiBasliktan, dosyayiKaydet } from '../../../core/services/dosya-kaydet';

/** Sandık numaralarının doğal sırası ("2" < "10", "2-2" < "2-10"). */
const SANDIK_NO_SIRASI = new Intl.Collator('tr', { numeric: true, sensitivity: 'base' });

/** Kalite süzgeci: onaylı sandıklar ya da onay bekleyen (kapalı ve onaysız) sandıklar. */
type KaliteSuzgeci = 'onayli' | 'bekleyen';

@Component({
  selector: 'app-uck-sandiklar',
  standalone: true,
  imports: [
    RouterLink, NgClass, FormsModule, TranslatePipe, BreadcrumbComponent, StatCardComponent, IslemlerMenusuComponent,
    SandikGeriAcComponent, SandikMalzemeleriPenceresiComponent, SandikKaliteKontrolPenceresiComponent,
    KaliteRozetiComponent,
  ],
  templateUrl: './uck-sandiklar.component.html',
  styleUrl: './uck-sandiklar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UcKSandiklarComponent implements OnInit {
  ts = inject(TranslationService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private sandikService = inject(SandikService);
  private projeService = inject(ProjeService);
  private confirmService = inject(ConfirmService);
  private toast = inject(ToastService);
  private permissionService = inject(PermissionService);
  private lookupService = inject(LookupService);
  private pdfService = inject(PdfService);
  private readonly sevkEdilmisSandikMesaji = 'Bu sandık sevk edildiği için üzerinde işlem yapılamaz.';
  private readonly sahayaAktarilmisSandikMesaji = 'Bu sandık sahaya aktarıldığı için normal proje tarafında işlem yapılamaz. Geri almak için saha aktarımını geri alın.';
  private readonly sahaUzerindenSevkEdilmisSandikMesaji = 'Bu sandık saha projesi üzerinden sevk edildi. Geri alma işlemi kaynak sandıktan değil, ilgili saha sevkiyatından yapılmalıdır.';

  private readonly projeTipi = projeTipiBaglami(rotaProjeTipi(this.route.snapshot));
  /** Yerinde yenileme isteği; yeni istek eskisinin yanıtını iptal eder (bayat liste yazılmaz). */
  private readonly yenilemeIstegi = new Subject<number>();

  private get activeMenuKod(): string {
    return this.route.snapshot.data?.['menuKod'] || YETKI.SANDIK.UCK_MODULU;
  }

  readonly uckRoutePrefix = this.projeTipi.ucKRotasi;
  readonly uckSandikRoutePrefix = `${this.projeTipi.ucKRotasi}/sandik`;
  canWriteSandik = computed(() => this.permissionService.canWrite(this.activeMenuKod));
  canWriteSevk = computed(() => this.permissionService.canWrite(this.activeMenuKod));
  /** Sevkiyat kaydı korunarak açma (sevk sonrası düzeltme) ayrı, dar bir izin ister. */
  canSevkSonrasiDuzeltme = computed(() => this.permissionService.canWrite(YETKI.SANDIK.SEVK_SONRASI_DUZELTME));
  canAssignLocation = computed(() => this.permissionService.canWrite(YETKI.SANDIK.LOKASYON_ATAMA));
  canSandiklariSahayaAktar = computed(() =>
    this.projeTipi.tip === ProjeTipi.Normal && this.permissionService.canWrite(YETKI.SAHA.SAHAYA_AKTAR)
  );
  /** Kalite onayı ver/kaldır (sandik-kalite-onayi W); sunucu da aynı izni ister. */
  canKaliteOnayla = computed(() => this.permissionService.canWrite(YETKI.SANDIK.KALITE_ONAYI));
  canUseSandikSelection = computed(() =>
    this.canWriteSandik() || this.canAssignLocation() || this.canSandiklariSahayaAktar() || this.canKaliteOnayla()
  );
  canSeeSandikDurumRaporu = computed(() => this.permissionService.hasAccess(this.projeTipi.yetki.ucKSandikDurumRaporu));
  /** Açılış/kapanış istatistiği kenar menüde yok; bu projeyle süzülmüş olarak "Diğer" menüsünden açılır. */
  canSeeSandikAcilisIstatistigi = computed(() => this.permissionService.hasAccess(YETKI.SANDIK.SANDIK_ACILIS_ISTATISTIGI));
  /** Barkod etiketi kenar menüde yok; bu proje seçili olarak "Diğer" menüsünden açılır. */
  canSeeBarkodEtiket = computed(() => this.permissionService.hasAccess(YETKI.SANDIK.BARKOD_ETIKET));
  /**
   * Sandık malzemeleri (sandik-malzeme-kullanimi R): kalite onaycısı onaydan önce sandıkta kullanılan malzemeyi görür;
   * proje malzeme raporu da aynı izni ister. Sunucu ayrıca sandığın proje tipinin 3K/sandık okumasını ister; bu ekranın
   * rota izni (tipin 3K modülü) o kümededir.
   */
  canSeeMalzeme = computed(() =>
    this.permissionService.hasAccess(YETKI.SANDIK.MALZEME_KULLANIMI) && this.permissionService.hasAccess(this.activeMenuKod)
  );
  /**
   * Kalite onay geçmişi (salt okunur): sunucu yalnız sandığın proje tipinin 3K/sandık görme iznini ister (kalite W
   * gerekmez); bu ekranın rota izni (tipin 3K modülü) o kümededir. Onaysız sandıkta da geçmiş olabileceği için her kartta.
   */
  canSeeKaliteGecmisi = computed(() => this.permissionService.hasAccess(this.activeMenuKod));
  /** Karttaki tek "Kalite Kontrol" girişi: onaycı (onay ver/kaldır) ya da geçmişi gören. */
  canSeeKaliteKontrol = computed(() => this.canKaliteOnayla() || this.canSeeKaliteGecmisi());
  /** Kalite Kontrol penceresi açık olan sandığın kimliği; pencere sandığı güncel listeden okur. */
  kaliteKontrolSandikId = signal<number | null>(null);
  kaliteKontrolSandigi = computed(() => {
    const id = this.kaliteKontrolSandikId();
    return id === null ? null : this.sandiklar().find(s => s.id === id) ?? null;
  });
  /**
   * Bu sayfada kalite onayı yeni verilen sandıklar: kart rozeti bir kez mühür animasyonuyla gelir. Animasyon bitince
   * (ya da pencere yeniden açılınca) kimlik çıkarılır; rozet süzgeç/pencere yüzünden yeniden çizilince tekrar oynamaz.
   */
  damgaliSandikIds = signal<ReadonlySet<number>>(new Set());
  /** Malzeme penceresi açık olan sandık. */
  malzemeSandigi = signal<SandikDto | null>(null);
  malzemeRaporuIndiriliyor = signal<'pdf' | 'excel' | null>(null);
  /** Sebep penceresi açık olan (geri alınacak) kapalı sandık. */
  geriAcilacakSandik = signal<SandikDto | null>(null);
  readonly sandikTarihMetni = sandikTarihMetni;
  readonly sandikEksikMetni = sandikEksikMetni;
  readonly sandikKaliteOnayMetni = sandikKaliteOnayMetni;

  projeId = signal(0);
  mevcutProje = signal<ProjeDropdownDto | null>(null);
  sandiklar = signal<SandikDto[]>([]);
  filtered = signal<SandikDto[]>([]);
  loading = signal(true);
  downloadingSandikDurumRaporu = signal(false);
  sahayaAktarSaving = signal(false);
  showSahayaAktarModal = signal(false);
  sahayaAktarHedefTipi = signal<'new' | 'existing'>('new');
  sahayaAktarProjeNo = signal('');
  sahayaAktarAciklama = signal('');
  sahayaAktarHedefProjeId = signal<number | null>(null);
  hedefSahaProjeleri = signal<ProjeDropdownDto[]>([]);
  hedefSahaProjeLoading = signal(false);
  hedefSahaProjeSearchTerm = signal('');
  private hedefSahaSearchTimer?: ReturnType<typeof setTimeout>;
  private hedefSahaSearchRequest = 0;
  filteredHedefSahaProjeleri = computed(() => {
    const term = this.hedefSahaProjeSearchTerm().trim().toLocaleLowerCase('tr-TR');
    const list = this.hedefSahaProjeleri();
    if (!term) return list;

    return list.filter(p => `${p.projeNo} ${p.musteri}`.toLocaleLowerCase('tr-TR').includes(term));
  });

  // Bulk Selection
  selectedSandikIds = signal<Set<number>>(new Set());

  // Filter & Search
  searchTerm = signal('');
  selectedLokasyonlar = signal<string[]>([]);
  /** Kalite süzgeci: onaylı ya da onay bekleyen (kapalı ve onaysız); null ise süzülmez. */
  kaliteSuzgeci = signal<KaliteSuzgeci | null>(null);

  // Kalite onayı (tekil onay/kaldırma Kalite Kontrol penceresinde)
  topluKaliteSaving = signal(false);
  kaliteOnayliCount = computed(() => this.sandiklar().filter(s => s.kaliteOnayliMi === true).length);
  kaliteBekleyenCount = computed(() => this.sandiklar().filter(s => this.isKaliteOnaylanabilir(s)).length);

  /**
   * Kartta ve toplu seçimde onaylanabilen sandık: kapalı, onaysız ve kilitli değil. "Onay bekleyen" sayısı ve süzgeci de
   * bunu kullanır; kilitli (ör. sahaya aktarılmış) sandık bu ekrandan onaylanamadığı için beklemede sayılmaz.
   */
  isKaliteOnaylanabilir(sandik: SandikDto): boolean {
    return !this.isSandikKilitli(sandik) && sandikKaliteOnayiBekliyorMu(sandik);
  }

  // System defined DepoLocations via Lookup
  sistemLokasyonlar = signal<{ id: number, deger: string }[]>([]);

  // Locations derived from current crates
  lokasyonlar = computed(() => {
    const locs = this.sandiklar().map(s => s.depoLokasyonMetni ?? 'Belirsiz');
    return Array.from(new Set(locs)).sort();
  });

  // Modal
  showLokasyonModal = signal(false);
  selectedSandikForLoc = signal<SandikDto | null>(null);
  yeniLokasyonId = signal<number>(0);
  isSavingLokasyon = signal(false);

  // Sandık Ekleme Modal
  showSandikEkleModal = signal(false);
  ekSandikNo = signal('');
  ekSandikIsmi = signal('');
  /** Sandık tipi zorunludur (G2); kullanıcı açıkça seçer. */
  ekTipId = signal<number | null>(null);
  ekLokasyonId = signal(2);
  ekSaving = signal(false);
  ekBoy = signal<number | null>(null);
  ekEn = signal<number | null>(null);
  ekYukseklik = signal<number | null>(null);
  ekNetKg = signal<number | null>(null);
  ekGrossKg = signal<number | null>(null);
  sandikTipleri = signal<{ id: number, deger: string }[]>([]);
  showKilitAcModal = signal(false);
  kilitAcSandik = signal<SandikDto | null>(null);
  kilitAcmaTipiId = signal<SevkiyatKilitAcmaTipi>(SevkiyatKilitAcmaTipi.SevkiyatKaydiKorunarakAc);
  kilitAcAciklama = signal('');
  kilitAcSaving = signal(false);
  duzeltmeTamamlaSavingId = signal<number | null>(null);
  topluDuzeltmeTamamlaSaving = signal(false);
  /** Sevk sonrası düzeltmeye açık sandıklar; hepsi tek düğmeyle tamamlanır. */
  duzeltmedekiSandiklar = computed(() => this.sandiklar().filter(s => this.isSandikDuzeltmeyeAcik(s)));
  readonly kilitAcmaTipleri = SevkiyatKilitAcmaTipi;

  breadcrumb: { label: string; link?: string }[] = [];

  // Stats
  get hazirCount(): number { return this.sandiklar().filter(s => !this.isSandikSahaUzerindenSevkEdildi(s) && s.durumMetni === 'Kapandı').length; }
  get hazirlaniyorCount(): number { return this.sandiklar().filter(s => !this.isSandikSahaUzerindenSevkEdildi(s) && s.durumMetni === 'Hazırlanıyor').length; }
  get sevkedildiCount(): number { return this.sandiklar().filter(s => this.isSandikSevkEdildi(s)).length; }
  projeBaslik = computed(() => {
    const proje = this.mevcutProje();
    return proje ? `${proje.projeNo} - ${proje.musteri}` : `Proje #${this.projeId()}`;
  });

  ngOnInit() {
    const id = Number(this.route.snapshot.paramMap.get('projeId'));
    this.projeId.set(id);
    this.breadcrumb = [
      { label: 'Ana Kontrol Paneli', link: '/dashboard' },
      { label: this.ts.translate(this.projeTipi.baslik.yonetim), link: this.projeTipi.yonetimRotasi },
      { label: this.ts.translate(this.projeTipi.baslik.ucK) },
    ];
    this.loadProjeBilgisi();
    this.loadLookups();
    this.loadSandiklar();
  }

  loadProjeBilgisi() {
    this.projeService.getProjeDropdownListesi({ includeIds: [this.projeId()], take: 1 }).subscribe((res) => {
      if (res.isSuccess && res.value) {
        this.mevcutProje.set(res.value.find(p => p.id === this.projeId()) ?? null);
      }
    });
  }

  loadLookups() {
    this.lookupService.getLookups(['LookupDepoLokasyon', 'LookupSandikTipi']).subscribe(data => {
      if (data['LookupDepoLokasyon']) {
        this.sistemLokasyonlar.set(data['LookupDepoLokasyon']);
      }
      if (data['LookupSandikTipi']) {
        this.sandikTipleri.set(data['LookupSandikTipi']);
      }
    });
  }

  loadSandiklar() {
    this.loading.set(true);
    this.sandikService.getSandiklar(this.projeId()).subscribe((res) => {
      this.loading.set(false);
      if (res.isSuccess && res.value) {
        const sorted = [...res.value].sort((a, b) => this.extractNumber(a.sandikNo) - this.extractNumber(b.sandikNo));
        this.sandiklar.set(sorted);
        this.applyFilters();
      }
    });
  }

  constructor() {
    this.yenilemeIstegi.pipe(
      switchMap(projeId => this.sandikService.getSandiklar(projeId).pipe(
        catchError(() => of<ApiResult<SandikDto[]>>({ isSuccess: false })))),
      takeUntilDestroyed(),
    ).subscribe((res) => {
      if (res.isSuccess && res.value) {
        const freshMap = new Map(res.value.map(s => [s.id, s]));
        // Mevcut listeyi yerinde güncelle
        const updated = this.sandiklar().map(s => freshMap.get(s.id) ?? s);
        this.sandiklar.set(updated);
        this.applyFilters();
      }
    });
  }

  /**
   * Listeyi yerinde günceller — scroll pozisyonu korunur.
   * Mevcut sandıkların verilerini API'den taze veriyle değiştirir
   * ama dizi referansını ve sıralamayı korur. Art arda istekte yalnız sonuncunun yanıtı yazılır.
   */
  refreshSandiklar() {
    this.yenilemeIstegi.next(this.projeId());
  }

  /** SandıkNo'dan numerik değer çıkar — "Sandik-3" → 3, "5" → 5 */
  private extractNumber(sandikNo: string): number {
    const match = sandikNo.match(/(\d+)/);
    return match ? parseInt(match[1], 10) : 0;
  }

  /** Sadece numarayı göster */
  /**
   * Kartta sandık numarası olduğu gibi gösterilir: eskiden yalnız ilk rakam grubu alınıyordu, "2-2" ile "2" ya da "1-SH"
   * ile "1" aynı görünüp mükerrer sandık izlenimi veriyordu.
   */
  getDisplayNo(sandikNo: string): string {
    return (sandikNo ?? '').trim();
  }

  onSearch(event: Event) {
    this.searchTerm.set((event.target as HTMLInputElement).value.toLowerCase());
    this.applyFilters();
  }

  toggleLokasyon(loc: string) {
    const current = this.selectedLokasyonlar();
    if (current.includes(loc)) {
      this.selectedLokasyonlar.set(current.filter(x => x !== loc));
    } else {
      this.selectedLokasyonlar.set([...current, loc]);
    }
    this.applyFilters();
  }

  /** Aynı düğmeye ikinci basış süzgeci kaldırır; iki kalite süzgeci birbirini dışlar. */
  toggleKaliteSuzgeci(suzgec: KaliteSuzgeci) {
    this.kaliteSuzgeci.set(this.kaliteSuzgeci() === suzgec ? null : suzgec);
    this.applyFilters();
  }

  applyFilters() {
    let list = this.sandiklar();
    const term = this.searchTerm();
    const locs = this.selectedLokasyonlar();
    const kalite = this.kaliteSuzgeci();

    if (term) {
      list = list.filter(s =>
        s.sandikNo.toLowerCase().includes(term) ||
        s.durumMetni.toLowerCase().includes(term)
      );
    }
    if (locs.length > 0) {
      list = list.filter(s => locs.includes(s.depoLokasyonMetni ?? 'Belirsiz'));
    }
    if (kalite === 'onayli') {
      list = list.filter(s => s.kaliteOnayliMi === true);
    } else if (kalite === 'bekleyen') {
      list = list.filter(s => this.isKaliteOnaylanabilir(s));
    }
    this.filtered.set(list);
    this.temizleSevkEdilmisSecimler();
  }

  // --- Lokasyon Güncelleme ---
  selectedSandikForLocIds = signal<number[]>([]);

  openLokasyonModal(event: Event, sandik: SandikDto) {
    event.preventDefault();
    event.stopPropagation();
    if (!this.canAssignLocation()) return;
    if (this.isSandikKilitli(sandik)) {
      this.toast.error(this.getSandikKilitMesaji(sandik));
      return;
    }
    this.selectedSandikForLocIds.set([sandik.id]);
    this.yeniLokasyonId.set(sandik.depoLokasyonId ?? 0);
    this.showLokasyonModal.set(true);
  }

  topluLokasyonAtaModal() {
    if (this.selectedSandikIds().size === 0) return;
    if (!this.canAssignLocation()) return;
    const ids = this.secilenLokasyonAtanabilirSandikIdleri();
    if (ids.length === 0) {
      this.toast.error('Seçili sandıklar arasında işlem yapılabilir sandık bulunmuyor.');
      return;
    }
    this.selectedSandikForLocIds.set(ids);
    this.yeniLokasyonId.set(0);
    this.showLokasyonModal.set(true);
  }

  getLokasyonModalTitle(): string {
    const ids = this.selectedSandikForLocIds();
    if (ids.length === 1) {
      const sandik = this.filtered().find(s => s.id === ids[0]);
      return sandik ? this.getDisplayNo(sandik.sandikNo) : '';
    }
    return ids.length + ' Adet Seçili';
  }

  closeLokasyonModal() {
    this.showLokasyonModal.set(false);
    this.selectedSandikForLocIds.set([]);
    this.yeniLokasyonId.set(0);
  }

  saveLokasyon() {
    if (!this.canAssignLocation() || this.isSavingLokasyon()) return;

    if (!this.yeniLokasyonId()) {
      this.toast.error('Lütfen bir lokasyon seçiniz.');
      return;
    }
    const ids = this.selectedSandikForLocIds();
    if (ids.length === 0) return;
    const kilitliSandik = this.sandiklar().find(s => ids.includes(s.id) && this.isSandikKilitli(s));
    if (kilitliSandik) {
      this.toast.error(this.getSandikKilitMesaji(kilitliSandik));
      return;
    }

    this.isSavingLokasyon.set(true);
    this.sandikService.lokasyonGuncelle(ids, this.yeniLokasyonId()).subscribe({
      next: (res) => {
        this.isSavingLokasyon.set(false);
        if (res.isSuccess) {
          const queued = onayaAlindi(res);
          if (queued) {
            this.toast.info('Lokasyon atama talebi yetkili onayına gönderildi.');
          } else {
            this.toast.success('Lokasyon başarıyla güncellendi.');
          }
          this.closeLokasyonModal();
          this.selectedSandikIds.set(new Set());
          // Onay bekleyen talepte karttaki mevcut lokasyon korunur. Kural
          // kapalıysa işlem doğrudan uygulanır ve güncel veri yeniden yüklenir.
          if (!queued) {
            this.refreshSandiklar();
          }
        } else {
          this.toast.error(res.error || 'İşlem başarısız oldu.');
        }
      },
      error: () => {
        this.isSavingLokasyon.set(false);
        this.toast.error('Sunucu ile iletişim kurulamadı.');
      }
    });
  }

  getDurumLabel(durum: string): string {
    const map: Record<string, string> = {
      Bos: 'BOŞ', Hazirlaniyor: 'HAZIRLANIYOR', 'Kapandı': 'KAPANDI', Sevkedildi: 'SEVK EDİLDİ',
    };
    return map[durum] ?? durum;
  }

  getDurumColor(durum: string): string {
    const map: Record<string, string> = {
      Bos: '#94A3B8', Hazirlaniyor: '#FD5812', 'Kapandı': '#25B003', Sevkedildi: '#3584FC',
    };
    return map[durum] ?? '#94A3B8';
  }

  getDurumIcon(durum: string): string {
    const map: Record<string, string> = {
      Bos: 'ri-inbox-line', Hazirlaniyor: 'ri-loader-4-line', 'Kapandı': 'ri-lock-line', Sevkedildi: 'ri-truck-line',
    };
    return map[durum] ?? 'ri-inbox-line';
  }

  isSandikKapandi(sandik: SandikDto): boolean {
    const durumMetni = (sandik.durumMetni ?? '').trim();
    return sandik.durumId === 3 ||
      durumMetni === 'Kapandı' ||
      durumMetni === 'Kapandi';
  }

  isSandikSevkEdildi(sandik: SandikDto): boolean {
    const durumMetni = (sandik.durumMetni ?? '').trim();
    return sandik.sahaUzerindenSevkEdildiMi === true ||
      sandik.durumId === 4 ||
      durumMetni === 'SevkEdildi' ||
      durumMetni === 'Sevk Edildi' ||
      durumMetni === 'Sevkedildi';
  }

  isSandikDuzeltmeyeAcik(sandik: SandikDto): boolean {
    return sandik.sevkiyatDuzeltmeAcikMi === true;
  }

  isSandikSahayaAktarildi(sandik: SandikDto): boolean {
    return sandik.sahayaAktarildiMi === true;
  }

  isSandikSahaUzerindenSevkEdildi(sandik: SandikDto): boolean {
    return sandik.sahaUzerindenSevkEdildiMi === true;
  }

  isSandikKilitli(sandik: SandikDto): boolean {
    return this.isSandikSahaUzerindenSevkEdildi(sandik) ||
      this.isSandikSahayaAktarildi(sandik) ||
      (this.isSandikSevkEdildi(sandik) && !this.isSandikDuzeltmeyeAcik(sandik));
  }

  getSandikKilitMesaji(sandik: SandikDto): string {
    if (this.isSandikSahaUzerindenSevkEdildi(sandik)) {
      return this.sahaUzerindenSevkEdilmisSandikMesaji;
    }

    return this.isSandikSahayaAktarildi(sandik)
      ? this.sahayaAktarilmisSandikMesaji
      : this.sevkEdilmisSandikMesaji;
  }

  getCardDurumLabel(sandik: SandikDto): string {
    if (this.isSandikSahaUzerindenSevkEdildi(sandik)) return 'SEVK EDİLDİ (SAHA)';
    return this.isSandikSahayaAktarildi(sandik) ? 'SAHAYA AKTARILDI' : this.getDurumLabel(sandik.durumMetni);
  }

  getCardDurumColor(sandik: SandikDto): string {
    if (this.isSandikSahaUzerindenSevkEdildi(sandik)) return this.getDurumColor('Sevk Edildi');
    return this.isSandikSahayaAktarildi(sandik) ? '#0F766E' : this.getDurumColor(sandik.durumMetni);
  }

  indirSandikDurumRaporu() {
    if (this.downloadingSandikDurumRaporu()) return;

    this.downloadingSandikDurumRaporu.set(true);
    this.pdfService.uckSandikDurumPdf(this.projeId()).subscribe({
      next: (blob) => {
        this.downloadingSandikDurumRaporu.set(false);
        const projeNo = this.mevcutProje()?.projeNo ?? `Proje_${this.projeId()}`;
        dosyayiKaydet(blob, `${projeNo}_SandikDurumRaporu.pdf`);
        this.toast.success('Sandık durum raporu indirildi.');
      },
      error: () => {
        this.downloadingSandikDurumRaporu.set(false);
        this.toast.error('Sandık durum raporu indirilirken hata oluştu.');
      }
    });
  }

  /** Kart bir bağlantıdır; düğme sandık detayına gitmeden pencereyi açar (kilitli/sevkli sandıkta da görüntülenir). */
  malzemeleriAc(event: Event, sandik: SandikDto) {
    event.preventDefault();
    event.stopPropagation();
    if (!this.canSeeMalzeme()) return;
    this.malzemeSandigi.set(sandik);
  }

  /**
   * Kart bir bağlantıdır; düğme sandık detayına gitmeden Kalite Kontrol penceresini açar (kilitli/sevkli kartta da:
   * onayı kaldırmak ve geçmişi görmek için).
   */
  kaliteKontrolunuAc(event: Event, sandik: SandikDto) {
    event.preventDefault();
    event.stopPropagation();
    if (!this.canSeeKaliteKontrol()) return;
    this.kaliteDamgasiBitti(sandik.id);
    this.kaliteKontrolSandikId.set(sandik.id);
  }

  /** "x/N" rozeti: onaysız, en az bir madde Uygun ve toplam biliniyor (yalnız proje listesinde dolar). */
  kaliteMaddeRozetiVar(sandik: SandikDto): boolean {
    return !sandik.kaliteOnayliMi && !!sandik.kaliteMaddeSayisi && !!sandik.kaliteMaddeToplam;
  }

  kaliteMaddeRozetMetni(sandik: SandikDto): string {
    return this.ts.translate('KALITE_KONTROL.KART_ROZETI')
      .replace('{n}', String(sandik.kaliteMaddeSayisi ?? 0))
      .replace('{toplam}', String(sandik.kaliteMaddeToplam ?? 0));
  }

  /** "Düzeltme bekliyor" rozeti: sunucunun kalite durumu (Kapandı sandıkta Uygun değil madde var). */
  kaliteDuzeltmeBekliyor(sandik: SandikDto): boolean {
    return !sandik.kaliteOnayliMi && sandik.kaliteDurumu === SandikKaliteDurumu.DuzeltmeBekliyor;
  }

  kaliteDuzeltmeIpucu(sandik: SandikDto): string {
    return this.ts.translate('KALITE_KONTROL.KART_DUZELTME_IPUCU')
      .replace('{n}', String(sandik.kaliteUygunsuzSayisi ?? 0));
  }

  /** Kart rozetinin mühür animasyonu gösterildi: kimlik setten çıkar (bir kez oynar). */
  kaliteDamgasiBitti(sandikId: number) {
    this.damgaliSandikIds.update(ids => {
      if (!ids.has(sandikId)) return ids;
      const kalan = new Set(ids);
      kalan.delete(sandikId);
      return kalan;
    });
  }

  /**
   * Pencerede kontrol maddesi değişti ya da istek reddedildi. Onay durumu aynı kaldıysa kartın "x/N" sayısı, uygunsuz
   * madde sayısı ve kalite durumu (Düzeltme Bekliyor rozeti) yanıttaki hâlle yerinde güncellenir (bütün liste çekilmez); onay verildi/kaldırıldıysa, ret geldiyse ya da madde listesi
   * değiştiyse (güncel hâl yok; bütün kartların paydası değişir) liste yenilenir.
   */
  kaliteKontrolGuncellendi(sonuc: KaliteKontrolSonucu) {
    if (sonuc.onaylandi) {
      this.damgaliSandikIds.update(ids => new Set(ids).add(sonuc.sandikId));
    }
    const kart = this.sandiklar().find(s => s.id === sonuc.sandikId);
    const kontrol = sonuc.kontrol;
    if (!kart || !kontrol || kontrol.gecerliOnayVar !== (kart.kaliteOnayliMi === true)) {
      this.refreshSandiklar();
      return;
    }
    this.sandiklar.update(liste => liste.map(s =>
      s.id === sonuc.sandikId
        ? {
          ...s,
          kaliteMaddeSayisi: kontrol.uygunSayisi,
          kaliteUygunsuzSayisi: kontrol.uygunsuzSayisi,
          kaliteDurumu: kontrol.kaliteDurumu,
          kaliteMaddeToplam: kontrol.toplamMadde,
        }
        : s));
    this.applyFilters();
  }

  /** Proje sandık malzeme raporu; dosya adı sunucunun `Content-Disposition` başlığından, 429'da bekleme mesajı. */
  indirSandikMalzemeRaporu(format: 'pdf' | 'excel') {
    if (!this.canSeeMalzeme() || this.malzemeRaporuIndiriliyor()) return;

    this.malzemeRaporuIndiriliyor.set(format);
    const projeNo = this.mevcutProje()?.projeNo ?? `Proje_${this.projeId()}`;
    const varsayilanAd = `${projeNo}_SandikMalzemeRaporu.${format === 'pdf' ? 'pdf' : 'xlsx'}`;
    this.pdfService.sandikMalzemeRaporu(this.projeId(), format).subscribe({
      next: (yanit) => {
        this.malzemeRaporuIndiriliyor.set(null);
        // Gövdesiz ya da boş yanıt dosya değildir; boş dosya kaydedilmez.
        if (!yanit.body || yanit.body.size === 0) {
          this.toast.error(this.ts.translate('SANDIK_MALZEME.RAPOR_HATA'));
          return;
        }
        dosyayiKaydet(yanit.body, dosyaAdiBasliktan(yanit.headers.get('Content-Disposition'), varsayilanAd));
      },
      error: async (hata: unknown) => {
        this.malzemeRaporuIndiriliyor.set(null);
        const durum = hata instanceof HttpErrorResponse ? hata.status : 0;
        const varsayilan = this.ts.translate(durum === 429 ? 'SANDIK_MALZEME.INDIRME_SINIRI' : 'SANDIK_MALZEME.RAPOR_HATA');
        this.toast.error(await this.pdfService.downloadErrorMessage(hata, varsayilan));
      }
    });
  }

  onSandikCardClick(event: Event, sandik: SandikDto) {
    if (!this.isSandikKilitli(sandik)) return;

    event.preventDefault();
    event.stopPropagation();
    this.toast.info(this.getSandikKilitMesaji(sandik));
  }

  async sandikKilidiAc(event: Event, sandik: SandikDto) {
    event.preventDefault();
    event.stopPropagation();

    if (!this.canWriteSevk()) return;
    if (!this.isSandikKilitli(sandik)) return;
    if (this.isSandikSahayaAktarildi(sandik) || this.isSandikSahaUzerindenSevkEdildi(sandik)) {
      this.toast.error(this.getSandikKilitMesaji(sandik));
      return;
    }

    this.kilitAcSandik.set(sandik);
    this.kilitAcmaTipiId.set(this.canSevkSonrasiDuzeltme()
      ? SevkiyatKilitAcmaTipi.SevkiyatKaydiKorunarakAc
      : SevkiyatKilitAcmaTipi.SevkiyatGeriAlinarakAc);
    this.kilitAcAciklama.set('');
    this.showKilitAcModal.set(true);
  }

  closeKilitAcModal() {
    if (this.kilitAcSaving()) return;
    this.showKilitAcModal.set(false);
    this.kilitAcSandik.set(null);
    this.kilitAcAciklama.set('');
  }

  sandikKilidiAcOnayla() {
    if (!this.canWriteSevk() || this.kilitAcSaving()) return;

    const sandik = this.kilitAcSandik();
    if (!sandik) return;

    const aciklama = this.kilitAcAciklama().trim();
    if (!aciklama) {
      this.toast.error('Kilit açma gerekçesi girilmelidir.');
      return;
    }
    if (this.kilitAcmaTipiId() === SevkiyatKilitAcmaTipi.SevkiyatKaydiKorunarakAc && !this.canSevkSonrasiDuzeltme()) {
      this.toast.error('Sevkiyat kaydı korunarak açma "Sevk Sonrası Düzeltme" yetkisi ister.');
      return;
    }

    this.kilitAcSaving.set(true);
    this.sandikService.sandikKilidiAc(
      this.projeId(),
      sandik.id,
      this.kilitAcmaTipiId(),
      aciklama,
      this.mevcutProje()?.projeNo,
      sandik.sandikNo
    ).subscribe({
      next: (res) => {
        this.kilitAcSaving.set(false);
        if (res.isSuccess) {
          const queued = onayaAlindi(res);
          this.toast.success(queued ? `Sandık "${sandik.sandikNo}" kilit açma talebi onaya gönderildi.` : `Sandık "${sandik.sandikNo}" kilidi açıldı.`);
          this.closeKilitAcModal();
          this.selectedSandikIds.set(new Set());
          this.refreshSandiklar();
        } else {
          this.toast.error(res.error ?? 'Sandık kilidi açılamadı.');
        }
      },
      error: () => {
        this.kilitAcSaving.set(false);
        this.toast.error('Sandık kilidi açılırken sunucu ile iletişim kurulamadı.');
      }
    });
  }

  isDuzeltmeTamamlaSaving(sandik: SandikDto): boolean {
    return this.duzeltmeTamamlaSavingId() === sandik.id;
  }

  async sandikDuzeltmeyiTamamla(event: Event, sandik: SandikDto) {
    event.preventDefault();
    event.stopPropagation();

    if (!this.canWriteSevk() || !this.isSandikDuzeltmeyeAcik(sandik) || this.isDuzeltmeTamamlaSaving(sandik)) {
      return;
    }

    const onay = await this.confirmService.ask({
      title: 'Düzeltmeyi Tamamla',
      message: `<strong>${duzMetin(sandik.sandikNo)}</strong> numaralı sandık tekrar kilitlenecek. Sevkiyat kaydı korunmaya devam edecek ve yeni sevkiyat oluşturulmayacak. Onaylıyor musunuz?`,
      confirmText: 'Evet, Tamamla',
      cancelText: 'Vazgeç',
      type: 'success'
    });

    if (!onay) return;

    this.duzeltmeTamamlaSavingId.set(sandik.id);
    this.sandikService.sandikSevkiyatDuzeltmeTamamla(this.projeId(), sandik.id).subscribe({
      next: (res) => {
        this.duzeltmeTamamlaSavingId.set(null);
        if (res.isSuccess) {
          this.toast.success(`Sandık "${sandik.sandikNo}" düzeltmesi tamamlandı ve kilitlendi.`);
          this.selectedSandikIds.set(new Set());
          this.refreshSandiklar();
        } else {
          this.toast.error(res.error ?? 'Düzeltme tamamlanamadı.');
        }
      },
      error: () => {
        this.duzeltmeTamamlaSavingId.set(null);
        this.toast.error('Düzeltme tamamlanırken sunucu ile iletişim kurulamadı.');
      }
    });
  }

  /** Projede düzeltmeye açık bütün sandıkların düzeltmesini tek işlemde tamamlar (sunucu tek transaction'da kilitler). */
  async tumDuzeltmeleriTamamla() {
    const sandiklar = this.duzeltmedekiSandiklar();
    if (!this.canWriteSevk() || !sandiklar.length || this.topluDuzeltmeTamamlaSaving()) return;

    const sandikNolari = sandiklar.map(s => duzMetin(s.sandikNo)).join(', ');
    const onay = await this.confirmService.ask({
      title: 'Düzeltmeyi Tamamla',
      message: `Düzeltmeye açık <strong>${sandiklar.length}</strong> sandık (${sandikNolari}) tekrar kilitlenecek. Sevkiyat kaydı korunmaya devam edecek ve yeni sevkiyat oluşturulmayacak; her sandığın değişiklikleri düzeltme kaydına yazılır. Onaylıyor musunuz?`,
      confirmText: 'Evet, Hepsini Tamamla',
      cancelText: 'Vazgeç',
      type: 'success'
    });
    if (!onay) return;

    this.topluDuzeltmeTamamlaSaving.set(true);
    this.sandikService.sevkiyatDuzeltmeTopluTamamla(this.projeId()).subscribe({
      next: (res) => {
        this.topluDuzeltmeTamamlaSaving.set(false);
        if (res.isSuccess) {
          this.toast.success(`${res.value ?? sandiklar.length} sandığın düzeltmesi tamamlandı ve kilitlendi.`);
          this.selectedSandikIds.set(new Set());
          this.refreshSandiklar();
        } else {
          this.toast.error(res.error ?? 'Düzeltme tamamlanamadı.');
        }
      },
      error: () => {
        this.topluDuzeltmeTamamlaSaving.set(false);
        this.toast.error('Düzeltme tamamlanırken sunucu ile iletişim kurulamadı.');
      }
    });
  }

  // ===== Kalite Onayı =====

  /**
   * Seçili sandıkları tek işlemde kalite onaylar. Sunucu ya hep ya hiç çalışır: kapalı olmayan ya da uygun olmayan
   * kontrol maddesi olan (Düzeltme Bekliyor) sandık varsa hiçbirini onaylamaz; bu yüzden çağrıdan önce o sandıklar
   * kullanıcıya söylenir (karar yine sunucunun; reddederse `issues` gösterilir). Zaten onaylı olanları sunucu atlar.
   */
  async seciliSandiklariKaliteOnayla() {
    if (!this.canKaliteOnayla() || this.topluKaliteSaving()) return;

    const selected = this.selectedSandikIds();
    const secili = this.sandiklar().filter(s => selected.has(s.id));
    if (secili.length === 0) return;

    if (secili.length > SANDIK_KALITE_TOPLU_EN_FAZLA) {
      this.toast.warning(
        `Tek işlemde en fazla ${SANDIK_KALITE_TOPLU_EN_FAZLA} sandık onaylanabilir; ${secili.length} sandık seçili. Seçimi daraltın.`
      );
      return;
    }

    const kapaliOlmayanlar = secili.filter(s => s.durumId !== SandikDurum.Hazir);
    if (kapaliOlmayanlar.length > 0) {
      this.toast.warning(
        `Kalite onayı yalnız kapalı sandığa verilir. Kapalı olmayan seçili sandıklar: ${this.numaraOzeti(kapaliOlmayanlar.map(s => this.getDisplayNo(s.sandikNo)))}. Bu sandıkları seçimden çıkarın.`
      );
      return;
    }

    // Uygun olmayan maddesi olan sandık onaylanamaz (C-21); numaralar doğal sırayla.
    const duzeltmeBekleyenler = secili
      .filter(s => s.kaliteDurumu === SandikKaliteDurumu.DuzeltmeBekliyor)
      .map(s => this.getDisplayNo(s.sandikNo))
      .sort(SANDIK_NO_SIRASI.compare);
    if (duzeltmeBekleyenler.length > 0) {
      this.toast.warning(this.ts.translate('KALITE_KONTROL.TOPLU_DUZELTME_UYARI')
        .replace('{nolar}', this.numaraOzeti(duzeltmeBekleyenler)));
      return;
    }

    const onay = await this.confirmService.ask({
      title: 'Kalite Onayı',
      message: `Seçili <strong>${secili.length}</strong> sandık (${duzMetin(this.numaraOzeti(secili.map(s => this.getDisplayNo(s.sandikNo))))}) kalite onaylı olarak işaretlenecek. Zaten onaylı olanlar atlanır. Onay bilgi amaçlıdır; sevki etkilemez. Onaylıyor musunuz?`,
      confirmText: 'Evet, Onayla',
      cancelText: 'Vazgeç',
      type: 'success'
    });
    if (!onay || this.topluKaliteSaving()) return;

    this.topluKaliteSaving.set(true);
    this.sandikService.topluKaliteOnayla(this.projeId(), secili.map(s => s.id)).subscribe({
      next: (res) => {
        this.topluKaliteSaving.set(false);
        if (!res.isSuccess) {
          // Ya hep ya hiç: hiçbir sandık onaylanmadı. Sunucu kapalı olmayanları `issues` ile bildirir; ekran güncellenir.
          const sorunlar = hataSorunMetinleri(res);
          const hata = res.error ?? 'Kalite onayı verilemedi.';
          this.toast.error(sorunlar.length ? `${hata} Sandıklar: ${this.numaraOzeti(sorunlar)}.` : hata);
          this.refreshSandiklar();
          return;
        }
        if (onayaAlindi(res)) {
          this.toast.info('Toplu kalite onayı talebi yetkili onayına gönderildi.');
          return;
        }
        const onaylanan = res.value?.onaylananSayisi ?? 0;
        const zatenOnayli = res.value?.zatenOnayliSayisi ?? 0;
        this.toast.success(`${onaylanan} sandık onaylandı, ${zatenOnayli} zaten onaylıydı.`);
        this.selectedSandikIds.set(new Set());
        this.refreshSandiklar();
      },
      error: () => {
        this.topluKaliteSaving.set(false);
        this.toast.error('Kalite onayı verilirken sunucu ile iletişim kurulamadı.');
      }
    });
  }

  /** "3, 5, 7 +4": uzun listede mesajı taşırmamak için ilk 10 numara. */
  private numaraOzeti(numaralar: string[]): string {
    const ilkler = numaralar.slice(0, 10).join(', ');
    return numaralar.length > 10 ? `${ilkler} +${numaralar.length - 10}` : ilkler;
  }

  private getSecilebilirSandiklar(): SandikDto[] {
    return this.filtered().filter(s => !this.isSandikKilitli(s));
  }

  private secilenSevkEdilmemisSandikIdleri(): number[] {
    const selected = this.selectedSandikIds();
    return this.sandiklar()
      .filter(s => selected.has(s.id) && !this.isSandikKilitli(s))
      .map(s => s.id);
  }

  private secilenLokasyonAtanabilirSandikIdleri(): number[] {
    const selected = this.selectedSandikIds();
    return this.sandiklar()
      .filter(s =>
        selected.has(s.id) &&
        !this.isSandikKilitli(s) &&
        !this.isSandikSevkEdildi(s)
      )
      .map(s => s.id);
  }

  private temizleSevkEdilmisSecimler() {
    const kilitliIds = new Set(this.sandiklar().filter(s => this.isSandikKilitli(s)).map(s => s.id));
    if (kilitliIds.size === 0) return;

    const temizSecim = Array.from(this.selectedSandikIds()).filter(id => !kilitliIds.has(id));
    if (temizSecim.length !== this.selectedSandikIds().size) {
      this.selectedSandikIds.set(new Set(temizSecim));
    }
  }

  toggleSelection(sandikId: number) {
    if (!this.canUseSandikSelection()) return;

    const sandik = this.sandiklar().find(s => s.id === sandikId);
    if (sandik && this.isSandikKilitli(sandik)) return;

    const set = this.selectedSandikIds();
    if (set.has(sandikId)) set.delete(sandikId);
    else set.add(sandikId);
    this.selectedSandikIds.set(new Set(set));
  }

  isAllSelected(): boolean {
    const allIds = this.getSecilebilirSandiklar().map(s => s.id);
    return allIds.length > 0 && allIds.every(id => this.selectedSandikIds().has(id));
  }

  toggleAll() {
    if (!this.canUseSandikSelection()) return;

    if (this.isAllSelected()) {
      const set = new Set(this.selectedSandikIds());
      this.getSecilebilirSandiklar().forEach(s => set.delete(s.id));
      this.selectedSandikIds.set(set);
    } else {
      const set = new Set(this.selectedSandikIds());
      this.getSecilebilirSandiklar().forEach(s => set.add(s.id));
      this.selectedSandikIds.set(set);
    }
  }

  topluHazirYap() {
    if (!this.canWriteSandik()) return;

    if (this.selectedSandikIds().size === 0) return;
    const ids = this.secilenSevkEdilmemisSandikIdleri();
    if (ids.length === 0) {
      this.toast.error('Seçili sandıklar arasında kapatılabilir sandık bulunmuyor.');
      return;
    }
    this.topluKapatConfirm(ids, false);
  }

  getSahayaAktarilabilirSeciliSandiklar(): SandikDto[] {
    const selected = this.selectedSandikIds();
    return this.sandiklar()
      .filter(s => selected.has(s.id))
      .filter(s => !this.isSandikKilitli(s))
      .filter(s => !birNumaraliSandikMi(s.sandikNo))
      .filter(s => s.urunSayisi > 0);
  }

  seciliSandiklariSahayaAktar() {
    if (!this.canSandiklariSahayaAktar() || this.sahayaAktarSaving()) return;

    const selected = this.selectedSandikIds();
    if (this.sandiklar().some(s => selected.has(s.id) && birNumaraliSandikMi(s.sandikNo))) {
      // Sunucu da reddeder; seçimden çıkarıldığı kullanıcıya önceden söylenir.
      this.toast.warning(this.ts.translate('SAHA_OTOMATIK.CRATE_ONE_RULE'));
    }

    const sandiklar = this.getSahayaAktarilabilirSeciliSandiklar();
    if (sandiklar.length === 0) {
      this.toast.warning('Sahaya aktarılabilecek ürün içeren sandık seçilmelidir.');
      return;
    }

    const kaynakProjeNo = this.mevcutProje()?.projeNo ?? `Proje ${this.projeId()}`;
    this.sahayaAktarHedefTipi.set('new');
    this.sahayaAktarProjeNo.set(this.buildSahaProjeNo());
    this.sahayaAktarAciklama.set(`Kaynak proje ${kaynakProjeNo} seçili sandıkları sahaya aktarıldı.`);
    this.sahayaAktarHedefProjeId.set(null);
    this.hedefSahaProjeSearchTerm.set('');
    this.showSahayaAktarModal.set(true);
    this.loadHedefSahaProjeleri();
  }

  closeSahayaAktarModal() {
    if (this.sahayaAktarSaving()) return;

    this.showSahayaAktarModal.set(false);
    this.sahayaAktarHedefTipi.set('new');
    this.sahayaAktarHedefProjeId.set(null);
    this.hedefSahaProjeSearchTerm.set('');
  }

  setSahayaAktarHedefTipi(tip: 'new' | 'existing') {
    this.sahayaAktarHedefTipi.set(tip);
    if (tip === 'new') {
      this.sahayaAktarHedefProjeId.set(null);
      return;
    }

    if (this.hedefSahaProjeleri().length === 0) {
      this.loadHedefSahaProjeleri();
    }
  }

  selectHedefSahaProje(proje: ProjeDropdownDto) {
    this.sahayaAktarHedefProjeId.set(proje.id);
  }

  onHedefSahaProjeSearchChange(value: string) {
    this.hedefSahaProjeSearchTerm.set(value);
    if (this.hedefSahaSearchTimer) {
      clearTimeout(this.hedefSahaSearchTimer);
    }

    this.hedefSahaSearchTimer = setTimeout(() => this.loadHedefSahaProjeleri(value), 250);
  }

  getSelectedHedefSahaProje(): ProjeDropdownDto | null {
    const id = this.sahayaAktarHedefProjeId();
    return id ? this.hedefSahaProjeleri().find(p => p.id === id) ?? null : null;
  }

  getSahayaAktarilacakSandikOzeti(): string {
    const sandiklar = this.getSahayaAktarilabilirSeciliSandiklar();
    if (sandiklar.length === 0) return 'Seçili sandık yok';

    const ilkSandiklar = sandiklar.slice(0, 6).map(s => s.sandikNo).join(', ');
    return sandiklar.length > 6 ? `${ilkSandiklar} +${sandiklar.length - 6}` : ilkSandiklar;
  }

  sahayaAktarOnayla() {
    if (!this.canSandiklariSahayaAktar() || this.sahayaAktarSaving()) return;

    const sandiklar = this.getSahayaAktarilabilirSeciliSandiklar();
    if (sandiklar.length === 0) {
      this.toast.warning('Sahaya aktarılabilecek ürün içeren sandık seçilmelidir.');
      return;
    }

    const hedefTipi = this.sahayaAktarHedefTipi();
    if (hedefTipi === 'new' && !this.sahayaAktarProjeNo().trim()) {
      this.toast.error('Saha proje numarası girilmelidir.');
      return;
    }

    if (hedefTipi === 'existing' && !this.sahayaAktarHedefProjeId()) {
      this.toast.error('Aktarım yapılacak saha projesi seçilmelidir.');
      return;
    }

    this.sahayaAktarSaving.set(true);
    this.projeService.sandiklardanSahaProjesiOlustur({
      kaynakProjeId: this.projeId(),
      hedefSahaProjeId: hedefTipi === 'existing' ? this.sahayaAktarHedefProjeId() : null,
      sandikIds: sandiklar.map(s => s.id),
      projeNo: hedefTipi === 'new' ? this.sahayaAktarProjeNo().trim() : null,
      aciklama: this.sahayaAktarAciklama().trim() || null
    }).subscribe({
      next: (res) => {
        this.sahayaAktarSaving.set(false);
        if (res.isSuccess && res.value) {
          const mesaj = hedefTipi === 'existing'
            ? `Seçili sandıklar saha projesine eklendi: ${res.value.projeNo}`
            : `Saha projesi oluşturuldu: ${res.value.projeNo}`;
          this.toast.success(mesaj);
          this.closeSahayaAktarModal();
          this.selectedSandikIds.set(new Set());
          this.router.navigate(['/saha-yonetimi', res.value.id]);
        } else {
          this.toast.error(res.error || 'Sandıklar sahaya aktarılamadı.');
        }
      },
      error: () => {
        this.sahayaAktarSaving.set(false);
        this.toast.error('Sandıklar sahaya aktarılırken sunucu ile iletişim kurulamadı.');
      }
    });
  }

  private buildSahaProjeNo(): string {
    const kaynakProjeNo = this.mevcutProje()?.projeNo?.trim();
    if (kaynakProjeNo) return `${kaynakProjeNo}-SAHA`;

    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    return `SAHA-${yyyy}${mm}${dd}`;
  }

  private loadHedefSahaProjeleri(searchTerm = this.hedefSahaProjeSearchTerm()) {
    const requestId = ++this.hedefSahaSearchRequest;
    this.hedefSahaProjeLoading.set(true);
    this.projeService.getProjeDropdownListesi({
      projeTipiId: ProjeTipi.Saha,
      searchTerm,
      isSevkEdilen: false,
      take: 50,
      includeIds: this.sahayaAktarHedefProjeId() ? [this.sahayaAktarHedefProjeId()!] : [],
    }).subscribe({
      next: (res) => {
        if (requestId !== this.hedefSahaSearchRequest) return;

        this.hedefSahaProjeLoading.set(false);
        if (res.isSuccess && res.value) {
          this.hedefSahaProjeleri.set(aktifSahaProjeleri(res.value ?? []));
        }
      },
      error: () => {
        if (requestId !== this.hedefSahaSearchRequest) return;

        this.hedefSahaProjeLoading.set(false);
        this.toast.error('Saha projeleri yüklenemedi.');
      }
    });
  }
  private generateMissingItemHtml(item: any): string {
    return `
      <div class="mb-3 border-bottom pb-2 ms-2 me-2">
        <div class="fw-bold fs-6 text-dark">${duzMetin(item.siraNo)} - ${duzMetin(item.barkod)}</div>
        <div class="text-secondary small mb-2">${duzMetin(item.aciklama)}</div>
        <div>
          <span class="badge bg-primary text-white me-2 px-2 py-1">Kalan: ${duzMetin(item.kalan)}</span>
          <span class="badge bg-danger text-white px-2 py-1">Durum: ${duzMetin(item.durumMetni)}</span>
        </div>
      </div>`;
  }

  private topluKapatConfirm(ids: number[], forceClose: boolean) {
    if (!this.canWriteSandik()) return;

    this.sandikService.topluKapat(ids, forceClose).subscribe({
      next: async (apiRes) => {
        const res = apiRes.value ?? apiRes;

        if (res.isSuccess) {
          this.toast.success(res.message || 'Sandıklar başarıyla kapatıldı.');
          this.selectedSandikIds.set(new Set());
          this.refreshSandiklar();
        } else if (res.hasMissingOrDefectiveItems) {
          const warningList = res.uyariDetaylari?.map((u: any) => `
             <div class="text-dark fw-bold mb-2">Sandık ${duzMetin(u.sandikNo)}</div>
             <div class="mb-3">${u.urunHatalari.map((item: any) => this.generateMissingItemHtml(item)).join('')}</div>
           `).join('') || '';

          const warningConfirm = await this.confirmService.ask({
            title: 'Eksik / Hatalı Ürünler',
            message: `<div class="mb-3 text-dark">Seçili sandıklarda işlem bekleyen eksik veya hatalı ürünler bulundu. Onaylarsanız bu sandıklar <b>'Kapandı'</b> konumuna alınacaktır:</div><div class="text-start mb-0">${warningList}</div>`,
            confirmText: 'Yine de Kapat',
            cancelText: 'Vazgeç',
            type: 'info'
          });

          if (warningConfirm) {
            this.topluKapatConfirm(ids, true);
          }
        } else {
          this.toast.error(res.message || 'İşlem başarısız oldu.');
        }
      },
      error: async (err) => {
        const errorBody = err.error?.value ?? err.error;
        if (errorBody && errorBody.hasMissingOrDefectiveItems) {
          const warningList = errorBody.uyariDetaylari?.map((u: any) => `
             <div class="text-dark fw-bold mb-2">Sandık ${duzMetin(u.sandikNo)}</div>
             <div class="mb-3">${u.urunHatalari.map((item: any) => this.generateMissingItemHtml(item)).join('')}</div>
           `).join('') || '';

          const warningConfirm = await this.confirmService.ask({
            title: 'Eksik / Hatalı Ürünler',
            message: `<div class="mb-3 text-dark">Seçili sandıklarda işlem bekleyen eksik veya hatalı ürünler bulundu. Onaylarsanız bu sandıklar <b>'Kapandı'</b> konumuna alınacaktır:</div><div class="text-start mb-0">${warningList}</div>`,
            confirmText: 'Zorla Kapat',
            cancelText: 'İptal Et',
            type: 'info'
          });

          if (warningConfirm) {
            this.topluKapatConfirm(ids, true);
          }
        } else {
          this.toast.error('Beklenmeyen bir hata oluştu veya sunucuya ulaşılamıyor.');
        }
      }
    });
  }

  async toggleSandikDurum(event: Event, sandik: SandikDto) {
    event.preventDefault();
    event.stopPropagation();

    if (!this.canWriteSandik()) return;
    if (this.isSandikKilitli(sandik)) {
      this.toast.error(this.getSandikKilitMesaji(sandik));
      return;
    }

    // Geri alma sebep ister: onay yerine sebep penceresi açılır.
    if (sandik.durumMetni === 'Kapandı') {
      this.geriAcilacakSandik.set(sandik);
      return;
    }

    const confirm = await this.confirmService.ask({
      title: 'Sandık Durumu',
      message: 'Sandığı kapatmak istediğinize emin misiniz?',
      confirmText: 'Evet, Değiştir',
      cancelText: 'İptal',
      type: 'info'
    });

    if (confirm) {
      this.kapatSandikConfirm(sandik.id, false);
    }
  }

  sandikGeriAcildi() {
    this.geriAcilacakSandik.set(null);
    this.refreshSandiklar();
  }

  private kapatSandikConfirm(sandikId: number, forceClose: boolean) {
    if (!this.canWriteSandik()) return;

    this.sandikService.kapat(sandikId, forceClose).subscribe({
      next: async (apiRes) => {
        const res = apiRes.value ?? apiRes;

        if (res.isSuccess) {
          this.toast.success('Sandık başarıyla kapatıldı.');
          this.refreshSandiklar();
        } else if (res.hasMissingOrDefectiveItems) {
          const warningList = res.missingItemDetails?.map((item: any) => this.generateMissingItemHtml(item)).join('') || '';
          const warningConfirm = await this.confirmService.ask({
            title: 'Eksik / Hatalı Ürün Var',
            message: `<div class="mb-3 text-dark">${duzMetin(res.message)}</div><div class="text-start mb-0">${warningList}</div>`,
            confirmText: 'Yine de Kapat',
            cancelText: 'Vazgeç',
            type: 'info'
          });

          if (warningConfirm) {
            this.kapatSandikConfirm(sandikId, true);
          }
        } else {
          this.toast.error(res.message || 'İşlem başarısız oldu.');
        }
      },
      error: async (err) => {
        const errorBody = err.error?.value ?? err.error;
        if (errorBody && errorBody.hasMissingOrDefectiveItems) {
          const warningList = (errorBody.missingItemDetails || []).map((item: any) => this.generateMissingItemHtml(item)).join('');
          const warningConfirm = await this.confirmService.ask({
            title: 'Eksik / Hatalı Ürün Var',
            message: `<div class="mb-3 text-dark">${duzMetin(errorBody.message)}</div><div class="text-start mb-0">${warningList}</div>`,
            confirmText: 'Yine de Kapat',
            cancelText: 'Vazgeç',
            type: 'info'
          });

          if (warningConfirm) {
            this.kapatSandikConfirm(sandikId, true);
          }
        } else {
          this.toast.error('Beklenmeyen bir hata oluştu.');
        }
      }
    });
  }

  // ===== Sandık Ekleme =====

  openSandikEkleModal() {
    if (!this.canWriteSandik()) return;

    const maxNo = this.sandiklar().reduce((max, s) => {
      const num = parseInt(s.sandikNo.replace(/\D/g, ''), 10);
      return isNaN(num) ? max : Math.max(max, num);
    }, 0);
    this.ekSandikNo.set((maxNo + 1).toString());
    this.ekSandikIsmi.set('');
    this.ekTipId.set(null);
    this.ekLokasyonId.set(2);
    this.ekBoy.set(null);
    this.ekEn.set(null);
    this.ekYukseklik.set(null);
    this.ekNetKg.set(null);
    this.ekGrossKg.set(null);
    this.showSandikEkleModal.set(true);
  }

  closeSandikEkleModal() {
    this.showSandikEkleModal.set(false);
  }

  sandikEkle() {
    if (!this.canWriteSandik() || this.ekSaving()) return;

    const no = this.ekSandikNo().trim();
    if (!no) {
      this.toast.error('Sandık numarası girilmelidir.');
      return;
    }
    const tipId = this.ekTipId();
    if (!tipId) {
      this.toast.error('Sandık tipi seçilmelidir.');
      return;
    }
    this.ekSaving.set(true);
    this.sandikService.sandikEkle({
      projeId: this.projeId(),
      sandikNo: no,
      sandikIsmi: this.ekSandikIsmi().trim() || undefined,
      tipId,
      depoLokasyonId: this.ekLokasyonId(),
      boy: this.ekBoy() || undefined,
      en: this.ekEn() || undefined,
      yukseklik: this.ekYukseklik() || undefined,
      netKg: this.ekNetKg() || undefined,
      grossKg: this.ekGrossKg() || undefined,
    }).subscribe({
      next: (res) => {
        this.ekSaving.set(false);
        if (res.isSuccess) {
          this.toast.success(`Sandık "${no}" başarıyla oluşturuldu.`);
          this.closeSandikEkleModal();
          this.loadSandiklar();
        } else {
          this.toast.error(res.error ?? 'Sandık eklenemedi.');
        }
      },
      error: () => {
        this.ekSaving.set(false);
        this.toast.error('Sandık eklenirken bir hata oluştu.');
      }
    });
  }

  // ===== Sandık Silme =====
  async sandikSil(event: Event, sandik: SandikDto) {
    event.preventDefault();
    event.stopPropagation();
    if (!this.canWriteSandik()) return;
    if (this.isSandikKilitli(sandik)) {
      this.toast.error(this.getSandikKilitMesaji(sandik));
      return;
    }

    const silmeDetayi = sandik.isManuelSandik && sandik.urunSayisi > 0
      ? `<br><br><small class="text-muted">Bu manuel sandığın içindeki ${sandik.urunSayisi} manuel ürün de silinecek.</small>`
      : '';

    const confirm = await this.confirmService.ask({
      title: 'Sandık Sil',
      message: `<strong>${duzMetin(sandik.sandikNo)}</strong> numaralı sandığı silmek istediğinize emin misiniz?${silmeDetayi}<br><br>
                <div class="alert alert-danger py-2 mb-0">
                  <i class="ri-alert-line me-1"></i> Bu işlem geri alınamaz.
                </div>`,
      confirmText: 'Evet, Sil',
      cancelText: 'Vazgeç',
      type: 'warning'
    });

    if (confirm) {
      this.sandikService.sandikSil(sandik.id, this.projeId()).subscribe({
        next: (res) => {
          if (res.isSuccess) {
            this.toast.success(`Sandık "${sandik.sandikNo}" başarıyla silindi.`);
            this.loadSandiklar();
          } else {
            this.toast.error(res.error || 'Sandık silinemedi. İçinde silinemeyen ürün olabilir.');
          }
        },
        error: (err) => {
          const msg = err.error?.error || err.error?.message || 'Sandık silinirken hata oluştu.';
          this.toast.error(msg);
        }
      });
    }
  }
}
