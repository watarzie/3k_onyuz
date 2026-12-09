import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, Observable, Subject, debounceTime, defaultIfEmpty, expand, forkJoin, map, reduce, switchMap } from 'rxjs';
import { BreadcrumbComponent } from '../../../shared/components/breadcrumb/breadcrumb.component';
import { ReadOnlyBannerComponent } from '../../../shared/components/readonly-banner/readonly-banner.component';
import { ServerPagerComponent } from '../../../shared/components/server-pager/server-pager.component';
import { StatCardComponent } from '../../../shared/components/stat-card/stat-card.component';
import { IslemlerMenusuComponent } from '../../../shared/components/islemler-menusu/islemler-menusu.component';
import { GridSeferRozetiComponent } from '../../../shared/components/grid-sefer-rozeti/grid-sefer-rozeti.component';
import { ConfirmService } from '../../../core/services/confirm.service';
import { GridService } from '../../../core/services/grid.service';
import { PermissionService } from '../../../core/services/permission.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { GridDurum, ProjeTipi } from '../../../core/constants/enums';
import { PROJE_TIPI_BAGLAMLARI, projeTipiBaglami } from '../../../core/constants/proje-tipi';
import {
  GridIrsaliyeEngeli,
  GridMalKabulGecmisiDto,
  GridMalKabulHareketDto,
  GridMalKabulParams,
  GridMalKabulTuru,
  GridSahaKapsam,
  GridSahaSiralama,
  GridSahaUrunDto,
  GridSahaUrunleriDto,
  GridSahaUrunleriParams,
  GridSeferDetayi,
  GridSevkKaydi,
  ApiResult,
  PaginatedList,
} from '../../../shared/models/index';
import {
  IrsaliyeAnahtarSaglayici,
  IrsaliyePenceresiComponent,
  IrsaliyeKipi,
} from '../irsaliye-penceresi/irsaliye-penceresi.component';
import { IrsaliyeSepetiComponent } from '../irsaliye-sepeti/irsaliye-sepeti.component';
import { IrsaliyesizSevklerComponent } from '../irsaliyesiz-sevkler/irsaliyesiz-sevkler.component';
import {
  BOS_SEPET,
  IRSALIYE_SINIRI,
  TekrarAnahtari,
  IrsaliyeSepeti,
  SatirSecimi,
  engelHaritasi,
  irsaliyeGovdesi,
  irsaliyeGovdesiHatasi,
  satirSecimi,
  sepetIrsaliyesizEkle,
  sepetKayitMiktariYaz,
  sepetMiktariYaz,
  sepetSayisi,
  sepeteKayitEkle,
  sepeteSatirEkle,
  sepetiTazele,
  sepetteBulunamayanlariIsaretle,
  sepettenKayitCikar,
  sepetYeniIrsaliyesizEkle,
  sinirMetni,
  tekrarAnahtari,
  sepettenSatirCikar,
} from '../ortak/irsaliye-sepeti';

export type GridSahaSekmesi = 'urunler' | 'malKabul' | 'irsaliyesiz';

/** Ürün satırının irsaliye seçimi: kutunun durumu, ipucu ve sepette olup olmadığı. */
export interface SatirIrsaliyeGorunumu extends SatirSecimi {
  readonly secili: boolean;
  /** Kutunun ipucu: neden (çeviri), sunucunun engel metni ya da "seç". */
  readonly ipucu: string;
}

/** Mal kabul kayıtları günlere göre gruplanır (sunucu sırası korunur). */
export interface GridMalKabulGunu {
  readonly gun: string;
  readonly hareketler: GridMalKabulHareketDto[];
}

/**
 * Grid Sahası (grid-saha-gorunumu R): Grid'e gelmiş ürünler (varsayılan Grid'de bekleyenler, "Tümü" ile gelen her şey,
 * "İrsaliyesiz" ile irsaliyesiz sevk kaydı olanlar) proje tipinden bağımsız tek listede; ikinci sekmede Grid personelinin
 * mal kabul kayıtları (canlı + arşiv), üçüncüde irsaliyesiz sevk kayıtları. "Grid'e git" bağlantısı satırın proje tipinin
 * Grid modülü iznini ister, izin yoksa proje numarası düz metin kalır.
 *
 * İrsaliye (= sefer) burada oluşturulur: grid-seferleri W varsa ürün satırlarında ve irsaliyesiz kayıtlarda seçim kutusu
 * çıkar; satır yalnız proje tipinin Grid W'si varsa ve yeni sevk ya da bağlanabilir irsaliyesiz kayıt varsa seçilebilir
 * (engelde kutu kapalı, neden ipucunda). Seçimler sayfalar, süzgeçler ve sekmeler arasında korunan sepette toplanır
 * (bellekte; sayfa yenilenince boşalır). "İrsaliye oluştur" ve "Mevcut irsaliyeye ekle" pencereleri sepetin gövdesini
 * gönderir; başarıda sepet boşalır, liste yenilenir ve Grid ekranlarına haber verilir; engelde ilgili satırlar sepette
 * işaretlenir ve liste yenilenir (sunucunun yeni girebilir miktarları sepete yansır).
 */
