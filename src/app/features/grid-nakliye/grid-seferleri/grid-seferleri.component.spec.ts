import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { HttpErrorResponse, HttpHeaders, HttpResponse } from '@angular/common/http';
import { ComponentFixture, TestBed, fakeAsync, flushMicrotasks, tick } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { GridSeferService } from '../../../core/services/grid-sefer.service';
import { PermissionService } from '../../../core/services/permission.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { GridSeferDetayi, GridSeferDurum, GridSeferOzeti, PaginatedList } from '../../../shared/models/index';
import { GridSeferDuzenleComponent } from '../grid-sefer-duzenle/grid-sefer-duzenle.component';
import { ARAMA_GECIKMESI_MS } from '../ortak/tanim-listesi';
import { GridSeferleriComponent } from './grid-seferleri.component';

@Component({ selector: 'app-grid-sefer-duzenle', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '' })
class SahteSeferDuzenleComponent {
  readonly kayit = input<GridSeferOzeti | null>(null);
  readonly guncelSurum = input<number | null>(null);
  readonly kaydedildi = output<GridSeferDetayi>();
  readonly cakisma = output<void>();
  readonly kapandi = output<void>();
}

const SEFER: GridSeferOzeti = {
  id: 45, seferNo: 'GS-2026-000045', durum: GridSeferDurum.Yolda, aracId: 3, aracPlaka: '34 ABC 123', soforId: 7,
  soforAdSoyad: 'Ayşe Örnek', aciklama: null, olusturmaTarihi: '2026-11-27T08:00:00', cikisTarihi: '2026-11-27T11:30:00',
  projeSayisi: 2, kalemSayisi: 5, toplamMiktar: 10, teslimAlinanMiktar: 4, yoldaKalemSayisi: 3, version: 11,
  irsaliyeNo: 'IRS-2026-000012', irsaliyeTarihi: '2026-11-27T11:30:00', irsaliyeRevizyonNo: 0,
};
const sayfa = (items: GridSeferOzeti[]): PaginatedList<GridSeferOzeti> =>
  ({ items, pageNumber: 1, pageSize: 25, totalCount: items.length, totalPages: 1, hasPreviousPage: false, hasNextPage: false });

