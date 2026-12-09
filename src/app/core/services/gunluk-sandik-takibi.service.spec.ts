import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { API } from '../constants/api-endpoints';
import { GunlukSandikListesi } from '../constants/enums';
import { ApiResult, SandikKaliteKontrolDto } from '../../shared/models';
import { GunlukSandikTakibiService } from './gunluk-sandik-takibi.service';

describe('GunlukSandikTakibiService', () => {
  let service: GunlukSandikTakibiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(GunlukSandikTakibiService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('özet: tarih her zaman, proje yalnız seçiliyse gider', () => {
    service.ozet({ tarih: '2026-12-06', projeId: null }).subscribe();
    const tumu = http.expectOne(r => r.url === API.GUNLUK_SANDIK_TAKIBI.OZET);
    expect(tumu.request.method).toBe('GET');
    expect(tumu.request.params.keys()).toEqual(['tarih']);
    expect(tumu.request.params.get('tarih')).toBe('2026-12-06');
    tumu.flush({});

    service.ozet({ tarih: '2026-12-05', projeId: 12 }).subscribe();
    const proje = http.expectOne(r => r.url === API.GUNLUK_SANDIK_TAKIBI.OZET);
    expect(proje.request.params.get('projeId')).toBe('12');
    proje.flush({});
  });

  it('liste: liste sayısı, sayfa ve boyut sorguya yazılır', () => {
    service.sandiklar({
      tarih: '2026-12-06', projeId: 4, liste: GunlukSandikListesi.Bekleyen, sayfa: 2, boyut: 50,
    }).subscribe();
    const istek = http.expectOne(r => r.url === API.GUNLUK_SANDIK_TAKIBI.SANDIKLAR);
    expect(istek.request.params.get('liste')).toBe('3');
    expect(istek.request.params.get('sayfa')).toBe('2');
    expect(istek.request.params.get('boyut')).toBe('50');
    expect(istek.request.params.get('projeId')).toBe('4');
    istek.flush({ items: [], pageNumber: 2, pageSize: 50, totalCount: 0, totalPages: 0 });
  });

  it('madde sonuçları ekranın kendi ucundan; hata isSuccess=false olarak döner', () => {
    let sonuc: ApiResult<SandikKaliteKontrolDto> | undefined;
    service.kaliteDetayi(9).subscribe(r => (sonuc = r));
    const istek = http.expectOne(API.GUNLUK_SANDIK_TAKIBI.SANDIK_KALITE(9));
    expect(istek.request.url).toMatch(/\/gunluk-sandik-takibi\/sandik\/9\/kalite$/);
    istek.flush({ message: 'Bu işlem için yetkiniz yok.' }, { status: 403, statusText: 'Forbidden' });
    expect(sonuc?.isSuccess).toBeFalse();
    expect(sonuc?.error).toContain('yetkiniz yok');
  });

  it('rapor: süzgeç + biçim, Blob ve başlıklarla', () => {
    service.rapor({ tarih: '2026-12-06', projeId: null }, 'excel').subscribe();
    const istek = http.expectOne(r => r.url === API.GUNLUK_SANDIK_TAKIBI.RAPOR);
    expect(istek.request.params.get('format')).toBe('excel');
    expect(istek.request.params.get('tarih')).toBe('2026-12-06');
    expect(istek.request.params.has('projeId')).toBeFalse();
    expect(istek.request.responseType).toBe('blob');
    istek.flush(new Blob(['x']));
  });
});
