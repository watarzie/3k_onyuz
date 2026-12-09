import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ProjeTipi, UcKDurum } from '../../../core/constants/enums';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { PermissionService } from '../../../core/services/permission.service';
import { TranslationService } from '../../../core/services/translation.service';
import { UcKService } from '../../../core/services/uck.service';
import { ServerPagerComponent } from '../../../shared/components/server-pager/server-pager.component';
import { UcKKarsilamaGecmisiDto, UcKSahaUrunDto, UcKSahaUrunleriDto } from '../../../shared/models';
import {
  UcKSahaComponent, karsilamaGunEtiketi, karsilamaGunGruplari, projeTipiEtiketAnahtari, ucKDurumTonu,
  ucKMiktarKaynaklari, ucKUrunRotasi,
} from './uck-saha.component';

describe('3K Sahası görünümü', () => {
  let api: jasmine.SpyObj<UcKService>;
  let permissions: jasmine.SpyObj<PermissionService>;

  const satir = (id: number, projeId: number, tip: ProjeTipi, ek: Partial<UcKSahaUrunDto> = {}): UcKSahaUrunDto => ({
    cekiSatiriId: id, projeId, projeNo: `PA-${projeId}`, projeTipiId: tip, musteri: 'Müşteri', sandikNo: `S-${id}`, siraNo: id,
    barkodNo: `B-${id}`, olcuResmiPozNo: null, aciklama: `Ürün ${id}`, birim: 'Adet', istenenAdet: 10, gelenMiktar: 6,
    stokKarsilanan: 2, projeKarsilanan: 0, tedarikciKarsilanan: 0, projeGonderilen: 1, ucKMevcutMiktar: 3,
    sandigaKonanMiktar: 4, sandikDisiMiktar: 3, kapaliSandiktakiMiktar: 0, kalanMiktar: 3, gridDurumuId: 8,
    gridDurumuMetni: 'Tam Geldi',
    ucKDurumuId: UcKDurum.EksikGeldi, ucKDurumuMetni: 'Eksik Geldi', ucKKarsilamaTipiId: null, ucKKarsilamaTipiMetni: null,
    sonKarsilamaTarihi: '2026-11-19T09:00:00', sonKarsilamaPersoneli: 'Ayşe 3K', sahayaAktarildiMi: false, ucKAciklama: null,
    ...ek,
  });
  const urunler: UcKSahaUrunleriDto = {
    ozet: { satirSayisi: 3, toplamMiktar: 12.5, projeSayisi: 2, sandikDisiSatir: 3, bugunKarsilama: 4 },
    liste: {
      items: [
        satir(1, 10, ProjeTipi.Normal, { sahayaAktarildiMi: true }),
        satir(2, 11, ProjeTipi.Saha, {
          sonKarsilamaTarihi: null, sonKarsilamaPersoneli: null, sandigaKonanMiktar: 0, ucKMevcutMiktar: 7,
          sandikDisiMiktar: 7, ucKDurumuId: UcKDurum.TamGeldi,
          ucKDurumuMetni: 'Tam Geldi', gridDurumuId: 12, gridDurumuMetni: 'Grid İptal',
        }),
        satir(3, 10, ProjeTipi.Normal, { sandikNo: '' }),
      ],
      pageNumber: 1, pageSize: 25, totalCount: 53, totalPages: 3, hasPreviousPage: false, hasNextPage: true,
    },
  };
  const karsilama: UcKKarsilamaGecmisiDto = {
    baslangic: '2026-10-22T00:00:00', bitis: '2026-11-21T00:00:00',
    liste: {
      items: [
        {
          anahtar: 'C-1', tarih: '2026-11-21T10:00:00', kullaniciId: 70, kullaniciAdi: 'Ayşe 3K', projeId: 10, projeNo: 'PA-10',
          projeTipiId: ProjeTipi.Normal, islemMetni: 'Tam Geldi', ucKDurumuId: UcKDurum.TamGeldi, topluMu: false, cekiSatiriId: 1,
          urunMetni: 'B-1 - Kapak', sandikNo: '3', oncekiDurumMetni: 'Bekliyor', karsilananAdet: 5, topluUrunSayisi: null,
          aciklama: 'Tam geldi | Karşılanan: 5',
        },
        {
          anahtar: 'A-7', tarih: '2026-11-19T15:00:00', kullaniciId: 71, kullaniciAdi: 'Mehmet 3K', projeId: 11, projeNo: 'PA-11',
          projeTipiId: ProjeTipi.Saha, islemMetni: 'Toplu durum', ucKDurumuId: null, topluMu: true, cekiSatiriId: null,
          urunMetni: 'Toplu (3 ürün)', sandikNo: null, oncekiDurumMetni: null, karsilananAdet: null, topluUrunSayisi: 3,
          aciklama: 'toplu',
        },
        {
          anahtar: 'C-9', tarih: '2026-11-19T11:00:00', kullaniciId: 71, kullaniciAdi: 'Mehmet 3K', projeId: 10, projeNo: 'PA-10',
          projeTipiId: ProjeTipi.Normal, islemMetni: 'Stoktan Karşılandı', ucKDurumuId: UcKDurum.StoktanKarsilandi, topluMu: false,
          cekiSatiriId: 2, urunMetni: 'B-2 - Vida', sandikNo: null, oncekiDurumMetni: 'Bekliyor', karsilananAdet: null,
          topluUrunSayisi: null, aciklama: null,
        },
      ],
      pageNumber: 1, pageSize: 25, totalCount: 3, totalPages: 1, hasPreviousPage: false, hasNextPage: false,
    },
    personelOzeti: [
      { kullaniciId: 71, kullaniciAdi: 'Mehmet 3K', kayitSayisi: 7, karsilananAdet: 12 },
      { kullaniciId: 70, kullaniciAdi: 'Ayşe 3K', kayitSayisi: 3, karsilananAdet: null },
    ],
  };

  function setup(opts: {
    hata?: string; karsilamaHatasi?: string; karsilamaDegeri?: UcKKarsilamaGecmisiDto; izinler?: (kod: string) => boolean;
    urunDegeri?: UcKSahaUrunleriDto;
  } = {}) {
    api = jasmine.createSpyObj<UcKService>('UcKService', ['getSahaUrunleri', 'getKarsilamaKayitlari']);
    api.getSahaUrunleri.and.returnValue(of(opts.hata
      ? { isSuccess: false, error: opts.hata }
      : { isSuccess: true, value: opts.urunDegeri ?? urunler }));
    api.getKarsilamaKayitlari.and.returnValue(of(opts.karsilamaHatasi
      ? { isSuccess: false, error: opts.karsilamaHatasi }
      : { isSuccess: true, value: opts.karsilamaDegeri ?? karsilama }));
    permissions = jasmine.createSpyObj<PermissionService>('PermissionService', ['hasAccess', 'canWrite', 'isReadOnly']);
    // Varsayılan: normal projenin 3K ve sandık izni var, saha projesininkiler yok; ekran salt okunur.
    permissions.hasAccess.and.callFake(opts.izinler ?? (kod => kod !== YETKI.SAHA.UCK_MODULU && kod !== YETKI.SAHA.SANDIKLAR));
    permissions.canWrite.and.returnValue(false);
    permissions.isReadOnly.and.returnValue(true);
    TestBed.configureTestingModule({
      imports: [UcKSahaComponent],
      providers: [provideRouter([]), { provide: UcKService, useValue: api }, { provide: PermissionService, useValue: permissions }],
    });
    TestBed.inject(TranslationService).switchLanguage('tr');
    const fixture = TestBed.createComponent(UcKSahaComponent);
    fixture.detectChanges();
    return { fixture, c: fixture.componentInstance, el: fixture.nativeElement as HTMLElement };
  }

  it('kapsamsız yükler; KPI özeti, satırlar, sandık dışı miktar ve dökümü, rozet ve "Kayıt yok" görünür', () => {
    const { el } = setup();
    expect(api.getSahaUrunleri).toHaveBeenCalledOnceWith(jasmine.objectContaining({
      pageNumber: 1, pageSize: 25, arama: undefined, projeTipiId: null, ucKDurumuId: null, siralama: 'proje',
      azalan: false, karsilamaBaslangic: undefined, karsilamaBitis: undefined,
    }));
    // Liste artık yalnız sandık dışıdır: kapsam süzgeci yok, istekte kapsam gönderilmez (sunucu varsayılanı).
    expect('kapsam' in api.getSahaUrunleri.calls.mostRecent().args[0]!).toBeFalse();
    expect(el.querySelector('.us-kapsam, .us-kapsam-tumu, .us-kapsam-sandik-disi')).toBeNull();
    expect(api.getKarsilamaKayitlari).not.toHaveBeenCalled();
    const kpi = el.querySelector('.us-kpi')!;
    expect(kpi.querySelectorAll('app-stat-card').length).toBe(4);
    expect(kpi.textContent).toMatch(/12[.,]5/);
    expect(kpi.textContent).toContain('Sahadaki ürün');
    expect(kpi.textContent).not.toContain('Sandık dışında');
    expect(kpi.textContent).toContain('Bugünkü karşılama');
    // "Sandığa konan" ve "Sandık dışında" sütunları kalktı; açık sandıklardaki miktar dökümde görünür.
    const basliklar = Array.from(el.querySelectorAll('.us-urunler thead th')).map(th => th.textContent?.trim());
    expect(basliklar).toContain('Sahada');
    expect(basliklar).not.toContain('Sandığa konan');
    expect(basliklar).not.toContain('Sandık dışında');
    expect(el.querySelector('.us-disarida, .us-th-disarida')).toBeNull();
    const satirlar = el.querySelectorAll('.us-urunler tbody tr.us-satir');
    expect(satirlar.length).toBe(3);
    expect(satirlar[0].querySelectorAll('td').length).toBe(basliklar.length);
    expect(satirlar[0].querySelector('.us-mevcut strong')?.textContent?.trim()).toBe('3');
    // Sahadaki miktarın sıfır olmayan kaynakları (gelen, stok; gönderilen ve açık sandıklar eksi) altta görünür.
    const dokum = satirlar[0].querySelector('.us-kaynaklar')?.textContent ?? '';
    expect(dokum).toContain('Stok');
    expect(dokum).toContain('Gönderilen −1');
    expect(dokum).toContain('Açık sandıklarda −4');
    expect(dokum).withContext('Kapandı sandıkta 0: satır yok').not.toContain('Kapandı sandıklarda');
    // Açık sandıkta 0 olan satırda "Açık sandıklarda" satırı yok.
    expect(satirlar[1].querySelector('.us-mevcut strong')?.textContent?.trim()).toBe('7');
    expect(satirlar[1].querySelector('.us-kaynaklar')?.textContent).not.toContain('Açık sandıklarda');
    expect(satirlar[0].querySelector('.us-rozet--saha')?.textContent).toContain('Sahaya aktarıldı');
    expect(satirlar[1].querySelector('.us-rozet--saha')).toBeNull();
    expect(satirlar[0].textContent).toContain('Ayşe 3K');
    expect(satirlar[0].querySelector('.us-hap')?.getAttribute('data-ton')).toBe('warning');
    expect(satirlar[1].querySelector('.us-hap')?.getAttribute('data-ton')).toBe('success');
    // Grid İptal satırı 3K miktarı varsa listede kalır; Grid durumu sütunda görünür.
    expect(satirlar[1].textContent).toContain('Grid İptal');
    expect(satirlar[1].querySelector('.us-kayit-yok')?.textContent?.trim()).toBe('Kayıt yok');
    expect(el.querySelector('.readonly-badge')).not.toBeNull();
    const secenekler = Array.from(el.querySelectorAll<HTMLOptionElement>('.us-siralama-alani option')).map(o => o.value);
    expect(secenekler).toEqual(['proje', 'sandik', 'miktar', 'son-karsilama']);
    const durumlar = Array.from(el.querySelectorAll<HTMLOptionElement>('.us-durum option')).map(o => o.value);
    expect(durumlar).toEqual(['', '2', '3', '14', '8', '9', '10', '12']);
  });

  it('"3K\'ya git" yalnız satırın tipinin 3K modülü R izniyle çıkar; izinsiz tipte proje numarası düz metin kalır', () => {
    const { el } = setup();
    const satirlar = el.querySelectorAll('.us-urunler tbody tr.us-satir');
    expect(satirlar[0].querySelector<HTMLAnchorElement>('.us-proje-link')?.getAttribute('href')).toBe('/uck/10/S-1?focusCekiSatiriId=1');
    expect(satirlar[0].querySelector('.us-islem-uck')?.getAttribute('href')).toBe('/uck/10/S-1?focusCekiSatiriId=1');
    expect(satirlar[0].querySelector('.us-islem-proje')?.getAttribute('href')).toBe('/sandik-yonetimi/10');
    // Sandık numarası olmayan satır projenin 3K sandıklarına gider.
    expect(satirlar[2].querySelector('.us-proje-link')?.getAttribute('href')).toBe('/uck/10?focusCekiSatiriId=3');
    expect(satirlar[1].querySelector('.us-proje-link')).toBeNull();
    expect(satirlar[1].querySelector('.us-proje-metin')?.textContent).toContain('PA-11');
    expect(satirlar[1].querySelector('.us-proje-metin')?.getAttribute('title')).toContain('3K ekranına izniniz yok');
    // İpucu yalnız title'da kalmaz; ekran okuyucu için görünmez metin olarak da vardır.
    expect(satirlar[1].querySelector('.us-proje-ipucu.visually-hidden')?.textContent).toContain('3K ekranına izniniz yok');
    expect(satirlar[0].querySelector('.us-proje-ipucu')).toBeNull();
    expect(satirlar[1].querySelector('app-islemler-menusu')).toBeNull();
    expect(permissions.hasAccess).toHaveBeenCalledWith(YETKI.SANDIK.UCK_MODULU);
    expect(permissions.hasAccess).toHaveBeenCalledWith(YETKI.SAHA.UCK_MODULU);
  });

  it('saha tipinin 3K izni varsa bağlantı saha rotasına gider; hiçbir izin yoksa işlemler menüsü çıkmaz', () => {
    let { el } = setup({ izinler: kod => kod === YETKI.SAHA.UCK_MODULU });
    let satirlar = el.querySelectorAll('.us-urunler tbody tr.us-satir');
    expect(satirlar[1].querySelector('.us-proje-link')?.getAttribute('href')).toBe('/saha-yonetimi/uck/11/S-2?focusCekiSatiriId=2');
    expect(satirlar[0].querySelector('.us-proje-link')).toBeNull();
    TestBed.resetTestingModule();

    ({ el } = setup({ izinler: () => false }));
    satirlar = el.querySelectorAll('.us-urunler tbody tr.us-satir');
    expect(el.querySelector('.us-proje-link')).toBeNull();
    expect(el.querySelector('.us-urunler app-islemler-menusu')).toBeNull();
    expect(satirlar.length).toBe(3);
  });

  it('süzgeçler parametrelere eşlenir, ilk sayfaya döner; arama beklemeyle gider', fakeAsync(() => {
    const { c } = setup();
    const son = () => api.getSahaUrunleri.calls.mostRecent().args[0]!;
    c.sayfaDegisti(3);
    expect(son().pageNumber).toBe(3);
    expect(api.getSahaUrunleri).toHaveBeenCalledTimes(2);

    c.aramaDegisti('ab');
    c.aramaDegisti('abc ');
    expect(api.getSahaUrunleri).toHaveBeenCalledTimes(2);
    tick(400);
    expect(api.getSahaUrunleri).toHaveBeenCalledTimes(3);
    expect(son()).toEqual(jasmine.objectContaining({ arama: 'abc', pageNumber: 1 }));

    c.projeTipiDegisti(String(ProjeTipi.Yedek));
    expect(son().projeTipiId).toBe(ProjeTipi.Yedek);
    c.durumDegisti('9');
    expect(son().ucKDurumuId).toBe(9);
    c.durumDegisti('12');
    expect(son().ucKDurumuId).toBe(12);
    // İzinli küme dışındaki durum (ör. Gelmedi = 4) gönderilmez.
    c.durumDegisti('4');
    expect(son().ucKDurumuId).toBeNull();
    c.durumDegisti('');
    expect(son().ucKDurumuId).toBeNull();

    c.siralamaDegisti('sandik');
    expect(son()).toEqual(jasmine.objectContaining({ siralama: 'sandik', azalan: false }));
    c.azalanDegistir();
    expect(son()).toEqual(jasmine.objectContaining({ siralama: 'sandik', azalan: true }));
    c.siralamaDegisti('son-karsilama');
    expect(son()).toEqual(jasmine.objectContaining({ siralama: 'son-karsilama', azalan: true, pageNumber: 1 }));
    c.siralamaDegisti('miktar');
    expect(son()).toEqual(jasmine.objectContaining({ siralama: 'miktar', azalan: true }));
    c.siralamaDegisti('bilinmeyen');
    expect(son()).toEqual(jasmine.objectContaining({ siralama: 'proje', azalan: false }));

    c.sayfaDegisti(2);
    c.karsilamaTarihiDegisti('karsilamaBaslangic', '2026-11-01');
    expect(son()).toEqual(jasmine.objectContaining({ karsilamaBaslangic: '2026-11-01', karsilamaBitis: undefined, pageNumber: 1 }));
    c.karsilamaTarihiDegisti('karsilamaBitis', '2026-11-15');
    expect(son()).toEqual(jasmine.objectContaining({ karsilamaBaslangic: '2026-11-01', karsilamaBitis: '2026-11-15' }));
    expect(c.filtreVar()).toBeTrue();

    c.filtreleriTemizle();
    expect(c.filtreVar()).toBeFalse();
    expect(son()).toEqual(jasmine.objectContaining({
      arama: undefined, projeTipiId: null, ucKDurumuId: null, karsilamaBaslangic: undefined, karsilamaBitis: undefined,
      pageNumber: 1,
    }));
    expect('kapsam' in son()).toBeFalse();
  }));

  it('sunucu sayfalayıcısı sunucunun sayfa bilgisini gösterir; sayfa ve sayfa boyutu isteğe gider', () => {
    const { fixture } = setup();
    const pager = fixture.debugElement.query(By.directive(ServerPagerComponent));
    expect(pager).not.toBeNull();
    const p = pager.componentInstance as ServerPagerComponent;
    expect(p.totalCount()).toBe(53);
    expect(p.totalPages()).toBe(3);
    expect(p.hasNextPage()).toBeTrue();
    p.pageChange.emit(2);
    expect(api.getSahaUrunleri.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ pageNumber: 2, pageSize: 25 }));
    p.pageSizeChange.emit(50);
    expect(api.getSahaUrunleri.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ pageNumber: 1, pageSize: 50 }));
  });

  it('sunucu hatası "Takip" ekiyle liste yerine görünür; tekrar dene yeniden yükler', () => {
    const { el } = setup({ hata: 'Bu ekrana yetkiniz yok. · Takip: abc123' });
    const hata = el.querySelector('.us-state--hata');
    expect(hata?.getAttribute('role')).toBe('alert');
    expect(hata?.textContent).toContain('Bu ekrana yetkiniz yok. · Takip: abc123');
    expect(el.querySelector('.us-urunler')).toBeNull();
    expect(el.querySelector('app-server-pager')).toBeNull();
    hata!.querySelector<HTMLButtonElement>('button')!.click();
    expect(api.getSahaUrunleri).toHaveBeenCalledTimes(2);
  });

  it('karşılama sekmesi bir kez yüklenir; gün grupları, karşılanan miktar, eksiz kayıtta "—" ve ipucu, toplu ve arşiv görünür', () => {
    const { c, fixture, el } = setup();
    el.querySelector<HTMLButtonElement>('.us-sekme-karsilama')!.click();
    fixture.detectChanges();
    expect(el.querySelector('.us-sekme-karsilama')?.getAttribute('aria-selected')).toBe('true');
    expect(api.getKarsilamaKayitlari).toHaveBeenCalledOnceWith(jasmine.objectContaining({
      pageNumber: 1, pageSize: 25, tur: 'karsilama', baslangic: undefined, bitis: undefined, kullaniciId: null, arama: undefined,
    }));
    expect(c.gunGruplari().map(g => [g.gun, g.hareketler.length])).toEqual([['2026-11-21', 1], ['2026-11-19', 2]]);
    expect(el.querySelectorAll('.us-karsilama tr.us-gun').length).toBe(2);
    // Her gün kendi tbody'sindedir; gün başlığı yalnız o grubu kapsar (rowgroup).
    const gunler = el.querySelectorAll('.us-karsilama tbody.us-gun-grubu');
    expect(gunler.length).toBe(2);
    expect(gunler[0].querySelectorAll('tr.us-hareket').length).toBe(1);
    expect(gunler[1].querySelectorAll('tr.us-hareket').length).toBe(2);
    expect(gunler[0].querySelector('tr.us-gun th')?.getAttribute('scope')).toBe('rowgroup');
    expect(el.querySelector('.us-karsilama th[scope="colgroup"]')).toBeNull();
    // Gün etiketi computed'da hazırlanır; şablon metot çağırmaz.
    expect(c.gunGruplari()[0].etiket).toContain('21 Kasım 2026');
    expect(gunler[0].querySelector('tr.us-gun th')?.textContent).toContain('21 Kasım 2026');
    expect(el.querySelector('.us-bilgi')?.textContent).toContain('3 kayıt');
    const hareketler = el.querySelectorAll('.us-karsilama tr.us-hareket');
    expect(hareketler.length).toBe(3);
    expect(hareketler[0].querySelector('.us-karsilanan strong')?.textContent?.trim()).toBe('5');
    expect(hareketler[0].textContent).toContain('Bekliyor');
    expect(hareketler[0].querySelector('.us-hap')?.getAttribute('data-ton')).toBe('success');
    expect(hareketler[0].querySelector('.us-proje-link')?.getAttribute('href')).toBe('/uck/10/3?focusCekiSatiriId=1');
    // Eski toplu kayıt: ürün sayısı, Toplu ve Arşiv rozetleri; satırı olmadığı için bağlantı yok.
    expect(hareketler[1].classList).toContain('is-arsiv');
    expect(hareketler[1].querySelector('.us-rozet--arsiv')).not.toBeNull();
    expect(hareketler[1].querySelector('.us-rozet--toplu')).not.toBeNull();
    expect(hareketler[1].querySelector('.us-karsilanan')?.textContent).toContain('3 ürün');
    expect(hareketler[1].querySelector('.us-proje-link')).toBeNull();
    // "Karşılanan" eki olmayan eski kayıt: tire ve ipucu; sıfır gibi gösterilmez. Tire ekran
    // okuyucudan gizlidir, ipucu görünmez metin olarak okunur.
    const yok = hareketler[2].querySelector('.us-miktar-yok');
    expect(yok?.querySelector('[aria-hidden="true"]')?.textContent?.trim()).toBe('—');
    expect(yok?.querySelector('.visually-hidden')?.textContent?.trim()).toBe('Bu kayıtta miktar saklanmamış');
    expect(yok?.getAttribute('title')).toBe('Bu kayıtta miktar saklanmamış');
    expect(hareketler[2].querySelector('.us-hap')?.getAttribute('data-ton')).toBe('info');
    // Sandık numarası olmayan hareket projenin 3K sandıklarına gider.
    expect(hareketler[2].querySelector('.us-proje-link')?.getAttribute('href')).toBe('/uck/10?focusCekiSatiriId=2');

    const ozet = el.querySelectorAll('.us-personel-listesi li');
    expect(ozet.length).toBe(2);
    expect(ozet[0].textContent).toContain('Mehmet 3K');
    expect(ozet[0].textContent).toContain('7');
    expect(ozet[0].textContent).toContain('12 adet');
    expect(ozet[1].textContent).not.toContain('adet');
    expect(el.querySelector('.us-k-personel option[value="70"]')?.textContent).toContain('Ayşe 3K');

    c.sekmeDegistir('urunler');
    c.sekmeDegistir('karsilama');
    expect(api.getKarsilamaKayitlari).toHaveBeenCalledTimes(1);
  });

  it('karşılama süzgeçleri: tür düğmeleri, personel özeti seçimi, tarih, arama ve temizleme', fakeAsync(() => {
    const { c, fixture, el } = setup();
    c.sekmeDegistir('karsilama');
    fixture.detectChanges();
    const son = () => api.getKarsilamaKayitlari.calls.mostRecent().args[0]!;

    const turler = Array.from(el.querySelectorAll<HTMLButtonElement>('.us-k-tur button'));
    expect(turler.map(b => b.textContent?.trim())).toEqual(['Karşılama', 'Toplu', 'Hepsi']);
    expect(turler[0].getAttribute('aria-pressed')).toBe('true');
    turler[1].click();
    fixture.detectChanges();
    expect(son()).toEqual(jasmine.objectContaining({ tur: 'toplu', pageNumber: 1 }));
    expect(el.querySelector('.us-k-tur-toplu')?.getAttribute('aria-pressed')).toBe('true');

    el.querySelectorAll<HTMLButtonElement>('.us-personel')[0].click();
    fixture.detectChanges();
    expect(son().kullaniciId).toBe(71);
    expect(el.querySelectorAll('.us-personel')[0].getAttribute('aria-pressed')).toBe('true');
    el.querySelectorAll<HTMLButtonElement>('.us-personel')[0].click();
    expect(son().kullaniciId).toBeNull();
    c.kPersonelDegisti('70');
    expect(son().kullaniciId).toBe(70);

    c.kTarihDegisti('kBaslangic', '2026-11-01');
    expect(son()).toEqual(jasmine.objectContaining({ baslangic: '2026-11-01', bitis: undefined }));
    const cagri = api.getKarsilamaKayitlari.calls.count();
    c.kAramaDegisti('vida');
    expect(api.getKarsilamaKayitlari).toHaveBeenCalledTimes(cagri);
    tick(400);
    expect(son()).toEqual(jasmine.objectContaining({ arama: 'vida', pageNumber: 1 }));
    expect(c.kFiltreVar()).toBeTrue();

    c.kSayfaDegisti(2);
    expect(son().pageNumber).toBe(2);
    c.kFiltreleriTemizle();
    expect(c.kFiltreVar()).toBeFalse();
    expect(son()).toEqual(jasmine.objectContaining({
      tur: 'karsilama', kullaniciId: null, baslangic: undefined, arama: undefined, pageNumber: 1,
    }));
  }));

  it('tip rozeti çeviri anahtarından gelir; EN sözlükte İngilizce çıkar', () => {
    const { c, fixture, el } = setup();
    const ts = TestBed.inject(TranslationService);
    const tipler = () => Array.from(el.querySelectorAll('.us-urunler tr.us-satir .us-tip')).map(e => e.textContent?.trim());
    expect(tipler()).toEqual(['Normal', 'Saha', 'Normal']);
    try {
      ts.switchLanguage('en');
      fixture.detectChanges();
      expect(tipler()).toEqual(['Normal', 'Field', 'Normal']);
      c.sekmeDegistir('karsilama');
      fixture.detectChanges();
      const kTipler = Array.from(el.querySelectorAll('.us-karsilama tr.us-hareket .us-tip')).map(e => e.textContent?.trim());
      expect(kTipler).toEqual(['Normal', 'Field', 'Normal']);
      expect(c.gunGruplari()[0].etiket).toContain('November');
    } finally {
      // Dil efekti localStorage'a yazar; geri dönüş akıtılmazsa 'en' kalır ve aynı koşudaki sonraki spec'ler İngilizce açılır.
      ts.switchLanguage('tr');
      TestBed.tick();
    }
    expect(projeTipiEtiketAnahtari(ProjeTipi.Normal)).toBe('UCK_SAHA.TYPE_NORMAL');
    expect(projeTipiEtiketAnahtari(ProjeTipi.Saha)).toBe('UCK_SAHA.TYPE_FIELD');
    expect(projeTipiEtiketAnahtari(ProjeTipi.Yedek)).toBe('UCK_SAHA.TYPE_SPARE');
    expect(projeTipiEtiketAnahtari(null)).toBe('UCK_SAHA.TYPE_NORMAL');
  });

  it('proje tipi bilinmeyen karşılama hareketi normal projeye bağlanmaz: "3K\'ya git" bağlantısı ve tip rozeti yok', () => {
    const tipsiz: UcKKarsilamaGecmisiDto = {
      ...karsilama,
      liste: {
        ...karsilama.liste,
        items: [{ ...karsilama.liste.items[0], anahtar: 'C-5', cekiSatiriId: 5, projeTipiId: null }],
        totalCount: 1,
      },
    };
    const { c, fixture, el } = setup({ karsilamaDegeri: tipsiz });
    c.sekmeDegistir('karsilama');
    fixture.detectChanges();
    const g = c.gunGruplari()[0].hareketler[0];
    expect(g.ucKRotasi).toBeNull();
    expect(g.odak).toBeNull();
    expect(g.tipAdi).toBeNull();
    const satir = el.querySelector('.us-karsilama tr.us-hareket')!;
    expect(satir.querySelector('.us-proje-link')).toBeNull();
    expect(satir.querySelector('.us-proje-metin')?.textContent).toContain('PA-10');
    expect(satir.querySelector('.us-tip')).toBeNull();
  });

  it('seçili personel yeni özette yoksa seçimde son bilinen adıyla, ad bilinmiyorsa "#id" ile kalır', () => {
    const { c, fixture, el } = setup();
    c.sekmeDegistir('karsilama');
    fixture.detectChanges();
    const personel = () => el.querySelector<HTMLSelectElement>('.us-k-personel')!;
    const secenekler = () => Array.from(personel().options).map(o => [o.value, o.textContent?.trim()]);

    // Yeni yanıtın özetinde Ayşe (70) yok: seçim "Tüm personel"e düşmez, Ayşe adıyla kalır.
    const ozetsiz: UcKKarsilamaGecmisiDto = {
      ...karsilama,
      liste: { ...karsilama.liste, items: [], totalCount: 0 },
      personelOzeti: [{ kullaniciId: 71, kullaniciAdi: 'Mehmet 3K', kayitSayisi: 1, karsilananAdet: null }],
    };
    api.getKarsilamaKayitlari.and.returnValue(of({ isSuccess: true, value: ozetsiz }));
    c.kPersonelDegisti('70');
    fixture.detectChanges();
    expect(api.getKarsilamaKayitlari.calls.mostRecent().args[0]!.kullaniciId).toBe(70);
    expect(secenekler()).toEqual([['', 'Tüm personel'], ['71', 'Mehmet 3K'], ['70', 'Ayşe 3K']]);
    expect(personel().value).toBe('70');
    expect(personel().selectedOptions[0].textContent?.trim()).toBe('Ayşe 3K');

    // Hiç görülmemiş kişi "#id" ile kalır; özette olan kişi seçilince ek seçenek kalkar.
    c.kPersonelDegisti('99');
    fixture.detectChanges();
    expect(secenekler()).toEqual([['', 'Tüm personel'], ['71', 'Mehmet 3K'], ['99', '#99']]);
    expect(personel().value).toBe('99');
    c.kPersonelDegisti('71');
    fixture.detectChanges();
    expect(secenekler()).toEqual([['', 'Tüm personel'], ['71', 'Mehmet 3K']]);
    expect(personel().value).toBe('71');
    c.kPersonelDegisti('');
    fixture.detectChanges();
    expect(personel().value).toBe('');
  });

  it('tek "Yenile" düğmesi açık sekmeyi yeniden yükler; karşılama sekmesinde ikinci düğme yok', () => {
    const { c, fixture, el } = setup();
    const yenile = () => el.querySelector<HTMLButtonElement>('.us-yenile')!;
    yenile().click();
    expect(api.getSahaUrunleri).toHaveBeenCalledTimes(2);
    expect(api.getKarsilamaKayitlari).not.toHaveBeenCalled();

    c.sekmeDegistir('karsilama');
    fixture.detectChanges();
    expect(el.querySelectorAll('button.us-yenile, button.us-k-yenile').length).toBe(1);
    c.kSayfaDegisti(2);
    yenile().click();
    expect(api.getKarsilamaKayitlari).toHaveBeenCalledTimes(3);
    // Yenileme sayfayı korur (süzgeç değişmedi).
    expect(api.getKarsilamaKayitlari.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ pageNumber: 2 }));
    expect(api.getSahaUrunleri).toHaveBeenCalledTimes(2);
  });

  it('sekmeler roving tabindex kullanır; ok sağ/sol ve Home/End sekmeyi değiştirip odağı taşır', () => {
    const { c, fixture, el } = setup();
    const urunSekmesi = el.querySelector<HTMLButtonElement>('.us-sekme-urunler')!;
    const kSekmesi = el.querySelector<HTMLButtonElement>('.us-sekme-karsilama')!;
    expect(urunSekmesi.getAttribute('tabindex')).toBe('0');
    expect(kSekmesi.getAttribute('tabindex')).toBe('-1');
    expect(el.querySelector('#us-sekme-baslik')).toBeNull();

    const tus = (hedef: HTMLElement, key: string) => {
      const olay = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      hedef.dispatchEvent(olay);
      fixture.detectChanges();
      return olay;
    };
    urunSekmesi.focus();
    const sag = tus(urunSekmesi, 'ArrowRight');
    expect(sag.defaultPrevented).toBeTrue();
    expect(c.sekme()).toBe('karsilama');
    expect(api.getKarsilamaKayitlari).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(kSekmesi);
    expect(urunSekmesi.getAttribute('tabindex')).toBe('-1');
    expect(kSekmesi.getAttribute('tabindex')).toBe('0');

    tus(kSekmesi, 'ArrowRight');
    expect(c.sekme()).toBe('urunler');
    expect(document.activeElement).toBe(urunSekmesi);
    tus(urunSekmesi, 'ArrowLeft');
    expect(c.sekme()).toBe('karsilama');
    tus(kSekmesi, 'Home');
    expect(c.sekme()).toBe('urunler');
    tus(urunSekmesi, 'End');
    expect(c.sekme()).toBe('karsilama');
    const diger = tus(kSekmesi, 'Enter');
    expect(diger.defaultPrevented).toBeFalse();
    expect(c.sekme()).toBe('karsilama');
  });

  it('karşılama sekmesinin hatası kendi alanında görünür', () => {
    const { c, fixture, el } = setup({ karsilamaHatasi: 'Tarih aralığı en fazla 366 gün olabilir. · Takip: k-9' });
    c.sekmeDegistir('karsilama');
    fixture.detectChanges();
    expect(el.querySelector('.us-state--hata')?.textContent).toContain('366 gün olabilir. · Takip: k-9');
    expect(el.querySelector('.us-karsilama')).toBeNull();
  });
  it('Kapandı ve açık sandıklardaki miktar dökümde "Kapandı sandıklarda −N", "Açık sandıklarda −N" olarak sonda görünür', () => {
    const sandikliSatir = satir(1, 10, ProjeTipi.Normal, {
      gelenMiktar: 8, stokKarsilanan: 2, projeGonderilen: 1, kapaliSandiktakiMiktar: 4, sandigaKonanMiktar: 2,
      ucKMevcutMiktar: 3, sandikDisiMiktar: 3,
    });
    const { el } = setup({ urunDegeri: { ...urunler, liste: { ...urunler.liste, items: [sandikliSatir], totalCount: 1 } } });
    const hucre = el.querySelector('.us-urunler tbody tr.us-satir .us-mevcut')!;
    expect(hucre.querySelector('strong')?.textContent?.trim()).toBe('3');
    const satirlar = Array.from(hucre.querySelectorAll('.us-kaynaklar span')).map(e => e.textContent?.trim());
    expect(satirlar).toEqual(['Gelen 8', 'Stok 2', 'Gönderilen −1', 'Kapandı sandıklarda −4', 'Açık sandıklarda −2']);
  });

  it('döküm satırları EN sözlükte İngilizce çıkar ("In open crates")', () => {
    const { fixture, el } = setup();
    const ts = TestBed.inject(TranslationService);
    try {
      ts.switchLanguage('en');
      fixture.detectChanges();
      expect(el.querySelector('.us-urunler tr.us-satir .us-kaynaklar')?.textContent).toContain('In open crates −4');
      expect(el.querySelector('.us-kpi')?.textContent).toContain('Products on site');
    } finally {
      ts.switchLanguage('tr');
      TestBed.tick();
    }
  });
});