@Component({
  selector: 'app-grid-saha',
  standalone: true,
  imports: [
    DatePipe, DecimalPipe, RouterLink, BreadcrumbComponent, ReadOnlyBannerComponent, ServerPagerComponent,
    StatCardComponent, IslemlerMenusuComponent, GridSeferRozetiComponent, IrsaliyeSepetiComponent,
    IrsaliyePenceresiComponent, IrsaliyesizSevklerComponent,
  ],
  templateUrl: './grid-saha.component.html',
  styleUrl: './grid-saha.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GridSahaComponent implements OnInit {
  private readonly gridService = inject(GridService);
  private readonly ts = inject(TranslationService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  readonly permissions = inject(PermissionService);
  readonly izin = YETKI.SANDIK;
  readonly seferIzni = YETKI.GRID_NAKLIYE;

  private readonly urunIstek = new Subject<GridSahaUrunleriParams>();
  private readonly malKabulIstek = new Subject<GridMalKabulParams>();
  private readonly aramaDegisti$ = new Subject<void>();
  private readonly mkAramaDegisti$ = new Subject<void>();

  readonly breadcrumb = [
    { label: 'Ana Kontrol Paneli', link: '/dashboard' },
    { label: 'Sandık Yönetimi', link: '/sandik-yonetimi' },
    { label: 'Grid Sahası' },
  ];
  readonly projeTipiSecenekleri = [
    { deger: null, etiket: 'GRID_SAHA.ALL_TYPES' },
    { deger: ProjeTipi.Normal, etiket: 'GRID_SAHA.TYPE_NORMAL' },
    { deger: ProjeTipi.Saha, etiket: 'GRID_SAHA.TYPE_FIELD' },
    { deger: ProjeTipi.Yedek, etiket: 'GRID_SAHA.TYPE_SPARE' },
  ] as const;
  readonly siralamaSecenekleri: ReadonlyArray<{ deger: GridSahaSiralama; etiket: string }> = [
    { deger: 'proje', etiket: 'GRID_SAHA.SORT_PROJECT' },
    { deger: 'bekleyen', etiket: 'GRID_SAHA.SORT_WAITING' },
    { deger: 'sandik', etiket: 'GRID_SAHA.SORT_CRATE' },
    { deger: 'son-mal-kabul', etiket: 'GRID_SAHA.SORT_LAST_RECEIPT' },
  ];
  readonly turSecenekleri: ReadonlyArray<{ deger: GridMalKabulTuru; etiket: string }> = [
    { deger: 'mal-kabul', etiket: 'GRID_SAHA.KIND_RECEIPT' },
    { deger: 'toplu-sevk', etiket: 'GRID_SAHA.KIND_BULK_SHIP' },
    { deger: 'hepsi', etiket: 'GRID_SAHA.KIND_ALL' },
  ];
  readonly GridDurum = GridDurum;

  readonly sekme = signal<GridSahaSekmesi>('urunler');

  // ===== Grid sahasındaki ürünler =====
  readonly urunler = signal<GridSahaUrunleriDto | null>(null);
  readonly urunYukleniyor = signal(true);
  readonly urunHata = signal('');
  readonly kapsam = signal<GridSahaKapsam>('bekleyen');
  readonly arama = signal('');
  readonly projeTipiId = signal<number | null>(null);
  readonly gridDurumuId = signal<number | null>(null);
  readonly siralama = signal<GridSahaSiralama>('proje');
  readonly azalan = signal(false);
  readonly malKabulBaslangic = signal('');
  readonly malKabulBitis = signal('');
  readonly sayfa = signal(1);
  readonly sayfaBoyutu = signal(25);

  // ===== Mal kabul kayıtları =====
  readonly malKabul = signal<GridMalKabulGecmisiDto | null>(null);
  readonly mkYukleniyor = signal(false);
  readonly mkHata = signal('');
  readonly mkTur = signal<GridMalKabulTuru>('mal-kabul');
  readonly mkBaslangic = signal('');
  readonly mkBitis = signal('');
  readonly mkPersonelId = signal<number | null>(null);
  readonly mkArama = signal('');
  readonly mkSayfa = signal(1);
  readonly mkSayfaBoyutu = signal(25);
  private mkYuklendi = false;

  // ===== İrsaliye seçim sepeti =====
  readonly sepet = signal<IrsaliyeSepeti>(BOS_SEPET);
  /** Son gönderimin engelleri (`s<cekiSatiriId>` / `k<kayitId>` → mesaj); sepette işaretlenir. */
  readonly engeller = signal<ReadonlyMap<string, string>>(new Map());
  readonly cekmeceAcik = signal(false);
  readonly pencereKipi = signal<IrsaliyeKipi | null>(null);
  /** İrsaliyesiz sevk kayıtları sekmesinin yenileme sayacı. */
  readonly irsaliyesizYenileme = signal(0);
  /**
   * İrsaliye isteğinin tekrar anahtarı (pencereden bağımsız): aynı iş (kip + kalemler + kayıtlar) aynı anahtarla gider;
   * pencere kapatılıp açılsa da, araç/şoför değişse de değişmez. Başarıda ve "sepeti temizle"de sıfırlanır; sepet
   * içeriği değişince parmak izi değiştiği için yeni anahtar üretilir.
   */
  private readonly tekrarAnahtariDurumu = signal<TekrarAnahtari | null>(null);
  /** Engel ya da sonucu bilinmeyen istekten sonra liste yenilenip sepet tazelenene kadar gönderim kapalıdır. */
  readonly listeBekleniyor = signal(false);
  /** 403 sonrası sepet sunucuya karşı denetleniyor. */
  readonly sepetDenetleniyor = signal(false);
  readonly gonderimKilitli = computed(() => this.listeBekleniyor() || this.sepetDenetleniyor());

  /** Pencereye verilen anahtar sağlayıcısı (bkz. tekrarAnahtariDurumu). */
  readonly anahtarSaglayici: IrsaliyeAnahtarSaglayici = (kip, govde) => {
    const anahtar = tekrarAnahtari(this.tekrarAnahtariDurumu(),
      { kip, kalemler: govde.kalemler, kayitIdler: govde.kayitIdler, kayitlar: govde.kayitlar },
      () => crypto.randomUUID());
    this.tekrarAnahtariDurumu.set(anahtar);
    return anahtar.anahtar;
  };

  /** Seçim, sepet ve irsaliye düğmeleri: grid-seferleri W (irsaliye uçlarının ekran izni). */
  readonly seferYazabilir = computed(() => this.permissions.canWrite(YETKI.GRID_NAKLIYE.GRID_SEFERLERI));
  /** Grid W'si olan proje tipleri; irsaliye uçları her satırın proje tipinin Grid W'sini de ister. */
  readonly yazilabilirTipler = computed<ReadonlySet<number>>(() => new Set(
    Object.values(PROJE_TIPI_BAGLAMLARI).filter(b => this.permissions.canWrite(b.yetki.gridModulu)).map(b => b.tip)));
  readonly sepetSayisi = computed(() => sepetSayisi(this.sepet()));
  /** Sepetteki ürün satırları. */
  readonly sepettekiSatirlar = computed(() => new Set(this.sepet().kalemler.map(k => k.cekiSatiriId)));
  /** Sepetteki kayıtlar: doğrudan eklenenler ve ürün satırının irsaliyesizleriyle gelenler. */
  readonly sepettekiKayitlar = computed<ReadonlySet<number>>(() => {
    const ids = new Set(this.sepet().kayitlar.map(k => k.kayitId));
    for (const k of this.sepet().kalemler) if (k.irsaliyesizEkle) k.irsaliyesizKayitIdler.forEach(id => ids.add(id));
    return ids;
  });
  /** Üst düğmelerin kapalı olma nedeni (sepet boş/hatalı/sınır aşımı) ya da null. */
  readonly sepetIslemEngeli = computed(() => irsaliyeGovdesiHatasi(irsaliyeGovdesi(this.sepet(), this.ts.currentLang())));

  readonly satirlar = computed(() => this.urunler()?.liste.items ?? []);
  /** Satır başına irsaliye seçimi (yalnız grid-seferleri W varken). */
  readonly secimler = computed<ReadonlyMap<number, SatirIrsaliyeGorunumu>>(() => {
    const harita = new Map<number, SatirIrsaliyeGorunumu>();
    if (!this.seferYazabilir()) return harita;
    const tipler = this.yazilabilirTipler();
    const sepette = this.sepettekiSatirlar();
    for (const satir of this.satirlar()) {
      const secim = satirSecimi(satir, tipler.has(satir.projeTipiId));
      const ipucu = secim.nedenAnahtari
        ? this.t(secim.nedenAnahtari)
        : secim.engel && !secim.secilebilir ? secim.engel : this.t('GRID_SAHA.IRS_SEC');
      harita.set(satir.cekiSatiriId, { ...secim, secili: sepette.has(satir.cekiSatiriId), ipucu });
    }
    return harita;
  });
  /** Sayfadaki seçilebilir satırların hepsi sepette mi / bir kısmı mı (başlıktaki "sayfayı seç" kutusu). */
  readonly sayfaSecimi = computed(() => {
    const secilebilir = [...this.secimler().values()].filter(s => s.secilebilir);
    const secili = secilebilir.filter(s => s.secili).length;
    return {
      var: secilebilir.length > 0,
      hepsi: secilebilir.length > 0 && secili === secilebilir.length,
      bazisi: secili > 0 && secili < secilebilir.length,
    };
  });
  readonly ozet = computed(() => this.urunler()?.ozet ?? null);
  readonly filtreVar = computed(() =>
    !!(this.arama().trim() || this.projeTipiId() || this.gridDurumuId() || this.malKabulBaslangic() || this.malKabulBitis()));
  readonly mkFiltreVar = computed(() =>
    !!(this.mkBaslangic() || this.mkBitis() || this.mkPersonelId() || this.mkArama().trim() || this.mkTur() !== 'mal-kabul'));
  readonly gunGruplari = computed<GridMalKabulGunu[]>(() => {
    const gruplar: GridMalKabulGunu[] = [];
    for (const hareket of this.malKabul()?.liste.items ?? []) {
      const gun = hareket.tarih.slice(0, 10);
      const son = gruplar[gruplar.length - 1];
      if (son && son.gun === gun) son.hareketler.push(hareket);
      else gruplar.push({ gun, hareketler: [hareket] });
    }
    return gruplar;
  });

  ngOnInit(): void {
    this.urunIstek
      .pipe(switchMap(params => this.gridService.getSahaUrunleri(params)), takeUntilDestroyed(this.destroyRef))
      .subscribe(res => {
        this.urunYukleniyor.set(false);
        if (res.isSuccess && res.value) {
          const deger = res.value;
          this.urunler.set(deger);
          this.urunHata.set('');
          // Sepetteki satırların sunucu değerleri (girebilir, engel, irsaliyesiz kayıtlar) tazelenir.
          this.sepet.update(sepet => sepetiTazele(sepet, deger.liste.items, this.ts.currentLang()));
          this.listeBekleniyor.set(false);
          return;
        }
        this.urunler.set(null);
        this.urunHata.set(res.error || this.t('GRID_SAHA.ERROR'));
      });
    this.malKabulIstek
      .pipe(switchMap(params => this.gridService.getMalKabulKayitlari(params)), takeUntilDestroyed(this.destroyRef))
      .subscribe(res => {
        this.mkYukleniyor.set(false);
        if (res.isSuccess && res.value) {
          this.malKabul.set(res.value);
          this.mkHata.set('');
          return;
        }
        this.malKabul.set(null);
        this.mkHata.set(res.error || this.t('GRID_SAHA.ERROR'));
      });
    this.aramaDegisti$.pipe(debounceTime(400), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.yenile());
    this.mkAramaDegisti$.pipe(debounceTime(400), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.mkYenile());
    this.yukle();
  }

  t(key: string, degerler?: Record<string, string | number>): string {
    let metin = sinirMetni(this.ts.translate(key));
    for (const [ad, deger] of Object.entries(degerler ?? {})) metin = metin.split(`{${ad}}`).join(String(deger));
    return metin;
  }

  sekmeDegistir(sekme: GridSahaSekmesi): void {
    if (this.sekme() === sekme) return;
    this.sekme.set(sekme);
    if (sekme === 'malKabul' && !this.mkYuklendi) this.mkYukle();
  }

  // ===== Grid sahasındaki ürünler =====

  urunParams(): GridSahaUrunleriParams {
    return {
      pageNumber: this.sayfa(),
      pageSize: this.sayfaBoyutu(),
      kapsam: this.kapsam(),
      arama: this.arama().trim() || undefined,
      projeTipiId: this.projeTipiId(),
      gridDurumuId: this.gridDurumuId(),
      siralama: this.siralama(),
      azalan: this.azalan(),
      malKabulBaslangic: this.malKabulBaslangic() || undefined,
      malKabulBitis: this.malKabulBitis() || undefined,
    };
  }

  yukle(): void {
    this.urunYukleniyor.set(true);
    this.urunIstek.next(this.urunParams());
  }

  /** Süzgeç değişince ilk sayfaya dönülür. */
  yenile(): void {
    this.sayfa.set(1);
    this.yukle();
  }

  kapsamDegisti(kapsam: GridSahaKapsam): void {
    if (this.kapsam() === kapsam) return;
    this.kapsam.set(kapsam);
    this.yenile();
  }

  aramaDegisti(deger: string): void {
    this.arama.set(deger);
    this.aramaDegisti$.next();
  }

  projeTipiDegisti(deger: string): void {
    this.projeTipiId.set(deger ? Number(deger) : null);
    this.yenile();
  }

  durumDegisti(deger: number | null): void {
    this.gridDurumuId.set(this.gridDurumuId() === deger ? null : deger);
    this.yenile();
  }

  /** Son mal kabul seçilince mal kabul kayıtları sekmesi gibi en yeni önce gelir; diğer alanlar artan başlar. */
  siralamaDegisti(deger: string): void {
    const siralama = this.siralamaSecenekleri.find(s => s.deger === deger)?.deger ?? 'proje';
    this.siralama.set(siralama);
    this.azalan.set(siralama === 'son-mal-kabul');
    this.yenile();
  }

  azalanDegistir(): void {
    this.azalan.update(v => !v);
    this.yenile();
  }

  malKabulTarihiDegisti(alan: 'malKabulBaslangic' | 'malKabulBitis', deger: string): void {
    (alan === 'malKabulBaslangic' ? this.malKabulBaslangic : this.malKabulBitis).set(deger);
    this.yenile();
  }

  filtreleriTemizle(): void {
    this.arama.set('');
    this.projeTipiId.set(null);
    this.gridDurumuId.set(null);
    this.malKabulBaslangic.set('');
    this.malKabulBitis.set('');
    this.yenile();
  }

  sayfaDegisti(sayfa: number): void {
    this.sayfa.set(sayfa);
    this.yukle();
  }

  sayfaBoyutuDegisti(boyut: number): void {
    this.sayfaBoyutu.set(boyut);
    this.yenile();
  }

  // ===== Mal kabul kayıtları =====

  malKabulParams(): GridMalKabulParams {
    return {
      pageNumber: this.mkSayfa(),
      pageSize: this.mkSayfaBoyutu(),
      tur: this.mkTur(),
      baslangic: this.mkBaslangic() || undefined,
      bitis: this.mkBitis() || undefined,
      personelId: this.mkPersonelId(),
      arama: this.mkArama().trim() || undefined,
    };
  }

  mkYukle(): void {
    this.mkYuklendi = true;
    this.mkYukleniyor.set(true);
    this.malKabulIstek.next(this.malKabulParams());
  }

  mkYenile(): void {
    this.mkSayfa.set(1);
    this.mkYukle();
  }

  mkTurDegisti(tur: GridMalKabulTuru): void {
    if (this.mkTur() === tur) return;
    this.mkTur.set(tur);
    this.mkYenile();
  }

  mkAramaDegisti(deger: string): void {
    this.mkArama.set(deger);
    this.mkAramaDegisti$.next();
  }

  mkTarihDegisti(alan: 'mkBaslangic' | 'mkBitis', deger: string): void {
    (alan === 'mkBaslangic' ? this.mkBaslangic : this.mkBitis).set(deger);
    this.mkYenile();
  }

  mkPersonelDegisti(deger: string): void {
    this.mkPersonelId.set(deger ? Number(deger) : null);
    this.mkYenile();
  }

  mkFiltreleriTemizle(): void {
    this.mkTur.set('mal-kabul');
    this.mkBaslangic.set('');
    this.mkBitis.set('');
    this.mkPersonelId.set(null);
    this.mkArama.set('');
    this.mkYenile();
  }

  mkSayfaDegisti(sayfa: number): void {
    this.mkSayfa.set(sayfa);
    this.mkYukle();
  }

  mkSayfaBoyutuDegisti(boyut: number): void {
    this.mkSayfaBoyutu.set(boyut);
    this.mkYenile();
  }

  // ===== İrsaliye seçimi ve sepet =====

  /** Satır kutusu; sınır aşılırsa ya da satır seçilemezse kutu DOM'da da geri alınır. */
  satirSecimDegisti(satir: GridSahaUrunDto, secili: boolean, kutu?: HTMLInputElement): void {
    if (!secili) {
      this.sepet.update(s => sepettenSatirCikar(s, satir.cekiSatiriId));
      return;
    }
    if (!this.secimler().get(satir.cekiSatiriId)?.secilebilir) {
      if (kutu) kutu.checked = false;
      return;
    }
    if (this.sepet().kalemler.length >= IRSALIYE_SINIRI.kalem) {
      if (kutu) kutu.checked = false;
      this.toast.warning(this.t('GRID_SAHA.IRS_SEPET_SINIR'));
      return;
    }
    this.sepet.update(s => sepeteSatirEkle(s, satir, this.ts.currentLang()));
  }

  /** Başlıktaki kutu: sayfadaki seçilebilir satırların hepsi sepetteyse çıkarır, değilse eksikleri ekler. */
  sayfayiSec(): void {
    const secimler = this.secimler();
    const satirlar = this.satirlar().filter(s => secimler.get(s.cekiSatiriId)?.secilebilir);
    if (this.sayfaSecimi().hepsi) {
      this.sepet.update(sepet => satirlar.reduce((s, satir) => sepettenSatirCikar(s, satir.cekiSatiriId), sepet));
      return;
    }
    const dil = this.ts.currentLang();
    let sepet = this.sepet();
    for (const satir of satirlar) {
      if (sepet.kalemler.length >= IRSALIYE_SINIRI.kalem) {
        this.toast.warning(this.t('GRID_SAHA.IRS_SEPET_SINIR'));
        break;
      }
      sepet = sepeteSatirEkle(sepet, satir, dil);
    }
    this.sepet.set(sepet);
  }

  kayitEkle(kayit: GridSevkKaydi): void {
    if (this.sepet().kayitlar.length >= IRSALIYE_SINIRI.kayit) {
      this.toast.warning(this.t('GRID_SAHA.IRS_SEPET_SINIR'));
      return;
    }
    this.sepet.update(s => sepeteKayitEkle(s, kayit));
  }

  /** Kayıt çıkarılır; ürün satırının irsaliyesizleriyle geldiyse o satırın "irsaliyesiz de ekle" seçimi kapanır. */
  kayitCikar(kayitId: number): void {
    this.sepet.update(s => {
      let sonuc = sepettenKayitCikar(s, kayitId);
      for (const k of sonuc.kalemler) {
        if (k.irsaliyesizEkle && k.irsaliyesizKayitIdler.includes(kayitId)) {
          sonuc = sepetIrsaliyesizEkle(sonuc, k.cekiSatiriId, false);
        }
      }
      return sonuc;
    });
  }

  /** Kalemin gönderilecek adedi: çekmeceden ya da İrsaliye penceresinden (tek sepet). */
  miktarDegisti(olay: { cekiSatiriId: number; metin: string }): void {
    this.sepet.update(s => sepetMiktariYaz(s, olay.cekiSatiriId, olay.metin));
  }

  /** İrsaliyesiz kayıttan gönderilecek miktar (satırla ya da listeden gelen kayıt); çekmeceden ya da pencereden. */
  kayitMiktarDegisti(olay: { kayitId: number; metin: string }): void {
    this.sepet.update(s => sepetKayitMiktariYaz(s, olay.kayitId, olay.metin));
  }

  irsaliyesizDegisti(olay: { cekiSatiriId: number; acik: boolean }): void {
    this.sepet.update(s => sepetIrsaliyesizEkle(s, olay.cekiSatiriId, olay.acik));
  }

  satirCikar(cekiSatiriId: number): void {
    this.sepet.update(s => sepettenSatirCikar(s, cekiSatiriId));
  }

  yeniIrsaliyesizEkle(cekiSatiriId: number): void {
    this.sepet.update(s => sepetYeniIrsaliyesizEkle(s, cekiSatiriId));
  }

  async sepetiTemizle(): Promise<void> {
    const onay = await this.confirm.ask({
      title: this.t('GRID_SAHA.IRS_TEMIZLE'),
      message: this.t('GRID_SAHA.IRS_TEMIZLE_ONAY', { n: this.sepetSayisi() }),
      confirmText: this.t('GRID_SAHA.IRS_TEMIZLE'),
      cancelText: this.t('GRID_SEFER.VAZGEC'),
      type: 'warning',
    });
    if (!onay) return;
    this.sepet.set(BOS_SEPET);
    this.engeller.set(new Map());
    this.tekrarAnahtariDurumu.set(null);
  }

  /** Pencere açılırken çekmece kapanır; pencere sepeti canlı okur (tazelenen sepet gönderilir). */
  pencereAc(kip: IrsaliyeKipi): void {
    if (!this.seferYazabilir() || this.sepetIslemEngeli()) return;
    this.cekmeceAcik.set(false);
    this.pencereKipi.set(kip);
  }

  /** İrsaliye oluştu ya da ek yapıldı: hepsi ya da hiçbiri, gönderilen sepet tümüyle irsaliyededir. */
  irsaliyeTamamlandi(_detay: GridSeferDetayi): void {
    this.sepet.set(BOS_SEPET);
    this.engeller.set(new Map());
    this.tekrarAnahtariDurumu.set(null);
    this.gridService.notifyGridUpdated();
    this.irsaliyesizYenileme.update(n => n + 1);
    this.yukle();
  }

  /** Engel: ilgili satırlar sepette işaretlenir; liste ve irsaliyesiz kayıtlar yenilenir (sepet tazelenir). */
  irsaliyeEngellendi(engeller: GridIrsaliyeEngeli[]): void {
    this.engeller.set(engelHaritasi(engeller));
    this.listeyiYenileVeBekle();
  }

  /**
   * Yanıt alınamadı (ağ hatası / 5xx): istek sunucuda uygulanmış olabilir. Liste ve irsaliyesiz kayıtlar yenilenir,
   * Grid ekranlarına haber verilir; sepet tazelenene kadar gönderim kapalıdır. Tekrar anahtarı korunur.
   */
  irsaliyeSonucuBilinmiyor(): void {
    this.gridService.notifyGridUpdated();
    this.listeyiYenileVeBekle();
  }

  /**
   * 403: yetki yok ya da sepetteki bir satır/kayıt artık yok (sunucu ikisini ayırmaz). Liste yenilenir ve sepet sunucuya
   * karşı denetlenir: bulunamayan satır ve kayıtlar "bulunamadı" işaretlenir, pencere kapanıp Seçilenler açılır. Hepsi
   * duruyorsa pencerede sunucunun genel yetki mesajı kalır.
   */
  irsaliyeYasaklandi(): void {
    this.listeyiYenileVeBekle();
    const sepet = this.sepet();
    const projeIdler = [...new Set(sepet.kalemler.map(k => k.projeId))];
    const projeNolar = [...new Set(sepet.kayitlar.map(k => k.projeNo))];
    const satirlar$ = projeIdler.map(projeId => this.tumSayfalar<GridSahaUrunDto>(sayfa =>
      this.gridService.getSahaUrunleri({ projeId, kapsam: 'tumu', pageNumber: sayfa, pageSize: 100 })
        .pipe(map(r => ({ ...r, value: r.value?.liste })))));
    const kayitlar$ = projeNolar.map(projeNo => this.tumSayfalar<GridSevkKaydi>(sayfa =>
      this.gridService.getIrsaliyesizSevkler({ arama: projeNo, sayfa, boyut: 100 })));
    this.sepetDenetleniyor.set(true);
    forkJoin([
      forkJoin(satirlar$).pipe(defaultIfEmpty([] as (GridSahaUrunDto[] | null)[])),
      forkJoin(kayitlar$).pipe(defaultIfEmpty([] as (GridSevkKaydi[] | null)[])),
    ]).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(([satirSonuclari, kayitSonuclari]) => {
      this.sepetDenetleniyor.set(false);
      // Denetim tamamlanamadıysa karar verilmez; pencerede sunucunun mesajı kalır.
      if (satirSonuclari.some(x => x === null) || kayitSonuclari.some(x => x === null)) return;
      const satirlar = satirSonuclari.flatMap(x => x ?? []);
      const satirIdler = new Set(satirlar.map(x => x.cekiSatiriId));
      const kayitIdler = new Set(kayitSonuclari.flatMap(x => x ?? []).map(x => x.id));
      let guncel = sepetiTazele(this.sepet(), satirlar, this.ts.currentLang());
      const bulunamayanSatirlar = new Set(guncel.kalemler.filter(k => !satirIdler.has(k.cekiSatiriId)).map(k => k.cekiSatiriId));
      const bulunamayanKayitlar = new Set(guncel.kayitlar.filter(k => !kayitIdler.has(k.kayitId)).map(k => k.kayitId));
      guncel = sepetteBulunamayanlariIsaretle(guncel, bulunamayanSatirlar, bulunamayanKayitlar);
      this.sepet.set(guncel);
      const sayi = bulunamayanSatirlar.size + bulunamayanKayitlar.size;
      if (!sayi) return;
      this.toast.warning(this.t('GRID_SAHA.IRS_BULUNAMAYAN_VAR', { n: sayi }));
      this.pencereKipi.set(null);
      this.cekmeceAcik.set(true);
    });
  }

  private listeyiYenileVeBekle(): void {
    this.listeBekleniyor.set(true);
    this.irsaliyesizYenileme.update(n => n + 1);
    this.yukle();
  }

  /** Sunucu sayfalı bir listenin bütün sayfaları (en çok 50); bir sayfa alınamazsa null. */
  private tumSayfalar<T>(getir: (sayfa: number) => Observable<ApiResult<PaginatedList<T> | undefined>>): Observable<T[] | null> {
    return getir(1).pipe(
      expand((r, i) => (r.isSuccess && r.value?.hasNextPage && i < 49 ? getir(r.value.pageNumber + 1) : EMPTY)),
      reduce<ApiResult<PaginatedList<T> | undefined>, T[] | null>(
        (birikim, r) => (birikim && r.isSuccess && r.value ? [...birikim, ...r.value.items] : null), []),
    );
  }

  // ===== Satır yardımcıları =====

  projeTipiAdi(projeTipiId: number | null | undefined): string {
    return projeTipiBaglami(projeTipiId).ad;
  }

  /** Satırın proje tipinin Grid modülü izni varsa Grid ekranı rotası; yoksa null (bağlantı düz metin kalır). */
  gridRotasi(satir: { projeTipiId?: number | null; projeId: number }): string[] | null {
    const baglam = projeTipiBaglami(satir.projeTipiId);
    return this.permissions.hasAccess(baglam.yetki.gridModulu) ? [baglam.gridRotasi, String(satir.projeId)] : null;
  }

  /** Satırın proje sandık listesi rotası; rota guard'ıyla aynı izin (Normal sandik-yonetimi, Saha/Yedek sandıklar) yoksa null. */
  projeRotasi(satir: { projeTipiId?: number | null; projeId: number }): string[] | null {
    const baglam = projeTipiBaglami(satir.projeTipiId);
    return this.permissions.hasAccess(baglam.yetki.sandiklar) ? [baglam.yonetimRotasi, String(satir.projeId)] : null;
  }

  gridOdak(satir: GridSahaUrunDto | GridMalKabulHareketDto): Record<string, number> | null {
    const id = satir.cekiSatiriId;
    return id ? { focusCekiSatiriId: id } : null;
  }

  durumTonu(gridDurumuId: number): string {
    if (gridDurumuId === GridDurum.TamGeldi) return 'success';
    if (gridDurumuId === GridDurum.EksikGeldi) return 'warning';
    if (gridDurumuId === GridDurum.TrafoSevk) return 'info';
    if (gridDurumuId === GridDurum.GridKapandi) return 'dark';
    return 'secondary';
  }

  islemTonu(h: GridMalKabulHareketDto): string {
    if (h.topluUrunSayisi != null) return 'info';
    if (h.islemMetni === 'Manuel ürün') return 'primary';
    // Durum geçişinin rengi ürün listesindekiyle aynıdır (Tam Geldi yeşil, Eksik turuncu, Trafo Sevk mavi, Grid Kapandı gri).
    return h.gridDurumuId ? this.durumTonu(h.gridDurumuId) : 'secondary';
  }

  gunEtiketi(gun: string): string {
    const dil = this.ts.currentLang() === 'en' ? 'en-GB' : 'tr-TR';
    const [yil, ay, g] = gun.split('-').map(Number);
    return new Date(yil, ay - 1, g).toLocaleDateString(dil, { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' });
  }
}
