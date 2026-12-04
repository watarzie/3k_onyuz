import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API } from '../constants/api-endpoints';
import { ApiResult, SandikKaliteOnayGecmisiDto } from '../../shared/models/index';
import { SandikService } from './sandik.service';

describe('Sandık kalite onay geçmişi uç sözleşmesi', () => {
  let sandik: SandikService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    sandik = TestBed.inject(SandikService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('GET api/Sandik/{sandikId}/kalite-onay-gecmisi; yanıt gövdesi olduğu gibi değer olur', () => {
    const govde: SandikKaliteOnayGecmisiDto = {
      sandikId: 30, sandikNo: '7', gecerliOnayVar: true,
      kayitlar: [{
        id: 1, onaylayanAdi: 'Ayşe', onayTarihi: '2026-11-10T09:15:00', kapanmaTarihi: null, durumId: 1,
        kaldiranAdi: null, kaldirmaTarihi: null, kaldirmaTuruId: null, kaldirmaGerekcesi: null,
      }],
    };
    let sonuc: ApiResult<SandikKaliteOnayGecmisiDto> | undefined;
    sandik.kaliteOnayGecmisi(30).subscribe(r => (sonuc = r));

    const istek = http.expectOne(API.SANDIK.KALITE_ONAY_GECMISI(30));
    expect(istek.request.method).toBe('GET');
    expect(istek.request.url.toLowerCase().endsWith('/sandik/30/kalite-onay-gecmisi')).toBeTrue();
    istek.flush(govde);

    expect(sonuc?.isSuccess).toBeTrue();
    expect(sonuc?.value).toEqual(govde);
  });

  it('403/404 hatası isSuccess:false ve durum koduyla gelir', () => {
    let sonuc: ApiResult<SandikKaliteOnayGecmisiDto> | undefined;
    sandik.kaliteOnayGecmisi(31).subscribe(r => (sonuc = r));
    http.expectOne(API.SANDIK.KALITE_ONAY_GECMISI(31)).flush(
      { message: 'Sandık bulunamadı.' },
      { status: 404, statusText: 'Not Found' },
    );
    expect(sonuc?.isSuccess).toBeFalse();
    expect(sonuc?.statusCode).toBe(404);
    expect(sonuc?.error).toContain('Sandık bulunamadı.');
  });
});
