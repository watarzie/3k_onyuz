import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, Subject, debounceTime, switchMap, tap } from 'rxjs';
import { BreadcrumbComponent } from '../../../shared/components/breadcrumb/breadcrumb.component';
import { ServerPagerComponent } from '../../../shared/components/server-pager/server-pager.component';
import { ToastService } from '../../../core/services/toast.service';
import { ConfirmService, duzMetin } from '../../../core/services/confirm.service';
import { PermissionService } from '../../../core/services/permission.service';
import { YuklemePlanlamaService } from '../../../core/services/yukleme-planlama.service';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { dosyaAdiBasliktan, dosyayiKaydet } from '../../../core/services/dosya-kaydet';
import {
  PaginatedList,
  PlanManuelYukKaydi,
  PlanProjeAdayi,
  PlanProjeBilgisi,
  PlanYukDurumu,
  PlanYukExcelSorunu,
  PlanYukIzni,
  PlanYukKaynagi,
  PlanYukSatiri,
  YerlesimKontrolSonucu,
  YuklemeLokasyonTercihi,
  YuklemePlanAyarlari,
  YuklemePlaniDetayi,
  YuklemePlaniTanimlari,
  YukTuru,
} from '../../../shared/models/index';
import {
  BOS_TOPLU_DUZENLEME,
  ELLE_ACIKLAMA_ENFAZLA,
  ELLE_KOD_ENFAZLA,
  ENFAZLA_YUK,
  ElleYukAlani,
  ElleYukFormu,
  IzinAlani,
  TopluIzinDuzenlemesi,
  UcDurum,
  bosElleYukFormu,
  dahilDegistir,
  duzenlenebilir,
  elleSatiriMi,
  elleGrupNumaralariniEsle,
  elleYukFormu,
  elleYukHatalari,
  elleYukProjeleriniBirak,
  elleYukuSil,
  elleYukuYaz,
  excelYukSatirlari,
  izinDegistir,
  manuelYukler,
  ortakDeger,
  sandikYukleri,
  satirAnahtari,
  sayaclariHesapla,
  secimleriKoru,
  sonrakiElleGrupNo,
  topluUygula,
  ustYukDegistir,
  ustYukSiniriGecerli,
  varsayilanaDondur,
} from '../ortak/plan-yuk-listesi';
import { PlanSecimleriComponent, YENI_PLAN_AYARLARI } from '../ortak/plan-secimleri.component';
import { KAYNAK_FARKI, YUK_DURUMU } from '../ortak/yukleme-etiketleri';
import { PlanYerlesimComponent } from './plan-yerlesim.component';

type DurumSuzgeci = 'hepsi' | PlanYukDurumu;
type UstYukTuru = 'koru' | 'bos' | 'brut' | 'deger';
type TopluAlan = keyof Omit<TopluIzinDuzenlemesi, 'ustYuk'>;
/** Yük listesinin kaynağı: seçim yok, önizleme bekleniyor, liste seçimle uyumlu ya da önizleme alınamadı. */
type ListeDurumu = 'bos' | 'yukleniyor' | 'hazir' | 'hata';

/** Yük tablosunun hazır satırı: şablon satır başına hesap yapmaz. */
interface YukGorunumu {
  satir: PlanYukSatiri;
  anahtar: string;
  /** Boy × en × yükseklik (mm); girilmemiş ölçü tire. */
  olcu: string;
  secili: boolean;
  /** Seçimleri hesap isteğiyle gönderilebilir (sandık yükü ya da elle eklenen yük). */
  duzenlenebilir: boolean;
  /** Elle eklenen yükün birimi ("Elle" rozeti). */
  elle: boolean;
  /** Excel'den yüklenen yükün birimi ("Excel" rozeti; yalnız ekran durumu, sunucuya gitmez). */
  excel: boolean;
  /** Elle yük grubunun görünen ilk birimi: grubu düzenleme ve silme düğmeleri bu satırdadır. */
  grupBasi: boolean;
  elleDondurme: boolean;
  elleUsteKonma: boolean;
  elleAltaKalma: boolean;
  elleUstYuk: boolean;
}

const TOPLU_ALANLAR: { alan: TopluAlan; satirAlani: IzinAlani | 'dahil'; ad: string }[] = [
  { alan: 'dahil', satirAlani: 'dahil', ad: 'Hesaba dahil' },
  { alan: 'dondurme', satirAlani: 'dondurulebilirMi', ad: 'Tabanda 90° döndürülebilir' },
  { alan: 'usteKonma', satirAlani: 'usteKonabilirMi', ad: 'Üstüne yük konabilir' },
  { alan: 'altaKalma', satirAlani: 'altaKalabilirMi', ad: 'Başka yükün üstüne konabilir' },
];
const UC_DURUMLAR: { deger: UcDurum; ad: string }[] = [
  { deger: 'koru', ad: 'Koru' },
  { deger: 'aktif', ad: 'Aktif' },
  { deger: 'pasif', ad: 'Pasif' },
];
const ORTAK_DEGER_METNI = { aktif: 'Şu an: hepsi açık', pasif: 'Şu an: hepsi kapalı', karisik: 'Şu an: karışık' } as const;
const UST_YUK_MESAJI = 'Üst yük sınırı sıfır veya pozitif olmalıdır.';
/** Excel yük dosyasının sınırı (sunucudaki dosya kuralıyla aynı: .xlsx, boş değil, en fazla 10 MB). */
const EXCEL_ENFAZLA_BAYT = 10 * 1024 * 1024;
const EXCEL_UZANTI_MESAJI = 'Yalnız .xlsx dosyası yüklenebilir.';
const EXCEL_BOYUT_MESAJI = 'Dosya boş olamaz ve en fazla 10 MB olabilir.';

