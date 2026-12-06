import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { TranslationService } from '../../../core/services/translation.service';
import { GridSandikKapanisDurumuDto, GridUrunDto, SandikDto } from '../../../shared/models/index';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';
import {
  GridSandikKarti, GridSandikSuzgeci, gridSandikKartlari, sandikKartiSuzgeceUyar, sandikKartlariniSuz,
} from '../ortak/grid-sandik-gorunumu';

/** Kartın "Sandığı kapat" isteği; akış (onay, istek, 202, yenileme) sayfadadır. */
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
}

interface SuzgecSecenegi {
  deger: GridSandikSuzgeci;
  etiket: string;
  sayi: number;
}

/**
 * Grid ürünlerinin sandık görünümü: projenin sandık kayıtları kart olarak, her kartta 3K durumu, Grid satır sayısı ve
 * Grid durum dağılımı (satır adedi). Karta tıklama listeyi o sandığa süzer; "Sandığı kapat" yalnız izin varken ve
 * sunucu kapatılabilir dediğinde görünür. Toplu kapatma yoktur.
 */
@Component({
  selector: 'app-grid-sandiklar',
  standalone: true,
  imports: [TranslatePipe],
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
    if (!this.kapatabilir() || !g.kart.kapatilabilir || g.kart.sandikId === null || this.kapatilanSandikId() !== null) {
      return;
    }
    this.kapat.emit({ sandikId: g.kart.sandikId, sandikNo: g.kart.sandikNo });
  }

  private t(anahtar: string): string {
    return this.ts.translate(`GRID_GORUNUM.${anahtar}`);
  }

  private gorunum(kart: GridSandikKarti): SandikKartGorunumu {
    const numara = kart.tur === 'numarasiz' ? this.t('NUMARASIZ') : kart.sandikNo;
    const durumMetni = kart.durumAnahtari ? this.ts.translate(kart.durumAnahtari) : this.t('KAYITSIZ');
    const acilabilir = kart.tur !== 'numarasiz' && kart.satirSayisi > 0;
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
    };
  }
}
