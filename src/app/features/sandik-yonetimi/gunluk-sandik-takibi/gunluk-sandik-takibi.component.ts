import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, signal, viewChild,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, debounceTime, distinctUntilChanged, map, of, switchMap } from 'rxjs';
import { GunlukSandikListesi } from '../../../core/constants/enums';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { dosyaAdiBasliktan, dosyayiKaydet } from '../../../core/services/dosya-kaydet';
import { GunlukSandikTakibiService } from '../../../core/services/gunluk-sandik-takibi.service';
import { ProjeService } from '../../../core/services/proje.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { BreadcrumbComponent } from '../../../shared/components/breadcrumb/breadcrumb.component';
import { ServerPagerComponent } from '../../../shared/components/server-pager/server-pager.component';
import { StatCardComponent } from '../../../shared/components/stat-card/stat-card.component';
import { CanAccessDirective } from '../../../shared/directives/can-access.directive';
import {
  ApiResult, GUNLUK_SANDIK_SAYFA_BOYUTLARI, GunlukKisiGosterimi, GunlukSandikListeIstegi, GunlukSandikRaporBicimi,
  GunlukSandikSatiriDto, GunlukSandikTakibiOzetiDto, GunlukSandikTakibiSuzgeci, PaginatedList, ProjeDropdownDto,
  gunGecerliMi, gunlukSandikSatirGorunumu, sandikKaliteMaddeOzeti, turkiyeGunu,
} from '../../../shared/models/index';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import { GunlukSandikKaliteDetayiComponent } from '../gunluk-sandik-kalite-detayi/gunluk-sandik-kalite-detayi.component';

/** Sayaç kartı (şablonda hesap yapılmaz). */
interface SayacKarti {
  liste: GunlukSandikListesi;
  etiketAnahtari: string;
  ipucuAnahtari: string;
  ikon: string;
  renk: 'success' | 'info' | 'warning';
  deger: number | string;
  /** Bekleyen sayacı seçilen günden bağımsızdır ("Şu an"). */
  suAn: boolean;
}

/** Yüklenen sayfanın isteği: satırlar hangi liste ve gün için biçimlenir. */
type YuklenenListe = Pick<GunlukSandikListeIstegi, 'liste' | 'tarih'>;

const LISTE_ANAHTARLARI: Readonly<Record<GunlukSandikListesi, { baslik: string; alt: string; bos: string }>> = {
  [GunlukSandikListesi.Kapanan]: {
    baslik: 'GUNLUK_SANDIK.LISTE_KAPANAN', alt: 'GUNLUK_SANDIK.LISTE_KAPANAN_ALT', bos: 'GUNLUK_SANDIK.BOS_KAPANAN',
  },
  [GunlukSandikListesi.OnayAlan]: {
    baslik: 'GUNLUK_SANDIK.LISTE_ONAY_ALAN', alt: 'GUNLUK_SANDIK.LISTE_ONAY_ALAN_ALT',
    bos: 'GUNLUK_SANDIK.BOS_ONAY_ALAN',
  },
  [GunlukSandikListesi.Bekleyen]: {
    baslik: 'GUNLUK_SANDIK.LISTE_BEKLEYEN', alt: 'GUNLUK_SANDIK.LISTE_BEKLEYEN_ALT',
    bos: 'GUNLUK_SANDIK.BOS_BEKLEYEN',
  },
};

/** "yyyy-MM-dd" → "dd.MM.yyyy". */
function gunGosterimi(gun: string): string {
  const [yil, ay, g] = gun.split('-');
  return `${g}.${ay}.${yil}`;
}

/**
 * Günlük Sandık Takibi (C-22, gunluk-sandik-takibi R): seçilen Türkiye gününün kapanan ve kalite onayı alan
 * sandıkları ile şu an kalite onayı bekleyenler. Proje tipinden bağımsızdır; kenar menüde Sandık Yönetimi altındadır.
 *
 * - Gün varsayılanı bugündür (Türkiye günü); gelecek gün seçilemez. Proje süzgeci isteğe bağlıdır (proje arama
 *   kutusu). Gün ya da proje değişince sayaçlar ve liste ilk sayfadan yeniden okunur.
 * - Üç sayaç kartı listeyi seçer; Bekleyen her zaman şu anki durumdur ("Şu an" etiketi).
 * - Liste sunucuda sayfalanır (`PaginatedList` + `app-server-pager`); yerelde süzülmez.
 * - Satıra tıklamak (ya da Enter/Boşluk) madde sonuçları penceresini açar (salt okunur). Fareyle satırın
 *   herhangi bir yerine tıklanınca odak satırın sandık düğmesine verilir; pencere kapanınca odak oraya döner.
 * - PDF ve Excel aynı süzgeçle günün raporunu indirir (aynı R izni). Ekran salt okunurdur: komut ve 202 yoktur.
 */
