import { TestBed, fakeAsync, flushMicrotasks, tick } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { NEVER, Subject, of } from 'rxjs';
import { ProjeTipi } from '../../../core/constants/enums';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { ConfirmService } from '../../../core/services/confirm.service';
import { GridSeferService } from '../../../core/services/grid-sefer.service';
import { GridService } from '../../../core/services/grid.service';
import { PermissionService } from '../../../core/services/permission.service';
import { TranslationService } from '../../../core/services/translation.service';
import {
  ApiResult, GridMalKabulGecmisiDto, GridSahaUrunDto, GridSahaUrunleriDto, GridSeferDetayi, GridSevkKaydi, GridSevkKaydiDurum,
  GridSevkPartiTuru,
} from '../../../shared/models';
import { IrsaliyePenceresiComponent } from '../irsaliye-penceresi/irsaliye-penceresi.component';
import { irsaliyeGovdesi } from '../ortak/irsaliye-sepeti';
import { IrsaliyesizSevklerComponent } from '../irsaliyesiz-sevkler/irsaliyesiz-sevkler.component';
import { GridSahaComponent } from './grid-saha.component';

describe('Grid Sahası görünümü', () => {
  let api: jasmine.SpyObj<GridService>;
  let permissions: jasmine.SpyObj<PermissionService>;

  const satir = (id: number, projeId: number, tip: ProjeTipi, ek: Partial<GridSahaUrunDto> = {}): GridSahaUrunDto => ({
    cekiSatiriId: id, projeId, projeNo: `PA-${projeId}`, projeTipiId: tip, musteri: 'Müşteri', sandikNo: '1', siraNo: id,
    barkodNo: `B-${id}`, olcuResmiPozNo: null, aciklama: `Ürün ${id}`, birim: 'Adet', istenenAdet: 10, gridGelenAdet: 10, trafoSevkAdet: 0,
    ucKGelenMiktar: 2, yoldakiMiktar: 4, griddeBekleyenMiktar: 4, gridDurumuId: 8, gridDurumuMetni: 'Tam Geldi',
    gridSevkDurumuId: 1, gridSevkDurumuMetni: 'Sevk Edildi', sonMalKabulTarihi: '2026-10-19T09:00:00',
    sonMalKabulPersoneli: 'Ayşe Grid', sahayaAktarildiMi: false, gridAciklama: null, irsaliyeyeGirebilirMiktar: 4,
    irsaliyeEngeli: null, irsaliyesizYoldaMiktar: 0, aktifSevkSeferleri: [], irsaliyesizKayitIdler: [],
    irsaliyesizKayitlar: [], ...ek,
  });
  const urunler: GridSahaUrunleriDto = {
    ozet: { bekleyenSatir: 2, bekleyenAdet: 7.5, projeSayisi: 2, eksikGelenSatir: 1, bugunMalKabul: 4, irsaliyesizSevkSayisi: 3 },
    liste: {
      items: [
        satir(1, 10, ProjeTipi.Normal, { sahayaAktarildiMi: true }),
        satir(2, 11, ProjeTipi.Saha, {
          gridDurumuId: 9, gridDurumuMetni: 'Eksik Geldi', sonMalKabulTarihi: null, sonMalKabulPersoneli: null, griddeBekleyenMiktar: 3.5,
        }),
        satir(3, 10, ProjeTipi.Normal, {
          gridDurumuId: 11, gridDurumuMetni: 'Trafo Sevk', gridGelenAdet: 2, trafoSevkAdet: 6, ucKGelenMiktar: 0, yoldakiMiktar: 0, griddeBekleyenMiktar: 2,
        }),
      ],
      pageNumber: 1, pageSize: 25, totalCount: 3, totalPages: 1, hasPreviousPage: false, hasNextPage: false,
    },
  };
  const malKabul: GridMalKabulGecmisiDto = {
    baslangic: '2026-09-22T00:00:00', bitis: '2026-10-22T00:00:00',
    liste: {
      items: [
        {
          anahtar: 'C-1', tarih: '2026-10-21T10:00:00', kullaniciId: 70, kullaniciAdi: 'Ayşe Grid', projeId: 10, projeNo: 'PA-10',
          projeTipiId: ProjeTipi.Normal, islemMetni: 'Tam Geldi', topluMu: false, cekiSatiriId: 1, urunMetni: 'B-1 - Kapak', sandikNo: '3',
          oncekiDurumMetni: 'Bekliyor', gelenAdet: 5, guncelGridGelenAdet: 5, topluUrunSayisi: null, aciklama: 'Durum: TamGeldi | Gelen: 5',
          gridDurumuId: 8,
        },
        {
          anahtar: 'A-7', tarih: '2026-10-19T15:00:00', kullaniciId: 71, kullaniciAdi: 'Mehmet Grid', projeId: 11, projeNo: 'PA-11',
          projeTipiId: ProjeTipi.Saha, islemMetni: 'Toplu sevk', topluMu: true, cekiSatiriId: null, urunMetni: 'Toplu sevk (3 ürün)',
          sandikNo: null, oncekiDurumMetni: null, gelenAdet: null, guncelGridGelenAdet: null, topluUrunSayisi: 3, aciklama: 'sevk',
        },
        {
          anahtar: 'C-9', tarih: '2026-10-19T11:00:00', kullaniciId: 71, kullaniciAdi: 'Mehmet Grid', projeId: 10, projeNo: 'PA-10',
          projeTipiId: ProjeTipi.Normal, islemMetni: 'Eksik Geldi', topluMu: false, cekiSatiriId: 2, urunMetni: 'B-2 - Vida',
          sandikNo: '1', oncekiDurumMetni: 'Gelmedi', gelenAdet: null, guncelGridGelenAdet: 6, topluUrunSayisi: null, aciklama: null,
          gridDurumuId: 9,
        },
        {
          anahtar: 'C-12', tarih: '2026-10-19T09:00:00', kullaniciId: 70, kullaniciAdi: 'Ayşe Grid', projeId: 10, projeNo: 'PA-10',
          projeTipiId: ProjeTipi.Normal, islemMetni: 'Trafo Sevk', topluMu: false, cekiSatiriId: 3, urunMetni: 'B-3 - Röle',
          sandikNo: '1', oncekiDurumMetni: 'Gelmedi', gelenAdet: 1, trafoAdet: 4, guncelGridGelenAdet: 1, topluUrunSayisi: null,
          aciklama: 'Durum: TrafoSevk | Trafo: 4 | Gelen: 1', gridDurumuId: 11,
        },
      ],
      pageNumber: 1, pageSize: 25, totalCount: 4, totalPages: 1, hasPreviousPage: false, hasNextPage: false,
    },
    personelOzeti: [{ kullaniciId: 71, kullaniciAdi: 'Mehmet Grid', islemSayisi: 7 }, { kullaniciId: 70, kullaniciAdi: 'Ayşe Grid', islemSayisi: 3 }],
  };

  function setup(hata?: string) {
    api = jasmine.createSpyObj<GridService>('GridService', ['getSahaUrunleri', 'getMalKabulKayitlari', 'getIrsaliyesizSevkler', 'notifyGridUpdated']);
    api.getIrsaliyesizSevkler.and.returnValue(NEVER);
    api.getSahaUrunleri.and.returnValue(of(hata ? { isSuccess: false, error: hata } : { isSuccess: true, value: urunler }));
    api.getMalKabulKayitlari.and.returnValue(of({ isSuccess: true, value: malKabul }));
    permissions = jasmine.createSpyObj<PermissionService>('PermissionService', ['hasAccess', 'canWrite', 'isReadOnly']);
    // Normal projenin Grid ve sandık izni var, saha projesininkiler yok; ekran salt okunur.
    permissions.hasAccess.and.callFake(kod => kod !== YETKI.SAHA.GRID_MODULU && kod !== YETKI.SAHA.SANDIKLAR);
    permissions.canWrite.and.returnValue(false);
    permissions.isReadOnly.and.returnValue(true);
    TestBed.configureTestingModule({
      imports: [GridSahaComponent],
      providers: [provideRouter([]), { provide: GridService, useValue: api }, { provide: PermissionService, useValue: permissions }],
    });
    TestBed.inject(TranslationService).switchLanguage('tr');
    const fixture = TestBed.createComponent(GridSahaComponent);
    fixture.detectChanges();
    return { fixture, c: fixture.componentInstance, el: fixture.nativeElement as HTMLElement };
  }

  it('varsayılan "Grid\'de bekleyen" kapsamıyla yükler; KPI, satırlar, son mal kabul ve rozetler görünür', () => {
    const { el } = setup();
    expect(api.getSahaUrunleri).toHaveBeenCalledOnceWith(jasmine.objectContaining({
      pageNumber: 1, pageSize: 25, kapsam: 'bekleyen', arama: undefined, projeTipiId: null, gridDurumuId: null, siralama: 'proje', azalan: false,
    }));
    expect(api.getMalKabulKayitlari).not.toHaveBeenCalled();
    expect(el.querySelector('.gs-kpi')?.textContent).toMatch(/7[.,]5/); // ondalık ayraç test yereline bağlı
    expect(el.querySelector('.gs-kapsam-bekleyen')?.classList).toContain('active');
    const satirlar = el.querySelectorAll('.gs-urunler tbody tr.gs-satir');
    expect(satirlar.length).toBe(3);
    // Trafo sevk adedi ayrı sütundadır; trafo payı olmayan satırda tire görünür.
    expect(satirlar[2].querySelector('.gs-trafo')?.textContent?.trim()).toBe('6');
    expect(satirlar[0].querySelector('.gs-trafo')?.textContent?.trim()).toBe('—');
    expect(satirlar[2].querySelector('.gs-hap')?.getAttribute('data-ton')).toBe('info');
    expect(satirlar[0].querySelector('.gs-rozet--saha')).not.toBeNull();
    expect(satirlar[0].textContent).toContain('Ayşe Grid');
    expect(satirlar[0].textContent).toContain('Sevk Edildi');
    expect(satirlar[1].textContent).toContain('Kayıt yok');
    expect(el.querySelector('.readonly-badge')).not.toBeNull();
    // Sıralama listesinde son mal kabul seçeneği ve son mal kabul tarih süzgeci vardır.
    const secenekler = Array.from(el.querySelectorAll<HTMLOptionElement>('.gs-siralama-alani option')).map(o => o.value);
    expect(secenekler).toEqual(['proje', 'bekleyen', 'sandik', 'son-mal-kabul']);
    expect(el.querySelector('.gs-siralama-alani option[value="son-mal-kabul"]')?.textContent?.trim()).toBe('Son mal kabul');
    expect(el.querySelector('input.gs-mal-kabul-baslangic')).not.toBeNull();
    expect(el.querySelector('input.gs-mal-kabul-bitis')).not.toBeNull();
  });

  it('"Grid\'e git" bağlantısı yalnız proje tipinin Grid izni varsa çıkar; izinsiz tipte proje numarası düz metin kalır', () => {
    const { el } = setup();
    const satirlar = el.querySelectorAll('.gs-urunler tbody tr.gs-satir');
    expect(satirlar[0].querySelector<HTMLAnchorElement>('.gs-proje-link')?.getAttribute('href')).toBe('/grid/10?focusCekiSatiriId=1');
    expect(satirlar[0].querySelector('.gs-islem-grid')).not.toBeNull();
    expect(satirlar[0].querySelector('.gs-islem-proje')).not.toBeNull();
    expect(satirlar[1].querySelector('.gs-proje-link')).toBeNull();
    expect(satirlar[1].querySelector('.gs-proje-metin')?.textContent).toContain('PA-11');
    expect(satirlar[1].querySelector('app-islemler-menusu')).toBeNull();
  });

  it('kapsam ve süzgeçler parametrelere eşlenir ve ilk sayfaya döner; arama beklemeyle gider', fakeAsync(() => {
    const { c } = setup();
    const son = () => api.getSahaUrunleri.calls.mostRecent().args[0]!;
    c.sayfaDegisti(3);
    expect(son().pageNumber).toBe(3);

    c.kapsamDegisti('tumu');
    expect(son()).toEqual(jasmine.objectContaining({ kapsam: 'tumu', pageNumber: 1 }));
    c.kapsamDegisti('tumu');
    expect(api.getSahaUrunleri).toHaveBeenCalledTimes(3);

    c.aramaDegisti('ab');
    c.aramaDegisti('abc');
    expect(api.getSahaUrunleri).toHaveBeenCalledTimes(3);
    tick(400);
    expect(api.getSahaUrunleri).toHaveBeenCalledTimes(4);
    expect(son()).toEqual(jasmine.objectContaining({ arama: 'abc', pageNumber: 1 }));

    c.projeTipiDegisti(String(ProjeTipi.Saha));
    expect(son().projeTipiId).toBe(ProjeTipi.Saha);
    c.durumDegisti(9);
    expect(son().gridDurumuId).toBe(9);
    c.durumDegisti(9);
    expect(son().gridDurumuId).toBeNull();
    // Sahada sonuçlanan durumlar da süzülebilir: Trafo Sevk ve Grid Kapandı.
    c.durumDegisti(11);
    expect(son().gridDurumuId).toBe(11);
    c.durumDegisti(14);
    expect(son().gridDurumuId).toBe(14);
    c.durumDegisti(14);
    expect(son().gridDurumuId).toBeNull();
    c.siralamaDegisti('bekleyen');
    c.azalanDegistir();
    expect(son()).toEqual(jasmine.objectContaining({ siralama: 'bekleyen', azalan: true }));
    c.siralamaDegisti('bilinmeyen');
    expect(son()).toEqual(jasmine.objectContaining({ siralama: 'proje', azalan: false }));
    // Son mal kabul: mal kabul kayıtları gibi en yeni önce başlar, yön düğmesiyle tersine döner.
    c.siralamaDegisti('son-mal-kabul');
    expect(son()).toEqual(jasmine.objectContaining({ siralama: 'son-mal-kabul', azalan: true, pageNumber: 1 }));
    c.azalanDegistir();
    expect(son()).toEqual(jasmine.objectContaining({ siralama: 'son-mal-kabul', azalan: false }));
    c.siralamaDegisti('sandik');
    expect(son()).toEqual(jasmine.objectContaining({ siralama: 'sandik', azalan: false }));

    c.sayfaDegisti(2);
    c.malKabulTarihiDegisti('malKabulBaslangic', '2026-10-01');
    expect(son()).toEqual(jasmine.objectContaining({ malKabulBaslangic: '2026-10-01', malKabulBitis: undefined, pageNumber: 1 }));
    c.malKabulTarihiDegisti('malKabulBitis', '2026-10-15');
    expect(son()).toEqual(jasmine.objectContaining({ malKabulBaslangic: '2026-10-01', malKabulBitis: '2026-10-15' }));
    expect(c.filtreVar()).toBeTrue();

    c.filtreleriTemizle();
    expect(c.filtreVar()).toBeFalse();
    // Kapsam süzgeç değildir: temizleme "Tümü" seçimini korur.
    expect(son()).toEqual(jasmine.objectContaining({
      arama: undefined, projeTipiId: null, gridDurumuId: null, malKabulBaslangic: undefined, malKabulBitis: undefined, kapsam: 'tumu', pageNumber: 1,
    }));

    c.sayfaBoyutuDegisti(50);
    expect(son()).toEqual(jasmine.objectContaining({ pageSize: 50, pageNumber: 1 }));
  }));

  it('mal kabul sekmesi ilk açılışta bir kez yüklenir; günlere göre gruplar, işlem, gelen adet, arşiv rozeti ve personel özeti görünür', () => {
    const { c, fixture, el } = setup();
    c.sekmeDegistir('malKabul');
    fixture.detectChanges();
    expect(api.getMalKabulKayitlari).toHaveBeenCalledOnceWith(jasmine.objectContaining({
      pageNumber: 1, pageSize: 25, tur: 'mal-kabul', baslangic: undefined, bitis: undefined, personelId: null, arama: undefined,
    }));
    expect(c.gunGruplari().map(g => [g.gun, g.hareketler.length])).toEqual([['2026-10-21', 1], ['2026-10-19', 3]]);
    expect(el.querySelectorAll('.gs-mal-kabul tr.gs-gun').length).toBe(2);
    const hareketler = el.querySelectorAll('.gs-mal-kabul tr.gs-hareket');
    expect(hareketler[0].textContent).toContain('Bekliyor');
    expect(hareketler[0].textContent).toContain('Tam Geldi');
    expect(hareketler[0].querySelector('.gs-proje-link')?.getAttribute('href')).toBe('/grid/10?focusCekiSatiriId=1');
    expect(hareketler[1].classList).toContain('is-arsiv');
    expect(hareketler[1].querySelector('.gs-rozet--arsiv')).not.toBeNull();
    expect(hareketler[1].querySelector('.gs-rozet--toplu')).not.toBeNull();
    expect(hareketler[1].textContent).toContain('3 ürün');
    expect(hareketler[1].querySelector('.gs-proje-link')).toBeNull();
    // Eski kayıtta gelen adet yok: satırın güncel Grid'e gelen miktarı yıldızla gösterilir.
    expect(hareketler[2].textContent).toContain('6*');
    // Durum geçişinin rengi ürün listesindekiyle aynıdır; Trafo Sevk'te trafoya giden adet gelen adedin altında görünür.
    expect(hareketler[0].querySelector('.gs-hap')?.getAttribute('data-ton')).toBe('success');
    expect(hareketler[2].querySelector('.gs-hap')?.getAttribute('data-ton')).toBe('warning');
    expect(hareketler[3].querySelector('.gs-hap')?.getAttribute('data-ton')).toBe('info');
    expect(hareketler[3].querySelector('.gs-trafo-not')?.textContent).toContain('4');
    const ozet = el.querySelectorAll('.gs-personel-listesi li');
    expect(ozet.length).toBe(2);
    expect(ozet[0].textContent).toContain('Mehmet Grid');
    expect(ozet[0].textContent).toContain('7');
    expect(el.querySelector('.gs-mk-personel option[value="70"]')?.textContent).toContain('Ayşe Grid');

    c.sekmeDegistir('urunler');
    c.sekmeDegistir('malKabul');
    expect(api.getMalKabulKayitlari).toHaveBeenCalledTimes(1);
    c.mkTarihDegisti('mkBaslangic', '2026-10-01');
    c.mkPersonelDegisti('71');
    c.mkTurDegisti('hepsi');
    expect(api.getMalKabulKayitlari.calls.mostRecent().args[0]!).toEqual(jasmine.objectContaining({
      baslangic: '2026-10-01', personelId: 71, tur: 'hepsi', pageNumber: 1,
    }));
    c.mkFiltreleriTemizle();
    expect(c.mkFiltreVar()).toBeFalse();
    expect(api.getMalKabulKayitlari.calls.mostRecent().args[0]!).toEqual(jasmine.objectContaining({ tur: 'mal-kabul', personelId: null, baslangic: undefined }));
  });

  it('sunucu hatası liste yerine hata durumu gösterir; tekrar dene yeniden yükler', () => {
    const { c, el } = setup('Yetkiniz yok.');
    expect(el.querySelector('.gs-state--hata')?.textContent).toContain('Yetkiniz yok.');
    expect(el.querySelector('.gs-urunler')).toBeNull();
    c.yukle();
    expect(api.getSahaUrunleri).toHaveBeenCalledTimes(2);
  });

  it('grid-seferleri W yoksa seçim kutuları, sepet düğmeleri ve "irsaliyeye girebilir" sütunu yoktur', () => {
    const { el } = setup();
    expect(el.querySelector('[data-satir-sec], [data-sayfayi-sec], [data-irsaliye-grubu], [data-girebilir]')).toBeNull();
  });

  it('"İrsaliyesiz" kapsamı sunucuya gider; irsaliyesiz sevk kayıtları sekmesi sayıyla görünür', () => {
    const { c, fixture, el } = setup();
    c.kapsamDegisti('irsaliyesiz');
    expect(api.getSahaUrunleri.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ kapsam: 'irsaliyesiz', pageNumber: 1 }));
    fixture.detectChanges();
    expect(el.querySelector('[data-irsaliyesiz-sayisi]')?.textContent?.trim()).toBe('3');
    c.sekmeDegistir('irsaliyesiz');
    fixture.detectChanges();
    const sekme = fixture.debugElement.query(By.directive(IrsaliyesizSevklerComponent)).componentInstance as IrsaliyesizSevklerComponent;
    expect(sekme.secimAcik()).withContext('W yok: seçim kapalı').toBeFalse();
  });

  describe('irsaliye seçimi ve sepet (grid-seferleri W)', () => {
    let sefer: jasmine.SpyObj<GridSeferService>;
    let confirm: jasmine.SpyObj<ConfirmService>;
    const tr = (anahtar: string) => TestBed.inject(TranslationService).translate(anahtar);

    /** Normal projenin Grid W'si var, sahanınki yok; grid-seferleri W var. */
    function kurW(sayfalar: GridSahaUrunDto[][] = [urunler.liste.items]) {
      api = jasmine.createSpyObj<GridService>('GridService', ['getSahaUrunleri', 'getMalKabulKayitlari', 'getIrsaliyesizSevkler', 'notifyGridUpdated']);
      api.getSahaUrunleri.and.callFake(params => {
        const sayfa = (params?.pageNumber ?? 1) - 1;
        const items = sayfalar[sayfa] ?? [];
        return of({ isSuccess: true, value: { ozet: urunler.ozet, liste: { ...urunler.liste, items, pageNumber: sayfa + 1, totalPages: sayfalar.length } } });
      });
      api.getIrsaliyesizSevkler.and.returnValue(NEVER);
      permissions = jasmine.createSpyObj<PermissionService>('PermissionService', ['hasAccess', 'canWrite', 'isReadOnly']);
      permissions.hasAccess.and.returnValue(true);
      permissions.canWrite.and.callFake(kod => kod === YETKI.GRID_NAKLIYE.GRID_SEFERLERI || kod === YETKI.SANDIK.GRID_MODULU);
      permissions.isReadOnly.and.returnValue(false);
      sefer = jasmine.createSpyObj<GridSeferService>('GridSeferService', ['secenekler', 'eklenebilirSeferler', 'irsaliyeOlustur', 'irsaliyeyeEkle']);
      sefer.secenekler.and.returnValue(of({
        isSuccess: true,
        value: { araclar: [{ id: 3, plakaGosterim: '34 ABC 123' }, { id: 4, plakaGosterim: '06 XYZ 987' }], soforler: [{ id: 7, adSoyad: 'Ayşe Örnek' }] },
      }));
      sefer.eklenebilirSeferler.and.returnValue(of({ isSuccess: true, value: [] }));
      confirm = jasmine.createSpyObj<ConfirmService>('ConfirmService', ['ask']);
      confirm.ask.and.resolveTo(true);
      TestBed.configureTestingModule({
        imports: [GridSahaComponent],
        providers: [
          provideRouter([]),
          { provide: GridService, useValue: api },
          { provide: PermissionService, useValue: permissions },
          { provide: GridSeferService, useValue: sefer },
          { provide: ConfirmService, useValue: confirm },
        ],
      });
      TestBed.inject(TranslationService).switchLanguage('tr');
      const fixture = TestBed.createComponent(GridSahaComponent);
      fixture.detectChanges();
      return { fixture, c: fixture.componentInstance, el: fixture.nativeElement as HTMLElement };
    }

    const kutular = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLInputElement>('[data-satir-sec]'));
    const tikla = (kutu: HTMLInputElement) => { kutu.checked = !kutu.checked; kutu.dispatchEvent(new Event('change')); };

    it('satır yalnız proje tipinin Grid W\'si varsa seçilebilir; engelli satırda kutu kapalı ve neden ipucunda', () => {
      const { el } = kurW([[
        satir(1, 10, ProjeTipi.Normal),
        satir(2, 11, ProjeTipi.Saha),
        satir(3, 10, ProjeTipi.Normal, { irsaliyeyeGirebilirMiktar: 0, irsaliyeEngeli: "Önceki sevk 3K'da işlemde" }),
        satir(4, 10, ProjeTipi.Normal, {
          irsaliyeyeGirebilirMiktar: 0, irsaliyeEngeli: "Önceki sevk 3K'da işlemde", irsaliyesizYoldaMiktar: 2, irsaliyesizKayitIdler: [41],
        }),
      ]]);
      const k = kutular(el);
      expect(k.map(x => x.disabled)).toEqual([false, true, true, false]);
      expect(k[1].title).toBe(tr('GRID_SAHA.IRS_SEC_IZIN_YOK'));
      expect(k[2].title).toBe("Önceki sevk 3K'da işlemde");
      expect(el.querySelectorAll('[data-irsaliye-engeli]').length).toBe(2);
      expect(el.querySelector('[data-irsaliyesiz-miktar]')?.textContent).toContain('2');
    });

    it('seçim sayfalar ve süzgeçler arasında korunur; satırdan kaldırılınca sepetten çıkar', () => {
      const { c, fixture, el } = kurW([[satir(1, 10, ProjeTipi.Normal)], [satir(5, 10, ProjeTipi.Normal)]]);
      tikla(kutular(el)[0]);
      fixture.detectChanges();
      expect(el.querySelector('[data-sepet-sayisi]')?.textContent?.trim()).toBe('1');
      c.sayfaDegisti(2);
      fixture.detectChanges();
      tikla(kutular(el)[0]);
      c.kapsamDegisti('tumu');
      c.aramaDegisti('x');
      fixture.detectChanges();
      expect(c.sepet().kalemler.map(k => k.cekiSatiriId)).toEqual([1, 5]);
      c.sayfaDegisti(1);
      fixture.detectChanges();
      expect(kutular(el)[0].checked).withContext('sayfaya dönünce seçili görünür').toBeTrue();
      tikla(kutular(el)[0]);
      expect(c.sepet().kalemler.map(k => k.cekiSatiriId)).toEqual([5]);
    });

    it('başlıktaki kutu sayfadaki seçilebilir satırları ekler, hepsi seçiliyse çıkarır', () => {
      const { c, fixture, el } = kurW([[satir(1, 10, ProjeTipi.Normal), satir(2, 11, ProjeTipi.Saha), satir(3, 10, ProjeTipi.Normal)]]);
      el.querySelector<HTMLInputElement>('[data-sayfayi-sec]')!.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      expect(c.sepet().kalemler.map(k => k.cekiSatiriId)).toEqual([1, 3]);
      expect(el.querySelector<HTMLInputElement>('[data-sayfayi-sec]')!.checked).toBeTrue();
      el.querySelector<HTMLInputElement>('[data-sayfayi-sec]')!.dispatchEvent(new Event('change'));
      expect(c.sepetSayisi()).toBe(0);
    });

    it('sepet boşken ya da hatalıyken irsaliye düğmeleri kapalıdır; çekmecede miktar hatası gösterilir', () => {
      const { c, fixture, el } = kurW();
      expect(el.querySelector<HTMLButtonElement>('[data-irsaliye-olustur]')!.disabled).toBeTrue();
      c.satirSecimDegisti(urunler.liste.items[0], true);
      fixture.detectChanges();
      expect(el.querySelector<HTMLButtonElement>('[data-irsaliye-olustur]')!.disabled).toBeFalse();
      el.querySelector<HTMLButtonElement>('[data-secilenler]')!.click();
      fixture.detectChanges();
      const kutu = el.querySelector<HTMLInputElement>('[data-sepet-miktar]')!;
      expect(kutu.value).withContext('varsayılan: girebilirin tamamı').toBe('4');
      kutu.value = '4,5';
      kutu.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      expect(el.querySelector('[data-sepet-hatasi]')?.textContent?.trim()).toBe(tr('GRID_SAHA.IRS_MIKTAR_FAZLA'));
      expect(el.querySelector<HTMLButtonElement>('[data-irsaliye-olustur]')!.disabled).toBeTrue();
      expect(el.querySelector<HTMLButtonElement>('[data-irsaliye-penceresi], app-irsaliye-penceresi')).toBeNull();
    });

    it('irsaliye oluşunca sepet boşalır, liste ve irsaliyesiz kayıtlar yenilenir, Grid ekranlarına haber verilir', () => {
      const { c, fixture, el } = kurW();
      c.satirSecimDegisti(urunler.liste.items[0], true);
      fixture.detectChanges();
      el.querySelector<HTMLButtonElement>('[data-irsaliye-olustur]')!.click();
      fixture.detectChanges();
      const pencere = fixture.debugElement.query(By.directive(IrsaliyePenceresiComponent)).componentInstance as IrsaliyePenceresiComponent;
      expect(pencere.kip()).toBe('yeni');
      expect(pencere.sepet().kalemler.map(k => k.cekiSatiriId)).toEqual([1]);
      const onceki = api.getSahaUrunleri.calls.count();
      pencere.tamamlandi.emit({ id: 45 } as GridSeferDetayi);
      expect(c.sepetSayisi()).toBe(0);
      expect(api.getSahaUrunleri.calls.count()).toBe(onceki + 1);
      expect(api.notifyGridUpdated).toHaveBeenCalledTimes(1);
      expect(c.irsaliyesizYenileme()).toBe(1);
    });

    it('engel dönünce ilgili satır çekmecede işaretlenir ve liste yenilenir', () => {
      const { c, fixture, el } = kurW();
      c.satirSecimDegisti(urunler.liste.items[0], true);
      c.pencereAc('ek');
      fixture.detectChanges();
      const pencere = fixture.debugElement.query(By.directive(IrsaliyePenceresiComponent)).componentInstance as IrsaliyePenceresiComponent;
      expect(pencere.kip()).toBe('ek');
      const onceki = api.getSahaUrunleri.calls.count();
      pencere.engellendi.emit([{ cekiSatiriId: 1, mesaj: 'Tadilatta' }]);
      pencere.kapandi.emit();
      fixture.detectChanges();
      expect(api.getSahaUrunleri.calls.count()).toBe(onceki + 1);
      expect(c.sepetSayisi()).withContext('engelde sepet korunur').toBe(1);
      el.querySelector<HTMLButtonElement>('[data-secilenler]')!.click();
      fixture.detectChanges();
      expect(el.querySelector('[data-sepet-engeli]')?.textContent).toContain('Tadilatta');
    });

    it('pencerede değişen adet sepete yazılır ve çekmecede aynı görünür; çekmecede değişen pencerede görünür', () => {
      const { c, fixture, el } = kurW();
      c.satirSecimDegisti(urunler.liste.items[0], true);
      c.pencereAc('yeni');
      fixture.detectChanges();
      const pencereKutusu = () => el.querySelector<HTMLInputElement>('app-irsaliye-penceresi [data-pencere-miktar]')!;
      expect(pencereKutusu().value).withContext('varsayılan: girebilirin tamamı').toBe('4');
      pencereKutusu().value = '3';
      pencereKutusu().dispatchEvent(new Event('input'));
      fixture.detectChanges();
      expect(c.sepet().kalemler[0].miktarMetni).withContext('tek kaynak: sepet').toBe('3');
      expect(el.querySelector('app-irsaliye-penceresi [data-pencere-kalan]')).not.toBeNull();
      c.pencereKipi.set(null);
      c.cekmeceAcik.set(true);
      fixture.detectChanges();
      const sepetKutusu = el.querySelector<HTMLInputElement>('[data-sepet-miktar]')!;
      expect(sepetKutusu.value).toBe('3');
      sepetKutusu.value = '2';
      sepetKutusu.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      el.querySelector<HTMLButtonElement>('app-irsaliye-sepeti [data-irsaliye-olustur]')!.click();
      fixture.detectChanges();
      expect(pencereKutusu().value).toBe('2');
      expect(irsaliyeGovdesi(c.sepet(), 'tr')!.kalemler).toEqual([{ cekiSatiriId: 1, miktar: 2 }]);
    });

    it('engel dönünce ilgili satır pencerenin ürünler bölümünde de işaretlenir', () => {
      const { c, fixture, el } = kurW();
      c.satirSecimDegisti(urunler.liste.items[0], true);
      c.pencereAc('yeni');
      fixture.detectChanges();
      const pencere = fixture.debugElement.query(By.directive(IrsaliyePenceresiComponent)).componentInstance as IrsaliyePenceresiComponent;
      pencere.engellendi.emit([{ cekiSatiriId: 1, mesaj: 'Tadilatta' }]);
      fixture.detectChanges();
      expect(pencere.satirEngelleri().get('s1')).toBe('Tadilatta');
      expect(el.querySelector('[data-pencere-kalemi][data-ceki-satiri="1"] [data-pencere-satir-engeli]')?.textContent).toContain('Tadilatta');
    });

    it('sepeti temizle onay ister; vazgeçilirse sepet kalır', fakeAsync(() => {
      const { c } = kurW();
      c.satirSecimDegisti(urunler.liste.items[0], true);
      confirm.ask.and.resolveTo(false);
      void c.sepetiTemizle();
      flushMicrotasks();
      expect(c.sepetSayisi()).toBe(1);
      confirm.ask.and.resolveTo(true);
      void c.sepetiTemizle();
      flushMicrotasks();
      expect(c.sepetSayisi()).toBe(0);
    }));

    it('irsaliyesiz kayıt sekmeden sepete eklenir; ürün satırıyla gelen kayıt çıkarılınca satırın seçeneği kapanır', () => {
      const { c, fixture } = kurW([[satir(4, 10, ProjeTipi.Normal, { irsaliyesizYoldaMiktar: 2, irsaliyesizKayitIdler: [41] })]]);
      c.sekmeDegistir('irsaliyesiz');
      fixture.detectChanges();
      const sekme = fixture.debugElement.query(By.directive(IrsaliyesizSevklerComponent)).componentInstance as IrsaliyesizSevklerComponent;
      expect([sekme.secimAcik(), [...sekme.yazilabilirTipler()]]).toEqual([true, [ProjeTipi.Normal]]);
      const kayit = {
        id: 77, projeId: 10, projeNo: 'PA-10', projeTipiId: ProjeTipi.Normal, cekiSatiriId: 9, barkodNo: 'B-9', urunAciklama: 'Vida',
        sandikNo: '1', birim: 'Adet', partiNo: 1, partiTuru: GridSevkPartiTuru.IlkSevk, miktar: 2, teslimAlinanMiktar: 0,
        durum: GridSevkKaydiDurum.Yolda, sevkTarihi: '2026-12-01T10:00:00', sevkEden: 'Grid', irsaliyeSonrasiEklendi: false,
        sefereEklenmeTarihi: null, sefereEkleyen: null, eklendigiRevizyonNo: null,
      } as GridSevkKaydi;
      sekme.ekle.emit(kayit);
      c.satirSecimDegisti(c.satirlar()[0], true);
      fixture.detectChanges();
      expect([...sekme.sepettekiKayitlar()].sort()).toEqual([41, 77]);
      sekme.cikar.emit(41);
      expect(c.sepet().kalemler[0].irsaliyesizEkle).toBeFalse();
      expect(c.sepet().kayitlar.map(k => k.kayitId)).toEqual([77]);
    });

    it('grid-seferleri W varken "Sadece okuma" rozeti gösterilmez', () => {
      const { el } = kurW();
      expect(el.querySelector('app-readonly-banner')).toBeNull();
    });

    /** Pencereyi açar, araç ve şoför seçip gönderir; giden tekrar anahtarını döndürür. */
    function gonder(fixture: ReturnType<typeof kurW>['fixture'], el: HTMLElement, aracSirasi = 0): string {
      fixture.componentInstance.pencereAc('yeni');
      fixture.detectChanges();
      el.querySelectorAll<HTMLButtonElement>('[data-arac-secenek]')[aracSirasi].click();
      fixture.detectChanges();
      el.querySelector<HTMLButtonElement>('[data-sofor-secenek]')!.click();
      fixture.detectChanges();
      el.querySelector<HTMLButtonElement>('[data-gonder]')!.click();
      fixture.detectChanges();
      return sefer.irsaliyeOlustur.calls.mostRecent().args[0].islemAnahtari;
    }

    it('yanıt kaybolursa pencere kapatılıp açılsa ve araç değişse de aynı anahtar gider; başarıdan sonra yeni anahtar', () => {
      const { c, fixture, el } = kurW();
      c.satirSecimDegisti(urunler.liste.items[0], true);
      sefer.irsaliyeOlustur.and.returnValue(of({ isSuccess: false, statusCode: 0, error: 'Sunucuya bağlanılamıyor.' }));
      const onceki = api.getSahaUrunleri.calls.count();
      const ilk = gonder(fixture, el);
      expect(el.querySelector('[data-sonuc-bilinmiyor]')).not.toBeNull();
      expect(api.getSahaUrunleri.calls.count()).withContext('liste yenilendi').toBe(onceki + 1);
      expect(c.irsaliyesizYenileme()).toBe(1);
      c.pencereKipi.set(null);
      fixture.detectChanges();
      expect(gonder(fixture, el, 1)).withContext('kapat/aç + farklı araç').toBe(ilk);
      c.pencereKipi.set(null);
      fixture.detectChanges();

      sefer.irsaliyeOlustur.and.returnValue(of({ isSuccess: true, value: { id: 46, irsaliyeNo: 'IRS-1', seferNo: 'GS-1' } as GridSeferDetayi }));
      gonder(fixture, el);
      expect(c.sepetSayisi()).toBe(0);
      c.pencereKipi.set(null);
      fixture.detectChanges();
      c.satirSecimDegisti(c.satirlar()[0], true);
      fixture.detectChanges();
      expect(gonder(fixture, el)).withContext('başarıdan sonra aynı içerik yeni iştir').not.toBe(ilk);
    });

    it('sonucu bilinmeyen istekten sonra liste gelene kadar gönderim kilitli; liste gelince açılır', () => {
      const { c, fixture, el } = kurW();
      c.satirSecimDegisti(urunler.liste.items[0], true);
      c.pencereAc('yeni');
      fixture.detectChanges();
      const pencere = fixture.debugElement.query(By.directive(IrsaliyePenceresiComponent)).componentInstance as IrsaliyePenceresiComponent;
      const listeAkisi = new Subject<ApiResult<GridSahaUrunleriDto>>();
      api.getSahaUrunleri.and.returnValue(listeAkisi);
      pencere.sonucuBilinmiyor.emit();
      fixture.detectChanges();
      expect([c.gonderimKilitli(), pencere.kilitli()]).toEqual([true, true]);
      expect(el.querySelector<HTMLButtonElement>('[data-gonder]')!.disabled).toBeTrue();
      expect(api.notifyGridUpdated).toHaveBeenCalled();
      listeAkisi.next({ isSuccess: true, value: urunler });
      fixture.detectChanges();
      expect(c.gonderimKilitli()).toBeFalse();
    });

    it('403: sepet sunucuya karşı denetlenir; bulunamayan satır işaretlenir, pencere kapanıp Seçilenler açılır', () => {
      const { c, fixture, el } = kurW();
      c.satirSecimDegisti(urunler.liste.items[0], true);
      c.satirSecimDegisti(urunler.liste.items[2], true);
      c.pencereAc('yeni');
      fixture.detectChanges();
      const pencere = fixture.debugElement.query(By.directive(IrsaliyePenceresiComponent)).componentInstance as IrsaliyePenceresiComponent;
      // Proje 10'un güncel satırları: satır 1 silinmiş, satır 3 duruyor.
      api.getSahaUrunleri.and.callFake(params => of({ isSuccess: true, value: {
        ozet: urunler.ozet,
        liste: { ...urunler.liste, items: params?.projeId === 10 ? [urunler.liste.items[2]] : urunler.liste.items },
      } }));
      pencere.yasaklandi.emit();
      fixture.detectChanges();
      expect(api.getSahaUrunleri).toHaveBeenCalledWith(jasmine.objectContaining({ projeId: 10, kapsam: 'tumu', pageNumber: 1 }));
      expect(c.sepet().kalemler.map(k => [k.cekiSatiriId, k.bulunamadi])).toEqual([[1, true], [3, false]]);
      expect([c.pencereKipi(), c.cekmeceAcik()]).toEqual([null, true]);
      expect(el.querySelector('[data-sepet-kalemi][data-ceki-satiri="1"] [data-sepet-hatasi]')?.textContent?.trim())
        .toBe(tr('GRID_SAHA.IRS_BULUNAMADI'));
      expect(el.querySelector<HTMLButtonElement>('app-irsaliye-sepeti [data-irsaliye-olustur]')!.disabled).toBeTrue();
    });

    it('403: bütün satırlar duruyorsa işaret yok, pencere sunucunun genel yetki mesajıyla açık kalır', () => {
      const { c, fixture } = kurW();
      c.satirSecimDegisti(urunler.liste.items[0], true);
      c.pencereAc('yeni');
      fixture.detectChanges();
      const pencere = fixture.debugElement.query(By.directive(IrsaliyePenceresiComponent)).componentInstance as IrsaliyePenceresiComponent;
      pencere.yasaklandi.emit();
      fixture.detectChanges();
      expect(c.sepet().kalemler.map(k => k.bulunamadi)).toEqual([false]);
      expect(c.pencereKipi()).toBe('yeni');
    });

    it('sepete alındıktan sonra satırda beliren irsaliyesiz kayıt kendiliğinden eklenmez; çekmeceden elle eklenir', () => {
      const ilk = satir(4, 10, ProjeTipi.Normal, { irsaliyesizYoldaMiktar: 2, irsaliyesizKayitIdler: [41] });
      const { c, fixture, el } = kurW([[ilk]]);
      c.satirSecimDegisti(ilk, true);
      api.getSahaUrunleri.and.returnValue(of({ isSuccess: true, value: {
        ozet: urunler.ozet, liste: { ...urunler.liste, items: [{ ...ilk, irsaliyesizYoldaMiktar: 5, irsaliyesizKayitIdler: [41, 42] }] },
      } }));
      c.yukle();
      c.cekmeceAcik.set(true);
      fixture.detectChanges();
      expect(c.sepet().kalemler[0].irsaliyesizKayitIdler).toEqual([41]);
      expect(el.querySelector('[data-yeni-irsaliyesiz]')?.textContent).toContain('(1)');
      el.querySelector<HTMLButtonElement>('[data-yeni-irsaliyesiz-ekle]')!.click();
      expect(c.sepet().kalemler[0].irsaliyesizKayitIdler).toEqual([41, 42]);
      expect(c.sepet().kalemler[0].irsaliyesizMiktar).toBe(5);
    });

    it('çekmecede irsaliyesiz kayda yazılan miktar liste yenilenince korunur ve tekrar anahtarının parmak izine girer', () => {
      const ilk = satir(4, 10, ProjeTipi.Normal, {
        irsaliyeyeGirebilirMiktar: 0, irsaliyeEngeli: "Önceki sevk 3K'da işlemde", irsaliyesizYoldaMiktar: 5,
        irsaliyesizKayitIdler: [41], irsaliyesizKayitlar: [{ kayitId: 41, miktar: 5 }],
      });
      const { c, fixture, el } = kurW([[ilk]]);
      c.satirSecimDegisti(ilk, true);
      c.cekmeceAcik.set(true);
      fixture.detectChanges();
      const kutu = el.querySelector<HTMLInputElement>('[data-sepet-kalemi] [data-kayit-miktar]')!;
      kutu.value = '3';
      kutu.dispatchEvent(new Event('input'));
      expect(c.sepet().kayitMiktarlari).toEqual({ 41: '3' });
      api.getSahaUrunleri.and.returnValue(of({ isSuccess: true, value: {
        ozet: urunler.ozet, liste: { ...urunler.liste, items: [ilk] },
      } }));
      c.yukle();
      fixture.detectChanges();
      expect(c.sepet().kayitMiktarlari).withContext('tazeleme elle yazılanı korur').toEqual({ 41: '3' });
      const govde = irsaliyeGovdesi(c.sepet(), 'tr')!;
      expect(govde).toEqual({ kalemler: [], kayitIdler: [], kayitlar: [{ kayitId: 41, miktar: 3 }] });
      const kismi = c.anahtarSaglayici('yeni', govde);
      expect(c.anahtarSaglayici('yeni', govde)).toBe(kismi);
      expect(c.anahtarSaglayici('yeni', { ...govde, kayitlar: [{ kayitId: 41, miktar: 2 }] }))
        .withContext('farklı kısmi miktar yeni iştir').not.toBe(kismi);
    });
  });
});
