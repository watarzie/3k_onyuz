import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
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
import { SandikMalzemeleriComponent } from '../../../shared/components/sandik-malzemeleri/sandik-malzemeleri.component';

describe('Sandık detayı: sandık malzemeleri girişi', () => {
  let sandikApi: jasmine.SpyObj<SandikService>;
  let confirm: jasmine.SpyObj<ConfirmService>;
  let izinler: Record<string, 'R' | 'W'>;
  const sandik: SandikDetayDto = {
    id: 30, sandikNo: '5', durumId: 2, durumMetni: 'Hazırlanıyor', depoLokasyonId: 1, depoLokasyonMetni: '3K',
    icerikler: [],
  };

  function kur(menuKod: string, projeTipi: ProjeTipi) {
    sandikApi = jasmine.createSpyObj('SandikService', [
      'getSandikIcerik', 'getSandiklar', 'durumGecmisi', 'getMalzemeler', 'malzemeAdlari', 'ozellikGuncelle',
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
    confirm = jasmine.createSpyObj<ConfirmService>('ConfirmService', ['ask']);
    confirm.ask.and.resolveTo(true);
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
        { provide: ConfirmService, useValue: confirm },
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

  describe('Sandık Özellikleri penceresi: kullanılan malzemeler', () => {
    function ozellikleriAc() {
      const r = render();
      r.fixture.componentInstance.openOzellikGuncelleModal();
      r.fixture.detectChanges();
      return r;
    }
    const malzemeBileseni = (fixture: ReturnType<typeof render>['fixture']) =>
      fixture.debugElement.query(By.directive(SandikMalzemeleriComponent)).componentInstance as SandikMalzemeleriComponent;

    it('malzeme izniyle "Ölçüler ve ağırlık" altında bölüm; malzeme Kaydet birincil değil, o sandığı yükler', () => {
      izinler = { [YETKI.SANDIK.YONETIMI]: 'W', [YETKI.SANDIK.MALZEME_KULLANIMI]: 'W' };
      kur(YETKI.SANDIK.YONETIMI, ProjeTipi.Normal);
      const { el } = ozellikleriAc();
      const pencere = el.querySelector<HTMLElement>('[aria-labelledby="ozellik-baslik"]')!;

      const bolumler = Array.from(pencere.querySelectorAll('.tz-section')).map(b => b.textContent!.trim());
      expect(bolumler).toEqual(['Ölçüler ve ağırlık', 'Kullanılan malzemeler']);
      expect(pencere.querySelector('.ozellik-malzeme-baslik + app-sandik-malzemeleri')).not.toBeNull();
      expect(pencere.classList).toContain('is-malzemeli');
      expect(sandikApi.getMalzemeler).toHaveBeenCalledOnceWith(30);
      expect(pencere.querySelectorAll('.tz-btn--primary').length).withContext('tek birincil: özellikleri kaydet').toBe(1);
      expect(pencere.querySelector('.smz-kaydet')!.classList).not.toContain('tz-btn--primary');
    });

    it('malzeme izni yoksa bölüm yok ve malzeme yüklenmez', () => {
      izinler = { [YETKI.SANDIK.YONETIMI]: 'W' };
      kur(YETKI.SANDIK.YONETIMI, ProjeTipi.Normal);
      const { el } = ozellikleriAc();
      const pencere = el.querySelector<HTMLElement>('[aria-labelledby="ozellik-baslik"]')!;
      expect(pencere.querySelector('app-sandik-malzemeleri, .ozellik-malzeme-baslik')).toBeNull();
      expect(pencere.classList).not.toContain('is-malzemeli');
      expect(sandikApi.getMalzemeler).not.toHaveBeenCalled();
    });

    it('kaydedilmemiş malzeme varken kapatma sorulur; vazgeçilirse açık kalır, onaylanırsa kapanır', async () => {
      izinler = { [YETKI.SANDIK.YONETIMI]: 'W', [YETKI.SANDIK.MALZEME_KULLANIMI]: 'W' };
      kur(YETKI.SANDIK.YONETIMI, ProjeTipi.Normal);
      const { fixture, el } = ozellikleriAc();
      const c = fixture.componentInstance;
      malzemeBileseni(fixture).satirEkle();
      fixture.detectChanges();

      confirm.ask.and.resolveTo(false);
      await c.closeOzellikModal();
      fixture.detectChanges();
      expect(confirm.ask).toHaveBeenCalledTimes(1);
      expect(confirm.ask.calls.mostRecent().args[0].title).toBe('Kaydedilmemiş değişiklikler');
      expect(c.showOzellikModal()).toBeTrue();
      expect(el.querySelector('[aria-labelledby="ozellik-baslik"]')).not.toBeNull();

      confirm.ask.and.resolveTo(true);
      await c.closeOzellikModal();
      fixture.detectChanges();
      expect(c.showOzellikModal()).toBeFalse();
    });

    it('malzeme kaydedilirken Vazgeç ve × kapalı, arka plan pencereyi kapatmaz; kayıt bitince açılır', () => {
      izinler = { [YETKI.SANDIK.YONETIMI]: 'W', [YETKI.SANDIK.MALZEME_KULLANIMI]: 'W' };
      kur(YETKI.SANDIK.YONETIMI, ProjeTipi.Normal);
      const { fixture, el } = ozellikleriAc();
      const c = fixture.componentInstance;
      const vazgec = () => el.querySelector<HTMLButtonElement>('.ozellik-vazgec')!;
      const kapat = () => el.querySelector<HTMLButtonElement>('[aria-labelledby="ozellik-baslik"] .tz-modal__close')!;
      const arkaPlan = () => el.querySelector<HTMLElement>('.tz-modal-backdrop')!;
      expect(vazgec().disabled).toBeFalse();
      expect(kapat().disabled).toBeFalse();

      malzemeBileseni(fixture).kaydediliyor.set(true);
      fixture.detectChanges();
      expect(vazgec().disabled).toBeTrue();
      expect(kapat().disabled).toBeTrue();
      expect(arkaPlan().classList).toContain('is-mesgul');
      arkaPlan().click();
      fixture.detectChanges();
      expect(c.showOzellikModal()).toBeTrue();
      expect(confirm.ask).not.toHaveBeenCalled();

      malzemeBileseni(fixture).kaydediliyor.set(false);
      fixture.detectChanges();
      expect(vazgec().disabled).toBeFalse();
      expect(arkaPlan().classList).not.toContain('is-mesgul');
    });

    it('özellik kaydı başarılı, malzeme kaydedilmemiş: kapatma sorulur; vazgeçilirse pencere ve taslak kalır', async () => {
      izinler = { [YETKI.SANDIK.YONETIMI]: 'W', [YETKI.SANDIK.MALZEME_KULLANIMI]: 'W' };
      kur(YETKI.SANDIK.YONETIMI, ProjeTipi.Normal);
      sandikApi.ozellikGuncelle.and.returnValue(of({ isSuccess: true, value: undefined }));
      const { fixture } = ozellikleriAc();
      const c = fixture.componentInstance;
      c.ozellikTipId.set(1);
      malzemeBileseni(fixture).satirEkle();
      fixture.detectChanges();

      confirm.ask.and.resolveTo(false);
      c.kaydetOzellikler();
      await new Promise<void>(r => setTimeout(r));
      fixture.detectChanges();

      expect(sandikApi.ozellikGuncelle).toHaveBeenCalledTimes(1);
      expect(confirm.ask).toHaveBeenCalledTimes(1);
      expect(confirm.ask.calls.mostRecent().args[0].title).toBe('Kaydedilmemiş değişiklikler');
      expect(c.showOzellikModal()).toBeTrue();
      expect(malzemeBileseni(fixture).degisti()).withContext('kaydedilmemiş malzeme taslağı korunur').toBeTrue();

      // Aynı akış, kullanıcı malzemeyi bırakmayı onaylarsa pencere kapanır.
      confirm.ask.and.resolveTo(true);
      c.kaydetOzellikler();
      await new Promise<void>(r => setTimeout(r));
      fixture.detectChanges();
      expect(c.showOzellikModal()).toBeFalse();
    });

    it('malzeme değişmediyse soru sormadan kapanır', async () => {
      izinler = { [YETKI.SANDIK.YONETIMI]: 'W', [YETKI.SANDIK.MALZEME_KULLANIMI]: 'W' };
      kur(YETKI.SANDIK.YONETIMI, ProjeTipi.Normal);
      const { fixture } = ozellikleriAc();
      await fixture.componentInstance.closeOzellikModal();
      expect(confirm.ask).not.toHaveBeenCalled();
      expect(fixture.componentInstance.showOzellikModal()).toBeFalse();
    });
  });
});