describe('3K Sahası görünüm yardımcıları', () => {
  it('3K durum tonları', () => {
    expect(ucKDurumTonu(UcKDurum.TamGeldi)).toBe('success');
    expect(ucKDurumTonu(UcKDurum.EksikGeldi)).toBe('warning');
    expect(ucKDurumTonu(UcKDurum.ProjedenKarsilandi)).toBe('info');
    expect(ucKDurumTonu(UcKDurum.StoktanKarsilandi)).toBe('info');
    expect(ucKDurumTonu(UcKDurum.TedarikcidenGeldi)).toBe('info');
    expect(ucKDurumTonu(UcKDurum.FazlaGeldi)).toBe('primary');
    expect(ucKDurumTonu(UcKDurum.GeriGonderildi)).toBe('danger');
    expect(ucKDurumTonu(null)).toBe('secondary');
    expect(ucKDurumTonu(UcKDurum.Bekliyor)).toBe('secondary');
  });

  it('3K miktar kaynakları yalnız sıfır olmayanları, sunucu formülü sırasıyla verir', () => {
    const kaynaklar = ucKMiktarKaynaklari({
      gelenMiktar: 0, stokKarsilanan: 2, projeKarsilanan: 1.5, tedarikciKarsilanan: 0, projeGonderilen: 3,
    } as UcKSahaUrunDto);
    expect(kaynaklar).toEqual([
      { anahtar: 'UCK_SAHA.SRC_STOCK', deger: 2, eksi: false },
      { anahtar: 'UCK_SAHA.SRC_PROJECT', deger: 1.5, eksi: false },
      { anahtar: 'UCK_SAHA.SRC_SENT', deger: 3, eksi: true },
    ]);
  });

  const dokumToplami = (kaynaklar: ReadonlyArray<{ deger: number; eksi: boolean }>) =>
    kaynaklar.reduce((t, k) => t + (k.eksi ? -k.deger : k.deger), 0);

  it('Kapandı ve açık sandıklardaki miktar dökümde sonda eksi satır olur; döküm sandık dışı miktara eşittir', () => {
    const satir = {
      gelenMiktar: 8, stokKarsilanan: 2, projeKarsilanan: 0, tedarikciKarsilanan: 0, projeGonderilen: 1,
      kapaliSandiktakiMiktar: 4, sandigaKonanMiktar: 2.5, ucKMevcutMiktar: 2.5,
    } as UcKSahaUrunDto;
    const kaynaklar = ucKMiktarKaynaklari(satir);
    expect(kaynaklar.slice(-2)).toEqual([
      { anahtar: 'UCK_SAHA.SRC_CLOSED_CRATES', deger: 4, eksi: true },
      { anahtar: 'UCK_SAHA.SRC_OPEN_CRATES', deger: 2.5, eksi: true },
    ]);
    expect(dokumToplami(kaynaklar)).withContext('8 + 2 − 1 − 4 − 2,5').toBe(satir.ucKMevcutMiktar);
  });

  it('açık sandıkta miktar yoksa dökümde "Açık sandıklarda" satırı yok; toplam yine eşittir', () => {
    const satir = {
      gelenMiktar: 5, stokKarsilanan: 0, projeKarsilanan: 0, tedarikciKarsilanan: 1, projeGonderilen: 0,
      kapaliSandiktakiMiktar: 2, sandigaKonanMiktar: 0, ucKMevcutMiktar: 4,
    } as UcKSahaUrunDto;
    const kaynaklar = ucKMiktarKaynaklari(satir);
    expect(kaynaklar.map(k => k.anahtar)).not.toContain('UCK_SAHA.SRC_OPEN_CRATES');
    expect(dokumToplami(kaynaklar)).toBe(satir.ucKMevcutMiktar);
  });

  it('sunucu sonucu en az 0\'a çektiğinde döküm toplamı negatif kalabilir (uç durum; gösterilen 0)', () => {
    const satir = {
      gelenMiktar: 3, stokKarsilanan: 0, projeKarsilanan: 0, tedarikciKarsilanan: 0, projeGonderilen: 0,
      kapaliSandiktakiMiktar: 2, sandigaKonanMiktar: 2, ucKMevcutMiktar: 0,
    } as UcKSahaUrunDto;
    expect(dokumToplami(ucKMiktarKaynaklari(satir))).toBe(-1);
    expect(Math.max(dokumToplami(ucKMiktarKaynaklari(satir)), 0)).toBe(satir.ucKMevcutMiktar);
  });

  it('3K ürün rotası sandık numarasıyla ürün listesine, numarasız projenin sandıklarına gider', () => {
    expect(ucKUrunRotasi('/uck', 5, 'S 1')).toEqual(['/uck', '5', 'S 1']);
    expect(ucKUrunRotasi('/saha-yonetimi/uck', 5, null)).toEqual(['/saha-yonetimi/uck', '5']);
    expect(ucKUrunRotasi('/yedek-yonetimi/uck', 5, '')).toEqual(['/yedek-yonetimi/uck', '5']);
  });

  it('gün grupları ardışık aynı günleri birleştirir, sunucu sırasını korur', () => {
    const h = (tarih: string) => ({ hareket: { tarih } });
    const gruplar = karsilamaGunGruplari([h('2026-11-21T10:00:00'), h('2026-11-21T08:00:00'), h('2026-11-19T11:00:00')]);
    expect(gruplar.map(g => [g.gun, g.hareketler.length])).toEqual([['2026-11-21', 2], ['2026-11-19', 1]]);
    expect(karsilamaGunGruplari([])).toEqual([]);
  });

  it('gün etiketi seçili dilde uzun gün adıdır (yerel tarih, gün kaymaz)', () => {
    expect(karsilamaGunEtiketi('2026-11-21', 'tr')).toContain('21 Kasım 2026');
    expect(karsilamaGunEtiketi('2026-11-21', 'en')).toContain('21 November 2026');
  });
});
