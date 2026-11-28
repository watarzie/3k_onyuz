import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API } from '../constants/api-endpoints';
import { SessionManager } from '../managers/session.manager';
import { GridSeferDurum } from '../../shared/models/index';
import { GridSeferService, SON_GRID_SEFERI_ANAHTARI } from './grid-sefer.service';
import { GridService } from './grid.service';

describe('GridSeferService sözleşmesi', () => {
  let service: GridSeferService;
  let http: HttpTestingController;
  /** Oturumdaki kullanıcının kimliği; null = oturumda kullanıcı yok. */
  let kullaniciId: number | null;
  const anahtar = (id: number) => `${SON_GRID_SEFERI_ANAHTARI}:${id}`;
  const temizle = () => [SON_GRID_SEFERI_ANAHTARI, anahtar(7), anahtar(8)].forEach((a) => localStorage.removeItem(a));

  beforeEach(() => {
    kullaniciId = 7;
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: SessionManager, useValue: { getUser: () => (kullaniciId === null ? null : { id: kullaniciId }) } },
      ],
    });
    service = TestBed.inject(GridSeferService);
    http = TestBed.inject(HttpTestingController);
    temizle();
  });
  afterEach(() => {
    http.verify();
    temizle();
  });

  it('liste sayfa ve boyutu her zaman, durum/tarih/aramayı yalnız doluysa gönderir', () => {
    service.liste({ durum: GridSeferDurum.Yolda, baslangic: '2026-11-01', bitis: '2026-11-27', arama: '  34 ABC ', sayfa: 2, boyut: 50 })
      .subscribe();
    const dolu = http.expectOne((r) => r.url === API.GRID_SEFER.LISTE);
    expect(dolu.request.method).toBe('GET');
    expect(['sayfa', 'boyut', 'durum', 'baslangic', 'bitis', 'arama'].map((p) => dolu.request.params.get(p)))
      .toEqual(['2', '50', '2', '2026-11-01', '2026-11-27', '34 ABC']);
    dolu.flush({ items: [], pageNumber: 2, totalCount: 0 });

    service.liste({ durum: null, baslangic: null, bitis: '', arama: '   ' }).subscribe();
    const bos = http.expectOne((r) => r.url === API.GRID_SEFER.LISTE);
    expect(bos.request.params.keys().sort()).toEqual(['boyut', 'sayfa']);
    bos.flush({ items: [] });
  });

  it('sefer komutları sözleşmedeki uç ve gövdelerle çağrılır', () => {
    service.acikSeferler().subscribe();
    expect(http.expectOne(API.GRID_SEFER.ACIK).request.method).toBe('GET');
    service.detay(45).subscribe();
    expect(http.expectOne(API.GRID_SEFER.DETAY(45)).request.method).toBe('GET');
    service.secenekler().subscribe();
    const secenek = http.expectOne(API.GRID_SEFER.SECENEKLER);
    expect([secenek.request.method, secenek.request.url.endsWith('/grid-seferleri/secenekler')]).toEqual(['GET', true]);

    service.olustur({ aracId: 3, soforId: 7, aciklama: null }).subscribe();
    const olustur = http.expectOne(API.GRID_SEFER.OLUSTUR);
    expect([olustur.request.method, olustur.request.body]).toEqual(['POST', { aracId: 3, soforId: 7, aciklama: null }]);
    olustur.flush({});

    service.guncelle(45, { aracId: 3, soforId: 8, aciklama: 'x', version: 11 }).subscribe();
    const guncelle = http.expectOne(API.GRID_SEFER.GUNCELLE(45));
    expect([guncelle.request.method, guncelle.request.body]).toEqual(['PUT', { aracId: 3, soforId: 8, aciklama: 'x', version: 11 }]);
    guncelle.flush({});

    service.yolaCikti(45, { version: 12, kalemSayisi: 4, toplamMiktar: 14 }).subscribe();
    const cikti = http.expectOne(API.GRID_SEFER.YOLA_CIKTI(45));
    expect([cikti.request.method, cikti.request.url.endsWith('/grid-seferleri/45/yola-cikti'), cikti.request.body])
      .toEqual(['POST', true, { version: 12, kalemSayisi: 4, toplamMiktar: 14 }]);
    cikti.flush({});

    service.iptal(45, 'Araç arızalandı', 13).subscribe();
    const iptal = http.expectOne(API.GRID_SEFER.IPTAL(45));
    expect([iptal.request.method, iptal.request.body]).toEqual(['POST', { gerekce: 'Araç arızalandı', version: 13 }]);
    iptal.flush({});
  });

  it('bağlanabilir kayıtlar sayfa/boyutu her zaman, aramayı yalnız doluysa gönderir; bağlama gövdesi kimlikler ve sürümdür', () => {
    service.baglanabilirKayitlar(45, { arama: '  BRK-1 ', sayfa: 2, boyut: 50 }).subscribe();
    const dolu = http.expectOne((r) => r.url === API.GRID_SEFER.BAGLANABILIR_KAYITLAR(45));
    expect([dolu.request.method, dolu.request.url.endsWith('/grid-seferleri/45/baglanabilir-kayitlar')]).toEqual(['GET', true]);
    expect(['sayfa', 'boyut', 'arama'].map((p) => dolu.request.params.get(p))).toEqual(['2', '50', 'BRK-1']);
    dolu.flush({ items: [] });
    service.baglanabilirKayitlar(45, { arama: '  ' }).subscribe();
    const bos = http.expectOne((r) => r.url === API.GRID_SEFER.BAGLANABILIR_KAYITLAR(45));
    expect(bos.request.params.keys().sort()).toEqual(['boyut', 'sayfa']);
    bos.flush({ items: [] });

    service.kayitBagla(45, { kayitIdler: [1, 3, 12], version: 11 }).subscribe();
    const bagla = http.expectOne(API.GRID_SEFER.KAYIT_BAGLA(45));
    expect([bagla.request.method, bagla.request.url.endsWith('/grid-seferleri/45/kayit-bagla'), bagla.request.body])
      .toEqual(['POST', true, { kayitIdler: [1, 3, 12], version: 11 }]);
    bagla.flush({});
  });

  it('irsaliye, sefer raporu ve dönem raporu Blob olarak, dönem raporu yalnız dolu süzgeçlerle (sayfasız) istenir', () => {
    service.irsaliye(45).subscribe();
    const irsaliye = http.expectOne(API.GRID_SEFER.IRSALIYE(45));
    expect([irsaliye.request.method, irsaliye.request.responseType, irsaliye.request.url.endsWith('/grid-seferleri/45/irsaliye')])
      .toEqual(['GET', 'blob', true]);
    irsaliye.flush(new Blob(['%PDF']));

    service.seferRaporu(45).subscribe();
    const rapor = http.expectOne(API.GRID_SEFER.RAPOR(45));
    expect([rapor.request.responseType, rapor.request.url.endsWith('/grid-seferleri/45/rapor')]).toEqual(['blob', true]);
    rapor.flush(new Blob(['%PDF']));

    service.donemRaporu('excel', { durum: GridSeferDurum.Yolda, baslangic: '2026-11-01', bitis: null, arama: ' 34 ABC ' }).subscribe();
    const donem = http.expectOne((r) => r.url === API.GRID_SEFER.DONEM_RAPORU('excel'));
    expect([donem.request.responseType, donem.request.url.endsWith('/grid-seferleri/rapor/excel')]).toEqual(['blob', true]);
    expect(donem.request.params.keys().sort()).toEqual(['arama', 'baslangic', 'durum']);
    expect(['durum', 'baslangic', 'arama'].map((p) => donem.request.params.get(p))).toEqual(['2', '2026-11-01', '34 ABC']);
    donem.flush(new Blob(['x']));
    expect(API.GRID_SEFER.DONEM_RAPORU('pdf').endsWith('/grid-seferleri/rapor/pdf')).toBeTrue();
  });

  it('409 isSuccess false olarak döner; sunucu mesajı ve durum kodu korunur', () => {
    let sonuc: { isSuccess: boolean; statusCode?: number; error?: string } | undefined;
    service.yolaCikti(45, { version: 12, kalemSayisi: 4, toplamMiktar: 14 }).subscribe((r) => (sonuc = r));
    http.expectOne(API.GRID_SEFER.YOLA_CIKTI(45)).flush({ message: 'Seferde yoldaki kayıt yok.' }, { status: 409, statusText: 'Conflict' });
    expect([sonuc?.isSuccess, sonuc?.statusCode, sonuc?.error]).toEqual([false, 409, 'Seferde yoldaki kayıt yok.']);
  });

  it('son seçilen sefer kullanıcıya özel anahtarda yalnız kimlik olarak hatırlanır; null siler, bozuk değer null okunur', () => {
    expect(service.sonSeciliSefer()).toBeNull();
    service.sonSeciliSeferiKaydet(45);
    expect([localStorage.getItem(anahtar(7)), localStorage.getItem(SON_GRID_SEFERI_ANAHTARI), service.sonSeciliSefer()])
      .toEqual(['45', null, 45]);
    service.sonSeciliSeferiKaydet(null);
    expect(localStorage.getItem(anahtar(7))).toBeNull();
    localStorage.setItem(anahtar(7), 'abc');
    expect(service.sonSeciliSefer()).toBeNull();
  });

  it('başka kullanıcının hatırlanan seferi okunmaz', () => {
    service.sonSeciliSeferiKaydet(45);
    kullaniciId = 8;
    expect(service.sonSeciliSefer()).toBeNull();
    service.sonSeciliSeferiKaydet(46);
    expect([localStorage.getItem(anahtar(7)), localStorage.getItem(anahtar(8))]).toEqual(['45', '46']);
  });

  it('oturumda kullanıcı kimliği yoksa hatırlama yapılmaz (ne okunur ne yazılır)', () => {
    localStorage.setItem(SON_GRID_SEFERI_ANAHTARI, '45');
    kullaniciId = null;
    const yaz = spyOn(localStorage, 'setItem').and.callThrough();
    expect(service.sonSeciliSefer()).toBeNull();
    service.sonSeciliSeferiKaydet(46);
    expect(yaz).not.toHaveBeenCalled();
    kullaniciId = 0;
    service.sonSeciliSeferiKaydet(46);
    expect(yaz).not.toHaveBeenCalled();
  });

  it('tarayıcı deposu kullanılamıyorsa hata fırlatmaz', () => {
    spyOn(localStorage, 'getItem').and.throwError('SecurityError');
    spyOn(localStorage, 'setItem').and.throwError('QuotaExceededError');
    expect(service.sonSeciliSefer()).toBeNull();
    expect(() => service.sonSeciliSeferiKaydet(45)).not.toThrow();
  });

  it('Grid sevk uçları gridSeferiId verilmezse gövdeyi bugünkü gibi, verilirse alanla gönderir', () => {
    const grid = TestBed.inject(GridService);
    grid.topluSevk({ projeId: 9, cekiSatiriIdler: [1, 2] }).subscribe();
    const sefersiz = http.expectOne(API.GRID.TOPLU_SEVK);
    expect(sefersiz.request.body).toEqual({ projeId: 9, cekiSatiriIdler: [1, 2] });
    expect('gridSeferiId' in sefersiz.request.body).toBeFalse();
    sefersiz.flush({});

    grid.topluSevk({ projeId: 9, cekiSatiriIdler: [1], gridSeferiId: 45 }).subscribe();
    expect(http.expectOne(API.GRID.TOPLU_SEVK).request.body).toEqual({ projeId: 9, cekiSatiriIdler: [1], gridSeferiId: 45 });

    grid.durumGuncelle({ cekiSatiriId: 1, projeId: 9, yeniDurumId: 1, gridSeferiId: 45 }).subscribe();
    const tekil = http.expectOne(API.GRID.DURUM_GUNCELLE);
    expect([tekil.request.method, tekil.request.body.gridSeferiId]).toEqual(['PUT', 45]);
  });
});