describe('GridSeferleriComponent', () => {
  let api: jasmine.SpyObj<GridSeferService>;
  let toast: jasmine.SpyObj<ToastService>;
  let fixture: ComponentFixture<GridSeferleriComponent>;
  /** grid-seferleri R; dönem raporu düğmelerinin koşulu. */
  let okuma: boolean;

  function kur(yazma: boolean, sorgu: Record<string, string> = {}, items: GridSeferOzeti[] = [SEFER]): GridSeferleriComponent {
    api = jasmine.createSpyObj<GridSeferService>('GridSeferService', ['liste', 'donemRaporu', 'downloadErrorMessage']);
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'info']);
    api.liste.and.returnValue(of({ isSuccess: true, value: sayfa(items) }));
    TestBed.configureTestingModule({
      imports: [GridSeferleriComponent],
      providers: [
        provideRouter([]),
        { provide: GridSeferService, useValue: api },
        { provide: ToastService, useValue: toast },
        {
          provide: PermissionService,
          useValue: {
            hasAccess: (kod: string) => okuma && kod === YETKI.GRID_NAKLIYE.GRID_SEFERLERI,
            canWrite: (kod: string) => yazma && kod === YETKI.GRID_NAKLIYE.GRID_SEFERLERI,
            isReadOnly: () => !yazma,
          },
        },
        { provide: TranslationService, useValue: { currentLang: signal('tr'), translate: (a: string) => a } },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(sorgu), data: {} } } },
      ],
    });
    TestBed.overrideComponent(GridSeferleriComponent, {
      remove: { imports: [GridSeferDuzenleComponent] },
      add: { imports: [SahteSeferDuzenleComponent] },
    });
    fixture = TestBed.createComponent(GridSeferleriComponent);
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  beforeEach(() => (okuma = true));

  const kok = () => fixture.nativeElement as HTMLElement;
  const sonSuzgec = () => api.liste.calls.mostRecent().args[0];
  const pencere = () => fixture.debugElement.query((d) => d.componentInstance instanceof SahteSeferDuzenleComponent);

  it('ilk istek süzgeçsizdir (durum Tümü, tarih ve arama boş); sayfa 1, boyut 25', () => {
    kur(false);
    expect(sonSuzgec()).toEqual({ durum: null, baslangic: null, bitis: null, arama: '', sayfa: 1, boyut: 25 });
  });

  it('satır sefer no (detay bağlantısı), durum, plaka, şoför, tarihler, sayılar ve teslim ilerlemesini gösterir', () => {
    kur(false);
    const hucreler = Array.from(kok().querySelectorAll('tbody tr td')).map((td) => td.textContent?.replace(/\s+/g, ' ').trim());
    expect(hucreler.slice(0, 8)).toEqual([
      'GS-2026-000045', 'GRID_SEFER.DURUM_YOLDA', '34 ABC 123', 'Ayşe Örnek', '27.11.2026 08:00', '27.11.2026 11:30', '2', '5',
    ]);
    expect(kok().querySelector('[data-sefer-bag]')?.getAttribute('href')).toBe('/grid-seferleri/45');
    expect(kok().querySelector('[data-ilerleme]')?.textContent?.trim()).toBe('4 / 10');
    expect(kok().querySelector('[data-yolda]')?.textContent?.trim()).toBe('3 GRID_SEFER.KALEM_YOLDA');
  });

  it('durum süzgeci tek durum gönderir ve ilk sayfaya döner', () => {
    const c = kur(false);
    c.sayfa.set(3);
    kok().querySelector<HTMLButtonElement>('[data-durum="1"]')!.click();
    expect([sonSuzgec().durum, sonSuzgec().sayfa]).toEqual([GridSeferDurum.Yukleniyor, 1]);
    kok().querySelector<HTMLButtonElement>('[data-durum="tumu"]')!.click();
    expect(sonSuzgec().durum).toBeNull();
  });

  it('bitiş başlangıçtan önceyse istek gönderilmez ve uyarı gösterilir', () => {
    const c = kur(false);
    c.baslangicDegisti('2026-11-20');
    const cagri = api.liste.calls.count();
    c.bitisDegisti('2026-11-10');
    fixture.detectChanges();
    expect(api.liste.calls.count()).toBe(cagri);
    expect(kok().querySelector('[data-tarih-hatasi]')).not.toBeNull();
    expect(kok().querySelector('table')).withContext('önceki sonucun tablosu gizlenir').toBeNull();
    c.bitisDegisti('2026-11-25');
    expect([sonSuzgec().baslangic, sonSuzgec().bitis]).toEqual(['2026-11-20', '2026-11-25']);
  });

  it('arama yazma durunca ilk sayfadan gönderilir', fakeAsync(() => {
    kur(false);
    const kutu = kok().querySelector<HTMLInputElement>('[data-arama]')!;
    kutu.value = 'P-100';
    kutu.dispatchEvent(new Event('input'));
    tick(ARAMA_GECIKMESI_MS);
    expect([sonSuzgec().arama, sonSuzgec().sayfa]).toEqual(['P-100', 1]);
    expect(kutu.getAttribute('maxlength')).toBe('100');
  }));

  it('"Yeni sefer" yalnız grid-seferleri W iznine görünür ve pencereyi açar', () => {
    kur(false);
    expect(kok().querySelector('[data-yeni-sefer]')).toBeNull();
    TestBed.resetTestingModule();
    kur(true);
    kok().querySelector<HTMLButtonElement>('[data-yeni-sefer]')!.click();
    fixture.detectChanges();
    expect(pencere()).toBeTruthy();
  });

  it('?yeni=1 ile gelinince W varsa pencere açık başlar ve parametre adresten silinir; W yoksa açılmaz', () => {
    kur(true, { yeni: '1' });
    expect(pencere()).toBeTruthy();
    expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith([], jasmine.objectContaining({ queryParams: { yeni: null } }));
    TestBed.resetTestingModule();
    kur(false, { yeni: '1' });
    expect(pencere()).toBeFalsy();
  });

  it('sefer açılınca pencere kapanır ve sefer detayına gidilir', () => {
    kur(true);
    kok().querySelector<HTMLButtonElement>('[data-yeni-sefer]')!.click();
    fixture.detectChanges();
    (pencere().componentInstance as SahteSeferDuzenleComponent).kaydedildi.emit({ ...SEFER, id: 46 } as GridSeferDetayi);
    fixture.detectChanges();
    expect(pencere()).toBeFalsy();
    expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(['/grid-seferleri', 46]);
  });

  it('boş sonuçta süzgece göre açıklama seçilir', () => {
    const c = kur(false, {}, []);
    expect(kok().querySelector('[data-bos-aciklama]')?.textContent?.trim()).toBe('GRID_SEFER.BOS_KAYIT_YOK');
    c.durumSec(GridSeferDurum.Iptal);
    fixture.detectChanges();
    expect(kok().querySelector('[data-bos-aciklama]')?.textContent?.trim()).toBe('GRID_SEFER.BOS_SUZGEC');
  });

  describe('dönem raporu', () => {
    let indirilen: string[];
    const dugme = (bicim: string) => kok().querySelector<HTMLButtonElement>(`[data-donem-raporu="${bicim}"]`);

    beforeEach(() => {
      indirilen = [];
      spyOn(URL, 'createObjectURL').and.returnValue('blob:donem');
      spyOn(URL, 'revokeObjectURL');
      spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function (this: HTMLAnchorElement) {
        indirilen.push(this.download);
      });
    });

    it('PDF ve Excel düğmeleri grid-seferleri R ile görünür (W gerekmez); süzgeçler sayfasız gider', fakeAsync(() => {
      const c = kur(false);
      api.donemRaporu.and.returnValue(of(new HttpResponse({
        body: new Blob(['x']), headers: new HttpHeaders({ 'Content-Disposition': 'attachment; filename="GridSeferleri_2026.xlsx"' }),
      })));
      c.durumSec(GridSeferDurum.Yolda);
      c.baslangicDegisti('2026-11-01');
      c.bitisDegisti('2026-11-27');
      c.aramaYazildi('34 ABC');
      tick(ARAMA_GECIKMESI_MS);
      fixture.detectChanges();
      dugme('excel')!.click();
      expect(api.donemRaporu).toHaveBeenCalledOnceWith('excel', {
        durum: GridSeferDurum.Yolda, baslangic: '2026-11-01', bitis: '2026-11-27', arama: '34 ABC',
      });
      expect(indirilen).toEqual(['GridSeferleri_2026.xlsx']);

      api.donemRaporu.and.returnValue(of(new HttpResponse({ body: new Blob(['%PDF']) })));
      fixture.detectChanges();
      dugme('pdf')!.click();
      expect(api.donemRaporu.calls.mostRecent().args[0]).toBe('pdf');
      expect(indirilen[1]).withContext('başlık yoksa varsayılan ad').toBe('GridSeferleri_DonemRaporu.pdf');
    }));

    it('gecikmeli arama henüz gitmeden basılırsa rapor ekrandaki listeyi üreten son süzgeçle iner', fakeAsync(() => {
      const c = kur(false);
      api.donemRaporu.and.returnValue(of(new HttpResponse({ body: new Blob(['%PDF']) })));
      c.durumSec(GridSeferDurum.Yolda);
      c.aramaYazildi('yeni arama');
      fixture.detectChanges();
      dugme('pdf')!.click();
      expect(api.donemRaporu).toHaveBeenCalledOnceWith('pdf', { durum: GridSeferDurum.Yolda, baslangic: null, bitis: null, arama: '' });
      tick(ARAMA_GECIKMESI_MS);
      fixture.detectChanges();
      dugme('pdf')!.click();
      expect(api.donemRaporu.calls.mostRecent().args[1].arama).toBe('yeni arama');
    }));

    it('liste alınamadıysa rapor düğmeleri kapalıdır; hata metni TC maskelenir', fakeAsync(() => {
      const c = kur(false);
      api.liste.and.returnValue(of({ isSuccess: false, statusCode: 500, error: 'Hata' }));
      c.yukle();
      fixture.detectChanges();
      expect(c.sonYuklenenSuzgec()).toBeNull();
      api.liste.and.returnValue(of({ isSuccess: true, value: sayfa([SEFER]) }));
      c.yukle();
      fixture.detectChanges();
      api.donemRaporu.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
      api.downloadErrorMessage.and.resolveTo('Kayıt 12345678901 hatalı.');
      dugme('pdf')!.click();
      flushMicrotasks();
      expect(toast.error).toHaveBeenCalledWith('Kayıt *********** hatalı.');
    }));

    it('süzgeçsiz rapor boş tarihleri null gönderir', () => {
      kur(false);
      api.donemRaporu.and.returnValue(of(new HttpResponse({ body: new Blob(['%PDF']) })));
      dugme('pdf')!.click();
      expect(api.donemRaporu).toHaveBeenCalledOnceWith('pdf', { durum: null, baslangic: null, bitis: null, arama: '' });
    });

    it('geçersiz tarih aralığında düğmeler kapalıdır ve istek gönderilmez', () => {
      const c = kur(false);
      c.baslangicDegisti('2026-11-20');
      c.bitisDegisti('2026-11-10');
      fixture.detectChanges();
      expect([dugme('pdf')!.disabled, dugme('excel')!.disabled]).toEqual([true, true]);
      c.donemRaporuIndir('pdf');
      expect(api.donemRaporu).not.toHaveBeenCalled();
    });

    it('grid-seferleri R yoksa düğmeler görünmez', () => {
      okuma = false;
      kur(false);
      expect([dugme('pdf'), dugme('excel')]).toEqual([null, null]);
    });

    it('400 (süzgeci daraltın) sunucu mesajıyla, 429 bekleme mesajıyla gösterilir', fakeAsync(() => {
      kur(false);
      api.donemRaporu.and.returnValue(throwError(() => new HttpErrorResponse({ status: 400 })));
      api.downloadErrorMessage.and.resolveTo('Süzgeci daraltın.');
      dugme('pdf')!.click();
      flushMicrotasks();
      expect(toast.error).toHaveBeenCalledWith('Süzgeci daraltın.');
      expect(api.downloadErrorMessage.calls.mostRecent().args[1]).toBe('GRID_SEFER.RAPOR_HATA');

      api.donemRaporu.and.returnValue(throwError(() => new HttpErrorResponse({ status: 429 })));
      fixture.detectChanges();
      dugme('excel')!.click();
      flushMicrotasks();
      expect(api.downloadErrorMessage.calls.mostRecent().args[1]).toBe('GRID_SEFER.INDIRME_SINIRI');
      expect(fixture.componentInstance.raporIndiriliyor()).toBeNull();
    }));
  });

  it('liste hatası sunucu mesajıyla gösterilir', () => {
    const c = kur(false);
    api.liste.and.returnValue(of({ isSuccess: false, statusCode: 400, error: 'Bitiş başlangıçtan önce olamaz.' }));
    c.yukle();
    fixture.detectChanges();
    expect(kok().querySelector('[data-liste-hatasi]')?.textContent?.trim()).toBe('Bitiş başlangıçtan önce olamaz.');
  });
});
