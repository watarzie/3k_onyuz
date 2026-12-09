import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API } from '../constants/api-endpoints';
import { ApiResult, SandikMalzemeListesiDto } from '../../shared/models/index';
import { PdfService } from './pdf.service';
import { SandikService } from './sandik.service';

describe('Sandık malzeme kullanımı uç sözleşmesi (C-19, R-09)', () => {
  let sandik: SandikService;
  let pdf: PdfService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    sandik = TestBed.inject(SandikService);
    pdf = TestBed.inject(PdfService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('liste GET, kaydetme PUT ile aynı uca gider; gövde sürüm ve satırlardır', () => {
    sandik.getMalzemeler(30).subscribe();
    const liste = http.expectOne(API.SANDIK.MALZEMELER(30));
    expect([liste.request.method, liste.request.url.endsWith('/sandik/30/malzemeler')]).toEqual(['GET', true]);
    liste.flush({});

    const govde = { surum: 'A1B2', satirlar: [{ id: null, malzemeAdi: 'Çivi', birimId: 4, miktar: 1.5, aciklama: null }] };
    sandik.malzemeleriKaydet(30, govde).subscribe();
    const kaydet = http.expectOne(API.SANDIK.MALZEMELER(30));
    expect([kaydet.request.method, kaydet.request.body]).toEqual(['PUT', govde]);
    kaydet.flush({});
  });

  it('409 hatası isSuccess:false ve durum koduyla gelir (ekran eski sürümü buradan anlar)', () => {
    let sonuc: ApiResult<SandikMalzemeListesiDto> | undefined;
    sandik.malzemeleriKaydet(30, { surum: 'x', satirlar: [] }).subscribe(r => (sonuc = r));
    http.expectOne(API.SANDIK.MALZEMELER(30)).flush(
      { message: 'Sandığın malzeme listesi bu sırada başka bir kullanıcı tarafından değiştirildi.' },
      { status: 409, statusText: 'Conflict' },
    );
    expect(sonuc?.isSuccess).toBeFalse();
    expect(sonuc?.statusCode).toBe(409);
    expect(sonuc?.error).toContain('başka bir kullanıcı');
  });

  it('ad önerisi aramayı yalnız doluysa gönderir', () => {
    sandik.malzemeAdlari('çiv').subscribe();
    const dolu = http.expectOne(r => r.url === API.SANDIK.MALZEME_ADLARI);
    expect([dolu.request.method, dolu.request.params.get('arama')]).toEqual(['GET', 'çiv']);
    dolu.flush([]);

    sandik.malzemeAdlari(null).subscribe();
    const bos = http.expectOne(r => r.url === API.SANDIK.MALZEME_ADLARI);
    expect(bos.request.params.keys()).toEqual([]);
    bos.flush([]);
  });

  it('malzeme raporu PDF ve Excel uçları blob ve başlıklarla indirilir', () => {
    pdf.sandikMalzemeRaporu(10, 'pdf').subscribe();
    const p = http.expectOne(API.PDF.SANDIK_MALZEME(10, 'pdf'));
    expect([p.request.method, p.request.responseType, p.request.url.endsWith('/pdf/sandik-malzeme/10/pdf')])
      .toEqual(['GET', 'blob', true]);
    p.flush(new Blob(['x']));

    pdf.sandikMalzemeRaporu(10, 'excel').subscribe();
    const e = http.expectOne(API.PDF.SANDIK_MALZEME(10, 'excel'));
    expect(e.request.url.endsWith('/pdf/sandik-malzeme/10/excel')).toBeTrue();
    e.flush(new Blob(['x']));
  });
});
