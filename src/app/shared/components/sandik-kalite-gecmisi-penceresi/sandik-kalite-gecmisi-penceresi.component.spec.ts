import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { SandikService } from '../../../core/services/sandik.service';
import { TranslationService } from '../../../core/services/translation.service';
import { SandikKaliteGecmisiPenceresiComponent } from './sandik-kalite-gecmisi-penceresi.component';

describe('Sandık kalite onay geçmişi penceresi', () => {
  let sandikApi: jasmine.SpyObj<SandikService>;

  beforeEach(() => {
    sandikApi = jasmine.createSpyObj<SandikService>('SandikService', ['kaliteOnayGecmisi']);
    sandikApi.kaliteOnayGecmisi.and.returnValue(of({
      isSuccess: true,
      value: { sandikId: 30, sandikNo: '7', gecerliOnayVar: false, kayitlar: [] },
    }));
    TestBed.configureTestingModule({
      imports: [SandikKaliteGecmisiPenceresiComponent],
      providers: [{ provide: SandikService, useValue: sandikApi }],
    });
    TestBed.inject(TranslationService).switchLanguage('tr');
  });

  function render(sandikNo = '7') {
    const fixture = TestBed.createComponent(SandikKaliteGecmisiPenceresiComponent);
    fixture.componentRef.setInput('sandikId', 30);
    fixture.componentRef.setInput('sandikNo', sandikNo);
    fixture.detectChanges();
    let kapandi = 0;
    fixture.componentInstance.kapat.subscribe(() => kapandi++);
    return { fixture, el: fixture.nativeElement as HTMLElement, kapandi: () => kapandi };
  }

  it('erişilebilir pencere: başlık, sandık numarası ve gömülü geçmiş', () => {
    const { el } = render();
    const pencere = el.querySelector('[role="dialog"]')!;
    expect(pencere.getAttribute('aria-modal')).toBe('true');
    expect(pencere.getAttribute('aria-labelledby')).toBe('sandik-kalite-gecmisi-baslik');
    expect(el.querySelector('#sandik-kalite-gecmisi-baslik')!.textContent).toContain('Kalite Onay Geçmişi');
    expect(el.querySelector('#sandik-kalite-gecmisi-aciklama')!.textContent).toContain('Sandık 7');
    expect(el.querySelector('app-sandik-kalite-gecmisi .skg-bos')).not.toBeNull();
    expect(sandikApi.kaliteOnayGecmisi).toHaveBeenCalledOnceWith(30);
  });

  it('sandık numarası yoksa yalnız açıklama', () => {
    const { el } = render('  ');
    const aciklama = el.querySelector('#sandik-kalite-gecmisi-aciklama')!.textContent!;
    expect(aciklama).not.toContain('Sandık  ');
    expect(aciklama).toContain('Kim, ne zaman onayladı');
  });

  it('Kapat, başlıktaki kapat, arka plan ve Esc sormadan kapatır', () => {
    const { el, kapandi } = render();
    el.querySelector<HTMLButtonElement>('.skgp-kapat')!.click();
    el.querySelector<HTMLButtonElement>('.tz-modal__close')!.click();
    el.querySelector<HTMLElement>('.tz-modal-backdrop')!.click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(kapandi()).toBe(4);
  });

  it('açılışta odak kapat düğmesine gelir; kapanınca açan düğmeye döner', async () => {
    const acan = document.createElement('button');
    acan.textContent = 'Geçmiş';
    document.body.appendChild(acan);
    try {
      acan.focus();
      const { fixture, el } = render();
      await fixture.whenStable();
      expect(document.activeElement).toBe(el.querySelector('.tz-modal__close'));

      fixture.destroy();
      expect(document.activeElement).toBe(acan);
    } finally {
      acan.remove();
    }
  });
});
