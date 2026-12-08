import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { SandikDurum } from '../../../core/constants/enums';
import { TranslationService } from '../../../core/services/translation.service';
import {
  GridSandikKapanisDurumuDto, GridUrunDto, SandikDto, SandikKaliteBaglami, sandikEksikMetni,
  sandikKaliteDuzeltmeBekliyorMu, sandikKaliteMaddeRozetiVar, sandikKaliteOnayiBekliyorMu, sandikKilitliMi,
  sandikSevkEdildiMi, sandikTarihMetni,
} from '../../../shared/models/index';
import { KaliteRozetiComponent } from '../../../shared/components/kalite-rozeti/kalite-rozeti.component';
import {
  KaliteKontrolSonucu, SandikKaliteKontrolPenceresiComponent,
} from '../../../shared/components/sandik-kalite-kontrol-penceresi/sandik-kalite-kontrol-penceresi.component';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import {
  GridSandikKarti, GridSandikSuzgeci, gridSandikKartlari, sandikKartiSuzgeceUyar, sandikKartlariniSuz,
} from '../ortak/grid-sandik-gorunumu';

/**
 * Kartın "Kapat" isteği. Karar ve akış sayfadadır: sunucu kapatılabilir dediyse onay penceresi ve kapatma, demediyse
 * nedeni uyarı olarak gösterilir (istek gitmez).
 */
export interface GridSandikKapatIstegi {
  sandikId: number;
  sandikNo: string;
}

/** Şablonun okuduğu hazır kart satırı: metinler çevrilmiş, koşullar hesaplanmış. */
interface SandikKartGorunumu {
  kart: GridSandikKarti;
  numara: string;
  durumMetni: string;
  satirMetni: string;
  oranMetni: string;
  sevkMetni: string;
  /** Karta tıklanınca liste o sandığa süzülü açılır; numarasız ve Grid satırı olmayan kart açılmaz. */
  acilabilir: boolean;
  ariaEtiketi: string;
  /** Kayıtsız / numarasız kartın açıklaması (title); kayıtlı kartta null. */
  ipucu: string | null;
  /**
   * "24.10.2026 14:32" (3K kartındaki kapanma satırı);
   * kapalı/sevkli değilse ya da bilinmiyorsa null.
   */
  kapanmaMetni: string | null;
  kapanmaIpucu: string | null;
  /** "Eksik: 2 ürün / 5 adet" (3K kartındaki uyarı, seçili dilde); eksik yoksa null. */
  eksikMetni: string | null;
  eksikIpucu: string | null;
  /** "Kapat": Grid satırı olan açık kayıtlı sandıkta görünür (izin yoksa da; o zaman pasif). */
  kapatGorunur: boolean;
  /**
   * Kapatma izni yok: düğme gizlenmez; soluk, `aria-disabled` ve odaklanabilir kalır, tıklama işleyicide durur
   * (kart izinliyle aynı görünür).
   */
  kapatYetkisiz: boolean;
  /**
   * İzin yoksa, kapanış kararı henüz yoksa (yükleniyor) ya da başka kapatma sürerken pasif (işleyici tıklamayı yok
   * sayar). Yalnız izin dışındaki nedenlerde `disabled` olur; izin yokken `aria-disabled`.
   */
  kapatPasif: boolean;
  /** Bu sandık kapatılıyor ya da karar yükleniyor: döner simge. */
  kapatSuruyor: boolean;
  kapatIpucu: string;
  /** Kalite satırı (3K kartındaki `.card-kalite-satir`): düğme ya da rozetlerden biri varsa. */
  kaliteSatiri: boolean;
  /** "Kalite Kontrol" düğmesi: kayıtlı, kapalı ya da sevkli sandıkta ve tipin Grid R'si varken (okuma). */
  kaliteDugmesi: boolean;
  /**
   * Onay bekliyor vurgusu (3K kartıyla aynı): yazabilen kullanıcıda, sandığı Grid kapatmış, kilitsiz, Kapandı ve
   * onaysız.
   */
  kaliteVurgulu: boolean;
  /** "x/N" rozeti (ortak kural); yoksa null. */
  kaliteMadde: { sayi: number; toplam: number; ozet: string } | null;
  /** "Düzeltme bekliyor" rozetinin ipucu (ortak kural); yoksa null. */
  kaliteDuzeltmeIpucu: string | null;
}

