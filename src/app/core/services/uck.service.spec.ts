import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { API } from '../constants/api-endpoints';
import { UcKService } from './uck.service';

describe('UcKService — 3K Sahası uçları', () => {
  let service: UcKService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(UcKService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('uç adresleri api/uck/saha/urunler ve api/uck/saha/karsilama', () => {
    expect(API.UCK.SAHA_URUNLER).toMatch(/\/uck\/saha\/urunler$/);
    expect(API.UCK.SAHA_KARSILAMA).toMatch(/\/uck\/saha\/karsilama$/);
  });

  it('ürünler dolu süzgeçleri kırpıp sayfa bilgisiyle gönderir; "sandik-disi" yazılır', () => {
    service.getSahaUrunleri({
      pageNumber: 2, pageSize: 50, kapsam: 'sandik-disi', arama: '  pa-1 ', projeTipiId: 2,
      projeId: 7,
      ucKDurumuId: 9, siralama: 'son-karsilama', azalan: true, karsilamaBaslangic: '2026-11-01',
      karsilamaBitis: '2026-11-30',
    }).subscribe();
    const istek = http.expectOne(
      r => r.url === API.UCK.SAHA_URUNLER && r.method === 'GET');
    expect(istek.request.params.keys().sort()).toEqual([
      'arama', 'azalan', 'kapsam', 'karsilamaBaslangic', 'karsilamaBitis', 'pageNumber', 'pageSize',
      'projeId', 'projeTipiId', 'siralama', 'ucKDurumuId',
    ]);
    expect(istek.request.params.get('kapsam')).toBe('sandik-disi');
    expect(istek.request.params.get('arama')).toBe('pa-1');
    expect(istek.request.params.get('pageNumber')).toBe('2');
    expect(istek.request.params.get('pageSize')).toBe('50');
    expect(istek.request.params.get('ucKDurumuId')).toBe('9');
    expect(istek.request.params.get('siralama')).toBe('son-karsilama');
    expect(istek.request.params.get('azalan')).toBe('true');
    expect(istek.request.params.get('karsilamaBaslangic')).toBe('2026-11-01');
    istek.flush({ ozet: {}, liste: { items: [] } });
  });

  it('ürünler varsayılan çağrıda yalnız sayfa bilgisini gönderir ("tumu" sunucuda)', () => {
    service.getSahaUrunleri({
      kapsam: 'tumu', azalan: false, arama: '   ', projeTipiId: 0, ucKDurumuId: null,
      karsilamaBaslangic: '',
    }).subscribe();
    const istek = http.expectOne(r => r.url === API.UCK.SAHA_URUNLER);
    expect(istek.request.params.keys().sort()).toEqual(['pageNumber', 'pageSize']);
    expect(istek.request.params.get('pageNumber')).toBe('1');
    expect(istek.request.params.get('pageSize')).toBe('25');
    istek.flush({});
  });

  it('karşılama kayıtları tarih, tür, kullanıcı, proje, arama gönderir; varsayılan tür yok', () => {
    service.getKarsilamaKayitlari({
      pageNumber: 3, pageSize: 15, baslangic: '2026-11-01', bitis: '2026-11-15', tur: 'toplu',
      kullaniciId: 70, projeId: 12, arama: ' vida ',
    }).subscribe();
    const istek = http.expectOne(
      r => r.url === API.UCK.SAHA_KARSILAMA && r.method === 'GET');
    expect(istek.request.params.keys().sort()).toEqual([
      'arama', 'baslangic', 'bitis', 'kullaniciId', 'pageNumber', 'pageSize', 'projeId', 'tur',
    ]);
    expect(istek.request.params.get('tur')).toBe('toplu');
    expect(istek.request.params.get('kullaniciId')).toBe('70');
    expect(istek.request.params.get('arama')).toBe('vida');
    istek.flush({});

    service.getKarsilamaKayitlari({ tur: 'karsilama', kullaniciId: null }).subscribe();
    const varsayilan = http.expectOne(r => r.url === API.UCK.SAHA_KARSILAMA);
    expect(varsayilan.request.params.keys().sort()).toEqual(['pageNumber', 'pageSize']);
    varsayilan.flush({});

    service.getKarsilamaKayitlari({ tur: 'hepsi' }).subscribe();
    const hepsi = http.expectOne(r => r.url === API.UCK.SAHA_KARSILAMA);
    expect(hepsi.request.params.get('tur')).toBe('hepsi');
    hepsi.flush({});
  });
});
