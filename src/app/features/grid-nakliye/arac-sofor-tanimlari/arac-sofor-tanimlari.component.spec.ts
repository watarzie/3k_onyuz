import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { YetkiTipi } from '../../../core/constants/enums';
import { menuGuard } from '../../../core/guards/menu.guard';
import { AracService } from '../../../core/services/arac.service';
import { PermissionService } from '../../../core/services/permission.service';
import { SoforService } from '../../../core/services/sofor.service';
import { TranslationService } from '../../../core/services/translation.service';
import { routes } from '../../../app.routes';
import { PaginatedList } from '../../../shared/models/index';
import { AracListesiComponent } from '../arac-listesi/arac-listesi.component';
import { ARAMA_GECIKMESI_MS } from '../ortak/tanim-listesi';
import { SoforListesiComponent } from '../sofor-listesi/sofor-listesi.component';
import { AracSoforTanimlariComponent } from './arac-sofor-tanimlari.component';

@Component({ selector: 'app-arac-listesi', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '' })
class SahteAracListesiComponent {}

@Component({ selector: 'app-sofor-listesi', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '' })
class SahteSoforListesiComponent {}

const KOD = YETKI.GRID_NAKLIYE.ARAC_SOFOR_TANIMLARI;
const ceviri = { provide: TranslationService, useValue: { currentLang: signal('tr'), translate: (anahtar: string) => anahtar } };
const izin = (yetki: YetkiTipi) => ({
  provide: PermissionService,
  useValue: { isReadOnly: (k: string) => k === KOD && yetki === YetkiTipi.R, canWrite: (k: string) => k === KOD && yetki === YetkiTipi.W },
});

describe('AracSoforTanimlariComponent', () => {
  let fixture: ComponentFixture<AracSoforTanimlariComponent>;

  function kur(yetki: YetkiTipi): void {
    TestBed.configureTestingModule({
      imports: [AracSoforTanimlariComponent],
      providers: [provideRouter([]), izin(yetki), ceviri],
    });
    TestBed.overrideComponent(AracSoforTanimlariComponent, {
      remove: { imports: [AracListesiComponent, SoforListesiComponent] },
      add: { imports: [SahteAracListesiComponent, SahteSoforListesiComponent] },
    });
    fixture = TestBed.createComponent(AracSoforTanimlariComponent);
    fixture.detectChanges();
  }

  const kok = () => fixture.nativeElement as HTMLElement;
  const sekme = (ad: string) => kok().querySelector<HTMLButtonElement>(`[data-sekme="${ad}"]`)!;

  it('iki sekmeyle açılır; önce Araçlar listesi çizilir, Şoförler seçilince yalnız şoför listesi kalır', () => {
    kur(YetkiTipi.W);
    expect([sekme('araclar').getAttribute('aria-pressed'), sekme('soforler').getAttribute('aria-pressed')]).toEqual(['true', 'false']);
    expect([!!kok().querySelector('app-arac-listesi'), !!kok().querySelector('app-sofor-listesi')]).toEqual([true, false]);

    sekme('soforler').click();
    fixture.detectChanges();
    expect([sekme('araclar').getAttribute('aria-pressed'), sekme('soforler').getAttribute('aria-pressed')]).toEqual(['false', 'true']);
    expect([sekme('araclar').classList.contains('active'), sekme('soforler').classList.contains('active')]).toEqual([false, true]);
    expect([!!kok().querySelector('app-arac-listesi'), !!kok().querySelector('app-sofor-listesi')]).toEqual([false, true]);
  });

  it('görünüm seçimi adlandırılmış düğme grubudur; yarım sekme rolleri (tablist/tab/tabpanel) kullanılmaz', () => {
    kur(YetkiTipi.W);
    const grup = sekme('araclar').parentElement!;
    expect([grup.getAttribute('role'), grup.getAttribute('aria-label')]).toEqual(['group', 'ARAC_SOFOR.SEKMELER']);
    expect(kok().querySelector('[role="tablist"], [role="tab"], [role="tabpanel"]')).toBeNull();
    expect([sekme('araclar').tabIndex, sekme('soforler').tabIndex]).withContext('iki düğme de Tab sırasındadır').toEqual([0, 0]);
  });

  it('başlık ve gezinti izi çeviri anahtarlarından gelir', () => {
    kur(YetkiTipi.W);
    expect(kok().querySelector('h2')!.textContent).toContain('ARAC_SOFOR.BASLIK');
    expect(kok().querySelector('app-breadcrumb')!.textContent).toContain('MENU.ARAC_SOFOR_TANIMLARI');
  });

  it('yalnız R varken salt okunur şerit görünür; W varken görünmez', () => {
    kur(YetkiTipi.R);
    expect(kok().querySelector('.readonly-badge')).not.toBeNull();

    TestBed.resetTestingModule();
    kur(YetkiTipi.W);
    expect(kok().querySelector('.readonly-badge')).toBeNull();
  });

  it('rota /arac-sofor menü guard\'ıyla korunur ve arac-sofor-tanimlari koduna bağlıdır', () => {
    const rota = routes.flatMap((r) => r.children ?? []).find((r) => r.path === 'arac-sofor')!;
    expect(rota.data).toEqual({ menuKod: 'arac-sofor-tanimlari' });
    expect(rota.canActivate).toEqual([menuGuard]);
    expect(typeof rota.loadComponent).toBe('function');
  });
});

