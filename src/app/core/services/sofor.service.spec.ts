import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { API } from '../constants/api-endpoints';
import { SoforService } from './sofor.service';

/** Sentetik, denetim hanelerine uyan sınama numarası; gerçek bir kişiye ait değildir. */
const TC = '10000000146';

const BOS_SAYFA = { items: [], pageNumber: 1, pageSize: 25, totalCount: 0, totalPages: 0, hasPreviousPage: false, hasNextPage: false };

describe('SoforService sözleşmesi', () => {
  let service: SoforService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(SoforService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('liste api/soforler ucuna gider; arama, pasifleriGoster, sayfa ve boyut sorgu parametresidir', () => {
    service.liste({ arama: ' ayşe ', pasifleriGoster: true, sayfa: 3, boyut: 100 }).subscribe();
    const cagri = http.expectOne((r) => r.url === API.SOFOR.LISTE);
    expect(cagri.request.method).toBe('GET');
    expect(cagri.request.url).toMatch(/\/soforler$/);
    const p = cagri.request.params;
    expect([p.get('arama'), p.get('pasifleriGoster'), p.get('sayfa'), p.get('boyut')]).toEqual(['ayşe', 'true', '3', '100']);
    cagri.flush({ ...BOS_SAYFA, pageNumber: 3, pageSize: 100 });
  });

  it('arama rakam taşımaz: rakam içeren girdide parametrede rakam yoktur (TC adrese yazılmaz)', () => {
    service.liste({ arama: `Ayşe ${TC} Örnek` }).subscribe();
    const cagri = http.expectOne((r) => r.url === API.SOFOR.LISTE);
    expect(cagri.request.params.get('arama')).toBe('Ayşe Örnek');
    expect(cagri.request.params.get('arama')).not.toMatch(/\d/);
    expect(cagri.request.urlWithParams).not.toContain(TC);
    cagri.flush(BOS_SAYFA);
  });

  it('arama yalnız rakamsa (ör. TC) istek arama parametresi olmadan gider', () => {
    for (const arama of [TC, ` ${TC} `, '100 000 00146']) {
      service.liste({ arama }).subscribe();
      const cagri = http.expectOne((r) => r.url === API.SOFOR.LISTE);
      expect(cagri.request.params.has('arama')).withContext(arama).toBeFalse();
      expect(cagri.request.params.keys().sort()).toEqual(['boyut', 'sayfa']);
      cagri.flush(BOS_SAYFA);
    }
  });

  it('yeni şoför POST edilir; TC kimlik no yalnız gövdede taşınır, adreste ve sorguda yer almaz', () => {
    service.ekle({ adSoyad: 'Ayşe Örnek', tcKimlikNo: TC, aciklama: null }).subscribe();
    const cagri = http.expectOne(API.SOFOR.EKLE);
    expect(cagri.request.method).toBe('POST');
    expect(cagri.request.url).toMatch(/\/soforler$/);
    expect(cagri.request.urlWithParams).not.toContain(TC);
    expect(cagri.request.body).toEqual({ adSoyad: 'Ayşe Örnek', tcKimlikNo: TC, aciklama: null });
    cagri.flush({ id: 4 });
  });

  it('güncellemede TC kimlik no yazıldıysa gövdede gönderilir', () => {
    service.guncelle(4, { adSoyad: 'Ayşe Örnek', tcKimlikNo: TC, aciklama: 'Gece vardiyası', aktif: true, version: 12 }).subscribe();
    const cagri = http.expectOne(API.SOFOR.GUNCELLE(4));
    expect(cagri.request.method).toBe('PUT');
    expect(cagri.request.url).toMatch(/\/soforler\/4$/);
    expect(cagri.request.body).toEqual({ adSoyad: 'Ayşe Örnek', tcKimlikNo: TC, aciklama: 'Gece vardiyası', aktif: true, version: 12 });
    cagri.flush({});
  });

  it('güncellemede TC kimlik no boşsa (yok, boş metin, yalnız boşluk) gövdeye hiç konmaz: kayıtlı kimlik değişmez', () => {
    const ortak = { adSoyad: 'Ayşe Örnek', aciklama: null, aktif: false, version: 12 };
    for (const tcKimlikNo of [undefined, '', '   ']) {
      service.guncelle(4, { ...ortak, tcKimlikNo }).subscribe();
      const cagri = http.expectOne(API.SOFOR.GUNCELLE(4));
      expect('tcKimlikNo' in cagri.request.body).withContext(JSON.stringify(tcKimlikNo)).toBeFalse();
      expect(cagri.request.body).toEqual(ortak);
      cagri.flush({});
    }
  });

  it('kimlik silme kaydın kimlik-sil ucuna POST edilir ve yalnız sürümü gönderir', () => {
    let kimlikVar: boolean | undefined;
    service.kimlikSil(4, 12).subscribe((r) => (kimlikVar = r.value?.kimlikVar));
    const cagri = http.expectOne(API.SOFOR.KIMLIK_SIL(4));
    expect(cagri.request.method).toBe('POST');
    expect(cagri.request.url).toMatch(/\/soforler\/4\/kimlik-sil$/);
    expect(cagri.request.body).toEqual({ version: 12 });
    cagri.flush({ id: 4, adSoyad: 'Ayşe Örnek', tcKimlikNoMaskeli: null, kimlikVar: false, aciklama: null, aktif: false, version: 13 });
    expect(kimlikVar).toBeFalse();
  });

  it('aktif şoförde kimlik silme 409 döner; sonuç hata olarak ve durum koduyla gelir', () => {
    const sonuclar: { isSuccess: boolean; error?: string; statusCode?: number }[] = [];
    service.kimlikSil(4, 12).subscribe((r) => sonuclar.push(r));
    http.expectOne(API.SOFOR.KIMLIK_SIL(4))
      .flush({ message: 'Kimlik yalnız pasif şoförde silinebilir.' }, { status: 409, statusText: 'Conflict' });
    expect(sonuclar.map((r) => [r.isSuccess, r.statusCode, r.error]))
      .toEqual([[false, 409, 'Kimlik yalnız pasif şoförde silinebilir.']]);
  });
});
