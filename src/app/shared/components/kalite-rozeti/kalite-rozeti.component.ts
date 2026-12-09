import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { TranslationService } from '../../../core/services/translation.service';

/** Kart köşesi (~58px) ya da pencere (~132px). */
export type KaliteRozetiBoyutu = 'kucuk' | 'buyuk';

/** Halka üzerindeki süs noktası (SVG kullanıcı birimi). */
interface RozetNoktasi {
  x: number;
  y: number;
  r: number;
}

/** Madalyon merkezi ve halka yarıçapları (viewBox 0 0 120 130; altta kurdele kuyrukları). */
const MERKEZ_X = 60;
const MERKEZ_Y = 58;
const YAZI_YARICAPI = 41.5;

function nokta(aciDerece: number, r: number): RozetNoktasi {
  const aci = (aciDerece * Math.PI) / 180;
  return {
    x: Math.round((MERKEZ_X + YAZI_YARICAPI * Math.cos(aci)) * 100) / 100,
    y: Math.round((MERKEZ_Y + YAZI_YARICAPI * Math.sin(aci)) * 100) / 100,
    r,
  };
}

/** Büyük rozet: iki yanda (üst ve alt yazının arasında, yatayın hafif altında) üçer nokta. */
const YAN_NOKTALAR: readonly RozetNoktasi[] =
  [-2, 9, 20, 160, 171, 182].map((a) => nokta(a, 1.7));
/** Küçük rozet: yazı okunamayacağı için halka boyunca nokta dizisi. */
const HALKA_NOKTALARI: readonly RozetNoktasi[] =
  Array.from({ length: 16 }, (_, i) => nokta(i * 22.5, 2.3));

let rozetSayaci = 0;

/**
 * "Kalite onaylı" madalyonu: kurdeleli yeşil halka, kavisli "KALİTE KONTROL / ONAYLANDI" yazısı,
 * koyu iç daire ve ucu halkadan taşan büyük onay işareti. Saf, özgün inline SVG; renkler panelin
 * çam yeşili token'larıdır.
 *
 * - `boyut="kucuk"` kart köşesi içindir: yazı okunamayacağı için halka nokta dizisiyle süslenir.
 * - `damga` true ise rozet bir kez "mühür basma" animasyonuyla gelir (azaltılmış hareket
 *   tercihinde gelmez). Animasyonun son parçası (halkadan yayılan dalga) bitince `damgaBitti`
 *   yayılır; kullanan taraf `damga`'yı kapatır ki rozet yeniden çizilince (süzgeç, pencere) tekrar
 *   oynamasın.
 * - SVG kimlikleri (gradyan, yol, süzgeç) örnek başına benzersizdir; sayfada çok rozet olabilir.
 * - Ekran okuyucu için tek görsel (`role="img"`); adı `etiket` ya da "Kalite onaylı".
 */
@Component({
  selector: 'app-kalite-rozeti',
  standalone: true,
  templateUrl: './kalite-rozeti.component.html',
  styleUrl: './kalite-rozeti.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'kalite-rozeti',
    '[class.kalite-rozeti--buyuk]': "boyut() === 'buyuk'",
    '[class.kalite-rozeti--damga]': 'damga()',
    '(animationend)': 'animasyonBitti($event)',
  },
})
export class KaliteRozetiComponent {
  readonly boyut = input<KaliteRozetiBoyutu>('kucuk');
  /** Onay bu oturumda yeni verildi: mühür basma animasyonu bir kez oynar. */
  readonly damga = input(false);
  /** Erişilebilir ad (ör. "Kalite onayı: onaylayan · tarih"); boşsa "Kalite onaylı". */
  readonly etiket = input('');
  /** Mühür animasyonu tamamlandı (son parça: `::after` dalgası). */
  readonly damgaBitti = output<void>();

  private readonly ts = inject(TranslationService);

  private readonly kimlik = `kalite-rozeti-${++rozetSayaci}`;
  readonly id = {
    halka: `${this.kimlik}-halka`,
    ic: `${this.kimlik}-ic`,
    isaret: `${this.kimlik}-isaret`,
    kurdele: `${this.kimlik}-kurdele`,
    golge: `${this.kimlik}-golge`,
    ustYol: `${this.kimlik}-ust`,
    altYol: `${this.kimlik}-alt`,
  };
  /** `fill="url(#…)"` değerleri (şablonda birleştirme yapılmaz). */
  readonly url = {
    halka: `url(#${this.id.halka})`,
    ic: `url(#${this.id.ic})`,
    isaret: `url(#${this.id.isaret})`,
    kurdele: `url(#${this.id.kurdele})`,
    golge: `url(#${this.id.golge})`,
  };
  readonly href = { ust: `#${this.id.ustYol}`, alt: `#${this.id.altYol}` };

  readonly yaziVar = computed(() => this.boyut() === 'buyuk');
  readonly noktalar = computed(() => (this.yaziVar() ? YAN_NOKTALAR : HALKA_NOKTALARI));
  readonly ustYazi = computed(() => this.ts.translate('KALITE_ROZETI.UST'));
  readonly altYazi = computed(() => this.ts.translate('KALITE_ROZETI.ALT'));
  readonly erisilebilirAd = computed(() =>
    this.etiket().trim() || this.ts.translate('KALITE_ROZETI.ETIKET'));

  /** Mühür iki animasyondur (SVG basma + `::after` dalga); dalga en son biter. */
  animasyonBitti(olay: AnimationEvent): void {
    if (this.damga() && olay.pseudoElement === '::after') this.damgaBitti.emit();
  }
}