@Component({
  selector: 'app-gunluk-sandik-takibi',
  standalone: true,
  imports: [
    BreadcrumbComponent, StatCardComponent, ServerPagerComponent, CanAccessDirective, TranslatePipe,
    GunlukSandikKaliteDetayiComponent,
  ],
  templateUrl: './gunluk-sandik-takibi.component.html',
  styleUrl: './gunluk-sandik-takibi.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GunlukSandikTakibiComponent {
  private readonly servis = inject(GunlukSandikTakibiService);
  private readonly projeServisi = inject(ProjeService);
  private readonly toast = inject(ToastService);
  private readonly ts = inject(TranslationService);
  private readonly destroyRef = inject(DestroyRef);
  readonly izin = YETKI.SANDIK;
  readonly SAYFA_BOYUTLARI = GUNLUK_SANDIK_SAYFA_BOYUTLARI;

  readonly breadcrumb = computed(() => {
    this.ts.currentLang();
    return [
      { label: this.ts.translate('MENU.DASHBOARD'), link: '/dashboard' },
      { label: this.ts.translate('MENU.SANDIK_YONETIMI') },
      { label: this.ts.translate('MENU.GUNLUK_SANDIK_TAKIBI') },
    ];
  });

  /** Türkiye'de bugün; tarih kutusunun üst sınırı. */
  readonly bugun = signal(turkiyeGunu());
  readonly tarih = signal(this.bugun());
  /** Tarih kutusundaki geçersiz ya da gelecek gün uyarısı (anahtar); geçerliyse null. */
  readonly gunUyarisi = signal<string | null>(null);
  readonly proje = signal<ProjeDropdownDto | null>(null);
  readonly liste = signal<GunlukSandikListesi>(GunlukSandikListesi.Kapanan);
  readonly sayfa = signal(1);
  readonly boyut = signal<number>(GUNLUK_SANDIK_SAYFA_BOYUTLARI[0]);

  readonly ozet = signal<GunlukSandikTakibiOzetiDto | null>(null);
  readonly ozetYukleniyor = signal(false);
  readonly ozetHatasi = signal<string | null>(null);
  readonly veri = signal<PaginatedList<GunlukSandikSatiriDto> | null>(null);
  private readonly yuklenen = signal<YuklenenListe | null>(null);
  readonly listeYukleniyor = signal(false);
  readonly listeHatasi = signal<string | null>(null);
  readonly indiriliyor = signal<GunlukSandikRaporBicimi | null>(null);
  /** Madde sonuçları penceresi açık satır. */
  readonly detay = signal<GunlukSandikSatiriDto | null>(null);

  // Proje arama kutusu (combobox).
  readonly projeArama = signal('');
  readonly projeOnerileri = signal<ProjeDropdownDto[]>([]);
  readonly projeAraniyor = signal(false);
  /** Proje araması başarısız (sunucu mesajı ya da genel metin); "Eşleşen proje yok" ile karışmasın. */
  readonly projeAramaHatasi = signal<string | null>(null);
  readonly projeListesiAcik = signal(false);
  readonly aktifOneri = signal(-1);

  private readonly ozetIstegi = new Subject<GunlukSandikTakibiSuzgeci>();
  private readonly listeIstegi = new Subject<GunlukSandikListeIstegi>();
  private readonly projeAramaIstegi = new Subject<string>();
  private readonly tarihKutusu = viewChild<ElementRef<HTMLInputElement>>('tarihKutusu');

  readonly suzgec = computed<GunlukSandikTakibiSuzgeci>(() => ({
    tarih: this.tarih(), projeId: this.proje()?.id ?? null,
  }));
  readonly bugunMu = computed(() => this.tarih() === this.bugun());
  readonly gunMetni = computed(() => gunGosterimi(this.tarih()));

  readonly sayaclar = computed<SayacKarti[]>(() => {
    const o = this.ozet();
    const deger = (n: number | undefined) => (o ? n ?? 0 : '—');
    return [
      {
        liste: GunlukSandikListesi.Kapanan, etiketAnahtari: 'GUNLUK_SANDIK.SAYAC_KAPANAN',
        ipucuAnahtari: 'GUNLUK_SANDIK.SAYAC_KAPANAN_IPUCU', ikon: 'ri-lock-2-line', renk: 'info',
        deger: deger(o?.kapananSayisi), suAn: false,
      },
      {
        liste: GunlukSandikListesi.OnayAlan, etiketAnahtari: 'GUNLUK_SANDIK.SAYAC_ONAY_ALAN',
        ipucuAnahtari: 'GUNLUK_SANDIK.SAYAC_ONAY_ALAN_IPUCU', ikon: 'ri-shield-check-line', renk: 'success',
        deger: deger(o?.onayAlanSayisi), suAn: false,
      },
      {
        liste: GunlukSandikListesi.Bekleyen, etiketAnahtari: 'GUNLUK_SANDIK.SAYAC_BEKLEYEN',
        ipucuAnahtari: 'GUNLUK_SANDIK.SAYAC_BEKLEYEN_IPUCU', ikon: 'ri-time-line', renk: 'warning',
        deger: deger(o?.bekleyenSayisi), suAn: true,
      },
    ];
  });

  readonly listeAnahtarlari = computed(() => LISTE_ANAHTARLARI[this.liste()]);
  readonly listeAltBasligi = computed(() => {
    this.ts.currentLang();
    return this.ts.translate(this.listeAnahtarlari().alt).replace('{gun}', this.gunMetni());
  });

  /**
   * Ekran satırları: yüklenen sayfanın liste ve gününe göre biçimlenir; Bekleyen'in zamanları bugünle
   * karşılaştırılır (şu anki durum).
   */
  readonly satirlar = computed(() => {
    const veri = this.veri();
    const yuklenen = this.yuklenen();
    if (!veri || !yuklenen) return [];
    const dil = this.ts.currentLang();
    const bugun = this.bugun();
    const maddeSablonu = {
      uygun: this.ts.translate('KALITE_KONTROL.MADDELER_SAYAC'),
      uygunsuz: this.ts.translate('KALITE_KONTROL.MADDELER_UYGUNSUZ'),
    };
    return veri.items.map((s) => {
      const g = gunlukSandikSatirGorunumu(s, yuklenen.liste, yuklenen.tarih, dil, bugun);
      const kez = g.kapanisSayisi === null ? null : String(g.kapanisSayisi);
      const kisi = (k: GunlukKisiGosterimi | null) => (k ? k.ad ?? this.ts.translate(k.anahtar ?? '') : null);
      return {
        ...g,
        /** Kapatan adı ya da "Sistem"; kapanış olayı yoksa null ("—"). */
        kapatanMetni: kisi(g.kapatan),
        /** Onaylayan adı ya da "Sistem"; onay yoksa null ("—"). */
        onaylayanMetni: kisi(g.onaylayan),
        ipucu: this.ts.translate('GUNLUK_SANDIK.SATIR_IPUCU').replace('{no}', s.sandikNo),
        /** "Uygun 4/5" (+ " · 1 madde uygun değil"); aktif madde yoksa null. */
        maddeMetni: s.toplamMadde > 0 ? sandikKaliteMaddeOzeti(s, maddeSablonu).metin : null,
        kapanisSayisiMetni: kez === null ? null : this.ts.translate('GUNLUK_SANDIK.KEZ').replace('{n}', kez),
        kapanisSayisiIpucu: kez === null ? null : this.ts.translate('GUNLUK_SANDIK.KEZ_IPUCU').replace('{n}', kez),
      };
    });
  });

  constructor() {
    this.ozetIstegi.pipe(
      switchMap((suzgec) => {
        this.ozetYukleniyor.set(true);
        this.ozetHatasi.set(null);
        return this.servis.ozet(suzgec).pipe(
          catchError(() => of<ApiResult<GunlukSandikTakibiOzetiDto>>({ isSuccess: false })));
      }),
      takeUntilDestroyed(),
    ).subscribe((res) => {
      this.ozetYukleniyor.set(false);
      if (res.isSuccess && res.value) {
        this.ozet.set(res.value);
      } else {
        this.ozet.set(null);
        this.ozetHatasi.set(res.error ?? this.ts.translate('GUNLUK_SANDIK.HATA'));
      }
    });

    this.listeIstegi.pipe(
      switchMap((istek) => {
        this.listeYukleniyor.set(true);
        this.listeHatasi.set(null);
        return this.servis.sandiklar(istek).pipe(
          catchError(() => of<ApiResult<PaginatedList<GunlukSandikSatiriDto>>>({ isSuccess: false })),
          // Yanıt hangi istek için geldi: satırlar o liste ve günle biçimlenir.
          map((res) => ({ res, istek })));
      }),
      takeUntilDestroyed(),
    ).subscribe(({ res, istek }) => {
      this.listeYukleniyor.set(false);
      if (res.isSuccess && res.value) {
        this.veri.set(res.value);
        this.yuklenen.set({ liste: istek.liste, tarih: istek.tarih });
        this.sayfa.set(res.value.pageNumber);
      } else {
        this.veri.set(null);
        this.yuklenen.set(null);
        this.listeHatasi.set(res.error ?? this.ts.translate('GUNLUK_SANDIK.LISTE_HATA'));
      }
    });

    this.projeAramaIstegi.pipe(
      debounceTime(250),
      distinctUntilChanged(),
      switchMap((aranan) => {
        this.projeAramaHatasi.set(null);
        if (!aranan) {
          this.projeAraniyor.set(false);
          return of<ApiResult<ProjeDropdownDto[]>>({ isSuccess: true, value: [] });
        }
        this.projeAraniyor.set(true);
        return this.projeServisi.getProjeDropdownListesi({ searchTerm: aranan, take: 20 }).pipe(
          catchError(() => of<ApiResult<ProjeDropdownDto[]>>({ isSuccess: false })));
      }),
      takeUntilDestroyed(),
    ).subscribe((res) => {
      this.projeAraniyor.set(false);
      this.projeOnerileri.set(res.isSuccess ? res.value ?? [] : []);
      this.projeAramaHatasi.set(
        res.isSuccess ? null : res.error ?? this.ts.translate('GUNLUK_SANDIK.PROJE_ARAMA_HATA'));
      this.aktifOneri.set(-1);
    });

    this.hepsiniYukle();
  }

  /** Sayaçlar ve seçili listenin ilk sayfası. */
  hepsiniYukle(): void {
    this.sayfa.set(1);
    this.ozetIstegi.next(this.suzgec());
    this.listeyiYukle();
  }

  listeyiYukle(): void {
    this.listeIstegi.next({ ...this.suzgec(), liste: this.liste(), sayfa: this.sayfa(), boyut: this.boyut() });
  }

  /** Tarih kutusu: geçersiz ya da gelecek gün uygulanmaz (sunucu da 400 verir). */
  gunDegisti(deger: string): void {
    if (!gunGecerliMi(deger)) {
      this.gunUyarisi.set('GUNLUK_SANDIK.GECERSIZ_GUN');
      return;
    }
    if (deger > this.bugun()) {
      this.gunUyarisi.set('GUNLUK_SANDIK.GELECEK_GUN');
      return;
    }
    this.gunUyarisi.set(null);
    if (deger === this.tarih()) return;
    this.tarih.set(deger);
    this.hepsiniYukle();
  }

  /**
   * "Bugün": geçersiz ya da gelecek gün yazılmışsa gün değişmemiş olabilir (sinyal aynı kalır, bağ kutuyu
   * güncellemez); kutudaki değer de bugüne döndürülür.
   */
  bugunuSec(): void {
    this.bugun.set(turkiyeGunu());
    this.gunDegisti(this.bugun());
    const kutu = this.tarihKutusu()?.nativeElement;
    if (kutu && kutu.value !== this.tarih()) kutu.value = this.tarih();
  }

  /** "Yenile": bugünü tazeler (gece yarısı geçtiyse üst sınır), sayaçları ve listeyi yeniden okur. */
  yenile(): void {
    this.bugun.set(turkiyeGunu());
    this.ozetIstegi.next(this.suzgec());
    this.listeyiYukle();
  }

  listeSec(liste: GunlukSandikListesi): void {
    if (liste === this.liste()) return;
    this.liste.set(liste);
    this.sayfa.set(1);
    this.listeyiYukle();
  }

  sayfaDegisti(sayfa: number): void {
    this.sayfa.set(sayfa);
    this.listeyiYukle();
  }

  boyutDegisti(boyut: number): void {
    this.boyut.set(boyut);
    this.sayfa.set(1);
    this.listeyiYukle();
  }

  // ===== Proje süzgeci =====

  projeAramaDegisti(deger: string): void {
    this.projeArama.set(deger);
    this.projeListesiAcik.set(true);
    this.projeAramaIstegi.next(deger.trim());
  }

  projeSec(proje: ProjeDropdownDto): void {
    this.proje.set(proje);
    this.projeArama.set('');
    this.projeOnerileri.set([]);
    this.projeListesiAcik.set(false);
    this.aktifOneri.set(-1);
    this.projeAramaIstegi.next('');
    this.hepsiniYukle();
  }

  projeyiTemizle(): void {
    if (!this.proje()) return;
    this.proje.set(null);
    this.hepsiniYukle();
  }

  /** Öneri listesinde Aşağı/Yukarı gezinir, Enter seçer, Esc kapatır. */
  projeTusu(olay: KeyboardEvent): void {
    const oneriler = this.projeOnerileri();
    if (olay.key === 'ArrowDown' || olay.key === 'ArrowUp') {
      if (!oneriler.length) return;
      olay.preventDefault();
      this.projeListesiAcik.set(true);
      const adim = olay.key === 'ArrowDown' ? 1 : -1;
      this.aktifOneri.update((i) => (i + adim + oneriler.length) % oneriler.length);
    } else if (olay.key === 'Enter') {
      const secili = oneriler[this.aktifOneri()];
      if (secili && this.projeListesiAcik()) {
        olay.preventDefault();
        this.projeSec(secili);
      }
    } else if (olay.key === 'Escape' && this.projeListesiAcik()) {
      olay.stopPropagation();
      this.projeListesiAcik.set(false);
    }
  }

  projeListesiniKapat(): void {
    this.projeListesiAcik.set(false);
    this.aktifOneri.set(-1);
  }

  // ===== Satır ve rapor =====

  /**
   * Madde sonuçları penceresini açar. Fareyle satırın boş bir yerine tıklanınca odak hiçbir öğede olmaz ve
   * pencere kapanınca odak sayfanın başına düşer: önce satırın sandık düğmesi odaklanır, pencere
   * ({@link TanimPenceresiDirective}) kapanınca odağı ona geri verir.
   */
  detayiAc(satir: GunlukSandikSatiriDto, olay?: Event): void {
    const hedef = olay?.currentTarget;
    if (hedef instanceof HTMLElement) {
      hedef.querySelector<HTMLButtonElement>('.gst-sandik')?.focus({ preventScroll: true });
    }
    this.detay.set(satir);
  }

  /** Sayaç kartı klavyeyle (Enter/Boşluk) seçilir; Boşluk sayfayı kaydırmaz. */
  sayacTusu(olay: KeyboardEvent, liste: GunlukSandikListesi): void {
    if (olay.key !== 'Enter' && olay.key !== ' ') return;
    olay.preventDefault();
    this.listeSec(liste);
  }

  /** Günün raporu (PDF/Excel); dosya adı sunucunun `Content-Disposition` başlığından, 429'da bekleme mesajı. */
  raporIndir(format: GunlukSandikRaporBicimi): void {
    if (this.indiriliyor()) return;
    const suzgec = this.suzgec();
    const varsayilanAd = `GunlukSandikTakibi_${suzgec.tarih.split('-').join('')}.${format === 'pdf' ? 'pdf' : 'xlsx'}`;
    this.indiriliyor.set(format);
    this.servis.rapor(suzgec, format).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (yanit) => {
        this.indiriliyor.set(null);
        // Gövdesiz ya da boş yanıt dosya değildir; boş dosya kaydedilmez.
        if (!yanit.body || yanit.body.size === 0) {
          this.toast.error(this.ts.translate('GUNLUK_SANDIK.RAPOR_HATA'));
          return;
        }
        dosyayiKaydet(yanit.body, dosyaAdiBasliktan(yanit.headers.get('Content-Disposition'), varsayilanAd));
      },
      error: async (hata: unknown) => {
        this.indiriliyor.set(null);
        const durum = hata instanceof HttpErrorResponse ? hata.status : 0;
        const varsayilan = this.ts.translate(
          durum === 429 ? 'GUNLUK_SANDIK.INDIRME_SINIRI' : 'GUNLUK_SANDIK.RAPOR_HATA');
        this.toast.error(await this.servis.downloadErrorMessage(hata, varsayilan));
      },
    });
  }
}