/** Kalite penceresinin sandığı ve girdileri; sandık güncel listeden okunur (yenilenince pencere de güncellenir). */
interface KaliteHedefi {
  baglam: SandikKaliteBaglami;
  sandik: SandikDto;
  kilitli: boolean;
  durumEtiketi: string;
}

interface SuzgecSecenegi {
  deger: GridSandikSuzgeci;
  etiket: string;
  sayi: number;
}

/**
 * Grid ürünlerinin sandık görünümü: projenin sandık kayıtları kart olarak, her kartta 3K durumu,
 * kapanma zamanı, eksik uyarısı, Grid satır sayısı ve Grid durum dağılımı (satır adedi); görünüm 3K
 * sandık kartının dilidir. Karta tıklama listeyi o sandığa süzer. "Kapat" Grid satırı olan her açık
 * sandıkta görünür; izin yoksa soluk ve tıklanamaz. Kapatılamama nedeni kartta yazılmaz, tıklanınca
 * uyarı olur. Toplu kapatma yoktur.
 *
 * Kalite (C-23): kapalı ve sevkli sandıkta "Kalite Kontrol" düğmesi ortak kalite penceresini Grid bağlamında açar
 * (tipin Grid R'siyle okuma). Sonuç verme ve onay yalnız Grid'in kapattığı sandıkta ve grid-sandik-kalite-onayi W ile
 * açıktır; aksi hâlde pencere salt okunurdur ve nedenini yazar. "x/N" ve "Düzeltme bekliyor" rozetleri 3K kartının
 * kuralıyla gösterilir. Pencerede bir şey değişince sayfa sandık listesini yeniler (`kaliteGuncellendi`).
 */
