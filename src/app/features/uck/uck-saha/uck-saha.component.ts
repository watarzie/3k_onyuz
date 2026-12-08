import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnInit, computed, inject, signal,
  viewChildren,
} from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, debounceTime, switchMap } from 'rxjs';
import { BreadcrumbComponent } from '../../../shared/components/breadcrumb/breadcrumb.component';
import {
  ReadOnlyBannerComponent,
} from '../../../shared/components/readonly-banner/readonly-banner.component';
import {
  ServerPagerComponent,
} from '../../../shared/components/server-pager/server-pager.component';
import { StatCardComponent } from '../../../shared/components/stat-card/stat-card.component';
import {
  IslemlerMenusuComponent,
} from '../../../shared/components/islemler-menusu/islemler-menusu.component';
import { UcKService } from '../../../core/services/uck.service';
import { PermissionService } from '../../../core/services/permission.service';
import { TranslationService } from '../../../core/services/translation.service';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { ProjeTipi, UcKDurum } from '../../../core/constants/enums';
import { projeTipiBaglami } from '../../../core/constants/proje-tipi';
import {
  UcKKarsilamaGecmisiDto,
  UcKKarsilamaHareketDto,
  UcKKarsilamaParams,
  UcKKarsilamaTuru,
  UcKSahaKapsam,
  UcKSahaSiralama,
  UcKSahaUrunDto,
  UcKSahaUrunleriDto,
  UcKSahaUrunleriParams,
} from '../../../shared/models/index';

export type UcKSahaSekmesi = 'urunler' | 'karsilama';
export type UcKSahaTonu = 'success' | 'warning' | 'info' | 'primary' | 'danger' | 'secondary';

/** 3K Sahası'ndaki miktarın sıfır olmayan kaynakları (sunucunun alanları; yalnız gösterim). */
export interface UcKMiktarKaynagi {
  readonly anahtar: string;
  readonly deger: number;
  /** Projeye gönderilen ve Kapandı sandıklara konan miktar düşer. */
  readonly eksi: boolean;
}

/** Ürün satırının hazır görünümü: bağlantılar izne göre önceden hesaplanır. */
export interface UcKSahaSatirGorunumu {
  readonly satir: UcKSahaUrunDto;
  readonly tipAdi: string;
  /** Tipin 3K modülü R izni varsa 3K ürün ekranı rotası; yoksa null (proje no düz metin kalır). */
  readonly ucKRotasi: string[] | null;
  readonly projeRotasi: string[] | null;
  readonly odak: { focusCekiSatiriId: number };
  readonly durumTonu: UcKSahaTonu;
  readonly kaynaklar: ReadonlyArray<UcKMiktarKaynagi>;
}

/** Karşılama hareketinin hazır görünümü. */
export interface UcKKarsilamaSatirGorunumu {
  readonly hareket: UcKKarsilamaHareketDto;
  readonly tipAdi: string | null;
  readonly ucKRotasi: string[] | null;
  readonly odak: { focusCekiSatiriId: number } | null;
  readonly arsiv: boolean;
  readonly ton: UcKSahaTonu;
  readonly harf: string;
}

/** Karşılama kayıtları günlere göre gruplanır (sunucu sırası korunur). */
export interface UcKKarsilamaGunu {
  readonly gun: string;
  /** Seçili dilde uzun gün adı (ör. "21 Kasım 2026 Cumartesi"). */
  readonly etiket: string;
  readonly hareketler: UcKKarsilamaSatirGorunumu[];
}

/** Personel seçiminin seçeneği (özet satırı ya da özette olmayan seçili kişi). */
export interface UcKPersonelSecenegi {
  readonly kullaniciId: number;
  readonly kullaniciAdi: string;
}

const PROJE_TIPI_ETIKETLERI: Readonly<Record<ProjeTipi, string>> = {
  [ProjeTipi.Normal]: 'UCK_SAHA.TYPE_NORMAL',
  [ProjeTipi.Saha]: 'UCK_SAHA.TYPE_FIELD',
  [ProjeTipi.Yedek]: 'UCK_SAHA.TYPE_SPARE',
};

/** Proje tipinin çeviri anahtarı; tanımsız tip normal proje sayılır (`projeTipiBaglami` gibi). */
export function projeTipiEtiketAnahtari(projeTipiId: number | null | undefined): string {
  return PROJE_TIPI_ETIKETLERI[projeTipiBaglami(projeTipiId).tip];
}

