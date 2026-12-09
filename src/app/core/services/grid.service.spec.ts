import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { API } from '../constants/api-endpoints';
import { GridService } from './grid.service';

describe('GridService — Grid Sahası uçları', () => {
  let service: GridService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(GridService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('ürünler yalnız dolu süzgeçleri, sayfa bilgisiyle ve kırpılmış olarak gönderir; "tümü" kapsamı açıkça yazılır', () => {
    service.getSahaUrunleri({
      pageNumber: 2, pageSize: 50, kapsam: 'tumu', arama: '  pa-1 ', projeTipiId: 2, projeId: null, gridDurumuId: 9,
      siralama: 'bekleyen', azalan: true,
    }).subscribe();
    const istek = http.expectOne(r => r.url === API.GRID.SAHA_URUNLER);
    expect(istek.request.params.keys().sort()).toEqual(['arama', 'azalan', 'gridDurumuId', 'kapsam', 'pageNumber', 'pageSize', 'projeTipiId', 'siralama']);
    expect(istek.request.params.get('kapsam')).toBe('tumu');
    expect(istek.request.params.get('arama')).toBe('pa-1');
    expect(istek.request.params.get('pageNumber')).toBe('2');
    expect(istek.request.params.get('azalan')).toBe('true');
    istek.flush({ ozet: {}, liste: { items: [] } });
  });

  it('ürünler varsayılan çağrıda yalnız sayfa bilgisini gönderir (varsayılan kapsam "bekleyen" sunucuda)', () => {
    service.getSahaUrunleri({ kapsam: 'bekleyen', azalan: false, arama: '   ', projeTipiId: 0 }).subscribe();
    const istek = http.expectOne(r => r.url === API.GRID.SAHA_URUNLER);
    expect(istek.request.params.keys().sort()).toEqual(['pageNumber', 'pageSize']);
    expect(istek.request.params.get('pageSize')).toBe('25');
    istek.flush({});
  });

  it('ürünler son mal kabul sıralamasını ve tarih süzgecini gönderir; boş tarih yazılmaz', () => {
    service.getSahaUrunleri({ siralama: 'son-mal-kabul', azalan: true, malKabulBaslangic: '2026-10-01', malKabulBitis: '2026-10-15' }).subscribe();
    const istek = http.expectOne(r => r.url === API.GRID.SAHA_URUNLER);
    expect(istek.request.params.keys().sort()).toEqual(['azalan', 'malKabulBaslangic', 'malKabulBitis', 'pageNumber', 'pageSize', 'siralama']);
    expect(istek.request.params.get('siralama')).toBe('son-mal-kabul');
    expect(istek.request.params.get('malKabulBaslangic')).toBe('2026-10-01');
    expect(istek.request.params.get('malKabulBitis')).toBe('2026-10-15');
    istek.flush({});

    service.getSahaUrunleri({ malKabulBaslangic: '', malKabulBitis: '2026-10-15' }).subscribe();
    const ikinci = http.expectOne(r => r.url === API.GRID.SAHA_URUNLER);
    expect(ikinci.request.params.keys().sort()).toEqual(['malKabulBitis', 'pageNumber', 'pageSize']);
    ikinci.flush({});
  });

  it('mal kabul kayıtları tarih, personel, arama ve tür süzgecini gönderir; varsayılan tür yazılmaz', () => {
    service.getMalKabulKayitlari({ baslangic: '2026-10-01', bitis: '2026-10-15', personelId: 70, arama: ' kapak ', tur: 'hepsi' }).subscribe();
    const istek = http.expectOne(r => r.url === API.GRID.SAHA_MAL_KABUL);
    expect(istek.request.params.keys().sort()).toEqual(['arama', 'baslangic', 'bitis', 'pageNumber', 'pageSize', 'personelId', 'tur']);
    expect(istek.request.params.get('tur')).toBe('hepsi');
    expect(istek.request.params.get('arama')).toBe('kapak');
    istek.flush({});

    service.getMalKabulKayitlari({ tur: 'mal-kabul' }).subscribe();
    const varsayilan = http.expectOne(r => r.url === API.GRID.SAHA_MAL_KABUL);
    expect(varsayilan.request.params.keys().sort()).toEqual(['pageNumber', 'pageSize']);
    varsayilan.flush({});
  });

  it('ürünlerde "irsaliyesiz" kapsamı açıkça yazılır', () => {
    service.getSahaUrunleri({ kapsam: 'irsaliyesiz' }).subscribe();
    const istek = http.expectOne(r => r.url === API.GRID.SAHA_URUNLER);
    expect(istek.request.params.get('kapsam')).toBe('irsaliyesiz');
    istek.flush({});
  });

  it('irsaliyesiz sevk kayıtları sayfa/boyutu her zaman, aramayı yalnız doluysa (kırpılmış) gönderir', () => {
    service.getIrsaliyesizSevkler({ arama: '  BRK-1 ', sayfa: 2, boyut: 50 }).subscribe();
    const dolu = http.expectOne(r => r.url === API.GRID.SAHA_IRSALIYESIZ_SEVKLER);
    expect([dolu.request.method, dolu.request.url.endsWith('/grid/saha/irsaliyesiz-sevkler')]).toEqual(['GET', true]);
    expect(['sayfa', 'boyut', 'arama'].map(p => dolu.request.params.get(p))).toEqual(['2', '50', 'BRK-1']);
    dolu.flush({ items: [] });

    service.getIrsaliyesizSevkler({ arama: '   ' }).subscribe();
    const bos = http.expectOne(r => r.url === API.GRID.SAHA_IRSALIYESIZ_SEVKLER);
    expect(bos.request.params.keys().sort()).toEqual(['boyut', 'sayfa']);
    bos.flush({ items: [] });
  });

  it('sunucu hatası ApiResult olarak döner', () => {
    let sonuc: { isSuccess: boolean; error?: string } | undefined;
    service.getMalKabulKayitlari().subscribe(r => (sonuc = r));
    http.expectOne(r => r.url === API.GRID.SAHA_MAL_KABUL).flush({ message: 'Yetkiniz yok.' }, { status: 403, statusText: 'Forbidden' });
    expect(sonuc?.isSuccess).toBeFalse();
    expect(sonuc?.error).toContain('Yetkiniz yok.');
  });
});

describe('GridService — sandık kalite uçları (C-23)', () => {
  let service: GridService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(GridService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('okumalar proje ve sandık rotasıyla GET', () => {
    service.sandikKaliteKontrol(7, 12).subscribe();
    service.sandikKaliteOnayGecmisi(7, 12).subscribe();
    const kontrol = http.expectOne(API.GRID.SANDIK_KALITE_KONTROL(7, 12));
    const gecmis = http.expectOne(API.GRID.SANDIK_KALITE_ONAY_GECMISI(7, 12));
    expect([kontrol.request.method, kontrol.request.url.endsWith('/grid/7/sandiklar/12/kalite-kontrol')])
      .toEqual(['GET', true]);
    expect([gecmis.request.method, gecmis.request.url.endsWith('/grid/7/sandiklar/12/kalite-onay-gecmisi')])
      .toEqual(['GET', true]);
    kontrol.flush({});
    gecmis.flush({});
  });

  it('komutlar POST; sandık kimliği gövdede değil rotada', () => {
    service.sandikKaliteMaddesiIsaretle(7, 12, { maddeTanimId: 3, sonuc: 2, uygunsuzlukAciklamasi: 'Mühür eksik' })
      .subscribe();
    service.sandikKaliteOnayla(7, 12).subscribe();

    const madde = http.expectOne(API.GRID.SANDIK_KALITE_MADDESI(7, 12));
    expect(madde.request.method).toBe('POST');
    expect(madde.request.url.endsWith('/grid/7/sandiklar/12/kalite-maddesi')).toBeTrue();
    expect(madde.request.body).toEqual({ maddeTanimId: 3, sonuc: 2, uygunsuzlukAciklamasi: 'Mühür eksik' });
    const onay = http.expectOne(API.GRID.SANDIK_KALITE_ONAYLA(7, 12));
    expect([onay.request.method, onay.request.body]).toEqual(['POST', {}]);
    madde.flush({});
    onay.flush({ onaylananSayisi: 1, zatenOnayliSayisi: 0 });
  });

  it('409: sunucu mesajı ve takip kodu ApiResult hatasıdır', () => {
    let sonuc: { isSuccess: boolean; error?: string } | undefined;
    service.sandikKaliteOnayla(7, 12).subscribe(r => (sonuc = r));
    http.expectOne(API.GRID.SANDIK_KALITE_ONAYLA(7, 12)).flush(
      { message: 'Bu sandığı Grid kapatmadı; kalite onayı 3K sandık listesinden verilir.' },
      { status: 409, statusText: 'Conflict', headers: { 'X-Correlation-ID': 'abc123' } });
    expect(sonuc?.isSuccess).toBeFalse();
    expect(sonuc?.error).toContain('Bu sandığı Grid kapatmadı');
    expect(sonuc?.error).toContain('abc123');
  });
});
