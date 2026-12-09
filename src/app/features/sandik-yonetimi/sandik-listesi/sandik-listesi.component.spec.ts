import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { SandikListesiComponent } from './sandik-listesi.component';
import { SandikService } from '../../../core/services/sandik.service';
import { LookupService } from '../../../core/services/lookup.service';
import { ToastService } from '../../../core/services/toast.service';
import { ConfirmService } from '../../../core/services/confirm.service';
import { PermissionService } from '../../../core/services/permission.service';
import { TranslationService } from '../../../core/services/translation.service';
import { ProjeTipi, SandikDurum } from '../../../core/constants/enums';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { SandikDto } from '../../../shared/models';

/** Proje sandık listesi (Ambalaj "Sandık ölçüleri" bağlantısı): doğal sıra, ölçü sütunu ve ölçüyle arama. */
describe('SandikListesiComponent', () => {
  const sandik = (id: number, sandikNo: string, ek: Partial<SandikDto> = {}): SandikDto => ({
    id, sandikNo, durumId: SandikDurum.Hazirlaniyor, durumMetni: 'Hazırlanıyor', depoLokasyonId: 1,
    depoLokasyonMetni: '3K', urunSayisi: 1, isManuelSandik: false, silinebilirMi: false, depodaSayilacakMi: true,
    kaliteOnayliMi: false, ...ek,
  });

  function kur(sandiklar: SandikDto[]) {
    const sandikApi = jasmine.createSpyObj<SandikService>('SandikService', ['getSandiklar']);
    sandikApi.getSandiklar.and.returnValue(of({ isSuccess: true, value: sandiklar }));
    TestBed.configureTestingModule({
      imports: [SandikListesiComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ projeId: '10' }),
              data: { menuKod: YETKI.SANDIK.YONETIMI, projeTipi: ProjeTipi.Normal },
            },
          },
        },
        { provide: SandikService, useValue: sandikApi },
        { provide: LookupService, useValue: { getLookups: () => of({}) } },
        { provide: ToastService, useValue: jasmine.createSpyObj('ToastService', ['success', 'error']) },
        { provide: ConfirmService, useValue: jasmine.createSpyObj('ConfirmService', ['ask']) },
        { provide: PermissionService, useValue: { canWrite: () => false, hasAccess: () => true } },
      ],
    });
    TestBed.inject(TranslationService).switchLanguage('tr');
    const fixture = TestBed.createComponent(SandikListesiComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const numaralar = () =>
      Array.from(el.querySelectorAll('tbody tr')).map((tr) => tr.querySelector('td')!.textContent!.trim());
    const ara = (metin: string) => {
      const kutu = el.querySelector<HTMLInputElement>('.search-box input')!;
      kutu.value = metin;
      kutu.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    return { fixture, el, numaralar, ara };
  }

  it('sunucu metin sırasıyla gönderse de sandıkları doğal numara sırasıyla gösterir', () => {
    const { numaralar } = kur([sandik(1, '1'), sandik(10, '10'), sandik(11, '11'), sandik(2, '2'), sandik(3, '2-1')]);
    expect(numaralar()).toEqual(['1', '2', '2-1', '10', '11']);
  });

  it('ölçü sütunu boy × en × yükseklik mm; ölçüsü olmayan sandıkta tire', () => {
    const { el } = kur([
      sandik(1, '1', { boy: 1400, en: 1200, yukseklik: 900 }),
      sandik(2, '2'),
      sandik(3, '3', { boy: 800 }),
    ]);
    const olculer = Array.from(el.querySelectorAll('[data-sandik-olcu]')).map((td) => td.textContent!.trim());
    expect(olculer).toEqual(['1400 × 1200 × 900 mm', '—', '800 × — × — mm']);
    expect(el.querySelector('thead')!.textContent).toContain('Ölçü');
  });

  it('arama ölçüyle de eşleşir; sıra korunur', () => {
    const { numaralar, ara } = kur([
      sandik(10, '10', { boy: 1400, en: 1000, yukseklik: 800 }),
      sandik(2, '2', { boy: 1200, en: 1400, yukseklik: 900 }),
      sandik(3, '3', { boy: 600, en: 600, yukseklik: 600 }),
    ]);
    ara('1400');
    expect(numaralar()).toEqual(['2', '10']);
    ara('3');
    expect(numaralar()).toEqual(['3']);
    ara('');
    expect(numaralar()).toEqual(['2', '3', '10']);
  });
});
