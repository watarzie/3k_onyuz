import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API } from '../constants/api-endpoints';
import { GridSeferDurum } from '../../shared/models/index';
import { GridSeferService } from './grid-sefer.service';
import { GridService } from './grid.service';

describe('GridSeferService sözleşmesi', () => {
  let service: GridSeferService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(GridSeferService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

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

  it('irsaliye oluşturma ve mevcut irsaliyeye ek sözleşmedeki uç ve gövdelerle gider', () => {
    const govde = {
      islemAnahtari: '6a1f0c1e-1111-4222-8333-944455556666', aracId: 3, soforId: 7, aciklama: null,
      kalemler: [{ cekiSatiriId: 501, miktar: 2.5 }], kayitIdler: [12],
    };
    service.irsaliyeOlustur(govde).subscribe();
    const olustur = http.expectOne(API.GRID_SEFER.IRSALIYE_OLUSTUR);
    expect([olustur.request.method, olustur.request.url.endsWith('/grid-seferleri/irsaliye'), olustur.request.body])
      .toEqual(['POST', true, govde]);
    olustur.flush({});

    service.eklenebilirSeferler().subscribe();
    const eklenebilir = http.expectOne(API.GRID_SEFER.EKLENEBILIR);
    expect([eklenebilir.request.method, eklenebilir.request.url.endsWith('/grid-seferleri/eklenebilir')]).toEqual(['GET', true]);
    eklenebilir.flush([]);

    const ek = { islemAnahtari: 'k', kalemler: [], kayitIdler: [12, 13], version: 9 };
    service.irsaliyeyeEkle(45, ek).subscribe();
    const ekle = http.expectOne(API.GRID_SEFER.IRSALIYEYE_EKLE(45));
    expect([ekle.request.method, ekle.request.url.endsWith('/grid-seferleri/45/irsaliyeye-ekle'), ekle.request.body])
      .toEqual(['POST', true, ek]);
    ekle.flush({});
  });

  it('detay, seçenekler, düzenleme ve iptal uçları', () => {
    service.detay(45).subscribe();
    expect(http.expectOne(API.GRID_SEFER.DETAY(45)).request.method).toBe('GET');
    service.secenekler().subscribe();
    const secenek = http.expectOne(API.GRID_SEFER.SECENEKLER);
    expect([secenek.request.method, secenek.request.url.endsWith('/grid-seferleri/secenekler')]).toEqual(['GET', true]);

    service.guncelle(45, { aracId: 3, soforId: 8, aciklama: 'x', version: 11 }).subscribe();
    const guncelle = http.expectOne(API.GRID_SEFER.GUNCELLE(45));
    expect([guncelle.request.method, guncelle.request.body]).toEqual(['PUT', { aracId: 3, soforId: 8, aciklama: 'x', version: 11 }]);
    guncelle.flush({});

    service.iptal(45, 'Araç arızalandı', 13).subscribe();
    const iptal = http.expectOne(API.GRID_SEFER.IPTAL(45));
    expect([iptal.request.method, iptal.request.body]).toEqual(['POST', { gerekce: 'Araç arızalandı', version: 13 }]);
    iptal.flush({});
  });

  it('kaldırılan uçlar sözleşmede yok (manuel aç, yola çıktı, açık seferler, kayıt bağla)', () => {
    const uclar = API.GRID_SEFER as Record<string, unknown>;
    expect(['OLUSTUR', 'YOLA_CIKTI', 'ACIK', 'BAGLANABILIR_KAYITLAR', 'KAYIT_BAGLA'].filter((u) => u in uclar)).toEqual([]);
  });

  it('irsaliye Excel\'i revizyonsuz tüm kalemler, revizyonla yalnız o ekin kalemleri olarak Blob iner', () => {
    service.irsaliyeExcel(45).subscribe();
    const tumu = http.expectOne((r) => r.url === API.GRID_SEFER.IRSALIYE_EXCEL(45));
    expect([tumu.request.method, tumu.request.responseType, tumu.request.url.endsWith('/grid-seferleri/45/irsaliye-excel')])
      .toEqual(['GET', 'blob', true]);
    expect(tumu.request.params.keys()).toEqual([]);
    tumu.flush(new Blob(['x']));

    service.irsaliyeExcel(45, 2).subscribe();
    const rev = http.expectOne((r) => r.url === API.GRID_SEFER.IRSALIYE_EXCEL(45));
    expect(rev.request.params.get('revizyon')).toBe('2');
    rev.flush(new Blob(['x']));

    service.irsaliyeExcel(45, 0).subscribe();
    const sifir = http.expectOne((r) => r.url === API.GRID_SEFER.IRSALIYE_EXCEL(45));
    expect(sifir.request.params.keys()).withContext('Rev. 0 = ilk kesim; "tümü" olarak istenir').toEqual([]);
    sifir.flush(new Blob(['x']));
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

  it('409 isSuccess false olarak döner; sunucu mesajı, durum kodu ve issues korunur', () => {
    let sonuc: { isSuccess: boolean; statusCode?: number; error?: string; issues?: unknown } | undefined;
    service.irsaliyeOlustur({ islemAnahtari: 'k', aracId: 3, soforId: 7, kalemler: [{ cekiSatiriId: 1, miktar: 1 }], kayitIdler: [] })
      .subscribe((r) => (sonuc = r));
    http.expectOne(API.GRID_SEFER.IRSALIYE_OLUSTUR).flush(
      { message: 'Bazı satırlar irsaliyeye eklenemedi.', issues: [{ cekiSatiriId: 1, mesaj: "Önceki sevk 3K'da işlemde" }] },
      { status: 409, statusText: 'Conflict' },
    );
    expect([sonuc?.isSuccess, sonuc?.statusCode, sonuc?.error]).toEqual([false, 409, 'Bazı satırlar irsaliyeye eklenemedi.']);
    expect(sonuc?.issues).toEqual([{ cekiSatiriId: 1, mesaj: "Önceki sevk 3K'da işlemde" }]);
  });

  it('Grid sevk uçlarının gövdeleri Faz 2 öncesiyle aynıdır (sefer alanı yok)', () => {
    const grid = TestBed.inject(GridService);
    grid.topluSevk({ projeId: 9, cekiSatiriIdler: [1, 2], aciklama: 'not' }).subscribe();
    const toplu = http.expectOne(API.GRID.TOPLU_SEVK);
    expect([toplu.request.method, toplu.request.body]).toEqual(['POST', { projeId: 9, cekiSatiriIdler: [1, 2], aciklama: 'not' }]);
    toplu.flush({});

    grid.durumGuncelle({ cekiSatiriId: 1, projeId: 9, yeniDurumId: 1 }).subscribe();
    const tekil = http.expectOne(API.GRID.DURUM_GUNCELLE);
    expect([tekil.request.method, tekil.request.body]).toEqual(['PUT', { cekiSatiriId: 1, projeId: 9, yeniDurumId: 1 }]);
    tekil.flush({});
  });
});
