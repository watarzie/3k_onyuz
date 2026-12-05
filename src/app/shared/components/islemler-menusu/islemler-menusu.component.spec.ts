import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { IslemlerMenusuComponent } from './islemler-menusu.component';

@Component({
  standalone: true,
  imports: [IslemlerMenusuComponent],
  template: `
    <app-islemler-menusu [birincil]="birincil()" [ikon]="ikon()">
      @if (duzenle()) {
        <button type="button" class="duzenle" (click)="tiklanan.set('duzenle')">Düzenle</button>
      }
      @if (sil()) {
        <div class="sarmal" (click)="$event.stopPropagation()">
          <button type="button" class="sil" (click)="tiklanan.set('sil')">Sil</button>
        </div>
      }
    </app-islemler-menusu>
    <p class="disarisi">dış alan</p>
  `,
})
class TestHostComponent {
  readonly duzenle = signal(true);
  readonly sil = signal(true);
  readonly tiklanan = signal('');
  readonly birincil = signal(false);
  readonly ikon = signal('ri-more-2-fill');
}

/** Konum testi: tetikleyici pencerenin üstüne ya da altına sabitlenir; menüde çok sayıda işlem vardır. */
@Component({
  standalone: true,
  imports: [IslemlerMenusuComponent],
  template: `
    <div class="konum-sarmal" [style.top.px]="ustte() ? 10 : null" [style.bottom.px]="ustte() ? null : 10">
      <app-islemler-menusu>
        @for (i of islemler(); track i) {
          <button type="button" [style.min-height.px]="ogeYuksekligi()">İşlem {{ i }}</button>
        }
      </app-islemler-menusu>
    </div>
  `,
  styles: [':host .konum-sarmal { position: fixed; right: 20px; }'],
})
class KonumHostComponent {
  readonly ustte = signal(false);
  readonly islemler = signal([1, 2, 3, 4, 5, 6, 7, 8]);
  /** Tahminden (38 px) uzun öğeler: panelin gerçek yüksekliği tahmini aşar. */
  readonly ogeYuksekligi = signal<number | null>(null);
}

describe('IslemlerMenusuComponent konumu', () => {
  async function ac(ustte: boolean, sayi: number, ogeYuksekligi: number | null = null) {
    await TestBed.configureTestingModule({ imports: [KonumHostComponent] }).compileComponents();
    const fixture = TestBed.createComponent(KonumHostComponent);
    fixture.componentInstance.ustte.set(ustte);
    fixture.componentInstance.ogeYuksekligi.set(ogeYuksekligi);
    fixture.componentInstance.islemler.set(Array.from({ length: sayi }, (_, i) => i + 1));
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const tetik = el.querySelector('.islemler-tetik') as HTMLButtonElement;
    tetik.click();
    fixture.detectChanges();
    const panel = el.querySelector('.islemler-panel.acik') as HTMLElement;
    const ilk = panel.querySelector('button') as HTMLElement;
    const sonuc = {
      tk: tetik.getBoundingClientRect(),
      kutu: panel.getBoundingClientRect(),
      ilk: ilk.getBoundingClientRect(),
      kayar: panel.scrollHeight > panel.clientHeight,
      panel,
    };
    fixture.nativeElement.remove();
    return sonuc;
  }

  // Panel yüksekliği öğe sayısından tahmin edilir; tahmin gerçek yükseklikten farklı olsa da panel tetikleyiciye bitişik
  // kalmalıdır (yukarı açılırken alt kenarından tutturulur). Eski hesap her öğede 2 px kayıyordu.
  for (const sayi of [3, 6, 8]) {
    it(`alttaki tetikleyicide ${sayi} işlemli panel yukarı açılır ve alt kenarı tetikleyiciye bitişiktir`, async () => {
      const { tk, kutu } = await ac(false, sayi);
      expect(kutu.bottom).toBeLessThanOrEqual(tk.top);
      expect(Math.abs(tk.top - 4 - kutu.bottom)).withContext('alt kenar ile tetikleyici arası').toBeLessThan(1);
    });
  }

  it('tahmin düşük kalsa da yukarı açılan panelin üstü pencere içindedir; panel kendi içinde kayar', async () => {
    // 8 öğe × 120 px: tahmin (316 px) tetikleyicinin üstüne sığar, gerçek yükseklik sığmaz.
    const { tk, kutu, ilk, kayar } = await ac(false, 8, 120);
    expect(kutu.top).withContext('panelin üstü').toBeGreaterThanOrEqual(0);
    expect(kutu.top).toBeGreaterThanOrEqual(7.5);
    expect(Math.abs(tk.top - 4 - kutu.bottom)).withContext('alt kenar tetikleyiciye bitişik').toBeLessThan(1);
    expect(ilk.top).withContext('ilk öğe erişilebilir').toBeGreaterThanOrEqual(kutu.top);
    expect(kayar).toBeTrue();
  });

  it('tahmin düşük kalsa da aşağı açılan panelin altı pencere içindedir', async () => {
    const { kutu, kayar } = await ac(true, 8, 120);
    expect(kutu.bottom).toBeLessThanOrEqual(window.innerHeight - 7.5);
    expect(kayar).toBeTrue();
  });

  it('üstteki tetikleyicide panel aşağı açılır ve üst kenarı tetikleyiciye bitişiktir', async () => {
    const { tk, kutu, panel } = await ac(true, 6);
    expect(Math.abs(kutu.top - (tk.bottom + 4))).toBeLessThan(1);
    expect(panel.style.bottom).toBe('');
  });
});

