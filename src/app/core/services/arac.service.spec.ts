import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { API } from '../constants/api-endpoints';
import { AracService } from './arac.service';
import { AracEkleIstegi, AracTipi } from '../../shared/models/index';

describe('AracService sözleşmesi', () => {
  let service: AracService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(AracService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const istek: AracEkleIstegi = {
    plaka: '34 ABC 123', aracTipi: AracTipi.Cekici, markaModel: 'Jenerik TIR', azamiYukKg: 27000, aciklama: null,
  };

  it('liste api/araclar ucuna gider; arama kırpılır, sayfa ve boyut her istekte, pasifleriGoster yalnız açıkken gönderilir', () => {
    service.liste({ arama: '  34 abc ', pasifleriGoster: true, sayfa: 2, boyut: 50 }).subscribe();
    const cagri = http.expectOne((r) => r.url === API.ARAC.LISTE);
    expect(cagri.request.method).toBe('GET');
    expect(cagri.request.url).toMatch(/\/araclar$/);
    const p = cagri.request.params;
    expect([p.get('arama'), p.get('pasifleriGoster'), p.get('sayfa'), p.get('boyut')]).toEqual(['34 abc', 'true', '2', '50']);
    cagri.flush({ items: [], pageNumber: 2, pageSize: 50, totalCount: 0, totalPages: 0, hasPreviousPage: false, hasNextPage: false });
  });

  it('boş arama ve kapalı pasif anahtarı parametre olarak gönderilmez; sayfa ve boyut varsayılanla gider', () => {
    service.liste({ arama: '   ', pasifleriGoster: false }).subscribe();
    const cagri = http.expectOne((r) => r.url === API.ARAC.LISTE);
    expect(cagri.request.params.keys().sort()).toEqual(['boyut', 'sayfa']);
    expect([cagri.request.params.get('sayfa'), cagri.request.params.get('boyut')]).toEqual(['1', '25']);
    cagri.flush({ items: [], pageNumber: 1, pageSize: 25, totalCount: 0, totalPages: 0, hasPreviousPage: false, hasNextPage: false });
  });

  it('yeni araç POST edilir; araç tipi enum sayısıyla gider ve gövdede sürüm ya da aktif alanı yoktur', () => {
    let plaka = '';
    service.ekle(istek).subscribe((r) => (plaka = r.value?.plakaGosterim ?? ''));
    const cagri = http.expectOne(API.ARAC.EKLE);
    expect(cagri.request.method).toBe('POST');
    expect(cagri.request.url).toMatch(/\/araclar$/);
    expect(cagri.request.body).toEqual(istek);
    expect([cagri.request.body.aracTipi, 'version' in cagri.request.body, 'aktif' in cagri.request.body]).toEqual([3, false, false]);
    cagri.flush({ id: 9, plaka: '34ABC123', plakaGosterim: '34 ABC 123' });
    expect(plaka).toBe('34 ABC 123');
  });

  it('güncelleme kaydın ucuna PUT edilir; aktif ve ekrandaki sürüm gövdede taşınır', () => {
    service.guncelle(7, { ...istek, aktif: false, version: 41 }).subscribe();
    const cagri = http.expectOne(API.ARAC.GUNCELLE(7));
    expect(cagri.request.method).toBe('PUT');
    expect(cagri.request.url).toMatch(/\/araclar\/7$/);
    expect(cagri.request.body).toEqual({ ...istek, aktif: false, version: 41 });
    cagri.flush({});
  });

  it('409 yanıtı hata sonucu olarak döner: sunucu mesajı, durum kodu ve takip kodu taşınır', () => {
    const sonuclar: { isSuccess: boolean; error?: string; statusCode?: number; takipKodu?: string }[] = [];
    service.ekle(istek).subscribe((r) => sonuclar.push(r));
    http.expectOne(API.ARAC.EKLE).flush(
      { message: 'Bu plaka zaten tanımlı.' },
      { status: 409, statusText: 'Conflict', headers: { 'X-Correlation-ID': 'abc-123' } },
    );
    expect(sonuclar.map((r) => [r.isSuccess, r.statusCode, r.error, r.takipKodu]))
      .toEqual([[false, 409, 'Bu plaka zaten tanımlı. · Takip: abc-123', 'abc-123']]);
  });
});