/** "yyyy-MM-dd" gününün seçili dildeki uzun adı (yerel tarih; saat dilimi kayması yok). */
export function karsilamaGunEtiketi(gun: string, dil: string): string {
  const [yil, ay, g] = gun.split('-').map(Number);
  return new Date(yil, ay - 1, g).toLocaleDateString(dil === 'en' ? 'en-GB' : 'tr-TR', {
    day: 'numeric', month: 'long', year: 'numeric', weekday: 'long',
  });
}

/**
 * 3K durumunun rengi: tam yeşil, eksik turuncu, başka kaynaktan karşılama mavi, fazla mor,
 * geri gönderilen kırmızı.
 */
export function ucKDurumTonu(ucKDurumuId: number | null | undefined): UcKSahaTonu {
  switch (ucKDurumuId) {
    case UcKDurum.TamGeldi: return 'success';
    case UcKDurum.EksikGeldi: return 'warning';
    case UcKDurum.ProjedenKarsilandi:
    case UcKDurum.StoktanKarsilandi:
    case UcKDurum.TedarikcidenGeldi: return 'info';
    case UcKDurum.FazlaGeldi: return 'primary';
    case UcKDurum.GeriGonderildi: return 'danger';
    default: return 'secondary';
  }
}

/**
 * 3K Sahası'ndaki miktarın sıfır olmayan bileşenleri; sıra sunucu formülündeki sıradır: 3K'daki kümülatif miktar
 * (gelen + stok + proje + tedarikçi − gönderilen) − Kapandı sandıklara konan. Böylece döküm gösterilen sayıya eşittir
 * (sunucu sonucu en az 0'a çeker).
 */
export function ucKMiktarKaynaklari(satir: UcKSahaUrunDto): UcKMiktarKaynagi[] {
  const adaylar: UcKMiktarKaynagi[] = [
    { anahtar: 'UCK_SAHA.SRC_RECEIVED', deger: satir.gelenMiktar, eksi: false },
    { anahtar: 'UCK_SAHA.SRC_STOCK', deger: satir.stokKarsilanan, eksi: false },
    { anahtar: 'UCK_SAHA.SRC_PROJECT', deger: satir.projeKarsilanan, eksi: false },
    { anahtar: 'UCK_SAHA.SRC_SUPPLIER', deger: satir.tedarikciKarsilanan, eksi: false },
    { anahtar: 'UCK_SAHA.SRC_SENT', deger: satir.projeGonderilen, eksi: true },
    { anahtar: 'UCK_SAHA.SRC_CLOSED_CRATES', deger: satir.kapaliSandiktakiMiktar, eksi: true },
  ];
  return adaylar.filter(k => !!k.deger);
}

/** 3K ürün ekranı rotası: sandık no varsa sandığın ürün listesi, yoksa projenin 3K sandıkları. */
export function ucKUrunRotasi(
  ucKKoku: string, projeId: number, sandikNo: string | null | undefined,
): string[] {
  return sandikNo ? [ucKKoku, String(projeId), sandikNo] : [ucKKoku, String(projeId)];
}

/** Ardışık aynı günün kayıtları tek grupta (sunucunun Tarih desc sırası korunur). */
export function karsilamaGunGruplari<T extends { hareket: { tarih: string } }>(
  satirlar: ReadonlyArray<T>,
): { gun: string; hareketler: T[] }[] {
  const gruplar: { gun: string; hareketler: T[] }[] = [];
  for (const satir of satirlar) {
    const gun = satir.hareket.tarih.slice(0, 10);
    const son = gruplar[gruplar.length - 1];
    if (son && son.gun === gun) son.hareketler.push(satir);
    else gruplar.push({ gun, hareketler: [satir] });
  }
  return gruplar;
}

function basHarf(ad: string | null | undefined): string {
  return ad ? ad.charAt(0).toLocaleUpperCase('tr-TR') : '?';
}

/**
 * 3K Sahası (uck-saha-gorunumu R, salt okunur): 3K'da bulunan (3K'daki miktarı > 0, sevk
 * edilmemiş) çeki satırları proje tipinden bağımsız tek listede; ikinci sekmede 3K karşılama
 * hareketleri (canlı + arşiv), günlere göre ve personel özetiyle. Miktarlar ve kapsam sunucudan
 * gelir; istemci yeniden hesaplamaz. "3K'ya git" bağlantısı satırın proje tipinin 3K modülü R
 * iznini ister, izin yoksa proje numarası düz metin kalır.
 */
