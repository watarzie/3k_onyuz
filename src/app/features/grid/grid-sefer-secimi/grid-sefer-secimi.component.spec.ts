import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject, of } from 'rxjs';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { GridSeferService } from '../../../core/services/grid-sefer.service';
import { PermissionService } from '../../../core/services/permission.service';
import { TranslationService } from '../../../core/services/translation.service';
import { ApiResult, GridSeferDurum, GridSeferSecenegi } from '../../../shared/models/index';
import { GridSeferSecimiComponent } from './grid-sefer-secimi.component';

const YUKLENIYOR = { durum: GridSeferDurum.Yukleniyor, irsaliyeNo: null, cikisTarihi: null, irsaliyeRevizyonNo: 0 };
const A: GridSeferSecenegi = { id: 45, seferNo: 'GS-2026-000045', aracPlaka: '34 ABC 123', soforAdSoyad: 'Ayşe Örnek', kalemSayisi: 2, ...YUKLENIYOR };
const B: GridSeferSecenegi = { id: 46, seferNo: 'GS-2026-000046', aracPlaka: '06 XYZ 9', soforAdSoyad: 'Mehmet Deneme', kalemSayisi: 0, ...YUKLENIYOR };
/** Yola çıkmış sefer: mevcut irsaliyeye ek. */
const Y: GridSeferSecenegi = {
  id: 40, seferNo: 'GS-2026-000040', aracPlaka: '35 KLM 77', soforAdSoyad: 'Ali Yolcu', kalemSayisi: 5,
  durum: GridSeferDurum.Yolda, irsaliyeNo: 'IRS-2026-000012', cikisTarihi: '2026-11-27T11:30:00', irsaliyeRevizyonNo: 2,
};
const CEVIRI: Record<string, string> = {
  'GRID_SEFER.YOLDA_EK_UYARISI': 'Ek: {irsaliye} (Rev. {rev})',
  'GRID_SEFER.EK_ONAY_SEVK': 'Onay: {irsaliye} Rev. {rev}',
  'GRID_SEFER.EK_ONAY_TOPLU': 'Onay: {n} ürün {irsaliye} Rev. {rev}',
  'GRID_SEFER.EK_ONAY_SEVK_NUMARASIZ': 'Onay numarasız Rev. {rev}',
};
const ceviri = (a: string) => CEVIRI[a] ?? a;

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
        { provide: TranslationService, useValue: { currentLang: signal('tr'), translate: ceviri } },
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
    expect(kok().querySelectorAll('optgroup').length).withContext('yola çıkmış sefer yoksa ikinci grup çizilmez').toBe(1);
  });

  it('seferler iki grupta gösterilir: Yükleniyor ve yola çıkmış (irsaliye no ve çıkış günüyle)', () => {
    kur([A, Y]);
    const gruplar = Array.from(kok().querySelectorAll('optgroup'));
    expect(gruplar.map((g) => [g.label, g.getAttribute('data-sefer-grubu')]))
      .toEqual([['GRID_SEFER.GRUP_YUKLENIYOR', 'yukleniyor'], ['GRID_SEFER.GRUP_YOLDA', 'yolda']]);
    expect(Array.from(gruplar[1].querySelectorAll('option')).map((o) => [o.value, o.textContent?.trim()]))
      .toEqual([['40', 'GS-2026-000040 · 35 KLM 77 · Ali Yolcu · IRS-2026-000012 · 27.11.2026']]);
  });

  it('yola çıkmış sefer seçilince seçimin altında irsaliyeye ek uyarısı çıkar; Yükleniyor seferde çıkmaz', () => {
    const c = kur([A, Y]);
    secim().value = '40';
    secim().dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(c.secili()).toBe(40);
    const uyari = kok().querySelector('[data-yolda-uyarisi]');
    expect([uyari?.getAttribute('role'), uyari?.textContent?.trim()])
      .withContext('Rev. N+1 (N = irsaliyeRevizyonNo)').toEqual(['alert', 'Ek: IRS-2026-000012 (Rev. 3)']);
    expect(c.irsaliyeyeEk()).withContext('irsaliyeye ek onayı').toBeTrue();
    secim().value = '45';
    secim().dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(kok().querySelector('[data-yolda-uyarisi]')).toBeNull();
    expect(c.irsaliyeyeEk()).toBeFalse();
  });

  it('irsaliye numarası gelmemiş yola çıkmış seferde uyarı numarasız metinle çıkar', () => {
    const c = kur([{ ...Y, irsaliyeNo: null }]);
    c.sec('40');
    fixture.detectChanges();
    expect(kok().querySelector('[data-yolda-uyarisi]')?.textContent?.trim()).toBe('GRID_SEFER.YOLDA_EK_UYARISI_NUMARASIZ');
  });

  it('hatırlanan sefer yola çıkmışsa önerilmez (seçim "Seçilmedi") ve hatırlanan değer silinir', () => {
    hatirlanan = 40;
    const c = kur([A, Y]);
    fixture.detectChanges();
    expect([c.secili(), secim().value, hatirlanan]).toEqual([null, '', null]);
    expect(kok().querySelector('[data-yolda-uyarisi]')).toBeNull();
  });

  it('yola çıkmış sefer seçmek hatırlanan Yükleniyor seferi değiştirmez', () => {
    hatirlanan = 45;
    const c = kur([A, Y]);
    expect(c.secili()).toBe(45);
    c.sec('40');
    expect([c.secili(), hatirlanan]).toEqual([40, 45]);
    expect(api.sonSeciliSeferiKaydet).not.toHaveBeenCalledWith(40);
  });

  it('yenile: kullanıcının seçtiği yola çıkmış sefer listede kaldıkça seçili kalır', () => {
    const c = kur([A, Y]);
    c.sec('40');
    c.yenile();
    expect(c.secili()).toBe(40);
  });

  it('yenile: seçili Yükleniyor sefer arada yola çıktıysa seçim düşer (kendiliğinden irsaliyeye ek olmaz)', () => {
    const c = kur([A, B]);
    c.sec('45');
    api.acikSeferler.and.returnValue(of({ isSuccess: true, value: [{ ...A, durum: GridSeferDurum.Yolda, irsaliyeNo: 'IRS-2026-000013' }, B] }));
    c.yenile();
    expect([c.secili(), hatirlanan]).toEqual([null, null]);
    fixture.detectChanges();
    const not = kok().querySelector('[data-secim-dustu]');
    expect(not?.textContent?.trim()).withContext('seçim sessizce düşmez').toBe('GRID_SEFER.SECIM_DUSTU');
    expect(secim().getAttribute('aria-describedby')).toBe(not!.id);
    c.sec('46');
    fixture.detectChanges();
    expect(kok().querySelector('[data-secim-dustu]')).withContext('yeni seçim notu kaldırır').toBeNull();
    expect(secim().getAttribute('aria-describedby')).toBeNull();
  });

  it('seçili sefer listeden yalnız kalktıysa (yola çıkmadı) "seçim düştü" notu çıkmaz', () => {
    const c = kur([A, B]);
    c.sec('45');
    api.acikSeferler.and.returnValue(of({ isSuccess: true, value: [B] }));
    c.yenile();
    fixture.detectChanges();
    expect([c.secili(), kok().querySelector('[data-secim-dustu]')]).toEqual([null, null]);
  });

  it('Yolda uyarısı seçim kutusuna aria-describedby ile bağlıdır', () => {
    const c = kur([A, Y]);
    c.sec('40');
    fixture.detectChanges();
    const uyari = kok().querySelector('[data-yolda-uyarisi]')!;
    expect(secim().getAttribute('aria-describedby')).toBe(uyari.id);
  });

  it('ek onayı metni yalnız Yolda seçiminde vardır: tekil, toplu (adetle) ve numarasız', () => {
    const c = kur([A, Y, { ...Y, id: 41, irsaliyeNo: null, irsaliyeRevizyonNo: 0 }]);
    c.sec('45');
    expect(c.ekOnayMesaji()).toBeNull();
    c.sec('40');
    expect([c.ekOnayMesaji(), c.ekOnayMesaji(3)]).toEqual(['Onay: IRS-2026-000012 Rev. 3', 'Onay: 3 ürün IRS-2026-000012 Rev. 3']);
    c.sec('41');
    expect(c.ekOnayMesaji()).toBe('Onay numarasız Rev. 1');
  });

  it('yenile düğmesi yüklenirken kapanmaz: aria-busy ile bildirilir ve tıklama yok sayılır', () => {
    kur([A]);
    const yanit = new Subject<ApiResult<GridSeferSecenegi[]>>();
    api.acikSeferler.and.returnValue(yanit);
    const dugme = kok().querySelector<HTMLButtonElement>('[data-sefer-yenile]')!;
    dugme.click();
    fixture.detectChanges();
    const cagri = api.acikSeferler.calls.count();
    expect([dugme.disabled, dugme.getAttribute('aria-busy')]).toEqual([false, 'true']);
    dugme.click();
    expect(api.acikSeferler.calls.count()).toBe(cagri);
    yanit.next({ isSuccess: true, value: [A] });
    fixture.detectChanges();
    expect(dugme.getAttribute('aria-busy')).toBe('false');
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
        { provide: TranslationService, useValue: { currentLang: signal('tr'), translate: ceviri } },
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