/**
 * Yükleme simülasyonu (saha isteği 20.11.2026): tek sayfada projeler seçilir, araç ve yükleme yeri belirlenir, yük
 * listesinde hangi sandığın yükleneceği ve izinleri düzenlenir, "Hesapla" sonucu ve PDF raporları aynı sayfada verir.
 * Liste, ad ve kaydetme adımı yoktur; sunucu sonucu arka planda saklar. Yük listesi proje seçimi değiştikçe sunucudan
 * önizlemeyle gelir; kullanıcının bir sandıkta yaptığı seçim, sandık listede kaldıkça korunur. Sistemde olmayan yükler
 * (22.11.2026) "Elle yük ekle" ile listeye girer; proje seçimi değişince kaybolmaz ve her hesapta `manuelYukler` olarak
 * gönderilir, yanıttaki elle satırlar (grup numarasıyla) listeye geri yazılır. Saha isteği (4.12.2026): yükler asıl
 * olarak Excel'den toplu girilir ("Excel'den yük yükle"); dosya sunucuda denetlenir, sorun yoksa yükler elle yük olarak
 * listeye eklenir ve hemen hesaplanır, sorun varsa hiçbir şey eklenmez. Proje seçimi isteğe bağlıdır: yalnız elle/Excel
 * yükleriyle de hesaplanır.
 */
