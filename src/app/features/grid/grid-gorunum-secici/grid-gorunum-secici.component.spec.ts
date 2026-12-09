import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslationService } from '../../../core/services/translation.service';
import { GridGorunum } from '../ortak/grid-sandik-gorunumu';
import { GridGorunumSeciciComponent } from './grid-gorunum-secici.component';

describe('Grid görünüm seçimi paneli', () => {
  function kur() {
    TestBed.configureTestingModule({
      imports: [GridGorunumSeciciComponent],
      providers: [{
        provide: TranslationService,
        useValue: { currentLang: signal('tr'), translate: (a: string) => (a.endsWith('_SAYISI') ? `{n} ${a}` : a) },
      }],
    });
    const fixture = TestBed.createComponent(GridGorunumSeciciComponent);
    fixture.componentRef.setInput('urunSayisi', 12);
    fixture.componentRef.setInput('sandikSayisi', 3);
    fixture.detectChanges();
    return { fixture, kok: fixture.nativeElement as HTMLElement };
  }

  it('iki seçenek sayılarıyla görünür; tıklanan seçenek bildirilir', () => {
    const { fixture, kok } = kur();
    const secilen: GridGorunum[] = [];
    fixture.componentInstance.secildi.subscribe(g => secilen.push(g));

    const liste = kok.querySelector<HTMLButtonElement>('[data-gorunum-sec="liste"]')!;
    const sandik = kok.querySelector<HTMLButtonElement>('[data-gorunum-sec="sandik"]')!;
    expect(liste.textContent).toContain('12 GRID_GORUNUM.URUN_SAYISI');
    expect(sandik.textContent).toContain('3 GRID_GORUNUM.SANDIK_SAYISI');

    sandik.click();
    liste.click();
    expect(secilen).toEqual(['sandik', 'liste']);
  });

  it('yüklenirken sayılar yerine bekleme işareti gösterilir', () => {
    const { fixture, kok } = kur();
    fixture.componentRef.setInput('yukleniyor', true);
    fixture.detectChanges();
    expect(kok.querySelectorAll('.spinner-border').length).toBe(2);
    expect(kok.textContent).not.toContain('URUN_SAYISI');
  });
});
