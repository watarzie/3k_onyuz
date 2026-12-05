import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { API } from '../constants/api-endpoints';
import { ProjeMuduruService } from './proje-muduru.service';
import { ProjeMuduruDoldurmaDurumu } from '../../shared/models/index';

describe('ProjeMuduruService sözleşmesi', () => {
  let service: ProjeMuduruService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ProjeMuduruService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('seçenekler proje ucuna listenin kapsamıyla gider; kapsam yoksa parametresiz', () => {
    service.secenekler({ projeTipiId: 2, isSevkEdilen: false }).subscribe();
    const kapsamli = http.expectOne((r) => r.url === API.PROJE.PROJE_MUDURU_SECENEKLERI);
    expect(kapsamli.request.method).toBe('GET');
    expect(kapsamli.request.url).toMatch(/\/proje\/proje-muduru-secenekleri$/);
    expect([kapsamli.request.params.get('projeTipiId'), kapsamli.request.params.get('isSevkEdilen')])
      .toEqual(['2', 'false']);
    kapsamli.flush([{ id: 1, adSoyad: 'Deniz Örnek' }]);

    service.secenekler().subscribe();
    const kapsamsiz = http.expectOne((r) => r.url === API.PROJE.PROJE_MUDURU_SECENEKLERI);
    expect(kapsamsiz.request.params.keys()).toEqual([]);
    kapsamsiz.flush([]);
  });

  it('adaylar aramayı kırpıp gönderir; boş aramada parametre yoktur', () => {
    service.adaylar('  deniz ').subscribe();
    const arama = http.expectOne((r) => r.url === API.PROJE.PROJE_MUDURU_ADAYLARI);
    expect(arama.request.method).toBe('GET');
    expect(arama.request.url).toMatch(/\/proje\/proje-muduru-adaylari$/);
    expect(arama.request.params.get('arama')).toBe('deniz');
    arama.flush([{ id: 2, adSoyad: 'Deniz Örnek', rolAdi: 'Planlama' }]);

    service.adaylar('   ').subscribe();
    const bos = http.expectOne((r) => r.url === API.PROJE.PROJE_MUDURU_ADAYLARI);
    expect(bos.request.params.keys()).toEqual([]);
    bos.flush([]);
  });

  it('geçmiş doldurma önizlemesi sayfa/boyut her zaman, durum yalnız seçiliyse, yenile yalnız true ise gider', () => {
    service.gecmisDoldurmaOnizle({ sayfa: 2, boyut: 50, durum: ProjeMuduruDoldurmaDurumu.BirdenCokKullanici }).subscribe();
    const secili = http.expectOne((r) => r.url === API.PROJE.PROJE_MUDURU_DOLDURMA_ONIZLE);
    expect(secili.request.method).toBe('GET');
    expect(secili.request.url).toMatch(/\/proje\/proje-muduru-gecmis-doldurma\/onizle$/);
    const p = secili.request.params;
    expect([p.get('sayfa'), p.get('boyut'), p.get('durum')]).toEqual(['2', '50', '8']);
    expect(p.has('yenile')).toBeFalse();
    secili.flush({});

    service.gecmisDoldurmaOnizle({ durum: null, yenile: false }).subscribe();
    const tumu = http.expectOne((r) => r.url === API.PROJE.PROJE_MUDURU_DOLDURMA_ONIZLE);
    expect(tumu.request.params.keys().sort()).toEqual(['boyut', 'sayfa']);
    expect([tumu.request.params.get('sayfa'), tumu.request.params.get('boyut')]).toEqual(['1', '25']);
    tumu.flush({});

    service.gecmisDoldurmaOnizle({ yenile: true }).subscribe();
    const yeniden = http.expectOne((r) => r.url === API.PROJE.PROJE_MUDURU_DOLDURMA_ONIZLE);
    expect(yeniden.request.params.keys().sort()).toEqual(['boyut', 'sayfa', 'yenile']);
    expect(yeniden.request.params.get('yenile')).toBe('true');
    yeniden.flush({});
  });

  it('geçmiş doldurma planı POST ile gider; 409 ve 429 hata sonucu olarak döner', () => {
    const plan = 'a'.repeat(64);
    const sonuclar: { isSuccess: boolean; error?: string; statusCode?: number }[] = [];
    service.gecmisDoldur({ planOzeti: plan, enFazlaProje: 200 }).subscribe((r) => sonuclar.push(r));
    const cagri = http.expectOne(API.PROJE.PROJE_MUDURU_DOLDURMA);
    expect(cagri.request.method).toBe('POST');
    expect(cagri.request.url).toMatch(/\/proje\/proje-muduru-gecmis-doldurma$/);
    expect(cagri.request.body).toEqual({ planOzeti: plan, enFazlaProje: 200 });
    cagri.flush({ message: 'Önizleme güncel değil; önizlemeyi yeniden alın.' }, { status: 409, statusText: 'Conflict' });

    service.gecmisDoldur({ planOzeti: plan }).subscribe((r) => sonuclar.push(r));
    http.expectOne(API.PROJE.PROJE_MUDURU_DOLDURMA).flush(
      { message: 'Çok sık istek gönderildi.' }, { status: 429, statusText: 'Too Many Requests' });
    expect(sonuclar.map((r) => [r.isSuccess, r.statusCode])).toEqual([[false, 409], [false, 429]]);
    expect(sonuclar[0].error).toContain('Önizleme güncel değil');
  });
});
