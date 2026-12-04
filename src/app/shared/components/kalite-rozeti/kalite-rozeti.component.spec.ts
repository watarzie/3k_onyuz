import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslationService } from '../../../core/services/translation.service';
import { KaliteRozetiBoyutu, KaliteRozetiComponent } from './kalite-rozeti.component';

@Component({
  standalone: true,
  imports: [KaliteRozetiComponent],
  template: `
    <app-kalite-rozeti class="r1" [boyut]="boyut()" [damga]="damga()" [etiket]="etiket()"
      (damgaBitti)="damgaBitti.set(damgaBitti() + 1)" />
    <app-kalite-rozeti class="r2" boyut="buyuk" />
  `,
})
class SarmalayiciComponent {
  readonly boyut = signal<KaliteRozetiBoyutu>('kucuk');
  readonly damga = signal(false);
  readonly etiket = signal('');
  readonly damgaBitti = signal(0);
}

/** Madalyon merkezi (viewBox birimi; bileşendeki MERKEZ_X / MERKEZ_Y). */
const MERKEZ = { x: 60, y: 58 };
/** Noktanın merkeze göre açısı (derece; 0 = sağ, -90 = tepe, saat yönünün tersi negatif). */
const aci = (p: { x: number; y: number }) => (Math.atan2(p.y - MERKEZ.y, p.x - MERKEZ.x) * 180) / Math.PI;

