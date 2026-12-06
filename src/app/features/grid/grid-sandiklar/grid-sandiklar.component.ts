import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { TranslationService } from '../../../core/services/translation.service';
import { GridSandikKapanisDurumuDto, GridUrunDto, SandikDto } from '../../../shared/models/index';
import { KaliteRozetiComponent } from '../../../shared/components/kalite-rozeti/kalite-rozeti.component';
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
  /** "Kapat": izin varken Grid satırı olan açık kayıtlı sandıkta görünür. */
  kapatGorunur: boolean;
  /** Kapanış kararı henüz yoksa (yükleniyor) ya da başka kapatma sürerken pasif. */
  kapatPasif: boolean;
  /** Bu sandık kapatılıyor ya da karar yükleniyor: döner simge. */
  kapatSuruyor: boolean;
  kapatIpucu: string;
}

interface SuzgecSecenegi {
  deger: GridSandikSuzgeci;
  etiket: string;
  sayi: number;
}

/**
 * Grid ürünlerinin sandık görünümü: projenin sandık kayıtları kart olarak, her kartta 3K durumu, Grid satır sayısı ve
 * Grid durum dağılımı (satır adedi); görünüm 3K sandık kartının dilidir. Karta tıklama listeyi o sandığa süzer. "Kapat"
 * izin varken Grid satırı olan her açık sandıkta görünür; kapatılamama nedeni kartta yazılmaz, tıklanınca uyarı olur.
 * Toplu kapatma yoktur.
 */
@Component({
  selector: 'app-grid-sandiklar',
  standalone: true,
  imports: [KaliteRozetiComponent, TranslatePipe],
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

  readonly sandikSecildi = output<string>();
  readonly kapat = output<GridSandikKapatIstegi>();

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
    if (!g.kapatGorunur || g.kapatPasif || g.kart.sandikId === null) return;
    this.kapat.emit({ sandikId: g.kart.sandikId, sandikNo: g.kart.sandikNo });
  }

  private t(anahtar: string): string {
    return this.ts.translate(`GRID_GORUNUM.${anahtar}`);
  }

  private gorunum(kart: GridSandikKarti): SandikKartGorunumu {
    const numara = kart.tur === 'numarasiz' ? this.t('NUMARASIZ') : kart.sandikNo;
    // 3K kartı gibi büyük harf; Türkçe i/ı doğru büyüsün diye dile göre.
    const yerel = this.ts.currentLang() === 'en' ? 'en-US' : 'tr-TR';
    const durumMetni = (kart.durumAnahtari ? this.ts.translate(kart.durumAnahtari) : this.t('KAYITSIZ'))
      .toLocaleUpperCase(yerel);
    const acilabilir = kart.tur !== 'numarasiz' && kart.satirSayisi > 0;
    const kapatGorunur = this.kapatabilir() && kart.kapatmaAdayi;
    // Karar yoksa düğme pasif: liste henüz gelmediyse döner simgeyle, kapatma sonrası düşürüldüyse yenilemeye kadar.
    const alinamadi = this.kapanisAlinamadi();
    const kararYok = kart.kapanisKarari === null && !alinamadi;
    const kararYukleniyor = this.kapanisDurumlari() === null && !alinamadi;
    const kapatilan = this.kapatilanSandikId();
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
      kapatGorunur,
      kapatPasif: kapatilan !== null || kararYok,
      kapatSuruyor: (kapatilan !== null && kapatilan === kart.sandikId) || (kapatGorunur && kararYukleniyor),
      kapatIpucu: this.t(kararYok ? 'KAPAT_YUKLENIYOR' : 'KAPAT_IPUCU'),
    };
  }
}