@Component({
  selector: 'app-uck-saha',
  standalone: true,
  imports: [
    DatePipe, DecimalPipe, RouterLink, BreadcrumbComponent, ReadOnlyBannerComponent,
    ServerPagerComponent, StatCardComponent, IslemlerMenusuComponent,
  ],
  templateUrl: './uck-saha.component.html',
  styleUrl: './uck-saha.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UcKSahaComponent implements OnInit {
  private readonly ucKService = inject(UcKService);
  private readonly ts = inject(TranslationService);
  private readonly destroyRef = inject(DestroyRef);
  readonly permissions = inject(PermissionService);
  readonly izin = YETKI.SANDIK;

  private readonly urunIstek = new Subject<UcKSahaUrunleriParams>();
  private readonly karsilamaIstek = new Subject<UcKKarsilamaParams>();
  private readonly aramaDegisti$ = new Subject<void>();
  private readonly kAramaDegisti$ = new Subject<void>();

  readonly breadcrumb = computed(() => [
    { label: this.ts.translate('MENU.DASHBOARD'), link: '/dashboard' },
    { label: this.ts.translate('MENU.SANDIK_YONETIMI'), link: '/sandik-yonetimi' },
    { label: this.ts.translate('MENU.UCK_SAHA_GORUNUMU') },
  ]);
  readonly projeTipiSecenekleri = [
    { deger: null, etiket: 'UCK_SAHA.ALL_TYPES' },
    { deger: ProjeTipi.Normal, etiket: 'UCK_SAHA.TYPE_NORMAL' },
    { deger: ProjeTipi.Saha, etiket: 'UCK_SAHA.TYPE_FIELD' },
    { deger: ProjeTipi.Yedek, etiket: 'UCK_SAHA.TYPE_SPARE' },
  ] as const;
  /** Sunucunun izin verdiği 3K durumu kümesi: {2, 3, 8, 9, 10, 14, 12}. */
  readonly durumSecenekleri: ReadonlyArray<{ deger: number; etiket: string }> = [
    { deger: UcKDurum.TamGeldi, etiket: 'UCK_SAHA.STATUS_FULL' },
    { deger: UcKDurum.EksikGeldi, etiket: 'UCK_SAHA.STATUS_PARTIAL' },
    { deger: UcKDurum.FazlaGeldi, etiket: 'UCK_SAHA.STATUS_EXCESS' },
    { deger: UcKDurum.ProjedenKarsilandi, etiket: 'UCK_SAHA.STATUS_FROM_PROJECT' },
    { deger: UcKDurum.StoktanKarsilandi, etiket: 'UCK_SAHA.STATUS_FROM_STOCK' },
    { deger: UcKDurum.TedarikcidenGeldi, etiket: 'UCK_SAHA.STATUS_FROM_SUPPLIER' },
    { deger: UcKDurum.GeriGonderildi, etiket: 'UCK_SAHA.STATUS_RETURNED' },
  ];
  readonly siralamaSecenekleri: ReadonlyArray<{ deger: UcKSahaSiralama; etiket: string }> = [
    { deger: 'proje', etiket: 'UCK_SAHA.SORT_PROJECT' },
    { deger: 'sandik', etiket: 'UCK_SAHA.SORT_CRATE' },
    { deger: 'miktar', etiket: 'UCK_SAHA.SORT_QTY' },
    { deger: 'son-karsilama', etiket: 'UCK_SAHA.SORT_LAST' },
  ];
  readonly turSecenekleri: ReadonlyArray<{ deger: UcKKarsilamaTuru; etiket: string }> = [
    { deger: 'karsilama', etiket: 'UCK_SAHA.KIND_FULFILMENT' },
    { deger: 'toplu', etiket: 'UCK_SAHA.KIND_BULK' },
    { deger: 'hepsi', etiket: 'UCK_SAHA.KIND_ALL' },
  ];

  /** Sekme sırası (ok tuşlarıyla gezinme bu sırayı izler). */
  readonly sekmeler: ReadonlyArray<UcKSahaSekmesi> = ['urunler', 'karsilama'];
  readonly sekme = signal<UcKSahaSekmesi>('urunler');
  private readonly sekmeDugmeleri = viewChildren<ElementRef<HTMLButtonElement>>('sekmeDugmesi');

  // ===== 3K'daki ürünler =====
  readonly urunler = signal<UcKSahaUrunleriDto | null>(null);
  readonly urunYukleniyor = signal(true);
  readonly urunHata = signal('');
  readonly kapsam = signal<UcKSahaKapsam>('tumu');
  readonly arama = signal('');
  readonly projeTipiId = signal<number | null>(null);
  readonly ucKDurumuId = signal<number | null>(null);
  readonly siralama = signal<UcKSahaSiralama>('proje');
  readonly azalan = signal(false);
  readonly karsilamaBaslangic = signal('');
  readonly karsilamaBitis = signal('');
  readonly sayfa = signal(1);
  readonly sayfaBoyutu = signal(25);

  // ===== Karşılama kayıtları =====
  readonly karsilama = signal<UcKKarsilamaGecmisiDto | null>(null);
  readonly kYukleniyor = signal(false);
  readonly kHata = signal('');
  readonly kTur = signal<UcKKarsilamaTuru>('karsilama');
  readonly kBaslangic = signal('');
  readonly kBitis = signal('');
  readonly kKullaniciId = signal<number | null>(null);
  readonly kArama = signal('');
  readonly kSayfa = signal(1);
  readonly kSayfaBoyutu = signal(25);
  private kYuklendi = false;
  /** Yanıtlarda görülen personel adları; seçili kişi özetten düşerse seçimde adıyla kalır. */
  private readonly personelAdlari = signal<ReadonlyMap<number, string>>(new Map());

  /** Başlıktaki "Yenile" düğmesi açık sekmenin yüklenme durumunu izler. */
  readonly aktifYukleniyor = computed(() =>
    this.sekme() === 'urunler' ? this.urunYukleniyor() : this.kYukleniyor());
  readonly ozet = computed(() => this.urunler()?.ozet ?? null);
  readonly satirlar = computed<UcKSahaSatirGorunumu[]>(() =>
    (this.urunler()?.liste.items ?? []).map(satir => ({
      satir,
      tipAdi: this.t(projeTipiEtiketAnahtari(satir.projeTipiId)),
      ucKRotasi: this.ucKRotasi(satir.projeTipiId, satir.projeId, satir.sandikNo),
      projeRotasi: this.projeRotasi(satir.projeTipiId, satir.projeId),
      odak: { focusCekiSatiriId: satir.cekiSatiriId },
      durumTonu: ucKDurumTonu(satir.ucKDurumuId),
      kaynaklar: ucKMiktarKaynaklari(satir),
    })));
  readonly filtreVar = computed(() =>
    !!(this.arama().trim() || this.projeTipiId() || this.ucKDurumuId() || this.karsilamaBaslangic()
      || this.karsilamaBitis()));
  readonly kFiltreVar = computed(() =>
    !!(this.kBaslangic() || this.kBitis() || this.kKullaniciId() || this.kArama().trim()
      || this.kTur() !== 'karsilama'));
  readonly gunGruplari = computed<UcKKarsilamaGunu[]>(() => {
    const dil = this.ts.currentLang();
    const satirlar = (this.karsilama()?.liste.items ?? []).map(h => {
      // Tipi bilinmeyen hareket normal projeye bağlanmaz: bağlantı yalnız satır ve tip varken.
      const ucKRotasi = h.cekiSatiriId && h.projeTipiId
        ? this.ucKRotasi(h.projeTipiId, h.projeId, h.sandikNo)
        : null;
      return {
        hareket: h,
        tipAdi: h.projeTipiId ? this.t(projeTipiEtiketAnahtari(h.projeTipiId)) : null,
        ucKRotasi,
        odak: ucKRotasi && h.cekiSatiriId ? { focusCekiSatiriId: h.cekiSatiriId } : null,
        arsiv: h.anahtar.startsWith('A-'),
        ton: h.topluMu ? 'info' : ucKDurumTonu(h.ucKDurumuId),
        harf: basHarf(h.kullaniciAdi),
      } satisfies UcKKarsilamaSatirGorunumu;
    });
    return karsilamaGunGruplari(satirlar)
      .map(g => ({ gun: g.gun, etiket: karsilamaGunEtiketi(g.gun, dil), hareketler: g.hareketler }));
  });
  readonly personelOzeti = computed(() =>
    (this.karsilama()?.personelOzeti ?? []).map(p => ({ ...p, harf: basHarf(p.kullaniciAdi) })));
  /**
   * Personel seçiminin seçenekleri: özet satırları; seçili kişi yeni özette yoksa (ör. tarih
   * süzgeci değişti) son bilinen adıyla, ad hiç görülmediyse "#id" ile listede kalır. Böylece
   * seçim kutusu etkin süzgeci "Tüm personel" gibi göstermez.
   */
  readonly personelSecenekleri = computed<UcKPersonelSecenegi[]>(() => {
    const ozet: UcKPersonelSecenegi[] = this.personelOzeti()
      .map(p => ({ kullaniciId: p.kullaniciId, kullaniciAdi: p.kullaniciAdi }));
    const secili = this.kKullaniciId();
    if (secili === null || ozet.some(p => p.kullaniciId === secili)) return ozet;
    const ad = this.personelAdlari().get(secili) ?? `#${secili}`;
    return [...ozet, { kullaniciId: secili, kullaniciAdi: ad }];
  });

  ngOnInit(): void {
    this.urunIstek
      .pipe(
        switchMap(params => this.ucKService.getSahaUrunleri(params)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(res => {
        this.urunYukleniyor.set(false);
        if (res.isSuccess && res.value) {
          this.urunler.set(res.value);
          this.urunHata.set('');
          return;
        }
        this.urunler.set(null);
        this.urunHata.set(res.error || this.t('UCK_SAHA.ERROR'));
      });
    this.karsilamaIstek
      .pipe(
        switchMap(params => this.ucKService.getKarsilamaKayitlari(params)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(res => {
        this.kYukleniyor.set(false);
        if (res.isSuccess && res.value) {
          this.personelAdlariniHatirla(res.value);
          this.karsilama.set(res.value);
          this.kHata.set('');
          return;
        }
        this.karsilama.set(null);
        this.kHata.set(res.error || this.t('UCK_SAHA.ERROR'));
      });
    this.aramaDegisti$
      .pipe(debounceTime(400), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.yenile());
    this.kAramaDegisti$
      .pipe(debounceTime(400), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.kYenile());
    this.yukle();
  }

  t(key: string, degerler?: Record<string, string | number>): string {
    let metin = this.ts.translate(key);
    for (const [ad, deger] of Object.entries(degerler ?? {})) {
      metin = metin.split(`{${ad}}`).join(String(deger));
    }
    return metin;
  }

  sekmeDegistir(sekme: UcKSahaSekmesi): void {
    if (this.sekme() === sekme) return;
    this.sekme.set(sekme);
    if (sekme === 'karsilama' && !this.kYuklendi) this.kYukle();
  }

  /** Sekme listesinde ok sağ/sol (ve Home/End) sekmeyi değiştirir ve odağı yeni sekmeye taşır. */
  sekmeTusu(olay: KeyboardEvent): void {
    const adet = this.sekmeler.length;
    const simdiki = this.sekmeler.indexOf(this.sekme());
    let hedef: number;
    switch (olay.key) {
      case 'ArrowRight': hedef = (simdiki + 1) % adet; break;
      case 'ArrowLeft': hedef = (simdiki - 1 + adet) % adet; break;
      case 'Home': hedef = 0; break;
      case 'End': hedef = adet - 1; break;
      default: return;
    }
    olay.preventDefault();
    this.sekmeDegistir(this.sekmeler[hedef]);
    this.sekmeDugmeleri()[hedef]?.nativeElement.focus();
  }

  /** Başlıktaki tek "Yenile" düğmesi açık sekmeyi (sayfa ve süzgeçler korunarak) yeniden yükler. */
  aktifSekmeyiYenile(): void {
    if (this.sekme() === 'urunler') this.yukle();
    else this.kYukle();
  }

  // ===== 3K'daki ürünler =====

  urunParams(): UcKSahaUrunleriParams {
    return {
      pageNumber: this.sayfa(),
      pageSize: this.sayfaBoyutu(),
      kapsam: this.kapsam(),
      arama: this.arama().trim() || undefined,
      projeTipiId: this.projeTipiId(),
      ucKDurumuId: this.ucKDurumuId(),
      siralama: this.siralama(),
      azalan: this.azalan(),
      karsilamaBaslangic: this.karsilamaBaslangic() || undefined,
      karsilamaBitis: this.karsilamaBitis() || undefined,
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

  kapsamDegisti(kapsam: UcKSahaKapsam): void {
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

  durumDegisti(deger: string): void {
    const id = Number(deger);
    this.ucKDurumuId.set(this.durumSecenekleri.some(s => s.deger === id) ? id : null);
    this.yenile();
  }

  /** Miktar ve son karşılama en büyük/en yeni önce başlar; diğer alanlar artan. */
  siralamaDegisti(deger: string): void {
    const siralama = this.siralamaSecenekleri.find(s => s.deger === deger)?.deger ?? 'proje';
    this.siralama.set(siralama);
    this.azalan.set(siralama === 'son-karsilama' || siralama === 'miktar');
    this.yenile();
  }

  azalanDegistir(): void {
    this.azalan.update(v => !v);
    this.yenile();
  }

  karsilamaTarihiDegisti(alan: 'karsilamaBaslangic' | 'karsilamaBitis', deger: string): void {
    (alan === 'karsilamaBaslangic' ? this.karsilamaBaslangic : this.karsilamaBitis).set(deger);
    this.yenile();
  }

  filtreleriTemizle(): void {
    this.arama.set('');
    this.projeTipiId.set(null);
    this.ucKDurumuId.set(null);
    this.karsilamaBaslangic.set('');
    this.karsilamaBitis.set('');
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

  // ===== Karşılama kayıtları =====

  karsilamaParams(): UcKKarsilamaParams {
    return {
      pageNumber: this.kSayfa(),
      pageSize: this.kSayfaBoyutu(),
      tur: this.kTur(),
      baslangic: this.kBaslangic() || undefined,
      bitis: this.kBitis() || undefined,
      kullaniciId: this.kKullaniciId(),
      arama: this.kArama().trim() || undefined,
    };
  }

  kYukle(): void {
    this.kYuklendi = true;
    this.kYukleniyor.set(true);
    this.karsilamaIstek.next(this.karsilamaParams());
  }

  kYenile(): void {
    this.kSayfa.set(1);
    this.kYukle();
  }

  kTurDegisti(tur: UcKKarsilamaTuru): void {
    if (this.kTur() === tur) return;
    this.kTur.set(tur);
    this.kYenile();
  }

  kAramaDegisti(deger: string): void {
    this.kArama.set(deger);
    this.kAramaDegisti$.next();
  }

  kTarihDegisti(alan: 'kBaslangic' | 'kBitis', deger: string): void {
    (alan === 'kBaslangic' ? this.kBaslangic : this.kBitis).set(deger);
    this.kYenile();
  }

  kPersonelDegisti(deger: string): void {
    this.kKullaniciId.set(deger ? Number(deger) : null);
    this.kYenile();
  }

  /** Personel özetindeki satır: seçiliyse süzgeç kalkar, değilse o personel süzülür. */
  kPersonelSec(kullaniciId: number): void {
    this.kKullaniciId.set(this.kKullaniciId() === kullaniciId ? null : kullaniciId);
    this.kYenile();
  }

  kFiltreleriTemizle(): void {
    this.kTur.set('karsilama');
    this.kBaslangic.set('');
    this.kBitis.set('');
    this.kKullaniciId.set(null);
    this.kArama.set('');
    this.kYenile();
  }

  kSayfaDegisti(sayfa: number): void {
    this.kSayfa.set(sayfa);
    this.kYukle();
  }

  kSayfaBoyutuDegisti(boyut: number): void {
    this.kSayfaBoyutu.set(boyut);
    this.kYenile();
  }

  private personelAdlariniHatirla(sonuc: UcKKarsilamaGecmisiDto): void {
    const adlar = new Map(this.personelAdlari());
    for (const k of [...sonuc.personelOzeti, ...sonuc.liste.items]) {
      if (k.kullaniciAdi) adlar.set(k.kullaniciId, k.kullaniciAdi);
    }
    this.personelAdlari.set(adlar);
  }

  // ===== Bağlantılar (izne göre) =====

  /** Tipin 3K modülü R izni varsa 3K ürün ekranı rotası; yoksa null. */
  private ucKRotasi(
    projeTipiId: number | null | undefined, projeId: number, sandikNo: string | null | undefined,
  ): string[] | null {
    const baglam = projeTipiBaglami(projeTipiId);
    return this.permissions.hasAccess(baglam.yetki.ucKModulu)
      ? ucKUrunRotasi(baglam.ucKRotasi, projeId, sandikNo)
      : null;
  }

  /** Projenin sandık listesi; rota guard'ının izni (sandık yönetimi/sandıklar) yoksa null. */
  private projeRotasi(projeTipiId: number | null | undefined, projeId: number): string[] | null {
    const baglam = projeTipiBaglami(projeTipiId);
    return this.permissions.hasAccess(baglam.yetki.sandiklar)
      ? [baglam.yonetimRotasi, String(projeId)]
      : null;
  }
}