describe('AracSoforTanimlariComponent sekme değişimi (gerçek listelerle)', () => {
  const bosSayfa = <T>(): PaginatedList<T> =>
    ({ items: [], pageNumber: 1, pageSize: 25, totalCount: 0, totalPages: 0, hasPreviousPage: false, hasNextPage: false });

  it('sekme değişince öteki sekmenin araması ve pasif anahtarı sıfırlanır; dönüşte liste süzgeçsiz yeniden istenir', fakeAsync(() => {
    const aracApi = jasmine.createSpyObj<AracService>('AracService', ['liste']);
    const soforApi = jasmine.createSpyObj<SoforService>('SoforService', ['liste']);
    aracApi.liste.and.returnValue(of({ isSuccess: true, value: bosSayfa<never>() }));
    soforApi.liste.and.returnValue(of({ isSuccess: true, value: bosSayfa<never>() }));
    TestBed.configureTestingModule({
      imports: [AracSoforTanimlariComponent],
      providers: [
        provideRouter([]), izin(YetkiTipi.R), ceviri,
        { provide: AracService, useValue: aracApi },
        { provide: SoforService, useValue: soforApi },
      ],
    });
    const fixture = TestBed.createComponent(AracSoforTanimlariComponent);
    fixture.detectChanges();
    const kok = fixture.nativeElement as HTMLElement;
    const sekme = (ad: string) => kok.querySelector<HTMLButtonElement>(`[data-sekme="${ad}"]`)!;
    const arama = () => kok.querySelector<HTMLInputElement>('.tl-arama input')!;
    const pasif = () => kok.querySelector<HTMLInputElement>('[data-pasifleri-goster]')!;

    // Araçlar sekmesinde arama yaz ve pasifleri aç.
    arama().value = '34 ABC';
    arama().dispatchEvent(new Event('input'));
    tick(ARAMA_GECIKMESI_MS);
    pasif().checked = true;
    pasif().dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(aracApi.liste.calls.mostRecent().args[0]).toEqual({ arama: '34 ABC', pasifleriGoster: true, sayfa: 1, boyut: 25 });

    // Şoförler: kendi listesi süzgeçsiz açılır; araç araması şoför isteğine taşınmaz.
    sekme('soforler').click();
    fixture.detectChanges();
    expect(soforApi.liste.calls.allArgs()).toEqual([[{ arama: '', pasifleriGoster: false, sayfa: 1, boyut: 25 }]]);
    expect([arama().value, pasif().checked]).toEqual(['', false]);

    // Araçlara dönüş: önceki arama ve pasif anahtarı sıfırlanmıştır.
    const oncekiIstekSayisi = aracApi.liste.calls.count();
    sekme('araclar').click();
    fixture.detectChanges();
    expect([arama().value, pasif().checked]).toEqual(['', false]);
    expect(aracApi.liste.calls.count()).toBe(oncekiIstekSayisi + 1);
    expect(aracApi.liste.calls.mostRecent().args[0]).toEqual({ arama: '', pasifleriGoster: false, sayfa: 1, boyut: 25 });

    // Yok edilen listenin bekleyen araması sonradan istek atmaz.
    tick(ARAMA_GECIKMESI_MS);
    expect(aracApi.liste.calls.count()).toBe(oncekiIstekSayisi + 1);
  }));
});
