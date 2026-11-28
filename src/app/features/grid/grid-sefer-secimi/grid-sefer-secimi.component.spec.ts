import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject, of } from 'rxjs';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { GridSeferService } from '../../../core/services/grid-sefer.service';
import { PermissionService } from '../../../core/services/permission.service';
import { TranslationService } from '../../../core/services/translation.service';
import { ApiResult, GridSeferSecenegi } from '../../../shared/models/index';
import { GridSeferSecimiComponent } from './grid-sefer-secimi.component';

const A: GridSeferSecenegi = { id: 45, seferNo: 'GS-2026-000045', aracPlaka: '34 ABC 123', soforAdSoyad: 'Ayşe Örnek', kalemSayisi: 2 };
const B: GridSeferSecenegi = { id: 46, seferNo: 'GS-2026-000046', aracPlaka: '06 XYZ 9', soforAdSoyad: 'Mehmet Deneme', kalemSayisi: 0 };

describe('GridSeferSecimiComponent', () => {
  let api: jasmine.SpyObj<GridSeferService>;
  let fixture: ComponentFixture<GridSeferSecimiComponent>;
  let hatirlanan: number | null;

  /** `hatirla` varsayılan açık (toplu sevk penceresindeki kullanım); tekil panel kapalı kullanır. */
  function kur(liste: GridSeferSecenegi[] | ApiResult<GridSeferSecenegi[]>, yazabilir = false, hatirla = true): GridSeferSecimiComponent {
    api = jasmine.createSpyObj<GridSeferService>('GridSeferService', ['acikSeferler', 'sonSeciliSefer', 'sonSeciliSeferiKaydet']);
    api.acikSeferler.and.returnValue(of(Array.isArray(liste) ? { isSuccess: true, value: liste } : liste));
    api.sonSeciliSefer.and.callFake(() => hatirlanan);
    api.sonSeciliSeferiKaydet.and.callFake((id) => (hatirlanan = id));
    TestBed.configureTestingModule({
      imports: [GridSeferSecimiComponent],
      providers: [
        provideRouter([]),
        { provide: GridSeferService, useValue: api },
        { provide: PermissionService, useValue: { canWrite: (kod: string) => yazabilir && kod === YETKI.GRID_NAKLIYE.GRID_SEFERLERI } },
        { provide: TranslationService, useValue: { currentLang: signal('tr'), translate: (a: string) => a } },
      ],
    });
    fixture = TestBed.createComponent(GridSeferSecimiComponent);
    fixture.componentRef.setInput('hatirla', hatirla);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  const kok = () => fixture.nativeElement as HTMLElement;
  const secim = () => kok().querySelector<HTMLSelectElement>('[data-sefer-sec]')!;

  beforeEach(() => (hatirlanan = null));

  it('varsayılan "Seçilmedi"dir; seçenek metni "sefer no · plaka · şoför"', () => {
    const c = kur([A, B]);
    expect(c.secili()).toBeNull();
    expect(Array.from(secim().options).map((o) => o.textContent?.trim()))
      .toEqual(['GRID_SEFER.SECILMEDI', 'GS-2026-000045 · 34 ABC 123 · Ayşe Örnek', 'GS-2026-000046 · 06 XYZ 9 · Mehmet Deneme']);
    expect(secim().value).toBe('');
  });

  it('seçilen sefer hatırlanır; "Seçilmedi"ye dönülünce hatırlanan değer silinir', () => {
    const c = kur([A, B]);
    secim().value = '46';
    secim().dispatchEvent(new Event('change'));
    expect([c.secili(), hatirlanan]).toEqual([46, 46]);
    secim().value = '';
    secim().dispatchEvent(new Event('change'));
    expect([c.secili(), hatirlanan]).toEqual([null, null]);
  });

  it('hatırlanan sefer hâlâ açıksa (proje değişse de) seçili gelir', () => {
    hatirlanan = 45;
    const c = kur([A, B]);
    fixture.detectChanges();
    expect([c.secili(), secim().value]).toEqual([45, '45']);
  });

  it('hatırlanan sefer artık açık değilse seçim düşer ve hatırlanan değer silinir', () => {
    hatirlanan = 99;
    const c = kur([A, B]);
    expect([c.secili(), hatirlanan]).toEqual([null, null]);
  });

  it('liste yenilenince ekrandaki seçim artık açık değilse düşer', () => {
    const c = kur([A, B]);
    c.sec('46');
    api.acikSeferler.and.returnValue(of({ isSuccess: true, value: [A] }));
    c.yenile();
    expect([c.secili(), hatirlanan]).toEqual([null, null]);
  });

  it('liste gelene kadar seçim doğrulanmamış değerle dolmaz ve seçim kutusu kilitlidir', () => {
    hatirlanan = 45;
    api = jasmine.createSpyObj<GridSeferService>('GridSeferService', ['acikSeferler', 'sonSeciliSefer', 'sonSeciliSeferiKaydet']);
    const yanit = new Subject<ApiResult<GridSeferSecenegi[]>>();
    api.acikSeferler.and.returnValue(yanit);
    api.sonSeciliSefer.and.callFake(() => hatirlanan);
    TestBed.configureTestingModule({
      imports: [GridSeferSecimiComponent],
      providers: [
        provideRouter([]),
        { provide: GridSeferService, useValue: api },
        { provide: PermissionService, useValue: { canWrite: () => false } },
        { provide: TranslationService, useValue: { currentLang: signal('tr'), translate: (a: string) => a } },
      ],
    });
    fixture = TestBed.createComponent(GridSeferSecimiComponent);
    fixture.componentRef.setInput('hatirla', true);
    fixture.detectChanges();
    expect([fixture.componentInstance.secili(), secim().disabled]).toEqual([null, true]);
    yanit.next({ isSuccess: true, value: [A] });
    fixture.detectChanges();
    expect([fixture.componentInstance.secili(), secim().disabled]).toEqual([45, false]);
  });

  it('liste boşsa "Açık sefer yok"; yeni sefer bağlantısı yalnız grid-seferleri W iznine görünür', () => {
    kur([]);
    expect(kok().querySelector('[data-acik-sefer-yok]')?.textContent).toContain('GRID_SEFER.ACIK_SEFER_YOK');
    expect(kok().querySelector('[data-yeni-sefer-bag]')).toBeNull();
    TestBed.resetTestingModule();
    kur([], true);
    const bag = kok().querySelector<HTMLAnchorElement>('[data-yeni-sefer-bag]')!;
    expect([bag.getAttribute('href'), bag.getAttribute('target')]).toEqual(['/grid-seferleri?yeni=1', '_blank']);
  });

  it('yenile: liste yüklenirken seçim boşalır (üst ekrana eski değer gitmez); liste gelince hâlâ açıksa geri seçilir', () => {
    const c = kur([A, B]);
    c.sec('46');
    const yanit = new Subject<ApiResult<GridSeferSecenegi[]>>();
    api.acikSeferler.and.returnValue(yanit);
    c.yenile();
    expect(c.secili()).withContext('yükleme sırasında').toBeNull();
    yanit.next({ isSuccess: true, value: [A, B] });
    expect(c.secili()).toBe(46);
  });

  it('hatırlama kapalıyken (tekil panel) hatırlanan sefer ne okunur ne yazılır; seçim "Seçilmedi" başlar', () => {
    hatirlanan = 45;
    const c = kur([A, B], false, false);
    expect(c.secili()).toBeNull();
    c.sec('46');
    expect(c.secili()).toBe(46);
    expect(api.sonSeciliSefer).not.toHaveBeenCalled();
    expect(api.sonSeciliSeferiKaydet).not.toHaveBeenCalled();
    expect(kok().querySelector('[data-secim-ipucu]')?.textContent?.trim()).toBe('GRID_SEFER.SECIM_IPUCU_TEKIL');
  });

  it('açık sefer listesi 403 dönerse bileşen hiç görünmez ve hata göstermez', () => {
    hatirlanan = 45;
    const c = kur({ isSuccess: false, statusCode: 403, error: 'Yetkiniz yok.' });
    expect(c.secili()).toBeNull();
    expect(kok().querySelector('[data-sefer-secimi]')).toBeNull();
    expect(kok().textContent?.trim()).toBe('');
  });

  it('liste alınamazsa sunucu mesajı gösterilir ve seçim boş kalır', () => {
    hatirlanan = 45;
    const c = kur({ isSuccess: false, error: 'Sunucu hatası.', statusCode: 500 });
    expect(c.secili()).toBeNull();
    expect(kok().querySelector('[data-sefer-hatasi]')?.textContent?.trim()).toBe('Sunucu hatası.');
  });
});
