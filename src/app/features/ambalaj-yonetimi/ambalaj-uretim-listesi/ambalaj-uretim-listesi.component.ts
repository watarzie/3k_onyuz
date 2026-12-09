import { ChangeDetectionStrategy, Component, DestroyRef, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { debounceTime, distinctUntilChanged, finalize, forkJoin, map, Observable, of, Subject, switchMap } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { BreadcrumbComponent } from '../../../shared/components/breadcrumb/breadcrumb.component';
import { ServerPagerComponent } from '../../../shared/components/server-pager/server-pager.component';
import { StatCardComponent } from '../../../shared/components/stat-card/stat-card.component';
import { IslemlerMenusuComponent } from '../../../shared/components/islemler-menusu/islemler-menusu.component';
import { ToastService } from '../../../core/services/toast.service';
import { ProjeService } from '../../../core/services/proje.service';
import { AmbalajService } from '../../../core/services/ambalaj.service';
import { PermissionService } from '../../../core/services/permission.service';
import { TranslationService } from '../../../core/services/translation.service';
import { UretimYasamDongusuComponent } from '../uretim-yasam-dongusu/uretim-yasam-dongusu.component';
import { PlanIcSandiklariComponent } from '../plan-ic-sandiklari/plan-ic-sandiklari.component';
import {
  icSandikEklenebilirMi,
  ustSandigaGoreIcSandiklar,
} from '../plan-ic-sandiklari/plan-ic-sandiklari';
import { CanWriteDirective } from '../../../shared/directives/can-write.directive';
import { CanAccessDirective } from '../../../shared/directives/can-access.directive';
import {
  AmbalajBagimsizSandikDto,
  AmbalajBagimsizSandikFiltreOzetiDto,
  AmbalajGrup,
  AmbalajIcSandikSablonDto,
  AmbalajIcSandikSablonKaydetRequest,
  AmbalajIlaveSandikAdayDto,
  AmbalajKullaniciSecenegiDto,
  AmbalajKalemKaydetRequest,
  AmbalajKuyruk,
  AmbalajOzelSandikKaydetRequest,
  AmbalajPlanlamaProjeFiltreOzetiDto,
  AmbalajProjeOzetDto,
  AmbalajProjeUretimDurumuApiResult,
  AmbalajSandikSecenegiDto,
  AmbalajTamamlamaEngeli,
  AmbalajUretimKalemDto,
  AmbalajUretimPlanDto,
  OzelSandikTur,
  ProjeDropdownDto,
  SandikTipi,
  UretimDurumId,
  ApiResult,
  onayaAlindi,
  OzelSandikFinansDurumu,
} from '../../../shared/models';
import { AMBALAJ_SEKME_KUMELERI, AMBALAJ_YETKI } from '../../../core/constants/yetki-kodlari';
import {
  ambalajHerhangiOkunur,
  ambalajHerhangiYazilabilir,
  ambalajIlkKuyruk,
  ambalajKritikIslemYapilabilir,
  ambalajKuyrukAcik,
} from '../ortak/ambalaj-izinleri';
import { projeTipiBaglami } from '../../../core/constants/proje-tipi';
import { dosyayiKaydet } from '../../../core/services/dosya-kaydet';
import { ConfirmService, duzMetin } from '../../../core/services/confirm.service';
import { StatusBadgeComponent } from '../../../shared/components/status-badge/status-badge.component';
import {
  aktifIcSandikTipleri,
  icSandikTipiFormSecenekleri,
  secilebilirIcSandikTipleri,
  turunSandikTipleri,
} from './ic-sandik-tipleri';

/** Sunucunun engel nedeni (API değeri) → URETIM_V2 çeviri anahtarı; enum adı ekranda gösterilmez. */
const ENGEL_NEDENI_ANAHTARI: Readonly<Record<AmbalajTamamlamaEngeli['neden'], string>> = {
  FormYok: 'BLOCK_NO_FORM',
  UretimeAlinmadi: 'BLOCK_NOT_IN_PRODUCTION',
  OlcuEksik: 'BLOCK_MEASURE',
  FinansaAktarilmadi: 'BLOCK_NOT_TRANSFERRED',
  Tamamlandi: 'BLOCK_COMPLETED',
  PoGecmisi: 'BLOCK_PO_HISTORY',
};

@Component({
  selector: 'app-ambalaj-uretim-listesi',
  standalone: true,
  imports: [BreadcrumbComponent, DatePipe, DecimalPipe, NgTemplateOutlet, FormsModule, RouterLink, ServerPagerComponent, StatCardComponent, StatusBadgeComponent, UretimYasamDongusuComponent, CanWriteDirective, CanAccessDirective, IslemlerMenusuComponent,
    PlanIcSandiklariComponent],
  templateUrl: './ambalaj-uretim-listesi.component.html',
  styleUrl: './ambalaj-uretim-listesi.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AmbalajUretimListesiComponent implements OnInit {
  readonly permissions = inject(PermissionService);
  readonly izin = AMBALAJ_YETKI;
  /** Üretim sekmesi: proje listeleri (bütün durumlar), plan, form; W plan/karar/kalem/durum/form işlemleri. */
  readonly uretimYazilabilir = computed(() => this.permissions.canWrite(AMBALAJ_YETKI.SekmeUretim));
  /** Üretim kalemi silme ve tamamlanmayı geri alma: Üretim W ve kritik işlem W. */
  readonly uretimKritikYazilabilir = computed(() =>
    ambalajKritikIslemYapilabilir(this.permissions, AMBALAJ_YETKI.SekmeUretim));
  /** Özel Sandıklar sekmesi W: özel sandık kaydetme ve plandaki iç sandık ekleme. */
  readonly ozelYazilabilir = computed(() => this.permissions.canWrite(AMBALAJ_YETKI.SekmeOzelSandik));
  /** Özel sandık silme: Özel Sandıklar W ve kritik işlem W. */
  readonly ozelKritikYazilabilir = computed(() =>
    ambalajKritikIslemYapilabilir(this.permissions, AMBALAJ_YETKI.SekmeOzelSandik));
  /** İç sandık tipi ekleme/güncelleme/aktif-pasif/silme. */
  readonly icSandikTipiYazilabilir = computed(() =>
    ambalajHerhangiYazilabilir(this.permissions, AMBALAJ_SEKME_KUMELERI.IcSandikTipiYazma));
  /** Özel sandık PDF raporu. */
  readonly ozelRaporIndirilebilir = computed(() =>
    ambalajHerhangiOkunur(this.permissions, AMBALAJ_SEKME_KUMELERI.OzelSandikRaporu));
  /** Özel sandığın proje üretim formu (özel kayıt formu Üretim veya Özel Sandıklar R ile indirilir). */
  readonly ozelUretimFormuIndirilebilir = computed(() =>
    ambalajHerhangiOkunur(this.permissions, AMBALAJ_SEKME_KUMELERI.UretimVeOzelSandik));
  /** Ekrandaki liste sekmeleri; her biri kendi sekme düğümünün R izniyle görünür. */
  readonly kuyrukGorunur = computed(() => ({
    normal: ambalajKuyrukAcik(this.permissions, 'normal'),
    tamamlanan: ambalajKuyrukAcik(this.permissions, 'tamamlanan'),
    ozel: ambalajKuyrukAcik(this.permissions, 'ozel'),
  }));
  /** Görünür liste sekmesi yoksa (ör. yalnız Raporlar izni) liste yüklenmez, boş durum gösterilir. */
  readonly listeSekmesiVar = computed(() => {
    const gorunur = this.kuyrukGorunur();
    return gorunur.normal || gorunur.tamamlanan || gorunur.ozel;
  });
  private readonly translation = inject(TranslationService);
  t(key: string): string { return this.translation.translate(`URETIM_V2.${key}`); }
  /** Özel sandık/kalem düzenleme formunun gerekçesi; yalnız forma alınmış kayıttaki kritik değişiklikte zorunludur. */
  formGerekcesi = '';
  yasamDongusuDegisti(): void {
    const p = this.plan();
    this.loadProjects();
    if (p) this.ambalajService.getPlan(p.projeId, p.projeTipiId, this.planGrup()).subscribe(r => {
      if (r.isSuccess && r.value) this.planYuklendi(r.value);
    });
  }
  /** Sunucudan son yüklenen/kaydedilen plan; form öncesi kaydedilmemiş parti numarasını ayırt etmek için tutulur. */
  private sunucuPlani: AmbalajUretimPlanDto | null = null;
  /** Sunucudan gelen planı uygular ve kayıtlı hâl olarak saklar. */
  planYuklendi(plan: AmbalajUretimPlanDto): void {
    this.sunucuPlani = plan;
    this.plan.set(plan);
    this.giderilenEngelleriDusur(plan);
    // Plandaki iç sandıktan açılan finans paneli güncel kayıtla yenilenir.
    const yasam = this.bagimsizYasam();
    const guncel = yasam && plan.icSandiklar?.find(sandik => sandik.id === yasam.id);
    if (guncel) this.bagimsizYasam.set(guncel);
  }
  /**
   * Üretim formu öncesi adım (A2): fırın parti numarası değiştirilip plan kaydedilmediyse, planın kayıtlı seçimi
   * değişmeden yalnız parti numarası kaydedilir. Form böylece "Planı kaydet" gerektirmeden güncel parti numarasıyla
   * oluşur; kayıt onaya düşer veya başarısız olursa form oluşturulmaz.
   */
  readonly formOncesiPartiKaydi = (): Observable<boolean> => {
    const plan = this.plan();
    const kayitli = this.sunucuPlani;
    const grup = this.planGrup();
    if (!plan || !kayitli || kayitli.projeId !== plan.projeId) return of(true);
    const partiNo = this.planFirinPartiNo(plan, grup).trim();
    if (partiNo === this.planFirinPartiNo(kayitli, grup).trim()) return of(true);
    const seciliIds = kayitli.kalemler
      .filter(k => k.tur === grup && k.uretimeAlindi && k.kaynakSandikId)
      .map(k => k.kaynakSandikId!);
    return this.ambalajService
      .planKaydet(plan.projeId, partiNo, seciliIds, grup, this.kaynakProjeTipiId(), '')
      .pipe(map(result => {
        if (this.onayaAlindiysaBildir(result)) return false;
        if (result.isSuccess && result.value) {
          this.sunucuPlani = result.value;
          this.firinTaslaklari[this.taslakAnahtari(plan.projeId, grup)] = this.planFirinPartiNo(result.value, grup);
          return true;
        }
        this.toastService.error(result.error ?? 'Fırın parti numarası kaydedilemedi; üretim formu oluşturulmadı.');
        return false;
      }));
  };
  private ambalajService = inject(AmbalajService);
  private toastService = inject(ToastService);
  private confirmService = inject(ConfirmService);
  private projeService = inject(ProjeService);
  private destroyRef = inject(DestroyRef);
  private projeListeIstekleri = new Subject<boolean>();
  private bagimsizListeIstekleri = new Subject<boolean>();
  private aramaDegisiklikleri = new Subject<string>();
  private ozelProjeAramaIstekleri = new Subject<{
    arama: string;
    projeTipiId: number;
    includeIds: number[];
  }>();
  private bagimsizListeYuklendi = false;

  projeler = signal<AmbalajProjeOzetDto[]>([]);
  loading = signal(true);
  downloadingProjectId = signal<number | null>(null);
  searchTerm = signal('');
  aktifKuyruk = signal<AmbalajKuyruk>('normal');
  readonly projePageSizeOptions = [15, 25, 50];
  projePageNumber = signal(1);
  projePageSize = signal(15);
  projeTotalCount = signal(0);
  projeTotalPages = signal(0);
  projeFiltreOzeti = signal<AmbalajPlanlamaProjeFiltreOzetiDto>({
    projeSayisi: 0,
    toplamSandikAdedi: 0,
    toplamHacimM3: 0,
    eksikOlculuProjeSayisi: 0,
  });
  planGrup = signal<AmbalajGrup>(1);
  plan = signal<AmbalajUretimPlanDto | null>(null);
  planLoading = signal(false);
  planSaving = signal(false);
  bagimsizSaving = signal(false);
  planOpen = signal(false);
  ambalajKarariSaving = signal(false);
  pdfUyari = signal<{ proje: AmbalajProjeOzetDto; tur: number | null; kalemler: AmbalajUretimKalemDto[] } | null>(null);
  firinTaslaklari: Record<string, string> = {};
  kalemFormOpen = signal(false);
  editingKalemId = signal<number | null>(null);
  kalemForm: AmbalajKalemKaydetRequest = this.bosKalemFormu();
  sandikTipleri: SandikTipi[] = ['Ahşap Kapalı', 'Kafes Sandık', 'Kontrplak Sandık', 'Katlanır Sandık'];
  ozelSandikTipleri: SandikTipi[] = ['Kontrplak Sandık', 'Ahşap Kapalı', 'Katlanır Sandık'];
  /** İç sandık tipi ve iç sandık kalemi formunda "İç Sandık Katlanır" de seçilebilir. */
  readonly icSandikTipiSecenekleri = turunSandikTipleri(this.sandikTipleri, 3);
  icSandikSablonlari = signal<AmbalajIcSandikSablonDto[]>([]);
  /** Yeni seçim/kullanım yalnız aktif tiplerle yapılır (proje planı tip kartları). */
  aktifIcSandikSablonlari = computed(() => aktifIcSandikTipleri(this.icSandikSablonlari()));
  /** Formu açılan kaydın bağlı olduğu tip; pasif olsa da seçimde korunur. */
  private ozelBagliSablonId = signal<number | undefined>(undefined);
  private kalemBagliSablonId = signal<number | undefined>(undefined);
  ozelSablonSecenekleri = computed(() =>
    secilebilirIcSandikTipleri(this.icSandikSablonlari(), this.ozelBagliSablonId()));
  kalemSablonSecenekleri = computed(() =>
    secilebilirIcSandikTipleri(this.icSandikSablonlari(), this.kalemBagliSablonId()));
  icSandikTipleriPanelAcik = signal(false);
  sablonFormOpen = signal(false);
  sablonSaving = signal(false);
  /** Formda düzenlenen tip; null iken form yeni tip ekler. */
  duzenlenenSablonId = signal<number | null>(null);
  /** Tip formunun sandık tipi seçenekleri; kullanımdaki tipte İç Sandık Katlanır geçişi listelenmez. */
  sablonFormuSandikTipleri = computed(() => icSandikTipiFormSecenekleri(
    this.sandikTipleri,
    this.icSandikSablonlari().find(item => item.id === this.duzenlenenSablonId()),
  ));
  sablonDurumuKaydediliyor = signal<number | null>(null);
  sablonForm: AmbalajIcSandikSablonKaydetRequest = this.bosSablonFormu();
  bagimsizSandiklar = signal<AmbalajBagimsizSandikDto[]>([]);
  bagimsizYasam = signal<AmbalajBagimsizSandikDto | null>(null);
  bagimsizLoading = signal(false);
  readonly bagimsizPageSizeOptions = [25, 50, 100];
  bagimsizPageNumber = signal(1);
  bagimsizPageSize = signal(25);
  bagimsizTotalCount = signal(0);
  bagimsizTotalPages = signal(0);
  bagimsizFiltreOzeti = signal<AmbalajBagimsizSandikFiltreOzetiDto>({
    kayitSayisi: 0,
    toplamSandikAdedi: 0,
    uretimeAlinanSandikAdedi: 0,
    toplamHacimM3: 0,
    turOzetleri: [],
  });
  ozelRaporDownloading = signal<OzelSandikTur | null>(null);
  ozelUretimFormuDownloading = signal<number | null>(null);
  /** Proje bazlı tamamla/geri al işleminde olan proje. */
  projeDurumuKaydediliyor = signal<number | null>(null);
  geriAlinacakProje = signal<AmbalajProjeOzetDto | null>(null);
  geriAlGerekcesi = '';
  /** A7 "Üretimi geri al" penceresi açık olan proje, gerekçesi ve son 409 reddindeki engelleyen sandıklar. */
  uretimiGeriAlinacakProje = signal<AmbalajProjeOzetDto | null>(null);
  uretimGeriAlGerekcesi = '';
  uretimGeriAlmaEngelleri = signal<AmbalajTamamlamaEngeli[]>([]);
  /** A8 "Ölçüleri sandıktan güncelle" penceresi açık olan tamamlanmış proje ve gerekçesi. */
  olculeriGuncellenecekProje = signal<AmbalajProjeOzetDto | null>(null);
  olcuGuncellemeGerekcesi = '';
  bagimsizFormOpen = signal(false);
  editingBagimsizSandikId = signal<number | null>(null);
  ozelTurFiltresi = signal<OzelSandikTur | 0>(0);
  /** Finans durumu sekmesi; liste kalabalıklaşmasın diye varsayılan finansa aktarılmayı bekleyenlerdir. */
  ozelFinansDurumu = signal<OzelSandikFinansDurumu>('bekleyen');
  ozelProjeler = signal<ProjeDropdownDto[]>([]);
  ozelProjeArama = signal('');
  ozelProjelerLoading = signal(false);
  ozelProjeSeciciAcik = signal(false);
  ozelUstSandiklar = signal<(AmbalajSandikSecenegiDto | AmbalajIlaveSandikAdayDto)[]>([]);
  ozelUstSandiklarLoading = signal(false);
  ozelManuelDetayGirisi = signal(false);
  secilenBilgiKaynakSandikId = signal<number | undefined>(undefined);
  secilenOzelSablonId?: number;
  talepEdenKullanicilari = signal<AmbalajKullaniciSecenegiDto[]>([]);
  talepEdenKullanicilariLoading = signal(false);
  talepEdenKullanicilariHatasi = signal<string | null>(null);
  secilenTalepEdenKullaniciId = signal<number | undefined>(undefined);
  talepEdenManuelGirisi = signal(false);
  ozelForm: AmbalajOzelSandikKaydetRequest = this.bosOzelSandikFormu();
  private ozelSandikYuklemeKimligi = 0;

  bagimsizKuyruk = computed(() => this.aktifKuyruk() === 'ozel');
  aktifListeLoading = computed(() => this.bagimsizKuyruk() ? this.bagimsizLoading() : this.loading());
  aktifTotalCount = computed(() => this.bagimsizKuyruk() ? this.bagimsizTotalCount() : this.projeTotalCount());
  projeHasPreviousPage = computed(() => this.projePageNumber() > 1);
  projeHasNextPage = computed(() => this.projePageNumber() < this.projeTotalPages());
  bagimsizHasPreviousPage = computed(() => this.bagimsizPageNumber() > 1);
  bagimsizHasNextPage = computed(() => this.bagimsizPageNumber() < this.bagimsizTotalPages());

  secilebilirOzelProjeler(): ProjeDropdownDto[] {
    return this.ozelProjeler()
      .sort((a, b) => a.projeNo.localeCompare(b.projeNo, 'tr', { numeric: true }));
  }

  toplamProje = computed(() => this.bagimsizKuyruk()
    ? this.bagimsizFiltreOzeti().kayitSayisi
    : this.projeFiltreOzeti().projeSayisi);
  toplamSandik = computed(() => this.bagimsizKuyruk()
    ? this.bagimsizFiltreOzeti().toplamSandikAdedi
    : this.projeFiltreOzeti().toplamSandikAdedi);
  toplamHacim = computed(() => this.bagimsizKuyruk()
    ? this.bagimsizFiltreOzeti().toplamHacimM3
    : this.projeFiltreOzeti().toplamHacimM3);
  eksikProje = computed(() => this.projeFiltreOzeti().eksikOlculuProjeSayisi);
  /**
   * Normal proje çekmecesi tamamlama için zorunlu bütün grupları (Normal, İlave, İç) tek listede rozetle gösterir;
   * sunucu projeyi bu kayıtların hepsi bitmeden tamamlamaz. Varsayılan seçim ve plan kaydı yalnız Normal gruptadır.
   */
  tumGruplar = computed(() => this.planGrup() === 1);
  /** Yaşam döngüsü bileşenine verilen satır grubu; bütün gruplar listelenirken boştur. */
  cekmeceGrubu = computed<AmbalajGrup | null>(() => this.tumGruplar() ? null : this.planGrup());
  kaynakKalemler = computed(() => this.plan()?.kalemler.filter(kalem => kalem.kaynakSandikId && this.cekmecedeMi(kalem)) ?? []);
  manuelKalemler = computed(() => this.plan()?.kalemler.filter(kalem => !kalem.kaynakSandikId && this.cekmecedeMi(kalem)) ?? []);
  seciliAdet = computed(() => this.plan()?.kalemler.filter(k => k.tur === this.planGrup() && k.uretimeAlindi).reduce((sum, k) => sum + k.adet, 0) ?? 0);
  seciliHacim = computed(() => {
    const kalemler = this.plan()?.kalemler.filter(k => k.tur === this.planGrup() && k.uretimeAlindi) ?? [];
    return kalemler.some(k => k.hacimM3 !== null) ? kalemler.reduce((sum, k) => sum + (k.hacimM3 ?? 0), 0) : null;
  });
  /** Son reddedilen tamamlamanın engelleyen sandıkları (A2); çekmecede satırlar vurgulanır. */
  tamamlamaEngelleri = signal<{ projeId: number; engeller: AmbalajTamamlamaEngeli[] } | null>(null);
  cekmeceEngelleri = computed(() => {
    const engel = this.tamamlamaEngelleri();
    return engel && engel.projeId === this.plan()?.projeId ? engel.engeller : [];
  });
  /** İç sandık ekleme formu açık olan proje sandığı (kaynak sandık kimliği); aynı anda tek form açılır. */
  icFormKaynakSandikId = signal<number | null>(null);
  /**
   * "İç sandık ekle" yalnız Normal Projeler sekmesinde, yeni özel sandık ucunun istediği Özel Sandıklar yazma izni
   * varken gösterilir. Gizlemek yalnız deneyimdir; kural sunucudadır.
   */
  private icSandikEklemeBaglami = computed(() => ({
    normalSekme: this.aktifKuyruk() === 'normal',
    ozelSandikYazma: this.ozelYazilabilir(),
  }));
  /** Proje sandıkları tablosunun satır modeli: kaynak satırı, altındaki iç sandıklar ve ekleme durumu. */
  kaynakSatirlari = computed(() => {
    const gruplar = ustSandigaGoreIcSandiklar(this.plan()?.icSandiklar);
    const baglam = this.icSandikEklemeBaglami();
    const acikForm = this.icFormKaynakSandikId();
    return this.kaynakKalemler().map(kalem => {
      const icEklenebilir = icSandikEklenebilirMi(kalem, baglam);
      return {
        kalem,
        icSandiklar: gruplar.get(kalem.kaynakSandikId!) ?? [],
        icEklenebilir,
        icFormAcik: icEklenebilir && acikForm === kalem.kaynakSandikId,
      };
    });
  });
  ilaveKalemSayisi = computed(() => this.plan()?.kalemler.filter(k => k.tur === 2).length ?? 0);
  icKalemSayisi = computed(() => this.plan()?.kalemler.filter(k => k.tur === 3).length ?? 0);

  ngOnInit(): void {
    this.listeAkislariniBaslat();
    // Açılış sekmesi okunabilen ilk liste sekmesidir; yalnız izni olan listelerin verisi istenir.
    const ilk = ambalajIlkKuyruk(this.permissions, ['normal', 'tamamlanan', 'ozel']);
    if (ilk) this.aktifKuyruk.set(ilk);
    if (ilk === 'ozel') this.bagimsizSandiklariYukle();
    else if (ilk) this.loadProjects();
    else this.loading.set(false);
    if (ambalajHerhangiOkunur(this.permissions, AMBALAJ_SEKME_KUMELERI.IcSandikTipleri)) {
      this.icSandikSablonlariniYukle();
    }
    if (ambalajHerhangiOkunur(this.permissions, AMBALAJ_SEKME_KUMELERI.UretimVeOzelSandik)) {
      this.talepEdenKullanicilariniYukle();
    }
  }

  @HostListener('document:click')
  ozelSecicileriDisTiklamadaKapat(): void {
    this.ozelProjeSeciciyiKapat();
  }

  aramaDegisti(value: string): void {
    this.searchTerm.set(value);
    this.aramaDegisiklikleri.next(value.trim());
  }

  aktifKuyrukDegistir(kuyruk: AmbalajKuyruk): void {
    if (this.aktifKuyruk() === kuyruk) return;
    if (this.aktifKuyruk() === 'ozel') {
      // Özel sekmeden çıkınca iç sandık tipleri paneli ve formu kapanır; düzenleme durumu taşınmaz.
      this.icSandikTipleriPanelAcik.set(false);
      this.sablonFormunuKapat();
    }
    this.aktifKuyruk.set(kuyruk);
    if (kuyruk === 'ozel') {
      if (!this.bagimsizListeYuklendi) {
        this.bagimsizPageNumber.set(1);
        this.bagimsizSandiklariYukle();
      }
      return;
    }

    this.projePageNumber.set(1);
    this.loadProjects();
  }

  ozelFinansDurumuDegistir(durum: OzelSandikFinansDurumu): void {
    if (this.ozelFinansDurumu() === durum) return;
    this.ozelFinansDurumu.set(durum);
    this.bagimsizPageNumber.set(1);
    this.bagimsizSandiklariYukle();
  }

  ozelTurFiltresiDegistir(tur: OzelSandikTur | 0): void {
    if (this.ozelTurFiltresi() === tur) return;
    this.ozelTurFiltresi.set(tur);
    this.bagimsizPageNumber.set(1);
    this.bagimsizSandiklariYukle();
  }

  aktifListeyiYenile(): void {
    if (this.bagimsizKuyruk()) this.bagimsizSandiklariYukle();
    else this.loadProjects();
  }

  projeSayfasiDegisti(pageNumber: number): void {
    this.projePageNumber.set(pageNumber);
    this.loadProjects(false);
  }

  projeSayfaBoyutuDegisti(pageSize: number): void {
    this.projePageSize.set(pageSize);
    this.projePageNumber.set(1);
    this.loadProjects(false);
  }

  bagimsizSayfasiDegisti(pageNumber: number): void {
    this.bagimsizPageNumber.set(pageNumber);
    this.bagimsizSandiklariYukle(false);
  }

  bagimsizSayfaBoyutuDegisti(pageSize: number): void {
    this.bagimsizPageSize.set(pageSize);
    this.bagimsizPageNumber.set(1);
    this.bagimsizSandiklariYukle(false);
  }

  bagimsizSandiklariYukle(includeSummary = true): void {
    this.bagimsizListeIstekleri.next(includeSummary);
  }

  private listeAkislariniBaslat(): void {
    this.aramaDegisiklikleri
      .pipe(
        debounceTime(400),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        if (this.bagimsizKuyruk()) {
          this.bagimsizPageNumber.set(1);
          this.bagimsizSandiklariYukle();
        } else {
          this.projePageNumber.set(1);
          this.loadProjects();
        }
      });

    this.projeListeIstekleri
      .pipe(
        switchMap(includeSummary => {
          const kapsam = this.aktifProjeKapsami();
          this.loading.set(true);
          return this.ambalajService.getProjeler({
            arama: this.searchTerm(),
            projeTipiId: kapsam.projeTipiId,
            grup: kapsam.grup,
            pageNumber: this.projePageNumber(),
            pageSize: this.projePageSize(),
            includeSummary,
            tamamlanan: kapsam.tamamlanan,
            uretimDurumu: kapsam.uretimDurumu,
          }).pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(result => {
        if (this.onayaAlindiysaBildir(result)) return;
        if (!result.isSuccess || !result.value) {
          this.toastService.error(result.error ?? 'Ambalaj projeleri yüklenemedi.');
          return;
        }

        const sayfa = result.value;
        const sonSayfa = Math.max(1, sayfa.totalPages);
        if (sayfa.pageNumber > sonSayfa) {
          this.projePageNumber.set(sonSayfa);
          this.loadProjects();
          return;
        }

        this.projeler.set(sayfa.items ?? []);
        this.projePageNumber.set(sayfa.pageNumber);
        this.projePageSize.set(sayfa.pageSize);
        this.projeTotalCount.set(sayfa.totalCount);
        this.projeTotalPages.set(sayfa.totalPages);
        if (sayfa.filteredSummary) this.projeFiltreOzeti.set(sayfa.filteredSummary);
        for (const proje of sayfa.items ?? []) {
          for (const grup of [1, 2, 3] as AmbalajGrup[]) {
            this.firinTaslaklari[this.taslakAnahtari(proje.projeId, grup)] = this.projeFirinPartiNo(proje, grup);
          }
        }
      });

    this.bagimsizListeIstekleri
      .pipe(
        switchMap(includeSummary => {
          this.bagimsizLoading.set(true);
          return this.ambalajService.getBagimsizSandiklar({
            arama: this.searchTerm(),
            tur: this.ozelTurFiltresi() || undefined,
            finansDurumu: this.ozelFinansDurumu() || undefined,
            pageNumber: this.bagimsizPageNumber(),
            pageSize: this.bagimsizPageSize(),
            includeSummary,
          }).pipe(finalize(() => this.bagimsizLoading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(result => {
        if (this.onayaAlindiysaBildir(result)) return;
        if (!result.isSuccess || !result.value) {
          this.toastService.error(result.error ?? 'Özel sandıklar yüklenemedi.');
          return;
        }

        const sayfa = result.value;
        const sonSayfa = Math.max(1, sayfa.totalPages);
        if (sayfa.pageNumber > sonSayfa) {
          this.bagimsizPageNumber.set(sonSayfa);
          this.bagimsizSandiklariYukle();
          return;
        }

        this.bagimsizSandiklar.set(sayfa.items ?? []);
        // Açık pencere güncel satırla yenilenir; satır bu sekmeden çıktıysa (ör. finansa aktarıldı) pencere açık kalır.
        if (this.bagimsizYasam()) this.bagimsizYasam.set((sayfa.items ?? []).find(k => k.id === this.bagimsizYasam()!.id) ?? this.bagimsizYasam());
        this.bagimsizPageNumber.set(sayfa.pageNumber);
        this.bagimsizPageSize.set(sayfa.pageSize);
        this.bagimsizTotalCount.set(sayfa.totalCount);
        this.bagimsizTotalPages.set(sayfa.totalPages);
        if (sayfa.filteredSummary) this.bagimsizFiltreOzeti.set(sayfa.filteredSummary);
        this.bagimsizListeYuklendi = true;
      });

    this.ozelProjeAramaIstekleri
      .pipe(
        debounceTime(300),
        switchMap(istek => {
          this.ozelProjelerLoading.set(true);
          return this.projeService.getProjeDropdownListesi({
            projeTipiId: istek.projeTipiId,
            searchTerm: istek.arama,
            take: 30,
            includeIds: istek.includeIds,
          }).pipe(finalize(() => this.ozelProjelerLoading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(result => {
        if (this.onayaAlindiysaBildir(result)) return;
        if (result.isSuccess) {
          this.ozelProjeler.set(result.value ?? []);
          return;
        }
        this.toastService.error(result.error ?? 'Proje seçenekleri yüklenemedi.');
      });
  }

  /** Normal Projeler sekmesinde proje geneli üretim durumu filtresi: 0 hepsi, 1 üretim bekliyor, 2 üretimde. */
  uretimDurumuFiltresi = signal<0 | 1 | 2>(0);

  uretimDurumuFiltresiDegistir(durum: 0 | 1 | 2): void {
    if (this.uretimDurumuFiltresi() === durum) return;
    this.uretimDurumuFiltresi.set(durum);
    this.projePageNumber.set(1);
    this.loadProjects();
  }

  private aktifProjeKapsami(): { projeTipiId: number; grup: AmbalajGrup; tamamlanan?: boolean; uretimDurumu?: 1 | 2 } {
    const kuyruk = this.aktifKuyruk();
    const durum = this.uretimDurumuFiltresi();
    return {
      projeTipiId: kuyruk === 'saha' ? 2 : kuyruk === 'yedek' ? 3 : 1,
      grup: kuyruk === 'ilave' ? 2 : kuyruk === 'ic' ? 3 : 1,
      // A3/A4: tamamlanan projeler kendi sekmesinde; Normal sekme ve çam özeti net kalan işi gösterir.
      tamamlanan: kuyruk === 'tamamlanan' ? true : kuyruk === 'normal' ? false : undefined,
      uretimDurumu: kuyruk === 'normal' && durum !== 0 ? durum : undefined,
    };
  }

  /**
   * A2: FB listesindeki "Tamamla" düğmesi görünür mü (tamamlanacak sandık ve Üretim sekmesi yazma izni). Kaynak
   * modülden gelen kayda müdahale de Üretim W ister; ayrı izin yoktur.
   */
  projeTamamlamaGorunur(proje: AmbalajProjeOzetDto): boolean {
    return this.aktifKuyruk() === 'normal'
      && (proje.gerekliSandikAdedi ?? 0) > 0
      && (proje.tamamlananSandikAdedi ?? 0) < (proje.gerekliSandikAdedi ?? 0)
      && this.uretimYazilabilir();
  }

  /** "X / Y gerekli sandık" ipucu: Y'nin grup kırılımı (Normal, İlave, İç, özel sandık) ve tamamlananlar. */
  gerekliSandikKirilimi(proje: AmbalajProjeOzetDto): string {
    return (proje.gerekliSandikKirilimi ?? [])
      .map(grup => `${grup.grup}: ${grup.tamamlananAdet} / ${grup.adet}`)
      .join(' · ');
  }

  /**
   * A3: tamamlanan projenin geri alınması (kritik işlem: Üretim W ve kritik işlem W); finans kalemleri PO/faturaya
   * bağlıysa sunucu engeller.
   */
  projeGeriAlinabilir(): boolean {
    return this.aktifKuyruk() === 'tamamlanan' && this.uretimKritikYazilabilir();
  }

  async projeyiTamamla(proje: AmbalajProjeOzetDto): Promise<void> {
    if (!this.projeTamamlamaGorunur(proje) || this.projeDurumuKaydediliyor() !== null) return;
    const gerekce = await this.confirmService.askWithReason({
      reason: { label: 'Açıklama (isteğe bağlı)', hint: 'Kritik değişiklik sayılan durumlarda zorunludur.' },
      title: 'Proje Üretimini Tamamla',
      message: `<strong>${duzMetin(proje.fbNo || proje.projeNo)}</strong> projesinin ambalaja dahil bütün sandıklarının üretimi tamamlanacak ve finans kalemleri oluşturulacak.<br><br><small class="text-muted">Üretime alınmamış veya ölçüsü eksik sandık varsa işlem yapılmaz.</small>`,
      confirmText: 'Evet, Tamamla',
      cancelText: 'Vazgeç',
      type: 'info',
    });
    if (gerekce === null) return;
    this.projeDurumuDegistir(proje, true, gerekce);
  }

  projeGeriAlmaFormunuAc(proje: AmbalajProjeOzetDto): void {
    if (!this.projeGeriAlinabilir()) return;
    this.geriAlGerekcesi = '';
    this.geriAlinacakProje.set(proje);
  }

  projeGeriAl(): void {
    const proje = this.geriAlinacakProje();
    if (!proje || this.projeDurumuKaydediliyor() !== null) return;
    if (!this.geriAlGerekcesi.trim()) {
      this.toastService.warning('Geri alma için gerekçe giriniz.');
      return;
    }
    this.projeDurumuDegistir(proje, false, this.geriAlGerekcesi);
  }

  private projeDurumuDegistir(proje: AmbalajProjeOzetDto, tamamla: boolean, gerekce?: string): void {
    this.projeDurumuKaydediliyor.set(proje.projeId);
    this.ambalajService.projeUretimDurumu(proje.projeId, tamamla, gerekce ?? '')
      .pipe(finalize(() => this.projeDurumuKaydediliyor.set(null)))
      .subscribe(result => {
        if (this.onayaAlindiysaBildir(result)) {
          this.geriAlinacakProje.set(null);
          return;
        }
        if (!result.isSuccess) {
          this.toastService.error(result.error ?? (tamamla ? 'Proje üretimi tamamlanamadı.' : 'Tamamlama geri alınamadı.'));
          const engeller = tamamla ? this.engelleriOku(result) : [];
          if (engeller.length) {
            this.tamamlamaEngelleri.set({ projeId: proje.projeId, engeller });
            this.planAc(proje);
          }
          return;
        }
        if (tamamla) this.tamamlamaEngelleri.set(null);
        this.toastService.success(tamamla
          ? `${result.value?.degisenKayit ?? 0} sandığın üretimi tamamlandı; proje "Üretimi Tamamlanan" sekmesine taşındı.`
          : `${result.value?.degisenKayit ?? 0} sandığın tamamlanması geri alındı.`);
        this.geriAlinacakProje.set(null);
        this.loadProjects();
      });
  }

  /**
   * A7: Normal sekmede üretimdeki projenin "Üretimi geri al" işlemi (kritik işlem: Üretim W ve kritik işlem W). Geri
   * alınacak sandık olup olmadığına, tamamlanmış ve PO/fatura geçmişli engellere sunucu karar verir.
   */
  projeUretimiGeriAlinabilir(proje: AmbalajProjeOzetDto): boolean {
    return this.aktifKuyruk() === 'normal'
      && proje.genelUretimDurumu === 2
      && this.uretimKritikYazilabilir();
  }

  projeUretimiGeriAlmaFormunuAc(proje: AmbalajProjeOzetDto): void {
    if (!this.projeUretimiGeriAlinabilir(proje)) return;
    this.uretimGeriAlGerekcesi = '';
    this.uretimGeriAlmaEngelleri.set([]);
    this.uretimiGeriAlinacakProje.set(proje);
  }

  uretimGeriAlmaFormunuKapat(): void {
    if (this.projeDurumuKaydediliyor() !== null) return;
    this.uretimiGeriAlinacakProje.set(null);
    this.uretimGeriAlmaEngelleri.set([]);
  }

  projeUretiminiGeriAl(): void {
    const proje = this.uretimiGeriAlinacakProje();
    if (!proje || this.projeDurumuKaydediliyor() !== null) return;
    const gerekce = this.uretimGeriAlGerekcesi.trim();
    if (!gerekce) {
      this.toastService.warning(this.t('REASON_REQUIRED'));
      return;
    }
    this.projeDurumuKaydediliyor.set(proje.projeId);
    this.ambalajService.projeUretiminiGeriAl(proje.projeId, gerekce)
      .pipe(finalize(() => this.projeDurumuKaydediliyor.set(null)))
      .subscribe(result => {
        if (this.onayaAlindiysaBildir(result)) {
          this.uretimiGeriAlinacakProje.set(null);
          return;
        }
        if (!result.isSuccess) {
          // 409: hiçbir sandık değişmedi; engeller pencerede listelenir, kullanıcı gerekçeyi kaybetmez.
          this.uretimGeriAlmaEngelleri.set(this.engelleriOku(result));
          this.toastService.error(result.error ?? this.t('REVERT_PRODUCTION_FAILED'));
          return;
        }
        this.toastService.success(this.t('REVERT_PRODUCTION_DONE')
          .replace('{n}', String(result.value?.degisenKayit ?? 0)));
        this.uretimiGeriAlinacakProje.set(null);
        this.uretimGeriAlmaEngelleri.set([]);
        this.loadProjects();
      });
  }

  /**
   * A8: Üretimi Tamamlanan sekmesinde "Ölçüleri sandıktan güncelle" (kritik düzeltme: Üretim W ve kritik işlem W).
   * Kayıt seçimi yoktur; sunucu projedeki bütün tamamlanmış kaynaklı kayıtlara bakar.
   */
  tamamlananOlculerGuncellenebilir(): boolean {
    return this.aktifKuyruk() === 'tamamlanan' && this.uretimKritikYazilabilir();
  }

  olcuGuncellemeFormunuAc(proje: AmbalajProjeOzetDto): void {
    if (!this.tamamlananOlculerGuncellenebilir()) return;
    this.olcuGuncellemeGerekcesi = '';
    this.olculeriGuncellenecekProje.set(proje);
  }

  olcuGuncellemeFormunuKapat(): void {
    if (this.projeDurumuKaydediliyor() !== null) return;
    this.olculeriGuncellenecekProje.set(null);
  }

  tamamlananOlculeriGuncelle(): void {
    const proje = this.olculeriGuncellenecekProje();
    if (!proje || this.projeDurumuKaydediliyor() !== null) return;
    const gerekce = this.olcuGuncellemeGerekcesi.trim();
    if (!gerekce) {
      this.toastService.warning(this.t('REASON_REQUIRED'));
      return;
    }
    this.projeDurumuKaydediliyor.set(proje.projeId);
    this.ambalajService.tamamlananOlculeriGuncelle(proje.projeId, gerekce)
      .pipe(finalize(() => this.projeDurumuKaydediliyor.set(null)))
      .subscribe(result => {
        if (this.onayaAlindiysaBildir(result)) {
          this.olculeriGuncellenecekProje.set(null);
          return;
        }
        if (!result.isSuccess || !result.value) {
          this.toastService.error(result.error ?? this.t('MEASURES_UPDATE_FAILED'));
          return;
        }
        this.olculeriGuncellenecekProje.set(null);
        const sonuc = result.value;
        if (sonuc.guncellenenKayit === 0) {
          // Sunucu hiçbir şey yazmadı; liste değişmediği için yenilenmez.
          this.toastService.info(this.t('MEASURES_NO_CHANGE'));
          return;
        }
        const elleMiktarlilar = sonuc.finanstaElleMiktarliSandikNolari ?? [];
        if (elleMiktarlilar.length > 0) {
          // Ölçü Ambalaj'da güncellendi ama bu sandıkların m³'ü Finans'a yansımadı (Finans'ta elle miktarlı).
          this.toastService.warning(this.t('MEASURES_UPDATED_FINANCE_MANUAL')
            .replace('{n}', String(sonuc.guncellenenKayit))
            .replace('{nolar}', elleMiktarlilar.join(', ')));
        } else {
          this.toastService.success(this.t('MEASURES_UPDATED')
            .replace('{n}', String(sonuc.guncellenenKayit))
            .replace('{nolar}', sonuc.guncellenenSandikNolari.join(', ')));
        }
        this.loadProjects();
      });
  }

  /**
   * A7 kayıt bazında "Üretimi geri al" (plan çekmecesi): üretimdeki, ambalaja dahil kayıt ve Üretim W + kritik işlem
   * W. Tamamlanmış kayıt bu yolla değil "Tamamlanmayı geri al" ile üretime döner.
   */
  kayitUretimiGeriAlinabilir(kalem: AmbalajUretimKalemDto): boolean {
    return kalem.id > 0
      && kalem.uretimDurumu === 2
      && kalem.ambalajaDahilMi !== false
      && this.uretimKritikYazilabilir();
  }

  /** 409 yanıtındaki engel listesi; beklenmeyen biçimdeki öğeler atlanır. */
  private engelleriOku(result: AmbalajProjeUretimDurumuApiResult): AmbalajTamamlamaEngeli[] {
    return Array.isArray(result.issues)
      ? result.issues.filter(engel => typeof engel?.kayitId === 'number' && typeof engel?.sandikNo === 'string')
      : [];
  }

  /** Satırın tamamlama engeli; satır kayıt kimliğiyle, kaydı henüz yoksa kaynak sandıkla eşlenir. */
  kalemEngeli(kalem: AmbalajUretimKalemDto): AmbalajTamamlamaEngeli | undefined {
    return this.cekmeceEngelleri().find(engel => !engel.ozelSandik && (kalem.id > 0
      ? engel.kayitId === kalem.id
      : !!kalem.kaynakSandikId && engel.kaynakSandikId === kalem.kaynakSandikId));
  }

  engelNedeni(engel: AmbalajTamamlamaEngeli): string {
    return this.t(ENGEL_NEDENI_ANAHTARI[engel.neden] ?? 'BLOCK_MEASURE');
  }

  /**
   * Plan yenilenince giderilen engeller listeden düşer: forma alınıp üretime giren, "Yapılmaz" denen, silinen veya
   * ölçüsü tamamlanan satır. Özel sandıklar çekmecede olmadığından yeniden tamamlama denemesine kadar kalır.
   */
  private giderilenEngelleriDusur(plan: AmbalajUretimPlanDto): void {
    const mevcut = this.tamamlamaEngelleri();
    if (!mevcut || mevcut.projeId !== plan.projeId) return;
    const kalan = mevcut.engeller.filter(engel => {
      if (engel.ozelSandik) return true;
      const kalem = plan.kalemler.find(k => k.id === engel.kayitId);
      if (!kalem || kalem.ambalajaDahilMi === false) return false;
      if (engel.neden === 'OlcuEksik') return kalem.olcuHazir === false;
      return !(kalem.uretimeAlindi && (kalem.uretimDurumu ?? 1) >= 2);
    });
    this.tamamlamaEngelleri.set(kalan.length ? { ...mevcut, engeller: kalan } : null);
  }

  private cekmecedeMi(kalem: AmbalajUretimKalemDto): boolean {
    return this.tumGruplar() || kalem.tur === this.planGrup();
  }

  /** Normal sekmede tamamlananlar düşülmüş net kalan ihtiyaç, tamamlanan sekmesinde tamamlanan projelerin çamı gösterilir. */
  camOzetiEtiketi(): string {
    return this.aktifKuyruk() === 'tamamlanan' ? this.t('COMPLETED_PINE_LABEL') : this.t('ESTIMATE_LABEL');
  }

  camOzetiAciklamasi(): string {
    return this.aktifKuyruk() === 'tamamlanan' ? this.t('COMPLETED_PINE_HELP') : this.t('ESTIMATE_HELP');
  }

  bagimsizFormuAc(sandik?: AmbalajBagimsizSandikDto): void {
    if (!this.talepEdenKullanicilariLoading()
      && (this.talepEdenKullanicilariHatasi() || this.talepEdenKullanicilari().length === 0)) {
      this.talepEdenKullanicilariniYukle();
    }
    this.editingBagimsizSandikId.set(sandik?.id ?? null);
    this.formGerekcesi = '';
    this.secilenOzelSablonId = sandik?.icSandikSablonId;
    this.ozelBagliSablonId.set(sandik?.icSandikSablonId);
    this.secilenBilgiKaynakSandikId.set(sandik?.tur === 2 ? sandik.kaynakSandikId : undefined);
    this.secilenTalepEdenKullaniciId.set(undefined);
    this.talepEdenManuelGirisi.set(false);
    this.ozelProjeArama.set('');
    this.ozelProjeSeciciAcik.set(false);
    this.ozelForm = sandik ? {
      tur: sandik.tur,
      projeId: sandik.projeId ?? 0,
      kaynakSandikId: sandik.tur === 2 ? sandik.kaynakSandikId : undefined,
      ustKaynakSandikId: sandik.ustKaynakSandikId,
      icSandikSablonId: sandik.icSandikSablonId,
      uretimeAlindi: sandik.uretimeAlindi,
      sandikNo: sandik.sandikNo,
      ad: sandik.ad,
      sandikTipi: sandik.sandikTipi,
      adet: sandik.adet,
      boy: sandik.boy,
      en: sandik.en,
      yukseklik: sandik.yukseklik,
      talimatVeren: sandik.talimatVeren ?? '',
      aciklama: sandik.aciklama,
    } : this.bosOzelSandikFormu(this.ozelTurFiltresi() || 2);
    this.ozelManuelDetayGirisi.set(sandik
      ? sandik.tur === 2
        ? !sandik.kaynakSandikId
      : sandik.tur === 3
          ? !sandik.icSandikSablonId
          : true
      : false);
    this.talepEdenSeciminiKayitlaEslestir();
    if (this.ozelForm.projeId) this.ozelProjeDegisti(this.ozelForm.projeId, false);
    else {
      this.ozelUstSandiklar.set([]);
      this.ozelUstSandiklarLoading.set(false);
    }
    this.ozelProjeleriYukle();
    this.bagimsizFormOpen.set(true);
  }

  bagimsizSandikKaydet(): void {
    if ([2, 4, 5].includes(this.ozelForm.tur)
      && !this.secilenBilgiKaynakSandikId()
      && !this.ozelManuelDetayGirisi()) {
      this.toastService.warning('Projeden bir sandık seçin veya “Elle gir” seçeneğini işaretleyin.');
      return;
    }
    if (this.ozelForm.tur === 3 && !this.ozelForm.icSandikSablonId && !this.ozelManuelDetayGirisi()) {
      this.toastService.warning('Kayıtlı bir iç sandık tipi seçin veya “Elle gir” seçeneğini işaretleyin.');
      return;
    }
    if (!this.ozelForm.projeId || !this.ozelForm.ad?.trim() || !this.ozelForm.talimatVeren.trim()
      || (this.ozelForm.tur === 3 && !this.ozelForm.ustKaynakSandikId)
      || this.ozelForm.adet <= 0
      || (this.ozelForm.boy ?? 0) <= 0 || (this.ozelForm.en ?? 0) <= 0 || (this.ozelForm.yukseklik ?? 0) <= 0) {
      this.toastService.warning('Proje, sandık adı, tipi, adet, ölçüler ve isteyen kişi zorunludur. İç sandıkta dış sandık da seçilmelidir.');
      return;
    }
    if (this.bagimsizSaving()) return;
    this.bagimsizSaving.set(true);
    const request: AmbalajOzelSandikKaydetRequest = {
      ...this.ozelForm,
      gerekce: this.formGerekcesi.trim(),
      kaynakSandikId: this.ozelForm.tur === 2 ? this.ozelForm.kaynakSandikId : undefined,
    };
    const operation = this.editingBagimsizSandikId()
      ? this.ambalajService.bagimsizSandikGuncelle(this.editingBagimsizSandikId()!, request)
      : this.ambalajService.bagimsizSandikEkle(request);
    operation.pipe(finalize(() => this.bagimsizSaving.set(false))).subscribe(result => {
        if (this.onayaAlindiysaBildir(result)) return;
      if (result.isSuccess) {
        this.toastService.success(this.editingBagimsizSandikId() ? 'Sandık güncellendi.' : 'Sandık eklendi.');
        this.bagimsizFormOpen.set(false);
        this.bagimsizSandiklariYukle();
        return;
      }
      this.toastService.error(result.error ?? 'Sandık kaydedilemedi.');
    });
  }

  ozelTurDegisti(tur: OzelSandikTur): void {
    if (this.ozelBaglantiKilitli()) return;
    this.ozelForm.tur = tur;
    this.ozelForm.icSandikSablonId = undefined;
    this.secilenOzelSablonId = undefined;
    this.ozelProjeArama.set('');
    this.ozelProjeSeciciAcik.set(false);
    this.ozelForm.projeId = 0;
    this.ozelForm.kaynakSandikId = undefined;
    this.secilenBilgiKaynakSandikId.set(undefined);
    this.ozelForm.ustKaynakSandikId = undefined;
    this.ozelUstSandiklar.set([]);
    this.ozelUstSandiklarLoading.set(false);
    this.ozelSandikYuklemeKimligi++;
    this.ozelManuelDetayGirisi.set(false);
    this.ozelDetayAlanlariniTemizle();
    this.ozelProjeleriYukle();
  }

  ozelProjeDegisti(projeId: number, secimiTemizle = true): void {
    this.ozelForm.projeId = Number(projeId);
    if (secimiTemizle) {
      this.ozelForm.kaynakSandikId = undefined;
      this.secilenBilgiKaynakSandikId.set(undefined);
      this.ozelForm.ustKaynakSandikId = undefined;
      this.ozelForm.icSandikSablonId = undefined;
      this.secilenOzelSablonId = undefined;
      this.ozelManuelDetayGirisi.set(false);
      this.ozelDetayAlanlariniTemizle();
    }
    this.ozelUstSandiklar.set([]);
    const yuklemeKimligi = ++this.ozelSandikYuklemeKimligi;
    this.ozelUstSandiklarLoading.set(false);
    if (!this.ozelForm.projeId || ![2, 3, 4, 5].includes(this.ozelForm.tur)) return;
    const sandiklar = this.ozelForm.tur === 2
      ? this.ambalajService.getIlaveSandikAdaylari(this.ozelForm.projeId, this.editingBagimsizSandikId())
      : this.ambalajService.getProjeSandikSecenekleri(this.ozelForm.projeId);
    this.ozelUstSandiklarLoading.set(true);
    sandiklar
      .pipe(finalize(() => {
        if (yuklemeKimligi === this.ozelSandikYuklemeKimligi) this.ozelUstSandiklarLoading.set(false);
      }))
      .subscribe(result => {
        if (this.onayaAlindiysaBildir(result)) return;
        if (yuklemeKimligi !== this.ozelSandikYuklemeKimligi) return;
        if (result.isSuccess) this.ozelUstSandiklar.set(result.value ?? []);
        else this.toastService.error(result.error ?? 'Projenin sandıkları yüklenemedi.');
      });
  }

  ozelKaynakSandikDegisti(sandikId?: number): void {
    if (this.ozelBaglantiKilitli()) return;
    const kaynakSandikId = sandikId ? Number(sandikId) : undefined;
    this.secilenBilgiKaynakSandikId.set(kaynakSandikId);
    this.ozelForm.kaynakSandikId = this.ozelForm.tur === 2 ? kaynakSandikId : undefined;
    const sandik = this.ozelUstSandiklar().find(item => item.id === kaynakSandikId);
    this.ozelManuelDetayGirisi.set(false);
    this.ozelDetayAlanlariniTemizle();
    if (!sandik) return;
    this.ozelForm.sandikNo = sandik.sandikNo;
    this.ozelForm.ad = sandik.ad ?? '';
    this.ozelForm.boy = sandik.boy ?? 0;
    this.ozelForm.en = sandik.en ?? 0;
    this.ozelForm.yukseklik = sandik.yukseklik ?? 0;
    const kaynakTipi = this.sandikTipleri.find(tip => tip === sandik.sandikTipi);
    if (kaynakTipi) this.ozelForm.sandikTipi = kaynakTipi;
  }

  /**
   * Seçilen kaynak sandığın tipi; özel sandık yapısı listesinde yoksa (ör. Kafes) yine gösterilir. "İç Sandık
   * Katlanır" yalnız iç sandık türünde listelenir.
   */
  ozelYapiSecenekleri(): SandikTipi[] {
    const secenekler = turunSandikTipleri(this.ozelSandikTipleri, this.ozelForm.tur);
    return secenekler.includes(this.ozelForm.sandikTipi)
      ? secenekler
      : [this.ozelForm.sandikTipi, ...secenekler];
  }

  ozelUstKaynakSandikDegisti(sandikId?: number): void {
    if (this.ozelBaglantiKilitli()) return;
    this.ozelForm.ustKaynakSandikId = sandikId ? Number(sandikId) : undefined;
    if (this.ozelForm.ustKaynakSandikId) return;
    this.ozelForm.icSandikSablonId = undefined;
    this.secilenOzelSablonId = undefined;
    this.ozelManuelDetayGirisi.set(false);
    this.ozelDetayAlanlariniTemizle();
  }

  ozelManuelDetayGirisiDegisti(manuel: boolean): void {
    if (this.ozelBaglantiKilitli()) return;
    this.ozelManuelDetayGirisi.set(!!manuel);
    if ([2, 4, 5].includes(this.ozelForm.tur)) {
      this.ozelForm.kaynakSandikId = undefined;
      this.secilenBilgiKaynakSandikId.set(undefined);
    }
    if (this.ozelForm.tur === 3) {
      this.ozelForm.icSandikSablonId = undefined;
      this.secilenOzelSablonId = undefined;
    }
    this.ozelDetayAlanlariniTemizle();
  }

  ozelDetayFormuGoster(): boolean {
    if (!this.ozelForm.projeId) return false;
    if (this.editingBagimsizSandikId()) return true;
    if ([2, 4, 5].includes(this.ozelForm.tur)) {
      return this.ozelManuelDetayGirisi() || !!this.secilenBilgiKaynakSandikId();
    }
    if (this.ozelForm.tur === 3) {
      return !!this.ozelForm.ustKaynakSandikId
        && (this.ozelManuelDetayGirisi() || !!this.ozelForm.icSandikSablonId);
    }
    return false;
  }

  ozelBaglantiKilitli(): boolean {
    return this.editingBagimsizSandikId() !== null;
  }

  ozelProjeSeciciyiAcKapat(): void {
    if (this.ozelBaglantiKilitli()) return;
    const acilacak = !this.ozelProjeSeciciAcik();
    if (acilacak) {
      this.ozelProjeArama.set('');
      this.ozelProjeleriYukle();
    }
    this.ozelProjeSeciciAcik.set(acilacak);
  }

  ozelProjeSeciciyiKapat(): void {
    this.ozelProjeSeciciAcik.set(false);
  }

  ozelProjeSec(projeId: number): void {
    if (this.ozelBaglantiKilitli()) return;
    this.ozelProjeDegisti(projeId);
    this.ozelProjeArama.set('');
    this.ozelProjeSeciciyiKapat();
  }

  secilenOzelProjeEtiketi(): string {
    const proje = this.ozelProjeler().find(item => item.id === this.ozelForm.projeId);
    return proje ? `${proje.projeNo} · ${proje.musteri || '-'}` : 'Proje seçin';
  }

  ozelProjeAramasiDegisti(value: string): void {
    this.ozelProjeArama.set(value);
    this.ozelProjeleriYukle(value);
  }

  private ozelProjeleriYukle(arama = this.ozelProjeArama()): void {
    const projeTipiId = this.ozelForm.tur === 4 ? 2 : this.ozelForm.tur === 5 ? 3 : 1;
    this.ozelProjelerLoading.set(true);
    this.ozelProjeAramaIstekleri.next({
      arama: arama.trim(),
      projeTipiId,
      includeIds: this.ozelForm.projeId ? [this.ozelForm.projeId] : [],
    });
  }

  talepEdenKullanicilariniYukle(): void {
    this.talepEdenKullanicilariHatasi.set(null);
    this.talepEdenKullanicilariLoading.set(true);
    this.ambalajService.getTalepEdenKullanicilar()
      .pipe(finalize(() => this.talepEdenKullanicilariLoading.set(false)))
      .subscribe(result => {
        if (this.onayaAlindiysaBildir(result)) return;
        if (result.isSuccess) {
          this.talepEdenKullanicilari.set(result.value ?? []);
          this.talepEdenSeciminiKayitlaEslestir();
          return;
        }
        const hata = result.error ?? 'Sistem kullanıcıları yüklenemedi.';
        this.talepEdenKullanicilari.set([]);
        this.talepEdenKullanicilariHatasi.set(hata);
        this.toastService.error(hata);
      });
  }

  talepEdenKullaniciDegisti(kullaniciId?: number): void {
    const id = kullaniciId ? Number(kullaniciId) : undefined;
    this.secilenTalepEdenKullaniciId.set(id);
    this.ozelForm.talimatVeren = this.talepEdenKullanicilari()
      .find(kullanici => kullanici.id === id)?.adSoyad ?? '';
  }

  talepEdenManuelGirisiDegisti(manuel: boolean): void {
    this.talepEdenManuelGirisi.set(!!manuel);
    this.secilenTalepEdenKullaniciId.set(undefined);
    this.ozelForm.talimatVeren = '';
  }

  private talepEdenSeciminiKayitlaEslestir(): void {
    const kayitliAd = this.ozelForm.talimatVeren?.trim();
    if (!kayitliAd) {
      this.secilenTalepEdenKullaniciId.set(undefined);
      return;
    }

    const kullanici = this.talepEdenKullanicilari().find(item =>
      item.adSoyad.toLocaleLowerCase('tr-TR') === kayitliAd.toLocaleLowerCase('tr-TR'));
    this.secilenTalepEdenKullaniciId.set(kullanici?.id);
    this.talepEdenManuelGirisi.set(!kullanici);
    if (kullanici) this.ozelForm.talimatVeren = kullanici.adSoyad;
  }

  async bagimsizSandikSil(sandik: AmbalajBagimsizSandikDto): Promise<void> {
    const gerekce = await this.sandikSilmeOnayi(sandik.sandikNo);
    if (gerekce === null) return;
    this.ambalajService.bagimsizSandikSil(sandik.id, gerekce).subscribe(result => {
      if (this.onayaAlindiysaBildir(result)) return;
      if (result.isSuccess) {
        this.toastService.success('Sandık silindi.');
        this.bagimsizSandiklariYukle();
      } else this.toastService.error(result.error ?? 'Sandık silinemedi.');
    });
  }

  ozelRaporIndir(tur: OzelSandikTur): void {
    if (this.ozelRaporDownloading() !== null) return;
    if (this.ozelRaporAdedi(tur) === 0) {
      this.toastService.warning(`${this.ozelTurMetni(tur)} raporunda kayıt bulunamadı.`);
      return;
    }
    this.ozelRaporDownloading.set(tur);
    this.ambalajService.ozelSandikRaporuIndir(tur)
      .pipe(finalize(() => this.ozelRaporDownloading.set(null)))
      .subscribe({
        next: blob => {
          dosyayiKaydet(blob, `${this.ozelTurMetni(tur).replaceAll(' ', '_')}_Raporu.pdf`);
        },
        error: () => this.toastService.error('PDF raporu oluşturulamadı.'),
      });
  }

  ozelUretimFormuIndir(sandik: AmbalajBagimsizSandikDto): void {
    if (this.ozelUretimFormuDownloading() !== null) return;
    if (!sandik.projeId) {
      this.toastService.warning('Üretim formu için proje seçilmelidir.');
      return;
    }

    this.ozelUretimFormuDownloading.set(sandik.id);
    this.ambalajService.ozelSandikUretimFormuIndir(sandik.tur, sandik.projeId)
      .pipe(finalize(() => this.ozelUretimFormuDownloading.set(null)))
      .subscribe({
        next: blob => {
          dosyayiKaydet(blob, `${sandik.projeNo || 'Proje'}_${this.ozelTurMetni(sandik.tur).replaceAll(' ', '_')}_UretimFormu.pdf`);
        },
        error: () => this.toastService.error('Üretim formu oluşturulamadı.'),
      });
  }

  ozelRaporAdedi(tur: OzelSandikTur): number {
    return this.bagimsizFiltreOzeti().turOzetleri.find(ozet => ozet.tur === tur)?.toplamSandikAdedi ?? 0;
  }

  ozelRaporHacmi(tur: OzelSandikTur): number | null {
    return this.bagimsizFiltreOzeti().turOzetleri.find(ozet => ozet.tur === tur)?.toplamHacimM3 ?? null;
  }

  private ozelTurMetni(tur: OzelSandikTur): string {
    return tur === 4 ? 'Saha Sandık' : tur === 5 ? 'Yedek Sandık' : tur === 2 ? 'İlave Sandık' : 'İç Sandık';
  }

  loadProjects(includeSummary = true): void {
    this.projeListeIstekleri.next(includeSummary);
  }

  projeYolu(proje: AmbalajProjeOzetDto): string[] {
    return [projeTipiBaglami(proje.projeTipiId).yonetimRotasi, proje.projeId.toString()];
  }

  planAc(proje: AmbalajProjeOzetDto): void {
    this.planGrup.set(this.kuyrukGrubu());
    this.planOpen.set(true);
    this.planLoading.set(true);
    this.plan.set(null);
    this.sunucuPlani = null;
    this.kalemFormOpen.set(false);
    this.icFormKaynakSandikId.set(null);
    this.ambalajService.getPlan(proje.projeId, this.kaynakProjeTipiId(), this.planGrup())
      .pipe(finalize(() => this.planLoading.set(false)))
      .subscribe(result => {
        if (this.onayaAlindiysaBildir(result)) return;
        if (result.isSuccess && result.value) {
          this.planYuklendi(result.value);
          return;
        }
        this.toastService.error(result.error ?? 'Üretim planı yüklenemedi.');
      });
  }

  planKapat(): void {
    this.planOpen.set(false);
    this.plan.set(null);
    this.sunucuPlani = null;
    this.kalemFormOpen.set(false);
    this.icFormKaynakSandikId.set(null);
  }

  /** Satırdaki "İç sandık ekle": formu açar/kapatır; talep eden listesi yoksa yeniden yüklenir. */
  icSandikFormunuAcKapat(kalem: AmbalajUretimKalemDto): void {
    if (!kalem.kaynakSandikId) return;
    if (this.icFormKaynakSandikId() === kalem.kaynakSandikId) {
      this.icFormKaynakSandikId.set(null);
      return;
    }
    if (!this.talepEdenKullanicilariLoading()
      && (this.talepEdenKullanicilariHatasi() || this.talepEdenKullanicilari().length === 0)) {
      this.talepEdenKullanicilariniYukle();
    }
    this.icFormKaynakSandikId.set(kalem.kaynakSandikId);
  }

  /** İç sandık kaydı uygulandı (202 değil): plan, proje sayaçları ve sonraki Özel Sandıklar listesi yenilenir. */
  icSandikEklendi(): void {
    const plan = this.plan();
    this.icFormKaynakSandikId.set(null);
    this.bagimsizListeYuklendi = false;
    if (plan) this.planYenile(plan.projeId);
    this.loadProjects();
  }

  /**
   * Plandaki iç sandığın Özel Sandıklar finans panelini (finansa aktar / finanstan geri al) plan penceresinin üstünde
   * açar. Sekme, arama kutusu ve Özel Sandıklar filtreleri değişmez; kayıt plan yanıtındaki iç sandıktır.
   */
  icSandikFinansPaneliniAc(sandik: AmbalajBagimsizSandikDto): void {
    this.bagimsizYasam.set(sandik);
  }

  /**
   * Finans panelinde işlem uygulandı: Özel Sandıklar sekmesindeyse liste, plan penceresi açıksa plan ve proje
   * sayaçları yenilenir; diğer durumda Özel Sandıklar listesi sonraki açılışta yeniden yüklenir.
   */
  bagimsizYasamDegisti(): void {
    if (this.bagimsizKuyruk()) this.bagimsizSandiklariYukle();
    else this.bagimsizListeYuklendi = false;
    const plan = this.plan();
    if (this.planOpen() && plan) {
      this.planYenile(plan.projeId);
      this.loadProjects();
    }
  }

  firinPartiDegistir(value: string): void {
    const grup = this.planGrup();
    this.plan.update(plan => !plan ? plan : grup === 1 ? { ...plan, firinPartiNo: value }
      : grup === 2 ? { ...plan, ilaveFirinPartiNo: value }
      : { ...plan, icSandikFirinPartiNo: value });
  }

  kaynakSecimDegistir(kalem: AmbalajUretimKalemDto, secili: boolean): void {
    if (kalem.ambalajaDahilMi === false) return;
    this.plan.update(plan => plan ? {
      ...plan,
      kalemler: plan.kalemler.map(item => item.kaynakSandikId === kalem.kaynakSandikId ? { ...item, uretimeAlindi: secili } : item),
    } : plan);
  }

  tumKaynaklariSec(secili: boolean): void {
    this.plan.update(plan => plan ? {
      ...plan,
      kalemler: plan.kalemler.map(item => item.tur === this.planGrup() && item.kaynakSandikId && item.ambalajaDahilMi !== false
        ? { ...item, uretimeAlindi: secili }
        : item),
    } : plan);
  }

  ambalajKarariKaydet(kalem: AmbalajUretimKalemDto, ambalajaDahilMi: boolean): void {
    if (!kalem.kaynakSandikId) return;
    this.ambalajKarariSaving.set(true);
    this.ambalajService.ambalajKarariKaydet(kalem.kaynakSandikId, ambalajaDahilMi, '')
      .pipe(finalize(() => this.ambalajKarariSaving.set(false)))
      .subscribe(result => {
        if (this.onayaAlindiysaBildir(result)) return;
        if (result.isSuccess && result.value) {
          this.planYuklendi(result.value);
          this.loadProjects();
          this.toastService.success(ambalajaDahilMi ? 'Sandık ambalaja dahil edildi.' : 'Sandık ambalaj kapsamından çıkarıldı.');
          return;
        }
        this.toastService.error(result.error ?? 'Ambalaj kararı kaydedilemedi.');
      });
  }

  planKaydet(formSecimi?: readonly number[]): void {
    const plan = this.plan();
    if (!plan) return;
    this.planSaving.set(true);
    const grup = this.planGrup();
    const seciliIds = plan.kalemler.filter(k => k.tur === grup && k.kaynakSandikId && k.ambalajaDahilMi !== false &&
      (formSecimi ? formSecimi.includes(k.id || -k.kaynakSandikId) : k.uretimeAlindi)).map(k => k.kaynakSandikId!);
    this.ambalajService.planKaydet(plan.projeId, this.planFirinPartiNo(plan, grup), seciliIds, grup, this.kaynakProjeTipiId(), '')
      .pipe(finalize(() => this.planSaving.set(false)))
      .subscribe(result => {
        if (this.onayaAlindiysaBildir(result)) return;
        if (result.isSuccess && result.value) {
          this.planYuklendi(result.value);
          this.firinTaslaklari[this.taslakAnahtari(plan.projeId, grup)] = this.planFirinPartiNo(result.value, grup);
          this.toastService.success('Üretim planı kaydedildi.');
          this.loadProjects();
          return;
        }
        this.toastService.error(result.error ?? 'Üretim planı kaydedilemedi.');
      });
  }

  firinPartiKaydet(proje: AmbalajProjeOzetDto): void {
    const grup = this.kuyrukGrubu();
    this.ambalajService.getPlan(proje.projeId, this.kaynakProjeTipiId(), grup).subscribe(result => {
        if (this.onayaAlindiysaBildir(result)) return;
      if (!result.isSuccess || !result.value) {
        this.toastService.error(result.error ?? 'Proje planı yüklenemedi.');
        return;
      }
      const seciliIds = result.value.kalemler.filter(k => k.tur === grup && k.uretimeAlindi && k.kaynakSandikId).map(k => k.kaynakSandikId!);
      this.ambalajService.planKaydet(proje.projeId, this.firinTaslaklari[this.taslakAnahtari(proje.projeId, grup)] ?? '', seciliIds, grup, this.kaynakProjeTipiId(), '').subscribe(saveResult => {
        if (this.onayaAlindiysaBildir(saveResult)) return;
        if (saveResult.isSuccess) {
          this.toastService.success('Fırın parti numarası kaydedildi.');
          this.loadProjects();
        } else {
          this.toastService.error(saveResult.error ?? 'Fırın parti numarası kaydedilemedi.');
        }
      });
    });
  }

  kalemFormuAc(tur: 1 | 2 | 3, kalem?: AmbalajUretimKalemDto): void {
    this.editingKalemId.set(kalem?.id ?? null);
    this.kalemForm = kalem ? {
      tur,
      ustKalemId: kalem.ustKalemId,
      icSandikSablonId: kalem.icSandikSablonId,
      uretimeAlindi: kalem.uretimeAlindi,
      sandikNo: kalem.sandikNo,
      ad: kalem.ad,
      sandikTipi: kalem.sandikTipi,
      adet: kalem.adet,
      boy: kalem.boy,
      en: kalem.en,
      yukseklik: kalem.yukseklik,
      kullanimAmaci: kalem.kullanimAmaci ?? '',
      talimatVeren: kalem.talimatVeren ?? '',
      aciklama: kalem.aciklama,
    } : this.bosKalemFormu(tur);
    this.kalemBagliSablonId.set(kalem?.icSandikSablonId);
    this.formGerekcesi = '';
    this.kalemFormOpen.set(true);
  }

  kalemKaydet(): void {
    const plan = this.plan();
    if (!plan) return;
    if (!this.kalemForm.ad?.trim() || !this.kalemForm.talimatVeren.trim() || this.kalemForm.adet <= 0
      || (this.kalemForm.boy ?? 0) <= 0 || (this.kalemForm.en ?? 0) <= 0 || (this.kalemForm.yukseklik ?? 0) <= 0) {
      this.toastService.warning('Sandık adı, tipi, adet, ölçüler ve talimat veren zorunludur.');
      return;
    }
    this.planSaving.set(true);
    const request = { ...this.kalemForm, gerekce: this.formGerekcesi.trim() };
    const operation = this.editingKalemId()
      ? this.ambalajService.kalemGuncelle(this.editingKalemId()!, request)
      : this.ambalajService.kalemEkle(plan.projeId, request);
    operation.pipe(finalize(() => this.planSaving.set(false))).subscribe(result => {
        if (this.onayaAlindiysaBildir(result)) return;
      if (result.isSuccess) {
        this.toastService.success(this.editingKalemId() ? 'Sandık güncellendi.' : 'Sandık eklendi.');
        this.kalemFormOpen.set(false);
        this.planYenile(plan.projeId);
        return;
      }
      this.toastService.error(result.error ?? 'Sandık kaydedilemedi.');
    });
  }

  async kalemSil(kalem: AmbalajUretimKalemDto): Promise<void> {
    const gerekce = await this.sandikSilmeOnayi(kalem.sandikNo);
    if (gerekce === null) return;
    this.ambalajService.kalemSil(kalem.id, gerekce).subscribe(result => {
      if (this.onayaAlindiysaBildir(result)) return;
      if (result.isSuccess) {
        this.toastService.success('Sandık silindi.');
        this.planYenile(this.plan()!.projeId);
      } else {
        this.toastService.error(result.error ?? 'Sandık silinemedi.');
      }
    });
  }

  manuelSandikEklenebilir(): boolean {
    return this.aktifKuyruk() !== 'normal';
  }

  aktifManuelTur(): 1 | 2 | 3 {
    return this.aktifKuyruk() === 'ilave' ? 2 : this.aktifKuyruk() === 'ic' ? 3 : 1;
  }

  kaynakProjeTipiId(): number | undefined {
    return this.aktifKuyruk() === 'saha' ? 2 : this.aktifKuyruk() === 'yedek' ? 3 : undefined;
  }

  icSandikSablonlariniYukle(): void {
    this.ambalajService.getIcSandikSablonlari().subscribe(result => {
        if (this.onayaAlindiysaBildir(result)) return;
      if (result.isSuccess) this.icSandikSablonlari.set(result.value ?? []);
      else this.toastService.error(result.error ?? this.t('IC_TYPES_LOAD_ERROR'));
    });
  }

  sablonuUygula(sablonId: number | undefined): void {
    this.kalemForm.icSandikSablonId = sablonId ? Number(sablonId) : undefined;
    const sablon = this.icSandikSablonlari().find(item => item.id === this.kalemForm.icSandikSablonId);
    if (!sablon) return;
    this.kalemForm.ad = sablon.ad;
    this.kalemForm.sandikTipi = sablon.sandikTipi;
    this.kalemForm.boy = sablon.boy;
    this.kalemForm.en = sablon.en;
    this.kalemForm.yukseklik = sablon.yukseklik;
  }

  ozelSablonuUygula(sablonId: number | undefined): void {
    if (this.ozelBaglantiKilitli()) return;
    this.secilenOzelSablonId = sablonId ? Number(sablonId) : undefined;
    this.ozelForm.icSandikSablonId = this.secilenOzelSablonId;
    const sablon = this.icSandikSablonlari().find(item => item.id === this.secilenOzelSablonId);
    this.ozelManuelDetayGirisi.set(false);
    this.ozelDetayAlanlariniTemizle();
    if (!sablon) return;
    this.ozelForm.ad = sablon.ad;
    this.ozelForm.sandikTipi = sablon.sandikTipi;
    this.ozelForm.boy = sablon.boy;
    this.ozelForm.en = sablon.en;
    this.ozelForm.yukseklik = sablon.yukseklik;
  }

  /** Özel Sandıklar'daki "İç sandık tipleri" paneli; açılınca kullanım sayıları güncel olsun diye liste yenilenir. */
  icSandikTipleriPaneliniAcKapat(): void {
    const acilacak = !this.icSandikTipleriPanelAcik();
    this.icSandikTipleriPanelAcik.set(acilacak);
    if (acilacak) this.icSandikSablonlariniYukle();
    else this.sablonFormunuKapat();
  }

  /** Formu yeni tip eklemek için açar; düzenlemeden kalan değerler taşınmaz. */
  yeniSablonFormuAc(): void {
    if (this.duzenlenenSablonId() !== null) {
      this.duzenlenenSablonId.set(null);
      this.sablonForm = this.bosSablonFormu();
    }
    this.sablonFormOpen.set(true);
  }

  /** Proje planındaki "Tip kaydet" düğmesi: yeni tip formunu açar/kapatır. */
  yeniSablonFormunuAcKapat(): void {
    if (this.sablonFormOpen()) this.sablonFormunuKapat();
    else this.yeniSablonFormuAc();
  }

  sablonuDuzenle(sablon: AmbalajIcSandikSablonDto): void {
    this.duzenlenenSablonId.set(sablon.id);
    this.sablonForm = {
      ad: sablon.ad,
      sandikTipi: sablon.sandikTipi,
      boy: sablon.boy,
      en: sablon.en,
      yukseklik: sablon.yukseklik,
    };
    this.sablonFormOpen.set(true);
  }

  sablonFormunuKapat(): void {
    this.sablonFormOpen.set(false);
    if (this.duzenlenenSablonId() === null) return;
    this.duzenlenenSablonId.set(null);
    this.sablonForm = this.bosSablonFormu();
  }

  sablonKaydet(): void {
    const duzenlenenId = this.duzenlenenSablonId();
    const olcuEksik = (this.sablonForm.boy ?? 0) <= 0 || (this.sablonForm.en ?? 0) <= 0 || (this.sablonForm.yukseklik ?? 0) <= 0;
    if (!this.sablonForm.ad.trim() || olcuEksik) {
      this.toastService.warning(this.t('IC_TYPE_REQUIRED'));
      return;
    }
    if (this.sablonSaving()) return;
    const islem = duzenlenenId === null
      ? this.ambalajService.icSandikSablonuEkle(this.sablonForm)
      : this.ambalajService.icSandikSablonuGuncelle(duzenlenenId, {
          ...this.sablonForm,
          // Sunucu decimal bekler; doğrulamadan geçen formda ölçüler doludur.
          boy: this.sablonForm.boy ?? 0, en: this.sablonForm.en ?? 0, yukseklik: this.sablonForm.yukseklik ?? 0
        });
    this.sablonSaving.set(true);
    islem
      .pipe(finalize(() => this.sablonSaving.set(false)))
      .subscribe(result => {
        if (this.onayaAlindiysaBildir(result)) return;
        if (result.isSuccess) {
          this.toastService.success(this.t(duzenlenenId === null ? 'IC_TYPE_SAVED' : 'IC_TYPE_UPDATED'));
          this.duzenlenenSablonId.set(null);
          this.sablonForm = this.bosSablonFormu();
          this.sablonFormOpen.set(false);
          this.icSandikSablonlariniYukle();
        } else this.toastService.error(result.error ?? this.t('IC_TYPE_SAVE_ERROR'));
      });
  }

  /** Pasife al / aktif et. Pasif tip yeni kayda atanamaz; bağlı kayıtlar korunur (sunucu kuralı). */
  sablonDurumuDegistir(sablon: AmbalajIcSandikSablonDto): void {
    if (this.sablonDurumuKaydediliyor() !== null) return;
    const aktif = !sablon.aktif;
    this.sablonDurumuKaydediliyor.set(sablon.id);
    this.ambalajService.icSandikSablonuDurumu(sablon.id, aktif)
      .pipe(finalize(() => this.sablonDurumuKaydediliyor.set(null)))
      .subscribe(result => {
        if (this.onayaAlindiysaBildir(result)) return;
        if (!result.isSuccess) {
          this.toastService.error(result.error ?? this.t('IC_TYPE_STATUS_ERROR'));
          return;
        }
        this.toastService.success(this.t(aktif ? 'IC_TYPE_ACTIVATED' : 'IC_TYPE_DEACTIVATED'));
        const guncel = result.value;
        if (guncel) this.icSandikSablonlari.update(items => items.map(item => item.id === guncel.id ? guncel : item));
        else this.icSandikSablonlariniYukle();
      });
  }

  async sablonSil(sablon: AmbalajIcSandikSablonDto): Promise<void> {
    const onay = await this.confirmService.ask({
      title: this.t('IC_TYPE_DELETE_TITLE'),
      // Mesaj HTML olarak işlenir; kullanıcı verisi (tip adı) duzMetin ile kaçışlanır.
      message: this.t('IC_TYPE_DELETE_MESSAGE').replace('{ad}', `<strong>${duzMetin(sablon.ad)}</strong>`),
      confirmText: this.t('IC_TYPE_DELETE_CONFIRM'),
      cancelText: this.t('IC_TYPE_CANCEL'),
      type: 'danger'
    });
    if (!onay) return;
    this.ambalajService.icSandikSablonuSil(sablon.id).subscribe(result => {
      if (this.onayaAlindiysaBildir(result)) return;
      if (result.isSuccess) {
        this.icSandikSablonlari.update(items => items.filter(item => item.id !== sablon.id));
        if (this.duzenlenenSablonId() === sablon.id) this.sablonFormunuKapat();
        this.toastService.success(this.t('IC_TYPE_DELETED'));
        return;
      }
      this.toastService.error(result.error ?? this.t('IC_TYPE_DELETE_ERROR'));
      // Ör. 409 (tip bu arada kullanıma girdi): kullanım sayısı ve düğmeler güncellensin.
      this.icSandikSablonlariniYukle();
    });
  }

  uretimFormuIndir(proje: AmbalajProjeOzetDto, tur: number | null = this.kuyrukGrubu()): void {
    if (this.downloadingProjectId() !== null) return;
    this.downloadingProjectId.set(proje.projeId);
    if (tur === 3) {
      this.pdfDosyasiniIndir(proje, tur);
      return;
    }

    this.ambalajService.getPlan(proje.projeId, proje.projeTipiId, tur as AmbalajGrup | null ?? undefined)
      .subscribe(result => {
        if (this.onayaAlindiysaBildir(result)) return;
        if (!result.isSuccess || !result.value) {
          this.downloadingProjectId.set(null);
          this.toastService.error(result.error ?? 'Ambalaj kararları kontrol edilemedi.');
          return;
        }

        const kararsizKalemler = this.kararsizAmbalajKalemleri(result.value.kalemler, tur);
        if (kararsizKalemler.length > 0) {
          this.downloadingProjectId.set(null);
          this.pdfUyari.set({ proje, tur, kalemler: kararsizKalemler });
          return;
        }

        this.pdfDosyasiniIndir(proje, tur);
      });
  }

  pdfKarariUygula(ambalajaDahilMi: boolean): void {
    const uyari = this.pdfUyari();
    if (!uyari) return;
    this.ambalajKarariSaving.set(true);
    forkJoin(uyari.kalemler.map(kalem => this.ambalajService.ambalajKarariKaydet(kalem.kaynakSandikId!, ambalajaDahilMi, '')))
      .pipe(finalize(() => this.ambalajKarariSaving.set(false)))
      .subscribe({
        next: results => {
          const hata = results.find(result => !result.isSuccess);
          if (hata) {
            this.toastService.error(hata.error ?? 'Ambalaj kararları kaydedilemedi.');
            return;
          }
          // Onaya alınan karar henüz uygulanmadı; form kararsız kalemlerle indirilmez.
          if (results.some(result => onayaAlindi(result))) {
            this.toastService.info('Ambalaj kararları onaya gönderildi; üretim formu onaydan sonra indirilebilir.');
            this.pdfUyari.set(null);
            this.loadProjects();
            return;
          }
          this.pdfUyari.set(null);
          this.loadProjects();
          this.downloadingProjectId.set(uyari.proje.projeId);
          this.pdfDosyasiniIndir(uyari.proje, uyari.tur);
        },
        error: () => this.toastService.error('Ambalaj kararları kaydedilemedi.'),
      });
  }

  /** 202: istek onaya gönderildi, işlem henüz uygulanmadı; uygulanmış sonucun akışı çalıştırılmaz. */
  private onayaAlindiysaBildir(sonuc: ApiResult<unknown>): boolean {
    if (!onayaAlindi(sonuc)) return false;
    this.toastService.info('İşlem onay bekliyor.');
    return true;
  }

  /** Silme onayı; onaylanırsa gerekçe (boş olabilir), vazgeçilirse null döner. */
  private sandikSilmeOnayi(sandikNo: string): Promise<string | null> {
    return this.confirmService.askWithReason({
      reason: { label: 'Silme gerekçesi', hint: 'Forma alınmış sandıkta zorunludur; geçmişe yazılır.' },
      title: 'Sandığı Sil',
      message: `<strong>${duzMetin(sandikNo)}</strong> sandığını silmek istediğinize emin misiniz?`,
      confirmText: 'Evet, Sil',
      cancelText: 'Vazgeç',
      type: 'danger'
    });
  }

  pdfUyarisiKapat(): void {
    if (!this.ambalajKarariSaving()) this.pdfUyari.set(null);
  }

  private pdfDosyasiniIndir(proje: AmbalajProjeOzetDto, tur: number | null): void {
    this.ambalajService.uretimFormuIndir(proje.projeId, tur)
      .pipe(finalize(() => this.downloadingProjectId.set(null)))
      .subscribe({
        next: blob => {
          const turMetni = tur === 1 ? 'ProjeSandiklari' : tur === 2 ? 'IlaveSandiklar' : tur === 3 ? 'IcSandiklar' : 'TumSandiklar';
          dosyayiKaydet(blob, `${proje.fbNo || proje.projeNo}_${turMetni}_AmbalajUretimFormu.pdf`);
        },
        error: error => this.toastService.error(error?.error?.message ?? 'Üretim formu oluşturulamadı.'),
      });
  }

  planRaporuIndir(): void {
    const plan = this.plan();
    const proje = this.projeler().find(item => item.projeId === plan?.projeId);
    if (!plan || !proje || this.downloadingProjectId() !== null) return;

    const tur = this.planGrup();
    const kararsizKalemler = this.kararsizAmbalajKalemleri(plan.kalemler, tur);

    if (kararsizKalemler.length > 0) {
      this.pdfUyari.set({ proje, tur, kalemler: kararsizKalemler });
      return;
    }

    this.downloadingProjectId.set(proje.projeId);
    this.pdfDosyasiniIndir(proje, tur);
  }

  private kararsizAmbalajKalemleri(kalemler: AmbalajUretimKalemDto[], tur: number | null): AmbalajUretimKalemDto[] {
    return kalemler.filter(kalem => kalem.kaynakSandikId
      && kalem.uretimeAlindi
      && kalem.ambalajKarariOneriliyor
      && kalem.ambalajaDahilMi === null
      && (!tur || kalem.tur === tur));
  }

  kuyrukGrubu(): AmbalajGrup {
    const kuyruk = this.aktifKuyruk();
    return kuyruk === 'ilave' ? 2 : kuyruk === 'ic' ? 3 : 1;
  }

  kuyrukBasligi(): string {
    return ({ normal: 'Normal Projeler', tamamlanan: 'Üretimi Tamamlanan', ozel: 'Özel Sandıklar', saha: 'Saha Projeleri', yedek: 'Yedek Projeleri', ilave: 'İlave Sandıklar', ic: 'İç Sandıklar' } as const)[this.aktifKuyruk()];
  }

  projeDurumId(proje: AmbalajProjeOzetDto, grup = this.kuyrukGrubu()): UretimDurumId {
    return grup === 1 ? proje.projeSandiklariDurumId : grup === 2 ? proje.ilaveSandiklarDurumId : proje.icSandiklarDurumId;
  }

  /** Fırın parti taslağı kayıtlı değerden farklıysa kaydet düğmesi vurgulanır (yalnız görsel ipucu). */
  firinPartiDegisti(proje: AmbalajProjeOzetDto): boolean {
    return (this.firinTaslaklari[this.taslakAnahtari(proje.projeId)] ?? '').trim() !== this.projeFirinPartiNo(proje).trim();
  }

  projeFirinPartiNo(proje: AmbalajProjeOzetDto, grup = this.kuyrukGrubu()): string {
    return (grup === 1 ? proje.firinPartiNo : grup === 2 ? proje.ilaveFirinPartiNo : proje.icSandikFirinPartiNo) ?? '';
  }

  projeSandikSayisi(proje: AmbalajProjeOzetDto): number {
    const grup = this.kuyrukGrubu();
    return grup === 1 ? proje.projeSandikSayisi : grup === 2 ? proje.ilaveSandikSayisi : proje.icSandikSayisi;
  }

  projeHacmi(proje: AmbalajProjeOzetDto): number | null {
    const grup = this.kuyrukGrubu();
    return grup === 1 ? proje.projeSandiklariHacimM3 : grup === 2 ? proje.ilaveSandiklarHacimM3 : proje.icSandiklarHacimM3;
  }

  durumMetni(durumId: UretimDurumId): string {
    return durumId === 1 ? 'Üretim Bekliyor' : durumId === 2 ? 'Üretimde' : 'Üretim Tamamlandı';
  }

  planFirinPartiNo(plan: AmbalajUretimPlanDto, grup = this.planGrup()): string {
    return (grup === 1 ? plan.firinPartiNo : grup === 2 ? plan.ilaveFirinPartiNo : plan.icSandikFirinPartiNo) ?? '';
  }

  planDurumId(plan: AmbalajUretimPlanDto, grup = this.planGrup()): UretimDurumId {
    return grup === 1 ? plan.projeSandiklariDurumId : grup === 2 ? plan.ilaveSandiklarDurumId : plan.icSandiklarDurumId;
  }

  planDurumDegistir(durumId: UretimDurumId): void {
    const grup = this.planGrup();
    this.plan.update(plan => !plan ? plan : grup === 1 ? { ...plan, projeSandiklariDurumId: durumId }
      : grup === 2 ? { ...plan, ilaveSandiklarDurumId: durumId }
      : { ...plan, icSandiklarDurumId: durumId });
  }

  private planYenile(projeId: number): void {
    this.ambalajService.getPlan(projeId, this.kaynakProjeTipiId(), this.planGrup()).subscribe(result => {
        if (this.onayaAlindiysaBildir(result)) return;
      if (result.isSuccess && result.value) this.planYuklendi(result.value);
      else this.toastService.error(result.error ?? 'Üretim planı yenilenemedi.');
    });
  }

  private bosKalemFormu(tur: 1 | 2 | 3 = 2): AmbalajKalemKaydetRequest {
    return { tur, uretimeAlindi: true, sandikNo: '', sandikTipi: 'Ahşap Kapalı', adet: 1, boy: 0, en: 0, yukseklik: 0, kullanimAmaci: '', talimatVeren: '' };
  }

  private bosOzelSandikFormu(tur: OzelSandikTur = 2): AmbalajOzelSandikKaydetRequest {
    return { tur, projeId: 0, uretimeAlindi: true, sandikNo: '', sandikTipi: 'Kontrplak Sandık', adet: 1, boy: 0, en: 0, yukseklik: 0, talimatVeren: '' };
  }

  private ozelDetayAlanlariniTemizle(): void {
    this.ozelForm.sandikNo = '';
    this.ozelForm.ad = '';
    this.ozelForm.sandikTipi = 'Kontrplak Sandık';
    this.ozelForm.adet = 1;
    this.ozelForm.boy = 0;
    this.ozelForm.en = 0;
    this.ozelForm.yukseklik = 0;
  }

  private bosSablonFormu(): AmbalajIcSandikSablonKaydetRequest {
    return { ad: '', sandikTipi: 'Ahşap Kapalı', boy: 0, en: 0, yukseklik: 0 };
  }

  taslakAnahtari(projeId: number, grup = this.kuyrukGrubu()): string {
    return `${projeId}-${grup}`;
  }

}