@Component({
  selector: 'app-grid-sandiklar',
  standalone: true,
  imports: [KaliteRozetiComponent, SandikKaliteKontrolPenceresiComponent, TranslatePipe],
  templateUrl: './grid-sandiklar.component.html',
  styleUrl: './grid-sandiklar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GridSandiklarComponent {
  private readonly ts = inject(TranslationService);

  readonly urunler = input.required<readonly GridUrunDto[]>();
  readonly sandiklar = input.required<readonly SandikDto[]>();
  /** Sunucunun toplu kapanış kararları; izin yoksa ya da henüz gelmediyse null. */
  readonly kapanisDurumlari = input<readonly GridSandikKapanisDurumuDto[] | null>(null);
  readonly kapanisAlinamadi = input(false);
  /** Projenin tipinin Grid R'si ve grid-sandik-kapat W (listedeki şeridin koşuluyla aynı). */
  readonly kapatabilir = input(false);
  readonly kapatilanSandikId = input<number | null>(null);
  readonly yukleniyor = input(false);
  /** Kalite penceresinin Grid bağlamı (proje + tipin Grid menü kodu); tipin Grid R'si yoksa null (düğme yok). */
  readonly kaliteBaglami = input<SandikKaliteBaglami | null>(null);
  /** Tipin Grid R'si ve grid-sandik-kalite-onayi W (kart vurgusu; pencere izni kendisi de denetler). */
  readonly kaliteYazabilir = input(false);

  readonly sandikSecildi = output<string>();
  readonly kapat = output<GridSandikKapatIstegi>();
  /** Kalite penceresinde madde, onay ya da ret: sayfa sandık listesini yeniler. */
  readonly kaliteGuncellendi = output<KaliteKontrolSonucu>();

  /** Kalite penceresi açık olan sandığın kimliği. */
  readonly kaliteSandikId = signal<number | null>(null);

  readonly suzgec = signal<GridSandikSuzgeci>('');
  readonly arama = signal('');

  readonly kartlar = computed(() => gridSandikKartlari(this.sandiklar(), this.urunler(), this.kapanisDurumlari()));

  readonly suzgecler = computed<SuzgecSecenegi[]>(() => {
    const kartlar = this.kartlar();
    const say = (s: GridSandikSuzgeci) => kartlar.filter(k => sandikKartiSuzgeceUyar(k, s)).length;
    const secenekler: SuzgecSecenegi[] = [
      { deger: 'acik', etiket: this.t('SUZGEC_ACIK'), sayi: say('acik') },
      { deger: 'kapali', etiket: this.t('SUZGEC_KAPALI'), sayi: say('kapali') },
      { deger: 'sevk', etiket: this.t('SUZGEC_SEVK'), sayi: say('sevk') },
    ];
    if (this.kapatabilir() && this.kapanisDurumlari()) {
      secenekler.push({ deger: 'kapatilabilir', etiket: this.t('SUZGEC_KAPATILABILIR'), sayi: say('kapatilabilir') });
    }
    return secenekler;
  });

  readonly gorunenler = computed<SandikKartGorunumu[]>(() =>
    sandikKartlariniSuz(this.kartlar(), this.suzgec(), this.arama()).map(k => this.gorunum(k)));

  readonly baslik = computed(() => this.t('SANDIKLAR_BASLIK').replace('{n}', String(this.gorunenler().length)));

  /** Açık kalite penceresinin sandığı (güncel listeden); kayıt kalktıysa ya da bağlam yoksa null. */
  readonly kaliteHedefi = computed<KaliteHedefi | null>(() => {
    const id = this.kaliteSandikId();
    const baglam = this.kaliteBaglami();
    if (id === null || !baglam) return null;
    const kart = this.kartlar().find(k => k.sandikId === id);
    if (!kart?.sandik) return null;
    return {
      baglam, sandik: kart.sandik, kilitli: sandikKilitliMi(kart.sandik), durumEtiketi: this.durumMetni(kart),
    };
  });

  suzgecSec(deger: GridSandikSuzgeci): void {
    this.suzgec.update(s => (s === deger ? '' : deger));
  }

  aramaDegisti(event: Event): void {
    this.arama.set((event.target as HTMLInputElement).value);
  }

  ac(g: SandikKartGorunumu): void {
    if (g.acilabilir) this.sandikSecildi.emit(g.kart.sandikNo);
  }

  kapatTiklandi(event: Event, g: SandikKartGorunumu): void {
    event.stopPropagation();
    if (!this.kapatabilir() || !g.kapatGorunur || g.kapatPasif || g.kart.sandikId === null) return;
    this.kapat.emit({ sandikId: g.kart.sandikId, sandikNo: g.kart.sandikNo });
  }

  /** Kartın tıklamasına düşmeden Kalite Kontrol penceresini açar (okuma; yazma pencerede denetlenir). */
  kaliteKontrolunuAc(event: Event, g: SandikKartGorunumu): void {
    event.stopPropagation();
    if (!g.kaliteDugmesi || g.kart.sandikId === null) return;
    this.kaliteSandikId.set(g.kart.sandikId);
  }

  private t(anahtar: string): string {
    return this.ts.translate(`GRID_GORUNUM.${anahtar}`);
  }

  private yerel(): string {
    return this.ts.currentLang() === 'en' ? 'en-US' : 'tr-TR';
  }

  /** 3K kartı gibi büyük harf durum metni; Türkçe i/ı doğru büyüsün diye dile göre. */
  private durumMetni(kart: GridSandikKarti): string {
    return (kart.durumAnahtari ? this.ts.translate(kart.durumAnahtari) : this.t('KAYITSIZ'))
      .toLocaleUpperCase(this.yerel());
  }

  /** Kalite satırı: düğme (kapalı/sevkli kayıtlı sandık, tipin Grid R'si), vurgu ve 3K kartının rozetleri. */
  private kaliteGorunumu(s: SandikDto | null): Pick<SandikKartGorunumu,
    'kaliteSatiri' | 'kaliteDugmesi' | 'kaliteVurgulu' | 'kaliteMadde' | 'kaliteDuzeltmeIpucu'> {
    if (!s) {
      return {
        kaliteSatiri: false, kaliteDugmesi: false, kaliteVurgulu: false, kaliteMadde: null,
        kaliteDuzeltmeIpucu: null,
      };
    }
    const kaliteDugmesi = this.kaliteBaglami() !== null &&
      (s.durumId === SandikDurum.Hazir || sandikSevkEdildiMi(s));
    const kaliteMadde = sandikKaliteMaddeRozetiVar(s)
      ? {
        sayi: s.kaliteMaddeSayisi ?? 0,
        toplam: s.kaliteMaddeToplam ?? 0,
        ozet: this.ts.translate('KALITE_KONTROL.KART_ROZETI')
          .replace('{n}', String(s.kaliteMaddeSayisi ?? 0))
          .replace('{toplam}', String(s.kaliteMaddeToplam ?? 0)),
      }
      : null;
    const kaliteDuzeltmeIpucu = sandikKaliteDuzeltmeBekliyorMu(s)
      ? this.ts.translate('KALITE_KONTROL.KART_DUZELTME_IPUCU')
        .replace('{n}', String(s.kaliteUygunsuzSayisi ?? 0))
      : null;
    return {
      kaliteSatiri: kaliteDugmesi || kaliteMadde !== null || kaliteDuzeltmeIpucu !== null,
      kaliteDugmesi,
      kaliteVurgulu: kaliteDugmesi && this.kaliteYazabilir() && s.gridKapattiMi === true && !sandikKilitliMi(s) &&
        sandikKaliteOnayiBekliyorMu(s),
      kaliteMadde,
      kaliteDuzeltmeIpucu,
    };
  }

  private gorunum(kart: GridSandikKarti): SandikKartGorunumu {
    const numara = kart.tur === 'numarasiz' ? this.t('NUMARASIZ') : kart.sandikNo;
    const yerel = this.yerel();
    const durumMetni = this.durumMetni(kart);
    const acilabilir = kart.tur !== 'numarasiz' && kart.satirSayisi > 0;
    // İzin yoksa düğme yine çizilir (pasif); karar o kullanıcı için hiç yüklenmez, döner simge yok.
    const kapatGorunur = kart.kapatmaAdayi;
    const kapatYetkisiz = !this.kapatabilir();
    // Karar yoksa düğme pasif: liste henüz gelmediyse döner simgeyle, kapatma sonrası düşürüldüyse yenilemeye kadar.
    const alinamadi = this.kapanisAlinamadi();
    const kararYok = kart.kapanisKarari === null && !alinamadi;
    const kararYukleniyor = this.kapanisDurumlari() === null && !alinamadi;
    const kapatilan = this.kapatilanSandikId();
    const kapanmaMetni = sandikTarihMetni(kart.kapanmaTarihi);
    const eksikMetni = kart.eksik
      ? sandikEksikMetni({ eksikUrunSayisi: kart.eksik.urun, eksikAdet: kart.eksik.adet }, {
        sablon: this.t('EKSIK'), yerel,
      })
      : null;
    return {
      kart,
      numara,
      durumMetni,
      satirMetni: this.t('SATIR_SAYISI').replace('{n}', String(kart.satirSayisi)),
      oranMetni: this.t('GRID_KAPANDI_ORANI')
        .replace('{kapanan}', String(kart.gridKapananSayisi)).replace('{toplam}', String(kart.satirSayisi)),
      sevkMetni: this.t('SEVKTE').replace('{n}', String(kart.sevkteSatirSayisi)),
      acilabilir,
      ariaEtiketi: acilabilir
        ? this.t('KARTI_AC').replace('{no}', numara)
        : `${numara} · ${durumMetni}`,
      ipucu: kart.tur === 'kayitsiz' ? this.t('KAYITSIZ_IPUCU')
        : kart.tur === 'numarasiz' ? this.t('NUMARASIZ_IPUCU') : null,
      kapanmaMetni,
      kapanmaIpucu: kapanmaMetni ? this.t('KAPANMA_IPUCU').replace('{tarih}', kapanmaMetni) : null,
      eksikMetni,
      eksikIpucu: eksikMetni ? this.t('EKSIK_IPUCU').replace('{eksik}', eksikMetni) : null,
      kapatGorunur,
      kapatYetkisiz,
      kapatPasif: kapatYetkisiz || kapatilan !== null || kararYok,
      kapatSuruyor: !kapatYetkisiz && (
        (kapatilan !== null && kapatilan === kart.sandikId) || (kapatGorunur && kararYukleniyor)),
      kapatIpucu: kapatYetkisiz ? this.ts.translate('COMMON.YETKI_YOK_ISLEM')
        : this.t(kararYok ? 'KAPAT_YUKLENIYOR' : 'KAPAT_IPUCU'),
      ...this.kaliteGorunumu(kart.sandik),
    };
  }
}
