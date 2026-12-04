import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { SandikDetayComponent } from './sandik-detay.component';
import { SandikService } from '../../../core/services/sandik.service';
import { ProjeService } from '../../../core/services/proje.service';
import { LookupService } from '../../../core/services/lookup.service';
import { ToastService } from '../../../core/services/toast.service';
import { AuthService } from '../../../core/auth/auth.service';
import { PermissionService } from '../../../core/services/permission.service';
import { ConfirmService } from '../../../core/services/confirm.service';
import { TranslationService } from '../../../core/services/translation.service';
import { ProjeTipi } from '../../../core/constants/enums';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { SandikDetayDto } from '../../../shared/models';

describe('Sandık detayı: sandık malzemeleri girişi', () => {
  let sandikApi: jasmine.SpyObj<SandikService>;
  let izinler: Record<string, 'R' | 'W'>;
  const sandik: SandikDetayDto = {
    id: 30, sandikNo: '5', durumId: 2, durumMetni: 'Hazırlanıyor', depoLokasyonId: 1, depoLokasyonMetni: '3K',
    icerikler: [],
  };

  function kur(menuKod: string, projeTipi: ProjeTipi) {
    sandikApi = jasmine.createSpyObj('SandikService', [
      'getSandikIcerik', 'getSandiklar', 'durumGecmisi', 'getMalzemeler', 'malzemeAdlari',
    ]);
    sandikApi.getSandikIcerik.and.returnValue(of({ isSuccess: true, value: structuredClone(sandik) }));
    sandikApi.durumGecmisi.and.returnValue(of({ isSuccess: true, value: [] }));
    sandikApi.getSandiklar.and.returnValue(of({ isSuccess: true, value: [] }));
    sandikApi.getMalzemeler.and.returnValue(of({
      isSuccess: true,
      value: {
        sandikId: 30, projeId: 10, sandikNo: '5', duzenlenebilir: true, duzenlenemezNedeni: null, kaliteOnayli: false,
        surum: 'S1', satirlar: [],
      },
    }));
    sandikApi.malzemeAdlari.and.returnValue(of({ isSuccess: true, value: [] }));
    TestBed.configureTestingModule({
      imports: [SandikDetayComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: convertToParamMap({ projeId: '10', sandikId: '30' }), data: { menuKod, projeTipi } },
          },
        },
        { provide: SandikService, useValue: sandikApi },
        { provide: ProjeService, useValue: {} },
        { provide: LookupService, useValue: { getLookups: () => of({}) } },
        { provide: AuthService, useValue: { currentUser: () => ({ id: 7 }) } },
        { provide: ConfirmService, useValue: jasmine.createSpyObj('ConfirmService', ['ask']) },
        {
          provide: PermissionService,
          useValue: {
            loaded: () => true,
            hasAccess: (kod: string) => !!izinler[kod],
            canWrite: (kod: string) => izinler[kod] === 'W',
          },
        },
        { provide: ToastService, useValue: jasmine.createSpyObj('ToastService', ['success', 'error', 'info', 'warning']) },
      ],
    });
    TestBed.inject(TranslationService).switchLanguage('tr');
  }

  function render() {
    const fixture = TestBed.createComponent(SandikDetayComponent);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('malzeme izniyle başlıktaki "Sandık Malzemeleri" düğmesi pencereyi açar (normal proje sandık yönetimi)', () => {
    izinler = { [YETKI.SANDIK.YONETIMI]: 'W', [YETKI.SANDIK.MALZEME_KULLANIMI]: 'W' };
    kur(YETKI.SANDIK.YONETIMI, ProjeTipi.Normal);
    const { fixture, el } = render();
    const dugme = el.querySelector<HTMLButtonElement>('.sd-malzemeler')!;
    expect(dugme).not.toBeNull();
    expect(el.querySelector('app-sandik-malzemeleri-penceresi')).toBeNull();

    dugme.click();
    fixture.detectChanges();

    expect(el.querySelector('app-sandik-malzemeleri-penceresi')).not.toBeNull();
    expect(sandikApi.getMalzemeler).toHaveBeenCalledOnceWith(30);
  });

  it('yedek projenin sandık ekranında da tipin sandık izni + malzeme izniyle görünür', () => {
    izinler = { [YETKI.YEDEK.SANDIKLAR]: 'R', [YETKI.SANDIK.MALZEME_KULLANIMI]: 'R' };
    kur(YETKI.YEDEK.SANDIKLAR, ProjeTipi.Yedek);
    const { el } = render();
    expect(el.querySelector('.sd-malzemeler')).not.toBeNull();
  });

  it('malzeme izni yoksa düğme yoktur', () => {
    izinler = { [YETKI.SANDIK.UCK_MODULU]: 'W' };
    kur(YETKI.SANDIK.UCK_MODULU, ProjeTipi.Normal);
    const { el } = render();
    expect(el.querySelector('.sd-malzemeler')).toBeNull();
  });
});