describe('Kalite rozeti', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [SarmalayiciComponent] });
    TestBed.inject(TranslationService).switchLanguage('tr');
  });

  function render() {
    const fixture = TestBed.createComponent(SarmalayiciComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, el, r1: el.querySelector<HTMLElement>('.r1')!, r2: el.querySelector<HTMLElement>('.r2')! };
  }

  const yazilar = (rozet: Element) =>
    Array.from(rozet.querySelectorAll('textPath')).map((t) => (t.textContent ?? '').trim());

  it('küçük boyutta yazı yok; halka nokta dizisiyle süslenir, işaret ve kurdeleler var', () => {
    const { r1 } = render();
    expect(r1.classList).not.toContain('kalite-rozeti--buyuk');
    expect(r1.querySelectorAll('textPath').length).toBe(0);
    expect(r1.querySelectorAll('.kr-nokta').length).toBe(16);
    expect(r1.querySelector('.kr-isaret')).not.toBeNull();
    expect(r1.querySelectorAll('.kr-kurdele').length).toBe(2);
  });

  it('büyük boyutta kavisli yazı seçili dilde (üst/alt) ve iki yanda üçer nokta', () => {
    const { fixture, r2 } = render();
    expect(r2.classList).toContain('kalite-rozeti--buyuk');
    expect(yazilar(r2)).toEqual(['KALİTE KONTROL', 'ONAYLANDI']);
    expect(r2.querySelectorAll('.kr-nokta').length).toBe(6);

    TestBed.inject(TranslationService).switchLanguage('en');
    fixture.detectChanges();
    expect(yazilar(r2)).toEqual(['QUALITY CONTROL', 'APPROVED']);
  });

  it('SVG kimlikleri örnek başına benzersiz; dolgu, süzgeç ve yazı yolu kendi kimliğine bağlanır', () => {
    const { fixture, r1, r2 } = render();
    fixture.componentInstance.boyut.set('buyuk');
    fixture.detectChanges();

    const kimlikler = (rozet: Element) => Array.from(rozet.querySelectorAll('[id]')).map((e) => e.id);
    const k1 = kimlikler(r1);
    const k2 = kimlikler(r2);
    expect(k1.length).toBe(7);
    expect(k1.filter((id) => k2.includes(id))).toEqual([]);
    expect(new Set([...k1, ...k2]).size).toBe(k1.length + k2.length);

    for (const rozet of [r1, r2]) {
      const ids = kimlikler(rozet);
      const halka = rozet.querySelector('.kr-halka')!.getAttribute('fill')!;
      const isaret = rozet.querySelector('.kr-isaret')!;
      expect(ids).toContain(halka.slice(5, -1));
      expect(ids).toContain(isaret.getAttribute('fill')!.slice(5, -1));
      expect(ids).toContain(isaret.getAttribute('filter')!.slice(5, -1));
      for (const yol of Array.from(rozet.querySelectorAll('textPath'))) {
        expect(ids).toContain(yol.getAttribute('href')!.slice(1));
      }
    }
  });

  it('tek görsel olarak erişilebilir: role="img", ad etiketten ya da varsayılan', () => {
    const { fixture, r1 } = render();
    const svg = r1.querySelector('svg')!;
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-label')).toBe('Kalite onaylı');

    fixture.componentInstance.etiket.set('Kalite onayı: Deneme Kişi · 20.11.2026 09:15');
    fixture.detectChanges();
    expect(svg.getAttribute('aria-label')).toBe('Kalite onayı: Deneme Kişi · 20.11.2026 09:15');
  });

  // Büyük rozette onay işaretinin halkadan taşan uzun kolu yazı bandını ≈ -48°'de keser (kol kenarı (54,65)→(98,18),
  // r = 37.6…45.4 bandında ≈ -46°, konturla ≈ -48°). Eski yerleşimde son harfin bitişi -67°'deydi ve gerçek ekranda
  // (1x, kontur + gölge) "KONTR…" kolun dibinde kalıp okunmuyordu; yenisi ≈ -81°. Sınır -75°: eski yerleşim bu testte
  // kalır, yeni yerleşim kola ≈ 33° uzaktır. İlk harfin başı sol yandaki noktaların (≈ -178°) sağında kalmalı.
  // Ölçüm tarayıcının gerçek yerleşimidir (getStart/EndPositionOfChar, viewBox birimi); textLength sabit olduğu için
  // yazı tipi (başsız Chrome'da yedek yazı tipi) değişse de uzunluk aynıdır.
  for (const [dil, beklenen] of [['tr', 'KALİTE KONTROL'], ['en', 'QUALITY CONTROL']] as const) {
    it(`büyük rozette üst yazı (${dil}: ${beklenen}) onay işaretinin koluna binmez`, () => {
      TestBed.inject(TranslationService).switchLanguage(dil);
      const { r2 } = render();
      const yazi = r2.querySelector<SVGTextElement>('text.kr-yazi')!;
      expect((yazi.textContent ?? '').trim()).toBe(beklenen);

      const n = yazi.getNumberOfChars();
      expect(n).toBe(beklenen.length);
      const bas = aci(yazi.getStartPositionOfChar(0));
      const son = aci(yazi.getEndPositionOfChar(n - 1));

      expect(son).withContext(`son harfin bitişi ${son.toFixed(1)}°`).toBeLessThanOrEqual(-75);
      expect(bas).withContext(`ilk harfin başı ${bas.toFixed(1)}°`).toBeGreaterThan(-176);
      expect(bas).toBeLessThan(son);
    });
  }

  it('damga girdisi mühür animasyonu sınıfını yalnız true iken verir', () => {
    const { fixture, r1, r2 } = render();
    expect(r1.classList).not.toContain('kalite-rozeti--damga');

    fixture.componentInstance.damga.set(true);
    fixture.detectChanges();
    expect(r1.classList).toContain('kalite-rozeti--damga');
    expect(r2.classList).not.toContain('kalite-rozeti--damga');
  });

  it('mühürün son parçası (::after dalgası) bitince damgaBitti yayılır; SVG basma animasyonu ve damgasız rozet yaymaz',
    () => {
      const { fixture, r1 } = render();
      const bitir = (pseudoElement: string) =>
        r1.dispatchEvent(new AnimationEvent('animationend', { animationName: 'x', pseudoElement, bubbles: true }));

      bitir('::after');
      expect(fixture.componentInstance.damgaBitti()).withContext('damga yokken').toBe(0);

      fixture.componentInstance.damga.set(true);
      fixture.detectChanges();
      r1.querySelector('svg')!.dispatchEvent(new AnimationEvent('animationend', { animationName: 'x', bubbles: true }));
      expect(fixture.componentInstance.damgaBitti()).withContext('SVG basma bitti, dalga sürüyor').toBe(0);

      bitir('::after');
      expect(fixture.componentInstance.damgaBitti()).toBe(1);
    });
});