@Component({
  selector: 'app-plan-duzenle',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DecimalPipe, NgTemplateOutlet, FormsModule, BreadcrumbComponent, ServerPagerComponent, PlanSecimleriComponent, PlanYerlesimComponent],
  templateUrl: './plan-duzenle.component.html',
  styleUrls: ['../ortak/yukleme.scss', './plan-duzenle.component.scss'],
})
export class PlanDuzenleComponent implements OnInit {
  private readonly api = inject(YuklemePlanlamaService);
  private readonly toast = inject(ToastService);
  private readonly onay = inject(ConfirmService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly permissions = inject(PermissionService);
  private readonly destroyRef = inject(DestroyRef);

  readonly YUK_DURUMU = YUK_DURUMU;
  readonly KAYNAK_FARKI = KAYNAK_FARKI;
  readonly Durum = PlanYukDurumu;
  readonly Kaynak = PlanYukKaynagi;
  readonly Tercih = YuklemeLokasyonTercihi;
  readonly UC_DURUMLAR = UC_DURUMLAR;
  readonly breadcrumb = [{ label: 'Ana Kontrol Paneli', link: '/dashboard' }, { label: 'Yükleme Simülasyonu' }];

  /** Hesap, Excel önizlemesi ve elle yerleşim W ister; önizleme, şablon ve görüntüleme R ile açıktır. */
  readonly yazabilir = computed(() => this.permissions.canWrite(YETKI.YUKLEME_PLANLAMA.PLANLAR));
  readonly okuyabilir = computed(() => this.permissions.hasAccess(YETKI.YUKLEME_PLANLAMA.PLANLAR));

  /** Ekrandaki son hesap sonucu (sunucudaki kayıt); hesaplanana ya da bağlantıyla açılana kadar boştur. */
  readonly plan = signal<YuklemePlaniDetayi | null>(null);
  readonly tanimlar = signal<YuklemePlaniTanimlari | null>(null);
  /** Bağlantıyla açılan kaydın yüklenmesi. */
  readonly yukleniyor = signal(false);
  readonly hesaplaniyor = signal(false);
  /** Seçimler (proje, araç, yükleme yeri, yük seçimleri) son hesaptan farklı: yeni sonuç için "Hesapla" gerekir. */
  readonly degisti = signal(false);
  /** Elle yerleşim düzenleyicisi açık: son hesabın üstüne yazar, bu sırada seçimler değiştirilemez. */
  readonly elleDuzenleme = signal(false);
  /** Hesap sürüyor ya da elle düzenleme açık: yanıt seçimleri sessizce ezmesin diye proje seçimi de kilitlenir. */
  // Excel dosyası incelenirken de meşguldür: yanıt gelene kadar elle yerleşim açılmaz, seçimler değişmez.
  readonly mesgul = computed(() => this.hesaplaniyor() || this.elleDuzenleme() || this.excelInceleniyor());
  /** Hesabı etkileyen seçimler kilitli: W izni yok ya da ekran meşgul. */
  readonly kilitli = computed(() => !this.yazabilir() || this.mesgul());

  // ----- Seçimler -----
  readonly projeler = signal<PlanProjeBilgisi[]>([]);
  readonly projeIdleri = computed(() => this.projeler().filter((p) => p.projeId != null).map((p) => p.projeId!));
  readonly tasimaAilesiId = signal<number | null>(null);
  readonly ayarlar = signal<YuklemePlanAyarlari>(YENI_PLAN_AYARLARI);
  readonly lokasyonTercihi = signal<YuklemeLokasyonTercihi>(YuklemeLokasyonTercihi.Karisik);

  /** Ekrandaki sonucun proje kümesi seçimle aynı: hesap o kaydın üstüne yazılır (arada değiştiyse 409). */
  readonly ayniProjeKumesi = computed(() => {
    const p = this.plan();
    if (!p) return false;
    const sonuc = p.projeler.filter((x) => x.projeId != null).map((x) => x.projeId!).sort((a, b) => a - b);
    const secim = [...this.projeIdleri()].sort((a, b) => a - b);
    return sonuc.length === secim.length && sonuc.every((id, i) => id === secim[i]);
  });

  // ----- Proje tablosu (sunucuda sayfalı) -----
  readonly adayArama = signal('');
  readonly adaySayfa = signal(1);
  readonly adaylar = signal<PaginatedList<PlanProjeAdayi> | null>(null);
  readonly adayYukleniyor = signal(false);
  readonly adaySatirlari = computed(() => {
    const secili = new Set(this.projeIdleri());
    return (this.adaylar()?.items ?? []).map((aday) => ({ aday, secili: secili.has(aday.projeId) }));
  });
  private readonly adayAramaAkisi = new Subject<void>();
  /** Aday istekleri tek akıştan geçer: eski yanıt yeni aramanın ya da sayfanın sonucunu ezmez. */
  private readonly adayIstekleri = new Subject<void>();

  // ----- Yük listesi -----
  readonly satirlar = signal<PlanYukSatiri[]>([]);
  readonly listeDurumu = signal<ListeDurumu>('bos');
  /** Hesaba dahil yüklerin farklı lokasyon sayısı (sunucudan; yükleme yeri ipucu). */
  readonly farkliLokasyonSayisi = signal(0);
  /** Önizleme istekleri tek akıştan geçer: proje seçimi hızlı değişirse eski yanıt yenisini ezmez. */
  private readonly onizlemeIstekleri = new Subject<number[]>();

  readonly sayaclar = computed(() => sayaclariHesapla(this.satirlar()));
  /** Listedeki elle eklenen yük birimleri (sayaç ve süzgeç). */
  readonly elleBirimSayisi = computed(() => this.satirlar().filter(elleSatiriMi).length);
  readonly elleYukVar = computed(() => this.elleBirimSayisi() > 0);
  /** Yük bölümünün görünümü: proje seçilmemiş olsa da elle ya da Excel'den eklenen yük varsa liste görünür. */
  readonly listeGorunumu = computed<ListeDurumu>(() =>
    this.listeDurumu() === 'bos' && this.elleYukVar() ? 'hazir' : this.listeDurumu());
  readonly lokasyonIpucu = computed(() => {
    if (this.satirlar().length && this.farkliLokasyonSayisi() <= 1) {
      return 'Yükler şu an tek lokasyonda; ayrılacak başka lokasyon yok.';
    }
    return this.lokasyonTercihi() === YuklemeLokasyonTercihi.LokasyonaGoreAyri
      ? 'Her lokasyonun sandıkları ayrı araçlara dizilir; araç talep formu lokasyon başına araç sayısını verir.'
      : 'Bütün sandıklar birlikte, en az araçla dizilir.';
  });

  // ----- Süzgeç ve seçim -----
  readonly arama = signal('');
  readonly durumSuzgeci = signal<DurumSuzgeci>('hepsi');
  readonly projeSuzgeci = signal<number | 'hepsi' | 'manuel'>('hepsi');
  readonly secili = signal<ReadonlySet<string>>(new Set());
  readonly gorunenler = computed<YukGorunumu[]>(() => {
    const metin = this.arama().trim().toLocaleLowerCase('tr-TR');
    const durum = this.durumSuzgeci();
    const proje = this.projeSuzgeci();
    const secili = this.secili();
    const excelGruplari = this.excelGruplari();
    const gorulenGruplar = new Set<number>();
    return this.satirlar()
      .filter((s) =>
        (durum === 'hepsi' || s.durum === durum) &&
        (proje === 'hepsi' || (proje === 'manuel' ? s.kaynak === PlanYukKaynagi.Manuel : s.projeId === proje)) &&
        (!metin || s.kod.toLocaleLowerCase('tr-TR').includes(metin) || (s.aciklama ?? '').toLocaleLowerCase('tr-TR').includes(metin)))
      .map((s) => {
        const anahtar = satirAnahtari(s);
        const elle = elleSatiriMi(s);
        const excel = elle && excelGruplari.has(s.manuelGrupNo!);
        const grupBasi = elle && !gorulenGruplar.has(s.manuelGrupNo!);
        if (grupBasi) gorulenGruplar.add(s.manuelGrupNo!);
        return {
          satir: s,
          anahtar,
          olcu: `${s.boyMm ?? '—'} × ${s.enMm ?? '—'} × ${s.yukseklikMm ?? '—'}`,
          secili: secili.has(anahtar),
          duzenlenebilir: duzenlenebilir(s),
          elle,
          excel,
          grupBasi,
          elleDondurme: (s.elleDegisenIzinler & PlanYukIzni.Dondurme) !== 0,
          elleUsteKonma: (s.elleDegisenIzinler & PlanYukIzni.UsteKonma) !== 0,
          elleAltaKalma: (s.elleDegisenIzinler & PlanYukIzni.AltaKalma) !== 0,
          elleUstYuk: (s.elleDegisenIzinler & PlanYukIzni.UstYukSiniri) !== 0,
        };
      });
  });
  private readonly secilebilirGorunenler = computed(() => this.gorunenler().filter((g) => g.duzenlenebilir));
  readonly gorunenSeciliSayisi = computed(() => this.secilebilirGorunenler().filter((g) => g.secili).length);
  readonly hepsiSecili = computed(() => this.secilebilirGorunenler().length > 0 && this.gorunenSeciliSayisi() === this.secilebilirGorunenler().length);
  readonly sutunSayisi = computed(() => (this.yazabilir() ? 13 : 11));
  readonly bosListeMetni = computed(() => {
    if (this.satirlar().length) return 'Süzgece uyan yük yok.';
    if (this.listeDurumu() === 'yukleniyor') return 'Yük listesi yükleniyor…';
    return this.projeIdleri().length
      ? 'Seçilen projelerde sandık yok; yükleri Excel\'den ya da elle ekleyebilirsiniz.'
      : 'Henüz yük yok; proje seçin ya da yükleri Excel\'den yükleyin.';
  });

  // ----- Toplu izin penceresi -----
  readonly topluAcik = signal(false);
  readonly toplu = signal<TopluIzinDuzenlemesi>({ ...BOS_TOPLU_DUZENLEME });
  readonly topluUstYukTuru = signal<UstYukTuru>('koru');
  readonly topluUstYukKg = signal<number | null>(null);
  readonly topluAlanlar = computed(() => {
    const satirlar = this.satirlar();
    const secili = this.secili();
    const duzenleme = this.toplu();
    return TOPLU_ALANLAR.map((a) => {
      const ortak = ortakDeger(satirlar, secili, a.satirAlani);
      return { alan: a.alan, ad: a.ad, deger: duzenleme[a.alan], ortak: ortak ? ORTAK_DEGER_METNI[ortak] : '' };
    });
  });

  /** "Hesapla" neden kapalı (yoksa boş): izin, proje, yük listesi, taşıma ailesi ya da açık elle düzenleme. */
  readonly hesapEngeli = computed<string | null>(() => {
    if (!this.yazabilir()) return 'Hesaplamak için bu ekranda düzenleme yetkisi gerekir.';
    if (this.elleDuzenleme()) return 'Elle düzenleme açıkken hesaplanamaz.';
    if (this.excelInceleniyor()) return 'Excel dosyası inceleniyor…';
    // Sunucu kuralının aynası: proje seçilmeden yalnız elle ya da Excel'den eklenen yüklerle de hesaplanır.
    if (!this.projeIdleri().length && !this.elleYukVar()) return 'Proje seçin ya da yük ekleyin.';
    if (this.listeDurumu() === 'yukleniyor') return 'Yük listesi yükleniyor…';
    if (this.listeDurumu() === 'hata') return 'Yük listesi alınamadı; yeniden deneyin.';
    if (!this.tasimaAilesiId()) return 'Taşıma ailesi seçin.';
    // Sunucudaki "hesaplanacak yük yok" kuralının aynası: dahil ve ölçü/ağırlığı tam en az bir yük gerekir.
    if (this.sayaclar().hesaplanabilir === 0) return 'Hesaplanacak yük yok: dahil ve ölçüsü, ağırlığı tam en az bir yük olmalı.';
    return null;
  });

  // ----- Elle yük penceresi -----
  readonly ELLE_KOD_ENFAZLA = ELLE_KOD_ENFAZLA;
  readonly ELLE_ACIKLAMA_ENFAZLA = ELLE_ACIKLAMA_ENFAZLA;
  readonly elleAcik = signal(false);
  readonly elleForm = signal<ElleYukFormu>(bosElleYukFormu());
  /** "Ekle/Güncelle"ye basıldı: alan hataları bundan sonra gösterilir. */
  readonly elleDenendi = signal(false);
  readonly elleHatalar = computed(() => {
    const f = this.elleForm();
    const diger = this.satirlar().filter((s) => !(elleSatiriMi(s) && s.manuelGrupNo === f.grupNo)).length;
    return elleYukHatalari(f, diger);
  });
  readonly elleGorunenHatalar = computed(() => (this.elleDenendi() ? this.elleHatalar() : {}));
  /** Penceredeki proje seçenekleri: yalnız seçili projeler (sunucu başkasını kabul etmez). */
  readonly elleProjeleri = computed(() => this.projeler().filter((p) => p.projeId != null));
  /** Yük türünün hesapta ne demek olduğu. */
  readonly elleTurIpucu = computed(() => {
    switch (this.elleForm().yukTuruId) {
      case YukTuru.Sandik:
        return 'Sandık gibi dizilir: üstüne yük konabilir, başka yükün üstüne konabilir, üst yük sınırı kendi ağırlığıdır.';
      case YukTuru.Trafo:
        return 'Trafo her zaman lowbed (özel yük aracı) ile planlanır; döndürme ve istif izinleri kapalı başlar.';
      default:
        return 'Özel yükte döndürme ve istif izinleri kapalı başlar; seçilen ailede taşınamazsa aile dışı araca gider.';
    }
  });

  // ----- Excel ile toplu yük -----
  private readonly excelGirdi = viewChild<ElementRef<HTMLInputElement>>('excelGirdi');
  /** Seçilen dosya sunucuda inceleniyor. */
  readonly excelInceleniyor = signal(false);
  readonly sablonIndiriliyor = signal(false);
  /** Excel'den gelen elle yük grupları: yalnız ekran durumu ("Excel" rozeti), sunucuya gönderilmez. */
  readonly excelGruplari = signal<ReadonlySet<number>>(new Set());
  /** Son hesaptaki Excel grupları (sunucunun verdiği grup numaralarıyla); sonuç ekrana yeniden alınınca geri gelir. */
  private sonHesapExcelGruplari: ReadonlySet<number> = new Set();
  /** Sorunlu dosyanın satır numaralı sorunları (pencere açık); hiçbir yük eklenmedi. */
  readonly excelSorunlari = signal<PlanYukExcelSorunu[] | null>(null);
  /** Listede elle ya da Excel yükü varken gelen dosyanın yükleri: "yerine koy / ekle / vazgeç" sorusu açık. */
  readonly bekleyenExcel = signal<PlanManuelYukKaydi[] | null>(null);
  readonly bekleyenExcelBirimSayisi = computed(() => birimSayisi(this.bekleyenExcel() ?? []));
  /** Listedeki Excel'den gelen yük birimleri. */
  readonly excelBirimSayisi = computed(() => {
    const gruplar = this.excelGruplari();
    return this.satirlar().filter((s) => elleSatiriMi(s) && gruplar.has(s.manuelGrupNo!)).length;
  });
  /** Sayaç ve hesap metninde elle eklenenlerin adı: Excel'den gelen varsa ikisini birlikte anar. */
  readonly elleAdi = computed(() => (this.excelBirimSayisi() ? 'elle / Excel ile eklenen' : 'elle eklenen'));

  ngOnInit(): void {
    this.adayAramaAkisi.pipe(debounceTime(300), takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.adaySayfa.set(1);
      this.adaylariYukle();
    });
    this.adayIstekleri
      .pipe(
        tap(() => this.adayYukleniyor.set(true)),
        switchMap(() => this.api.projeAdaylari(this.adayArama(), this.adaySayfa(), 10)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((r) => {
        this.adayYukleniyor.set(false);
        if (r.isSuccess && r.value) this.adaylar.set(r.value);
        else this.toast.error(r.error ?? 'Projeler yüklenemedi.');
      });
    this.onizlemeIstekleri
      .pipe(
        switchMap((idler) => (idler.length ? this.api.yukOnizleme(idler) : EMPTY)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((r) => {
        if (r.isSuccess && r.value) {
          this.yukleriYerlestir(secimleriKoru(r.value.yukler, this.satirlar()), r.value.farkliLokasyonSayisi);
        } else {
          this.listeDurumu.set('hata');
          this.toast.error(r.error ?? 'Yük listesi alınamadı.');
        }
      });
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((p) => {
      const id = Number(p.get('id'));
      if (p.has('id') && Number.isInteger(id) && id > 0) this.yukle(id);
    });
    this.api.tanimlar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe((r) => {
      if (r.isSuccess && r.value) {
        this.tanimlar.set(r.value);
        if (!this.tasimaAilesiId() && r.value.tasimaAileleri.length) this.tasimaAilesiId.set(r.value.tasimaAileleri[0].id);
      } else {
        this.toast.error(r.error ?? 'Taşıma aileleri yüklenemedi.');
      }
    });
    this.adaylariYukle();
  }

  /** Bağlantıyla (`/yukleme-planlari/:id`) açılan kaydı getirir; bulunamazsa boş sayfaya döner. */
  private yukle(id: number): void {
    this.yukleniyor.set(true);
    this.api.plan(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe((r) => {
      this.yukleniyor.set(false);
      if (r.isSuccess && r.value) {
        // Kayıttaki elle yüklerin Excel'den gelip gelmediği bilinmez (ekran durumu): hepsi "Elle" görünür.
        this.sonHesapExcelGruplari = new Set();
        this.sonucuYerlestir(r.value);
      }
      else {
        this.toast.error(r.error ?? 'Simülasyon yüklenemedi.');
        if (r.statusCode === 404) this.router.navigate(['/yukleme-planlari']);
      }
    });
  }

  /** Sunucudan gelen sonucu ekrana alır: seçimler ve yük listesi sunucunun uyguladığı değerlerle güncellenir. */
  private sonucuYerlestir(p: YuklemePlaniDetayi): void {
    this.onizlemeIstekleri.next([]);
    this.plan.set(p);
    this.tasimaAilesiId.set(p.tasimaAilesiId);
    this.ayarlar.set({ ...p.ayarlar, mevcutAraclar: [], tipIdleri: [...(p.ayarlar.tipIdleri ?? [])] });
    this.lokasyonTercihi.set(
      p.lokasyonTercihi === YuklemeLokasyonTercihi.LokasyonaGoreAyri ? YuklemeLokasyonTercihi.LokasyonaGoreAyri : YuklemeLokasyonTercihi.Karisik);
    this.projeler.set([...p.projeler]);
    this.yukleriYerlestir(p.yukler, p.farkliLokasyonSayisi);
    this.excelGruplari.set(this.sonHesapExcelGruplari);
    this.degisti.set(false);
  }

  private yukleriYerlestir(satirlar: PlanYukSatiri[], farkliLokasyonSayisi: number): void {
    this.satirlar.set(satirlar);
    this.farkliLokasyonSayisi.set(farkliLokasyonSayisi);
    const anahtarlar = new Set(satirlar.map(satirAnahtari));
    this.secili.update((secili) => new Set([...secili].filter((a) => anahtarlar.has(a))));
    this.listeDurumu.set('hazir');
  }

  // ----- Projeler -----

  adaylariYukle(): void {
    this.adayIstekleri.next();
  }

  adayAramaDegisti(metin: string): void {
    this.adayArama.set(metin);
    this.adayAramaAkisi.next();
  }

  adaySayfaDegisti(sayfa: number): void {
    this.adaySayfa.set(sayfa);
    this.adaylariYukle();
  }

  /** Proje tablosunda satır: seçiliyse çıkarır, değilse ekler. */
  projeDegistir(a: PlanProjeAdayi): void {
    if (this.mesgul()) return;
    if (this.projeIdleri().includes(a.projeId)) this.projeler.update((l) => l.filter((x) => x.projeId !== a.projeId));
    else this.projeler.update((l) => [...l, { projeId: a.projeId, projeNo: a.projeNo, musteri: a.musteri, projeTipiId: a.projeTipiId }]);
    this.projelerDegisti();
  }

  /** Seçili proje etiketindeki çıkarma düğmesi. */
  projeCikar(p: PlanProjeBilgisi): void {
    if (p.projeId == null || this.mesgul()) return;
    this.projeler.update((l) => l.filter((x) => x.projeId !== p.projeId));
    this.projelerDegisti();
  }

  /**
   * Proje seçimi değişti: yük listesi sunucudan yeniden istenir; seçim boşsa çağrı atılmaz, sandıklar listeden çıkar.
   * Elle eklenen yükler kalır; projesi seçimden çıkan elle yük "Projesiz" olur ve kullanıcıya söylenir.
   */
  private projelerDegisti(): void {
    this.degisti.set(true);
    this.projeSuzgeci.set('hepsi');
    const birakilan = elleYukProjeleriniBirak(this.satirlar(), this.projeIdleri());
    if (birakilan.grupSayisi) {
      this.satirlar.set(birakilan.satirlar);
      this.toast.info(`${birakilan.grupSayisi} elle eklenen yükün projesi seçimden çıktı; yük "Projesiz" olarak listede kaldı.`);
    }
    this.yukleriIste();
  }

  yukleriIste(): void {
    const idler = this.projeIdleri();
    if (idler.length) {
      this.listeDurumu.set('yukleniyor');
    } else {
      const elleler = this.satirlar().filter(elleSatiriMi);
      this.satirlar.set(elleler);
      this.farkliLokasyonSayisi.set(0);
      const anahtarlar = new Set(elleler.map(satirAnahtari));
      this.secili.update((secili) => new Set([...secili].filter((a) => anahtarlar.has(a))));
      this.listeDurumu.set('bos');
    }
    this.onizlemeIstekleri.next(idler);
  }

  // ----- Araç ve yükleme -----

  aileDegistir(aileId: number): void {
    this.tasimaAilesiId.set(aileId);
    this.degisti.set(true);
  }

  ayarlarDegistir(ayarlar: YuklemePlanAyarlari): void {
    this.ayarlar.set(ayarlar);
    this.degisti.set(true);
  }

  lokasyonSec(tercih: YuklemeLokasyonTercihi): void {
    if (this.kilitli() || tercih === this.lokasyonTercihi()) return;
    this.lokasyonTercihi.set(tercih);
    this.degisti.set(true);
  }

  // ----- Yük seçimleri -----

  private satirGuncelle(anahtar: string, f: (s: PlanYukSatiri) => PlanYukSatiri): void {
    if (this.kilitli()) return;
    this.satirlar.update((liste) => liste.map((x) => (duzenlenebilir(x) && satirAnahtari(x) === anahtar ? f(x) : x)));
    this.degisti.set(true);
  }

  dahilDegistir(g: YukGorunumu): void {
    this.satirGuncelle(g.anahtar, (s) => dahilDegistir(s, !s.dahil));
  }

  izinDegistir(g: YukGorunumu, alan: IzinAlani): void {
    this.satirGuncelle(g.anahtar, (s) => izinDegistir(s, alan, !s[alan]));
  }

  /** Üst yük sınırı kutusu: boş "bilinmiyor" demektir; geçersiz değer reddedilir ve kutu eski değere döner. */
  ustYukDegistir(g: YukGorunumu, kutu: HTMLInputElement): void {
    const kg = sayi(kutu.value);
    if (Number.isNaN(kg) || !ustYukSiniriGecerli(kg)) {
      kutu.value = g.satir.ustYukSiniriKg?.toString() ?? '';
      this.toast.error(UST_YUK_MESAJI);
      return;
    }
    this.satirGuncelle(g.anahtar, (s) => ustYukDegistir(s, kg));
  }

  varsayilanaDondur(g: YukGorunumu): void {
    this.satirGuncelle(g.anahtar, varsayilanaDondur);
  }

  secimDegistir(g: YukGorunumu): void {
    const yeni = new Set(this.secili());
    if (yeni.has(g.anahtar)) yeni.delete(g.anahtar);
    else yeni.add(g.anahtar);
    this.secili.set(yeni);
  }

  hepsiniSec(sec: boolean): void {
    const yeni = new Set(this.secili());
    for (const g of this.secilebilirGorunenler()) {
      if (sec) yeni.add(g.anahtar);
      else yeni.delete(g.anahtar);
    }
    this.secili.set(yeni);
  }

  secimiTemizle(): void {
    this.secili.set(new Set());
  }

  // ----- Toplu izin -----

  topluAc(): void {
    if (!this.secili().size || this.kilitli()) return;
    this.toplu.set({ ...BOS_TOPLU_DUZENLEME });
    this.topluUstYukTuru.set('koru');
    this.topluUstYukKg.set(null);
    this.topluAcik.set(true);
  }

  topluAlanDegistir(alan: TopluAlan, deger: UcDurum): void {
    this.toplu.update((t) => ({ ...t, [alan]: deger }));
  }

  topluUstYukDegistir(deger: unknown): void {
    const kg = sayi(deger);
    this.topluUstYukKg.set(Number.isNaN(kg) ? null : kg);
  }

  topluUygula(): void {
    if (this.kilitli()) return;
    const tur = this.topluUstYukTuru();
    const kg = this.topluUstYukKg();
    if (tur === 'deger' && (kg === null || !ustYukSiniriGecerli(kg))) {
      this.toast.error(UST_YUK_MESAJI);
      return;
    }
    const duzenleme: TopluIzinDuzenlemesi = { ...this.toplu(), ustYuk: tur === 'deger' ? { tur, kg: kg! } : { tur } };
    this.satirlar.update((liste) => topluUygula(liste, this.secili(), duzenleme));
    this.degisti.set(true);
    this.topluAcik.set(false);
    this.toast.success(`${this.secili().size} yük güncellendi; "Hesapla" ile uygulanır.`);
  }

  // ----- Elle yük -----

  /** "Elle yük ekle": boş pencere (yük türü Sandık, adet 1). */
  elleEkle(): void {
    if (this.kilitli()) return;
    this.elleForm.set(bosElleYukFormu());
    this.elleDenendi.set(false);
    this.elleAcik.set(true);
  }

  /** Kalem ikonu: grubun bilgileriyle dolu pencere. */
  elleDuzenle(g: YukGorunumu): void {
    if (this.kilitli() || !g.elle) return;
    const form = elleYukFormu(this.satirlar(), g.satir.manuelGrupNo!);
    if (!form) return;
    this.elleForm.set(form);
    this.elleDenendi.set(false);
    this.elleAcik.set(true);
  }

  elleAlan<K extends keyof ElleYukFormu>(alan: K, deger: ElleYukFormu[K]): void {
    this.elleForm.update((f) => ({ ...f, [alan]: deger }));
  }

  /** Sayı kutusu: boş `null`, sayı değilse `NaN` (doğrulama "Sayı girin" der). */
  elleSayi(alan: Extract<ElleYukAlani, 'boyMm' | 'enMm' | 'yukseklikMm' | 'brutKg' | 'adet'>, deger: unknown): void {
    this.elleAlan(alan, sayi(deger));
  }

  elleKapat(): void {
    this.elleAcik.set(false);
  }

  /** Pencereyi doğrular ve yükü listeye yazar; hesap "Hesapla" ile yapılır. */
  elleKaydet(): void {
    if (this.kilitli()) return;
    this.elleDenendi.set(true);
    if (Object.keys(this.elleHatalar()).length) return;
    const f = this.elleForm();
    const tanim = this.tanimlar();
    const proje = this.elleProjeleri().find((p) => p.projeId === f.projeId) ?? null;
    this.satirlar.update((liste) => elleYukuYaz(liste, {
      kod: f.kod.trim(),
      aciklama: f.aciklama.trim() || null,
      yukTuruId: f.yukTuruId,
      yukTuruAdi: tanim?.yukTurleri.find((t) => t.id === f.yukTuruId)?.ad ?? '',
      boyMm: f.boyMm!,
      enMm: f.enMm!,
      yukseklikMm: f.yukseklikMm!,
      brutKg: f.brutKg!,
      adet: f.adet!,
      projeId: proje?.projeId ?? null,
      projeNo: proje?.projeNo ?? null,
      lokasyonId: f.lokasyonId,
      lokasyonAdi: tanim?.lokasyonlar.find((l) => l.id === f.lokasyonId)?.ad ?? null,
      ozelTasimaNotu: f.ozelTasimaNotu,
    }, f.grupNo));
    // Düzenlemede adet azaldıysa artık olmayan birimlerin seçimi düşer.
    const anahtarlar = new Set(this.satirlar().map(satirAnahtari));
    this.secili.update((secili) => new Set([...secili].filter((a) => anahtarlar.has(a))));
    this.degisti.set(true);
    this.elleAcik.set(false);
    this.toast.success(f.grupNo === null
      ? `Elle yük eklendi (${f.adet} adet); "Hesapla" ile hesaba girer.`
      : 'Elle yük güncellendi; "Hesapla" ile uygulanır.');
  }

  /** Çöp ikonu: grubun bütün birimleri onayla listeden çıkar. */
  async elleSil(g: YukGorunumu): Promise<void> {
    if (this.kilitli() || !g.elle) return;
    const grupNo = g.satir.manuelGrupNo!;
    const adet = this.satirlar().filter((s) => elleSatiriMi(s) && s.manuelGrupNo === grupNo).length;
    const tamam = await this.onay.ask({
      title: 'Elle yükü kaldır',
      message: adet > 1
        ? `<strong>${duzMetin(g.satir.kod)}</strong> yükünün ${adet} biriminin tamamı listeden kaldırılacak.`
        : `<strong>${duzMetin(g.satir.kod)}</strong> listeden kaldırılacak.`,
      confirmText: 'Kaldır',
      type: 'danger',
    });
    if (!tamam || this.kilitli()) return;
    this.satirlar.update((liste) => elleYukuSil(liste, grupNo));
    this.secili.update((secili) => new Set([...secili].filter((a) => !a.startsWith(`m:${grupNo}:`))));
    this.excelGruplari.update((gruplar) => new Set([...gruplar].filter((g) => g !== grupNo)));
    this.degisti.set(true);
  }

  // ----- Excel ile toplu yük -----

  /** "Şablon indir" (R): boş şablon; dosya adı sunucunun `Content-Disposition` başlığından. */
  sablonIndir(): void {
    if (this.sablonIndiriliyor()) return;
    this.sablonIndiriliyor.set(true);
    this.api.yukSablonu().subscribe({
      next: (yanit) => {
        this.sablonIndiriliyor.set(false);
        dosyayiKaydet(yanit.body!, dosyaAdiBasliktan(yanit.headers.get('Content-Disposition'), 'yukleme-yuk-sablonu.xlsx'));
      },
      error: async (hata) => {
        this.sablonIndiriliyor.set(false);
        this.toast.error(await this.api.downloadErrorMessage(hata, 'Şablon indirilemedi.'));
      },
    });
  }

  /** "Excel'den yük yükle": gizli dosya seçicisini açar. */
  excelSec(): void {
    if (this.kilitli() || this.excelInceleniyor()) return;
    this.excelSorunlari.set(null);
    this.excelGirdi()?.nativeElement.click();
  }

  /**
   * Dosya seçildi: kutu hemen sıfırlanır (aynı dosya yeniden seçilebilsin) ve dosya sunucuda incelenir. Sorun varsa
   * satır numaralı tablo açılır, hiçbir yük eklenmez; yoksa listede elle/Excel yükü varken ne yapılacağı sorulur,
   * yoksa yükler doğrudan eklenip hesaplanır.
   */
  excelSecildi(olay: Event): void {
    const girdi = olay.target as HTMLInputElement;
    const dosya = girdi.files?.[0] ?? null;
    girdi.value = '';
    if (!dosya || this.kilitli() || this.excelInceleniyor()) return;
    if (!dosya.name.toLowerCase().endsWith('.xlsx')) return this.toast.error(EXCEL_UZANTI_MESAJI);
    if (dosya.size === 0 || dosya.size > EXCEL_ENFAZLA_BAYT) return this.toast.error(EXCEL_BOYUT_MESAJI);
    this.excelInceleniyor.set(true);
    this.api.yukExcelOnizle(dosya).pipe(takeUntilDestroyed(this.destroyRef)).subscribe((r) => {
      this.excelInceleniyor.set(false);
      // 413'te gövde boştur (sunucu sınırı istek gövdesinde keser): kullanıcıya dosya kuralı söylenir.
      if (r.statusCode === 413) return this.toast.error(EXCEL_BOYUT_MESAJI);
      if (!r.isSuccess || !r.value) return this.toast.error(r.error ?? 'Dosya incelenemedi.');
      const { yukler, sorunlar } = r.value;
      if (sorunlar.length) return this.excelSorunlari.set(sorunlar);
      if (!yukler.length) return this.toast.error('Dosyada yük yok.');
      if (this.elleYukVar()) this.bekleyenExcel.set(yukler);
      else this.excelUygula(yukler, 'ekle');
    });
  }

  /** Üç seçenekli soru: listedeki elle/Excel yüklerinin yerine koy ya da ekle; vazgeçilirse hiçbir şey değişmez. */
  excelKarar(karar: 'yerine' | 'ekle' | 'vazgec'): void {
    const yukler = this.bekleyenExcel();
    this.bekleyenExcel.set(null);
    if (yukler && karar !== 'vazgec') this.excelUygula(yukler, karar);
  }

  /**
   * Excel yüklerini listeye yazar ve hemen hesaplar. "Yerine koy" listedeki bütün elle ve Excel yüklerini kaldırır;
   * sistemdeki proje sandıkları değişmez. Liste yük sınırını aşacaksa hiçbir şey eklenmez.
   */
  private excelUygula(yukler: readonly PlanManuelYukKaydi[], kip: 'yerine' | 'ekle'): void {
    if (this.kilitli()) return this.toast.error('Hesap ya da elle düzenleme sürerken yük eklenemez; yeniden deneyin.');
    const kalan = kip === 'yerine' ? this.satirlar().filter((s) => !elleSatiriMi(s)) : this.satirlar();
    const birim = birimSayisi(yukler);
    if (kalan.length + birim > ENFAZLA_YUK) {
      return this.toast.error(`Listede en fazla ${ENFAZLA_YUK} yük olabilir; dosyadaki ${birim} yük eklenmedi.`);
    }
    const ilk = sonrakiElleGrupNo(kalan);
    const tanim = this.tanimlar();
    const yeni = excelYukSatirlari(yukler, ilk, {
      yukTuru: (id) => tanim?.yukTurleri.find((t) => t.id === id)?.ad ?? '',
      lokasyon: (id) => tanim?.lokasyonlar.find((l) => l.id === id)?.ad ?? null,
    });
    const oncekiExcel = kip === 'yerine' ? [] : [...this.excelGruplari()];
    this.satirlar.set([...kalan, ...yeni]);
    this.excelGruplari.set(new Set([...oncekiExcel, ...yukler.map((_, i) => ilk + i)]));
    const anahtarlar = new Set(this.satirlar().map(satirAnahtari));
    this.secili.update((secili) => new Set([...secili].filter((a) => anahtarlar.has(a))));
    this.degisti.set(true);
    const engel = this.hesapEngeli();
    if (engel) return this.toast.warning(`Excel'den ${birim} yük eklendi; hesaplanmadı: ${engel}`);
    void this.hesapla(birim);
  }

  // ----- Hesap -----

  /**
   * Tek adımlı hesap: seçimler ve listedeki bütün sandık seçimleriyle sonuç yeniden kurulur; sayfada kalınır. Ekrandaki
   * yerleşim elle düzenlenmişse önce sorulur. `excelBirim`: hesap Excel yüklemesinin ardından başladı; bildirim hesap
   * gerçekten başlarken verilir, onayda vazgeçilirse yüklerin eklendiği ama hesaplanmadığı söylenir.
   */
  async hesapla(excelBirim: number | null = null): Promise<void> {
    if (this.hesaplaniyor()) return;
    const engel = this.hesapEngeli();
    if (engel) return this.toast.error(engel);
    const p = this.plan();
    if (p?.yerlesim?.elleDuzenlendi) {
      const tamam = await this.onay.ask({
        title: 'Yeniden hesapla',
        message: 'Yerleşim elle düzenlendi. Yeniden hesaplamak elle düzenlemeyi otomatik öneriyle değiştirir.',
        confirmText: 'Hesapla',
        type: 'warning',
      });
      if (!tamam) {
        if (excelBirim !== null) this.toast.warning(`Excel'den ${excelBirim} yük eklendi; hesaplanmadı.`);
        return;
      }
    }
    // Projesiz sonuçta küme de boştur ("aynı"): yeniden hesap aynı kayda yazılır, her seferinde yeni kayıt açılmaz.
    const ayni = p !== null && this.ayniProjeKumesi();
    // Sunucu elle grupları istekteki sırayla yeniden numaralar; Excel rozeti yanıttaki numaralara taşınır.
    const excelSonrasi = elleGrupNumaralariniEsle(this.satirlar(), this.excelGruplari());
    if (excelBirim !== null) this.toast.info(`Excel'den ${excelBirim} yük eklendi; hesaplanıyor…`);
    this.hesaplaniyor.set(true);
    this.api.planHesapla({
      planId: ayni ? p.id : null,
      beklenenRevizyonNo: ayni ? p.revizyonNo : null,
      projeIdleri: this.projeIdleri(),
      tasimaAilesiId: this.tasimaAilesiId()!,
      lokasyonTercihi: this.lokasyonTercihi(),
      ayarlar: this.ayarlar(),
      sandikYukleri: sandikYukleri(this.satirlar()),
      // Her hesapta gider (yoksa boş dizi): sunucu listeyi tek kaynak sayar, yanıttaki elle satırlar ekrana yazılır.
      manuelYukler: manuelYukler(this.satirlar()),
    }).subscribe((r) => {
      this.hesaplaniyor.set(false);
      if (r.isSuccess && r.value) {
        this.sonHesapExcelGruplari = excelSonrasi;
        this.sonucuYerlestir(r.value);
        const y = r.value.yerlesim;
        this.toast.success(y
          ? `Yerleşim hesaplandı: ${y.araclar.length} araç, ${r.value.sayaclar.yerlesemeyen} yerleşemeyen yük.`
          : 'Yerleşim hesaplandı.');
      } else {
        // 409'da yönergeyi sunucu verir (yenile ya da yeniden hesapla); istemci ayrıca cümle eklemez.
        this.toast.error(r.error ?? (r.statusCode === 409
          ? 'Sonuç arada başka biri tarafından yeniden hesaplandı; sayfayı yenileyip tekrar deneyin.'
          : 'Yerleşim hesaplanamadı.'));
      }
    });
  }

  /** Elle düzenlenen yerleşim sunucuya yazıldı. */
  elleKaydedildi(p: YuklemePlaniDetayi): void {
    this.sonucuYerlestir(p);
    this.toast.success(p.yerlesim?.sonuc === YerlesimKontrolSonucu.Uygunsuz
      ? 'Elle yerleşim uygulandı; uygunsuzluk var, raporlar taslak basılır.'
      : 'Elle yerleşim uygulandı.');
  }

  /** Seçimleri ve yük listesini son hesaba döndürür. */
  sonHesabaDon(): void {
    const p = this.plan();
    if (p && this.degisti() && !this.mesgul()) this.sonucuYerlestir(p);
  }
}

/** Elle yük gruplarının toplam birim (adet) sayısı. */
function birimSayisi(yukler: readonly PlanManuelYukKaydi[]): number {
  return yukler.reduce((toplam, y) => toplam + y.adet, 0);
}

/** Sayı kutusunun değeri: boş `null`, sayı değilse `NaN`. */
function sayi(deger: unknown): number | null {
  if (deger === null || deger === undefined || deger === '') return null;
  return Number(deger);
}