describe('IslemlerMenusuComponent', () => {
  let fixture: ComponentFixture<TestHostComponent>;
  let host: HTMLElement;

  const tetik = () => host.querySelector('.islemler-tetik') as HTMLButtonElement;
  const panelAcik = () => host.querySelector('.islemler-panel')!.classList.contains('acik');

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [TestHostComponent] }).compileComponents();
    fixture = TestBed.createComponent(TestHostComponent);
    host = fixture.nativeElement;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('tetikleyiciyle açılır, dışarı tıklama ve Esc ile kapanır', () => {
    tetik().click();
    fixture.detectChanges();
    expect(panelAcik()).toBeTrue();
    expect(tetik().getAttribute('aria-expanded')).toBe('true');

    (host.querySelector('.disarisi') as HTMLElement).click();
    fixture.detectChanges();
    expect(panelAcik()).toBeFalse();

    tetik().click();
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(panelAcik()).toBeFalse();
  });

  it('işleme tıklanınca işlem çalışır ve menü kapanır; işlem tıklamayı durdursa da', () => {
    tetik().click();
    fixture.detectChanges();
    (host.querySelector('.sil') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.tiklanan()).toBe('sil');
    expect(panelAcik()).toBeFalse();
  });

  it('birincil görünüm ve simge girdileri tetikleyiciye uygulanır', () => {
    expect(tetik().classList.contains('birincil')).toBeFalse();
    fixture.componentInstance.birincil.set(true);
    fixture.componentInstance.ikon.set('ri-file-add-line');
    fixture.detectChanges();
    expect(tetik().classList.contains('birincil')).toBeTrue();
    expect(tetik().querySelector('i')!.classList.contains('ri-file-add-line')).toBeTrue();
  });

  it('dışarıdaki bir kapsayıcı kaydırılınca menü kapanır; panelin kendi kaydırması kapatmaz', () => {
    tetik().click();
    fixture.detectChanges();
    host.querySelector('.islemler-panel')!.dispatchEvent(new Event('scroll'));
    fixture.detectChanges();
    expect(panelAcik()).toBeTrue();
    host.querySelector('.disarisi')!.dispatchEvent(new Event('scroll'));
    fixture.detectChanges();
    expect(panelAcik()).toBeFalse();
  });

  it('izinlerle bütün işlemler gizlenince tetikleyici de gizlenir', async () => {
    expect(tetik().classList.contains('d-none')).toBeFalse();
    fixture.componentInstance.duzenle.set(false);
    fixture.componentInstance.sil.set(false);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(tetik().classList.contains('d-none')).toBeTrue();
  });
});
