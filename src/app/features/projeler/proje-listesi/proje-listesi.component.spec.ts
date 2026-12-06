import { HttpHeaders, HttpResponse } from '@angular/common/http';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { Subject, of } from 'rxjs';
import { ProjeTipi } from '../../../core/constants/enums';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { ConfirmService } from '../../../core/services/confirm.service';
import { PdfService } from '../../../core/services/pdf.service';
import { PermissionService } from '../../../core/services/permission.service';
import { ProjeMuduruService } from '../../../core/services/proje-muduru.service';
import { ProjeService } from '../../../core/services/proje.service';
import { SandikService } from '../../../core/services/sandik.service';
import { SevkiyatService } from '../../../core/services/sevkiyat.service';
import { ToastService } from '../../../core/services/toast.service';
import {
  ApiResult,
  CekiRevizyonOnizlemeSonuc,
  CekiYuklemeResultDto,
  ProjeBaglantiTuru,
  ProjeDto,
  ProjeMuduruDurumu,
  ProjeMuduruSecenegi,
  SandikDto,
} from '../../../shared/models';
import { TopluSevkComponent } from '../toplu-sevk/toplu-sevk.component';
import { ProjeListesiComponent } from './proje-listesi.component';
import {
  fotografAciklamasiGecerli,
  fotografBaglantisiEtiketi,
  fotografBaglantisiGecerli,
  fotografBaglantisiNormalize,
  fotografSitesi,
} from './proje-fotograf-baglantisi';

describe('Proje listesi: sevk edilen saha/yedek görünürlüğü (G1) ve toplu talep formu (G4)', () => {
  let projeApi: jasmine.SpyObj<ProjeService>;
  let pdf: jasmine.SpyObj<PdfService>;
  let toast: jasmine.SpyObj<ToastService>;
  const okuma = new Set<string>();
  const yazma = new Set<string>();
  const proje = (id: number, projeTipiId: ProjeTipi, ek: Partial<ProjeDto> = {}) =>
    ({
      id, projeNo: `P-${id}`, musteri: 'GE', durumId: 1, durumMetni: 'Aktif', projeTipiId, projeTipiMetni: '',
      fizikselSevkEdilmisSandikVarMi: true, sorumluKisi: '', sandikSayisi: 1, hazirSandikSayisi: 1, depoSandikSayisi: 0,
      depoUcKSandikSayisi: 0, depoSeymenSandikSayisi: 0, depoGridSandikSayisi: 0, toplamUrunSayisi: 0,
      tamamlananUrunSayisi: 0, ...ek,
    }) as ProjeDto;
  const saha = proje(2, ProjeTipi.Saha);
  const yedek = proje(3, ProjeTipi.Yedek);
  let listeOgeleri: ProjeDto[] = [saha, yedek];
  /** Verilirse liste bu boyla sayfalanır; arama proje numarasında eşleşenleri döndürür (sunucu davranışının taklidi). */
  let sayfaBoyu: number | null = null;
  let sandikApi: jasmine.SpyObj<SandikService>;
  let sevkiyatApi: jasmine.SpyObj<SevkiyatService>;
  let confirm: jasmine.SpyObj<ConfirmService>;
  let muduruApi: jasmine.SpyObj<ProjeMuduruService>;
  let secenekListesi: ProjeMuduruSecenegi[] = [];

  function setup(data: Record<string, unknown>) {
    projeApi = jasmine.createSpyObj<ProjeService>('ProjeService', ['getProjeListesi', 'fotografBaglantisiEkle', 'fotografBaglantisiGuncelle', 'fotografBaglantisiSil', 'projeMuduruAta', 'cekiYukle']);
    muduruApi = jasmine.createSpyObj<ProjeMuduruService>('ProjeMuduruService', ['secenekler', 'adaylar']);
    muduruApi.secenekler.and.callFake(() => of({ isSuccess: true, value: secenekListesi }));
    muduruApi.adaylar.and.returnValue(of({ isSuccess: true, value: [] }));
    projeApi.getProjeListesi.and.callFake((sayfa = 1, _boyut?: number, _tip?: number, arama?: string) => {
      const eslesen = arama ? listeOgeleri.filter(p => p.projeNo.includes(arama)) : listeOgeleri;
      const boy = sayfaBoyu ?? Math.max(eslesen.length, 1);
      const toplamSayfa = Math.ceil(eslesen.length / boy);
      return of({ isSuccess: true, value: {
        items: eslesen.slice((sayfa - 1) * boy, sayfa * boy), pageNumber: sayfa, pageSize: boy,
        totalCount: eslesen.length, totalPages: toplamSayfa, hasPreviousPage: sayfa > 1, hasNextPage: sayfa < toplamSayfa,
      } });
    });
    pdf = jasmine.createSpyObj<PdfService>('PdfService', ['topluTalepFormuExcel', 'topluEksikUrunlerPdf', 'downloadErrorMessage']);
    pdf.topluTalepFormuExcel.and.returnValue(of(new HttpResponse({
      body: new Blob(['x']),
      headers: new HttpHeaders({
        'Content-Disposition': "attachment; filename=Talep_Formu_SH-1_YD-2_20261128_143005.xlsx; filename*=UTF-8''Talep_Formu_SH-1_YD-2_20261128_143005.xlsx",
      }),
    })));
    pdf.topluEksikUrunlerPdf.and.returnValue(of(new Blob(['x'])));
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'warning', 'info']);
    sandikApi = jasmine.createSpyObj<SandikService>('SandikService', ['getSandiklar']);
    sevkiyatApi = jasmine.createSpyObj<SevkiyatService>('SevkiyatService', ['topluSevk']);
    TestBed.configureTestingModule({
      imports: [ProjeListesiComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { data } } },
        { provide: ProjeService, useValue: projeApi },
        { provide: ProjeMuduruService, useValue: muduruApi },
        { provide: SandikService, useValue: sandikApi },
        { provide: SevkiyatService, useValue: sevkiyatApi },
        { provide: PdfService, useValue: pdf },
        { provide: ToastService, useValue: toast },
        { provide: ConfirmService, useValue: confirm },
        { provide: PermissionService, useValue: {
          loaded: () => true,
          hasAccess: (k: string) => okuma.has(k) || yazma.has(k),
          canWrite: (k: string) => yazma.has(k),
        } },
      ],
    });
    const fixture = TestBed.createComponent(ProjeListesiComponent);
    fixture.detectChanges();
    return { fixture, c: fixture.componentInstance };
  }

  beforeEach(() => {
    okuma.clear();
    yazma.clear();
    listeOgeleri = [saha, yedek];
    sayfaBoyu = null;
    secenekListesi = [];
    confirm =jasmine.createSpyObj<ConfirmService>('ConfirmService', ['ask']);
  });

  for (const [ad, data, tip] of [
    ['saha', { menuKod: YETKI.SAHA.YONETIMI, projeTipi: ProjeTipi.Saha }, ProjeTipi.Saha],
    ['yedek', { menuKod: YETKI.YEDEK.YONETIMI, projeTipi: ProjeTipi.Yedek }, ProjeTipi.Yedek],
  ] as const) {
    it(`${ad} modül listesi yalnız sevk edilmemiş projeleri ister (S-11)`, () => {
      setup(data);
      const [, , projeTipiId, , isSevkEdilen] = projeApi.getProjeListesi.calls.mostRecent().args;
      expect(projeTipiId).toBe(tip);
      expect(isSevkEdilen).toBeFalse();
    });
  }

  it('Sevk Edilen listesi bütün tipleri ister; rapor ve kilit açma izni satırın kendi proje tipine göre denetlenir', () => {
    okuma.add(YETKI.SAHA.GERCEKLESEN_CEKI_RAPORU);
    yazma.add(YETKI.YEDEK.YONETIMI);
    const { c } = setup({ menuKod: YETKI.PROJE.SEVK_EDILEN });
    const [, , projeTipiId, , isSevkEdilen] = projeApi.getProjeListesi.calls.mostRecent().args;
    expect(projeTipiId).toBeUndefined();
    expect(isSevkEdilen).toBeTrue();
    expect(c.canShowGerceklesenRapor(saha)).toBeTrue();
    expect(c.canShowGerceklesenRapor(yedek)).toBeFalse();
    expect(c.kilidiAcabilir(saha)).toBeFalse();
    expect(c.kilidiAcabilir(yedek)).toBeTrue();
    expect(c.kilidiAcabilir({ ...yedek, fizikselSevkEdilmisSandikVarMi: false })).toBeFalse();
    yazma.add(YETKI.PROJE.SEVK_EDILEN);
    expect(c.kilidiAcabilir(saha)).toBeTrue();
  });

  it('Sevk Edilen ve Aktif Projeler listesinden projenin kendi tipindeki Grid ve 3K ekranına kısayol; izin satırın proje tipine göre', () => {
    const normal = proje(1, ProjeTipi.Normal);
    listeOgeleri = [normal, saha, yedek];
    okuma.add(YETKI.SANDIK.GRID_MODULU);
    okuma.add(YETKI.SANDIK.UCK_MODULU);
    okuma.add(YETKI.SAHA.UCK_MODULU);
    const { fixture, c } = setup({ menuKod: YETKI.PROJE.SEVK_EDILEN });
    expect([c.listeGridRotasi(normal), c.liste3KRotasi(normal)]).toEqual(['/grid', '/uck']);
    expect([c.listeGridRotasi(saha), c.liste3KRotasi(saha)]).toEqual([null, '/saha-yonetimi/uck']);
    expect([c.listeGridRotasi(yedek), c.liste3KRotasi(yedek)]).toEqual([null, null]);
    expect(c.shouldShowActions(normal)).toBeTrue();

    const el = fixture.nativeElement as HTMLElement;
    const hrefler = Array.from(el.querySelectorAll<HTMLAnchorElement>('a.btn-action-grid, a.btn-action-3k')).map(a => a.getAttribute('href'));
    expect(hrefler).toEqual(['/grid/1', '/uck/1', '/saha-yonetimi/uck/2']);

    // Aktif Projeler de bütün tipleri listeler: aynı kısayol aynı izin kuralıyla çıkar.
    TestBed.resetTestingModule();
    const aktif = setup({ menuKod: YETKI.PROJE.AKTIF_PROJELER });
    expect([aktif.c.listeGridRotasi(normal), aktif.c.liste3KRotasi(saha), aktif.c.listeGridRotasi(yedek)]).toEqual(['/grid', '/saha-yonetimi/uck', null]);
    expect(aktif.c.shouldShowActions(normal)).toBeTrue();
    expect(Array.from((aktif.fixture.nativeElement as HTMLElement).querySelectorAll<HTMLAnchorElement>('a.btn-action-grid, a.btn-action-3k'))
      .map(a => a.getAttribute('href'))).toEqual(['/grid/1', '/uck/1', '/saha-yonetimi/uck/2']);

    // Sandık Yönetimi'nin kendi Grid/3K düğmeleri vardır; bu kısayol orada çıkmaz (çift düğme olmaz).
    TestBed.resetTestingModule();
    const sandik = setup({ menuKod: YETKI.SANDIK.YONETIMI, projeTipi: ProjeTipi.Normal }).c;
    expect(sandik.listeGridRotasi(normal)).toBeNull();
  });

  it('Gerçekleşen çeki menüsünde müşteri listesi PDF/Excel olarak iner; sevk edilmemiş projede sunucu iletisi gösterilir', fakeAsync(() => {
    okuma.add(YETKI.SAHA.GERCEKLESEN_CEKI_RAPORU);
    const { fixture, c } = setup({ menuKod: YETKI.PROJE.SEVK_EDILEN });
    (pdf as any).musteriCekiListesi = jasmine.createSpy('musteriCekiListesi').and.returnValue(of(new Blob(['x'])));
    spyOn(URL, 'createObjectURL').and.returnValue('blob:x');
    const tetik = document.createElement('button');
    document.body.appendChild(tetik);
    tetik.addEventListener('click', e => c.toggleReportMenu(e, 'gerceklesen-2', saha, 'gerceklesen'));
    tetik.click();
    tetik.remove();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const ogeler = Array.from(el.querySelectorAll('.report-download-menu-global .report-download-item')).map(b => b.textContent?.trim());
    expect(ogeler).toEqual(['PDF olarak indir', 'Excel olarak indir', 'Müşteri listesi (PDF)', 'Müşteri listesi (Excel)']);

    c.indirMusteriCekiListesi(saha, 'excel');
    expect((pdf as any).musteriCekiListesi).toHaveBeenCalledWith(saha.id, 'excel');
    expect(toast.success).toHaveBeenCalledWith('Müşteri çeki listesi indirildi.');
    expect(c.downloadingMusteriCeki()).toBeNull();

    (pdf as any).musteriCekiListesi.and.returnValue(new (class { subscribe(o: any) { o.error('400'); } })());
    pdf.downloadErrorMessage.and.resolveTo('Projenin sevk edilmiş sandığı yok.');
    c.indirMusteriCekiListesi(saha, 'pdf');
    tick();
    expect(toast.error).toHaveBeenCalledWith('Projenin sevk edilmiş sandığı yok.');
  }));

  it('Yedek Raporu menüsünde tüm sandıklar ve sevke hazır raporu iner; hazır sandık yoksa sunucunun nedeni gösterilir', fakeAsync(() => {
    listeOgeleri = [yedek];
    okuma.add(YETKI.YEDEK.RAPORU);
    const { fixture, c } = setup({ menuKod: YETKI.YEDEK.YONETIMI, projeTipi: ProjeTipi.Yedek });
    (pdf as any).sevkeHazirSandikRaporu = jasmine.createSpy('sevkeHazirSandikRaporu').and.returnValue(of(new Blob(['x'])));
    (pdf as any).sahaProjePdf = jasmine.createSpy('sahaProjePdf').and.returnValue(of(new Blob(['x'])));
    spyOn(URL, 'createObjectURL').and.returnValue('blob:x');
    const el = fixture.nativeElement as HTMLElement;
    const tetik = el.querySelector<HTMLButtonElement>('.report-download-trigger[title="Yedek Raporu"]')!;
    expect(tetik.textContent).toContain('Yedek Raporu');
    tetik.click();
    fixture.detectChanges();
    const ogeler = Array.from(el.querySelectorAll('.report-download-menu-global .report-download-item')).map(b => b.textContent?.trim());
    expect(ogeler).toEqual(['Tüm sandıklar (PDF)', 'Sevke hazır (PDF)', 'Sevke hazır (Excel)']);

    // Mevcut rapor aynı uçtan iner.
    c.indirSahaProjePdf(yedek);
    expect((pdf as any).sahaProjePdf).toHaveBeenCalledWith(yedek.id);
    expect(c.reportMenuKey()).toBeNull();

    c.indirSevkeHazirSandikRaporu(yedek, 'excel');
    expect((pdf as any).sevkeHazirSandikRaporu).toHaveBeenCalledWith(yedek.id, 'excel');
    expect(toast.success).toHaveBeenCalledWith('Sevke hazır sandık raporu indirildi.');
    expect(c.downloadingSevkeHazir()).toBeNull();

    (pdf as any).sevkeHazirSandikRaporu.and.returnValue(new (class { subscribe(o: any) { o.error('400'); } })());
    pdf.downloadErrorMessage.and.resolveTo('Sevke hazır sandık bulunamadı. 1 sandık kapanmadığı için listelenmedi (No: 3).');
    c.indirSevkeHazirSandikRaporu(yedek, 'pdf');
    tick();
    expect(toast.error).toHaveBeenCalledWith('Sevke hazır sandık bulunamadı. 1 sandık kapanmadığı için listelenmedi (No: 3).');
  }));

  it('Aktif Projeler satırın gerçek tipinin sevk iznine bakar; toplu sevk yalnız seçili projeleri pencereye verir (C-08)', () => {
    yazma.add(YETKI.SAHA.SEVK_ET);
    const { c, fixture } = setup({ menuKod: YETKI.PROJE.AKTIF_PROJELER });
    expect(c.canSevkEtProje(saha)).toBeTrue();
    expect(c.canSevkEtProje(yedek)).toBeFalse();
    expect(c.canSevkEtProje(proje(1, ProjeTipi.Normal))).toBeFalse();
    expect(c.canUseTopluSevk()).toBeTrue();
    expect(c.canUseBulkSecim()).toBeTrue();
    // Toplu işlem düğmeleri yalnız seçim varken çıkar.
    expect(fixture.nativeElement.querySelector('.toplu-sevk-trigger')).toBeNull();
    c.toggleEksikRaporProjeSelection(saha);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.toplu-sevk-trigger')).not.toBeNull();
    c.seciminiTemizle();

    c.openTopluSevk();
    expect(c.topluSevkProjeleri()).toBeNull();
    expect(toast.warning).toHaveBeenCalled();
    c.toggleEksikRaporProjeSelection(yedek);
    c.openTopluSevk();
    expect(c.topluSevkProjeleri()).toEqual([yedek]);

    c.onTopluSevkEdildi({ seferId: 1, seferNo: '2026-000001', projeSayisi: 1, sandikSayisi: 2, sevkEdilenProjeIds: [yedek.id] });
    expect(c.topluSevkProjeleri()).toBeNull();
    expect(toast.success).toHaveBeenCalledWith('Sefer 2026-000001: 1 projenin 2 sandığı sevk edildi.');
    expect(toast.warning).toHaveBeenCalledTimes(1);
    expect(projeApi.getProjeListesi).toHaveBeenCalledTimes(2);
    expect(c.selectedEksikRaporCount()).toBe(0);
  });

  describe('toplu işlem seçimi sayfa, arama ve filtreden bağımsızdır', () => {
    const normal = (id: number) => proje(id, ProjeTipi.Normal);
    const aktifProjeler = { menuKod: YETKI.PROJE.AKTIF_PROJELER };
    const seciliIdler = (c: ProjeListesiComponent) => [...c.seciliProjeler().keys()];
    const aramaYap = (c: ProjeListesiComponent, deger: string) => {
      c.onSearch({ target: { value: deger } } as unknown as Event);
      tick(400);
    };

    beforeEach(() => {
      // Sayfa 1: P-1..P-3, sayfa 2: P-4, P-5; P-9 yalnız aramayla ikinci sayfadan bulunur.
      listeOgeleri = [1, 2, 3, 4, 5, 9].map(normal);
      sayfaBoyu = 3;
      yazma.add(YETKI.PROJE.SEVK_ET);
    });

    it('sayfa değişimi, arama, aramayı temizleme ve tip filtresi seçimi sıfırlamaz; sayaç bütün seçimi gösterir', fakeAsync(() => {
      const { c, fixture } = setup(aktifProjeler);
      const el = fixture.nativeElement as HTMLElement;
      c.toggleEksikRaporProjeSelection(c.projeler()[0]);

      c.goToPage(2);
      expect(c.projeler().map(p => p.id)).toEqual([4, 5, 9]);
      c.toggleEksikRaporProjeSelection(c.projeler()[0]);
      expect(seciliIdler(c)).toEqual([1, 4]);
      expect(c.gorunmeyenSeciliSayisi()).toBe(1);

      aramaYap(c, 'P-9');
      expect(c.projeler().map(p => p.id)).toEqual([9]);
      c.toggleEksikRaporProjeSelection(c.projeler()[0]);
      aramaYap(c, '');
      expect(c.currentPage()).toBe(1);
      c.setProjeTipiFilter(ProjeTipi.Saha);
      c.setProjeTipiFilter(null);
      c.onPageSizeChange(25);

      expect(seciliIdler(c)).toEqual([1, 4, 9]);
      fixture.detectChanges();
      expect(el.querySelector('.toolbar-count')?.textContent?.trim()).toBe('3');
      expect(Array.from(el.querySelectorAll('.pl-secim__oge')).map(o => o.textContent?.trim())).toEqual(['P-1', 'P-4', 'P-9']);
      expect(el.querySelector('.pl-secim__not')?.textContent).toContain('2 tanesi bu sayfada değil');
      // Görünen ilk sayfada (P-1..P-3) satır kutusu yalnız P-1'de işaretlidir.
      const isaretliler = Array.from(el.querySelectorAll<HTMLInputElement>('tbody .bulk-report-select-column input'))
        .map(kutu => kutu.checked);
      expect(isaretliler).toEqual([true, false, false]);
    }));

    it('başlıktaki "tümünü seç" yalnız görünen sayfayı seçer ve bırakır; sınır aşılırsa seçimi değiştirmez', () => {
      const { c } = setup(aktifProjeler);
      c.goToPage(2);
      c.toggleEksikRaporProjeSelection(c.projeler()[1]);
      c.goToPage(1);

      c.toggleAllEksikRaporProjects();
      expect(seciliIdler(c)).toEqual([5, 1, 2, 3]);
      expect(c.allCurrentPageSelectedForEksikRapor()).toBeTrue();
      c.toggleAllEksikRaporProjects();
      expect(seciliIdler(c)).toEqual([5]);

      const dolu = new Map(Array.from({ length: 23 }, (_, i) => [100 + i, normal(100 + i)] as const));
      c.seciliProjeler.set(dolu);
      c.toggleAllEksikRaporProjects();
      expect(c.selectedEksikRaporCount()).toBe(23);
      expect(toast.warning).toHaveBeenCalledWith(jasmine.stringContaining('sınır aşılıyor'));
    });

    it('seçim şeridinden tek proje çıkarılır ve seçim temizlenir', () => {
      const { c, fixture } = setup(aktifProjeler);
      const el = fixture.nativeElement as HTMLElement;
      c.toggleAllEksikRaporProjects();
      c.goToPage(2);
      fixture.detectChanges();
      expect(el.querySelectorAll('.pl-secim__oge.is-gizli').length).toBe(3);

      (el.querySelector('.pl-secim__kaldir') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(seciliIdler(c)).toEqual([2, 3]);

      (el.querySelector('.pl-secim__temizle') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(c.selectedEksikRaporCount()).toBe(0);
      expect(el.querySelector('.pl-secim')).toBeNull();
    });

    it('toplu sevk farklı sayfalardaki bütün seçili projeleri gönderir; sevk edilenler seçimden çıkar, sefere girmeyen bildirilir', () => {
      const sandik = (id: number) =>
        ({ id, sandikNo: String(id), ad: `Sandık ${id}`, durumId: 3, durumMetni: 'Kapalı', urunSayisi: 1 }) as SandikDto;
      const { c, fixture } = setup(aktifProjeler);
      // P-5'te sevke hazır sandık yok; pencerede dışarıda kalır.
      sandikApi.getSandiklar.and.callFake((id: number) => of({ isSuccess: true, value: id === 5 ? [] : [sandik(id * 100 + 1)] }));
      sevkiyatApi.topluSevk.and.returnValue(of({ isSuccess: true, value: { seferId: 7, seferNo: '2026-000007', projeSayisi: 2, sandikSayisi: 2 } }));

      c.toggleEksikRaporProjeSelection(c.projeler()[0]);
      c.goToPage(2);
      c.toggleEksikRaporProjeSelection(c.projeler()[0]);
      c.toggleEksikRaporProjeSelection(c.projeler()[1]);
      c.openTopluSevk();
      fixture.detectChanges();
      expect(c.topluSevkProjeleri()!.map(p => p.id)).toEqual([1, 4, 5]);

      const pencere = fixture.debugElement.query(By.directive(TopluSevkComponent)).componentInstance as TopluSevkComponent;
      expect(sandikApi.getSandiklar.calls.allArgs().map(a => a[0])).toEqual([1, 4, 5]);
      expect(pencere.disaridaKalanlar().map(s => s.proje.id)).toEqual([5]);
      pencere.aracPlaka.set('34 ABC 123');
      pencere.gonder();
      expect(sevkiyatApi.topluSevk).toHaveBeenCalledOnceWith(jasmine.objectContaining({
        projeler: [{ projeId: 1, sandikIds: [101] }, { projeId: 4, sandikIds: [401] }],
      }));

      fixture.detectChanges();
      expect(c.topluSevkProjeleri()).toBeNull();
      expect(seciliIdler(c)).toEqual([5]);
      expect(toast.warning).toHaveBeenCalledWith('Sefere girmeyen 1 proje sevk edilmedi ve seçimde bırakıldı: P-5.');
      const uyari = (fixture.nativeElement as HTMLElement).querySelector('.pl-secim__oge.is-uyari');
      expect(uyari?.textContent?.trim()).toBe('P-5');

      c.seciminiTemizle();
      expect(c.sevkEdilmeyenProjeIds().size).toBe(0);
    });

    it('toplu eksik raporu ve talep formu farklı sayfalardaki bütün seçimi gönderir', () => {
      yazma.clear();
      okuma.add(YETKI.SANDIK.EKSIK_RAPORU);
      okuma.add(YETKI.SANDIK.GRID_MODULU);
      spyOn(URL, 'createObjectURL').and.returnValue('blob:toplu');
      spyOn(URL, 'revokeObjectURL');
      spyOn(HTMLAnchorElement.prototype, 'click');
      const { c } = setup({ menuKod: YETKI.SANDIK.YONETIMI, projeTipi: ProjeTipi.Normal });
      expect(c.canUseBulkEksikRapor()).toBeTrue();
      expect(c.canUseBulkTalepFormu()).toBeTrue();

      c.toggleEksikRaporProjeSelection(c.projeler()[2]);
      c.goToPage(2);
      c.toggleEksikRaporProjeSelection(c.projeler()[0]);

      c.indirTopluEksikRapor('pdf');
      expect(pdf.topluEksikUrunlerPdf).toHaveBeenCalledOnceWith([3, 4], ProjeTipi.Normal);
      c.indirTopluTalepFormu();
      expect(pdf.topluTalepFormuExcel).toHaveBeenCalledOnceWith([3, 4], ProjeTipi.Normal);
      // İndirme seçimi değiştirmez; kullanıcı aynı seçimle başka toplu işlem yapabilir.
      expect(seciliIdler(c)).toEqual([3, 4]);
    });
  });

  it('toplu sevk sevk edilmemiş saha/yedek listelerinde ekranın sevk izniyle açılır; normal sandık yönetimi ve Sevk Edilen dışarıda', () => {
    yazma.add(YETKI.PROJE.SEVK_ET);
    yazma.add(YETKI.SAHA.SEVK_ET);
    expect(setup({ menuKod: YETKI.SAHA.YONETIMI, projeTipi: ProjeTipi.Saha }).c.canUseTopluSevk()).toBeTrue();
    TestBed.resetTestingModule();
    expect(setup({ menuKod: YETKI.YEDEK.YONETIMI, projeTipi: ProjeTipi.Yedek }).c.canUseTopluSevk()).toBeFalse();
    TestBed.resetTestingModule();
    expect(setup({ menuKod: YETKI.SANDIK.YONETIMI, projeTipi: ProjeTipi.Normal }).c.canUseTopluSevk()).toBeFalse();
    TestBed.resetTestingModule();
    expect(setup({ menuKod: YETKI.PROJE.SEVK_EDILEN }).c.canUseTopluSevk()).toBeFalse();
  });

  it('Grid Sahası düğmesi Sandık Yönetimi ve Projeler listesinde, yalnız grid-saha-gorunumu izniyle çıkar (kenar menüde yoktur)', () => {
    const dugme = (f: { nativeElement: HTMLElement }) => f.nativeElement.querySelector<HTMLAnchorElement>('a.grid-saha-trigger');
    let { fixture } = setup({ menuKod: YETKI.SANDIK.YONETIMI, projeTipi: ProjeTipi.Normal });
    expect(dugme(fixture)).toBeNull();
    TestBed.resetTestingModule();

    okuma.add(YETKI.SANDIK.GRID_SAHA_GORUNUMU);
    for (const data of [{ menuKod: YETKI.SANDIK.YONETIMI, projeTipi: ProjeTipi.Normal }, { menuKod: YETKI.PROJE.AKTIF_PROJELER }]) {
      ({ fixture } = setup(data));
      expect(dugme(fixture)?.getAttribute('href')).withContext(data.menuKod).toBe('/grid-saha');
      TestBed.resetTestingModule();
    }
    ({ fixture } = setup({ menuKod: YETKI.SAHA.YONETIMI, projeTipi: ProjeTipi.Saha }));
    expect(dugme(fixture)).toBeNull();
  });

  it('3K Sahası "Diğer" menüsünde Sandık Yönetimi ve Projeler listesinde, yalnız uck-saha-gorunumu izniyle çıkar', () => {
    const dugme = (f: { nativeElement: HTMLElement }) =>
      f.nativeElement.querySelector<HTMLAnchorElement>('.pl-diger a.uck-saha-trigger');
    // Grid Sahası izni 3K Sahası bağlantısını açmaz.
    okuma.add(YETKI.SANDIK.GRID_SAHA_GORUNUMU);
    let { fixture } = setup({ menuKod: YETKI.SANDIK.YONETIMI, projeTipi: ProjeTipi.Normal });
    expect(dugme(fixture)).toBeNull();
    TestBed.resetTestingModule();

    okuma.add(YETKI.SANDIK.UCK_SAHA_GORUNUMU);
    for (const data of [{ menuKod: YETKI.SANDIK.YONETIMI, projeTipi: ProjeTipi.Normal }, { menuKod: YETKI.PROJE.AKTIF_PROJELER }]) {
      ({ fixture } = setup(data));
      expect(dugme(fixture)?.getAttribute('href')).withContext(data.menuKod).toBe('/uck-saha');
      // Etiket TR/EN sözlüğünden gelir (çeviri anahtarı açıkta kalmaz).
      expect(dugme(fixture)?.textContent).withContext(data.menuKod).toMatch(/3K (Sahası|Site)/);
      TestBed.resetTestingModule();
    }
    // Saha ve yedek listeleri tip bağlamlıdır; tipten bağımsız ekranın girişi orada yoktur.
    ({ fixture } = setup({ menuKod: YETKI.SAHA.YONETIMI, projeTipi: ProjeTipi.Saha }));
    expect(dugme(fixture)).toBeNull();
  });

  it('3K ve Grid İş Listesi Sandık Yönetimi başlığında ayrı düğmedir, "Diğer" menüsünde değildir; her biri kendi izniyle', () => {
    const baslik = (f: { nativeElement: HTMLElement }, sec: string) => f.nativeElement.querySelector<HTMLAnchorElement>(`.pl-hero__eylem > ${sec}`);
    const menude = (f: { nativeElement: HTMLElement }, rota: string) => f.nativeElement.querySelector(`.pl-diger a[href="${rota}"]`);
    okuma.add(YETKI.SANDIK.UCK_IS_LISTESI);
    let { fixture } = setup({ menuKod: YETKI.SANDIK.YONETIMI, projeTipi: ProjeTipi.Normal });
    expect(baslik(fixture, 'a.pl-uck-is-listesi')?.getAttribute('href')).toBe('/uck-is-listesi');
    expect(baslik(fixture, 'a.pl-grid-is-listesi')).toBeNull();
    TestBed.resetTestingModule();

    okuma.add(YETKI.SANDIK.GRID_IS_LISTESI);
    ({ fixture } = setup({ menuKod: YETKI.SANDIK.YONETIMI, projeTipi: ProjeTipi.Normal }));
    expect(baslik(fixture, 'a.pl-grid-is-listesi')?.getAttribute('href')).toBe('/grid-is-listesi');
    expect(menude(fixture, '/uck-is-listesi')).toBeNull();
    expect(menude(fixture, '/grid-is-listesi')).toBeNull();
  });

  it('Günlük Sandık Takibi yalnız Sandık Yönetimi başlığında, iş listelerinin yanında ve kendi izniyle çıkar', () => {
    const dugme = (f: { nativeElement: HTMLElement }) =>
      f.nativeElement.querySelector<HTMLAnchorElement>('.pl-hero__eylem > a.pl-gunluk-sandik-takibi');
    let { fixture } = setup({ menuKod: YETKI.SANDIK.YONETIMI, projeTipi: ProjeTipi.Normal });
    expect(dugme(fixture)).toBeNull();
    TestBed.resetTestingModule();

    okuma.add(YETKI.SANDIK.GUNLUK_SANDIK_TAKIBI);
    ({ fixture } = setup({ menuKod: YETKI.SANDIK.YONETIMI, projeTipi: ProjeTipi.Normal }));
    expect(dugme(fixture)?.getAttribute('href')).toBe('/gunluk-sandik-takibi');
    expect(dugme(fixture)?.textContent).toMatch(/Günlük Sandık Takibi|Daily Crate Tracking/);
    TestBed.resetTestingModule();

    // Tipten bağımsız ekranın girişi Aktif Projeler, saha ve yedek listelerinde yoktur.
    for (const data of [
      { menuKod: YETKI.PROJE.AKTIF_PROJELER },
      { menuKod: YETKI.SAHA.YONETIMI, projeTipi: ProjeTipi.Saha },
    ]) {
      ({ fixture } = setup(data));
      expect(dugme(fixture)).withContext(data.menuKod).toBeNull();
      TestBed.resetTestingModule();
    }
  });

  it('aktarımlar penceresinde seçilen ürünler (farklı sandıklardan) tek taşıma penceresine gider; sevkli satır seçilmez', () => {
    yazma.add(YETKI.SAHA.SAHAYA_AKTAR);
    const { c } = setup({ menuKod: YETKI.SAHA.YONETIMI, projeTipi: ProjeTipi.Saha });
    const satir = (id: number, sandikId: number, sevkEdildiMi = false) => ({
      sahaCekiSatiriId: id, sahaProjeId: saha.id, sahaProjeNo: saha.projeNo, sahaSandikId: sandikId, sahaSandikNo: String(sandikId),
      kaynakProjeId: 1, kaynakProjeNo: 'PA1', kaynakSandikNo: '24', siraNo: id, barkodNo: `B${id}`, aciklama: `Ürün ${id}`, miktar: 1,
      birim: 'Adet', durumMetni: '', sevkEdildiMi, islemGormusMu: false, geriAlinabilirMi: !sevkEdildiMi,
    });
    c.sahaAktarimProje.set(saha);
    c.sahaAktarimlari.set([satir(11, 1), satir(12, 1), satir(13, 1, true), satir(21, 2)]);

    expect(c.sahaTasimaSecilebilirIds()).toEqual([11, 12, 21]);
    const [grup1, grup2] = c.sahaAktarimGruplari();
    c.sahaTasimaGrubuSec(grup1, true);
    expect(c.sahaTasimaSeciliIds()).toEqual([11, 12]);
    expect(c.sahaTasimaGrupSecili(grup1)).toBeTrue();
    c.sahaTasimaSec(c.sahaAktarimlari()[2], true);
    expect(c.sahaTasimaSeciliIds()).toEqual([11, 12]);
    c.sahaTasimaSec(grup2.aktarimlar[0], true);
    expect(c.sahaTasimaTumuSecili()).toBeTrue();

    c.sahayaTasiSecilenler();
    expect(c.sahaTasimaSecimi()?.satirIds).toEqual([11, 12, 21]);
    expect(c.sahaTasimaSecimi()?.sandikId).toBeNull();

    c.sahaTasimaTumunuSec(false);
    expect(c.sahaTasimaSeciliIds()).toEqual([]);
  });

  it('tekil sevk toplu sevkteki sefer alanlarını gönderir; araç plakası zorunludur', () => {
    const { c } = setup({ menuKod: YETKI.SAHA.YONETIMI, projeTipi: ProjeTipi.Saha });
    projeApi.sevkEt = jasmine.createSpy('sevkEt').and.returnValue(of({ isSuccess: true, value: true }));
    c.sevkEtProje.set(saha);
    c.sevkEtTarihi.set('2026-10-30T10:00');
    c.selectedSevkSandikIds.set([5]);

    c.sevkEtAracPlaka.set(' - ');
    c.sevkEtOnayla();
    expect(projeApi.sevkEt).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('Araç plakası girilmelidir.');

    c.sevkEtAracPlaka.set('34-abc-123');
    c.sevkEtSofor.set(' Ahmet ');
    c.sevkEtDorsePlaka.set('34 XYZ 99');
    c.sevkEtAciklama.set('Not');
    c.sevkEtOnayla();
    const [projeId, , sandikIds, aciklama, sefer] = (projeApi.sevkEt as jasmine.Spy).calls.mostRecent().args;
    expect([projeId, sandikIds, aciklama]).toEqual([saha.id, [5], 'Not']);
    expect(sefer).toEqual({ aracPlaka: '34-abc-123', sofor: 'Ahmet', dorsePlaka: '34 XYZ 99' });
  });

  it('modül listesinde kilit açma sunucu kuralına uyar: sevk izni yetmez, projenin tipinin proje yönetimi W gerekir', () => {
    yazma.add(YETKI.SAHA.SEVK_ET);
    const { c } = setup({ menuKod: YETKI.SAHA.YONETIMI, projeTipi: ProjeTipi.Saha });
    expect(c.kilidiAcabilir(saha)).toBeFalse();
    yazma.add(YETKI.SAHA.YONETIMI);
    expect(c.kilidiAcabilir(saha)).toBeTrue();
  });

  it('toplu talep formu ekranın proje tipindeki Grid iznini ister ve seçili projeleri tek istekte gönderir', () => {
    const kisitli = setup({ menuKod: YETKI.SAHA.YONETIMI, projeTipi: ProjeTipi.Saha }).c;
    expect(kisitli.canUseBulkTalepFormu()).toBeFalse();
    kisitli.indirTopluTalepFormu();
    expect(pdf.topluTalepFormuExcel).not.toHaveBeenCalled();

    TestBed.resetTestingModule();
    okuma.add(YETKI.SAHA.GRID_MODULU);
    const { c } = setup({ menuKod: YETKI.SAHA.YONETIMI, projeTipi: ProjeTipi.Saha });
    expect(c.canUseBulkTalepFormu()).toBeTrue();
    c.indirTopluTalepFormu();
    expect(pdf.topluTalepFormuExcel).not.toHaveBeenCalled();
    expect(toast.warning).toHaveBeenCalled();

    c.toggleEksikRaporProjeSelection(saha);
    c.toggleEksikRaporProjeSelection(yedek);
    spyOn(URL, 'createObjectURL').and.returnValue('blob:talep');
    spyOn(URL, 'revokeObjectURL');
    const indirilenAdlar: string[] = [];
    spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function (this: HTMLAnchorElement) {
      indirilenAdlar.push(this.download);
    });
    c.indirTopluTalepFormu();
    expect(pdf.topluTalepFormuExcel).toHaveBeenCalledOnceWith([saha.id, yedek.id], ProjeTipi.Saha);
    // Dosya adı sunucunun Content-Disposition başlığından gelir (proje numaraları sunucuda kurulur).
    expect(indirilenAdlar).toEqual(['Talep_Formu_SH-1_YD-2_20261128_143005.xlsx']);
    expect(c.topluTalepFormuIndiriliyor()).toBeFalse();
    expect(toast.success).toHaveBeenCalled();
  });

  describe('fotoğraf bağlantıları (proje-fotograf-baglantisi: R görür/açar, W ekler/düzenler/siler)', () => {
    it('gerçekleşen çeki sekmesi ayrı listelenir ve açık sekmenin türüyle ekler; çip adı türlere göre değişir', () => {
      const cekiBaglantisi = { id: 9, tur: ProjeBaglantiTuru.GerceklesenCeki, adres: 'https://drive.ornek.com/ceki', aciklama: 'Final' };
      listeOgeleri = [
        { ...saha, fotografBaglantilari: [{ id: 5, adres: 'https://foto.ornek.com/p-2' }, cekiBaglantisi] },
        { ...yedek, fotografBaglantilari: [cekiBaglantisi] },
      ];
      yazma.add(YETKI.PROJE.FOTOGRAF_BAGLANTISI);
      const { fixture, c } = setup({ menuKod: YETKI.SAHA.YONETIMI, projeTipi: ProjeTipi.Saha });
      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('button.pl-foto--coklu span')?.textContent?.trim()).toBe('Fotoğraflar ve Gerçekleşen Çeki');
      expect(el.querySelector('a.pl-foto span')?.textContent?.trim()).toBe('Gerçekleşen Çeki');
      expect(el.querySelector('.pl-foto-duzenle')?.textContent?.trim()).toBe('Fotoğraflar ve Gerçekleşen Çeki');

      c.fotografPenceresiniAc(c.projeler()[0]);
      fixture.detectChanges();
      expect(el.querySelector('#pl-foto-baslik')?.textContent?.trim()).toBe('Fotoğraflar ve Gerçekleşen Çeki');
      const sekmeler = Array.from(el.querySelectorAll<HTMLButtonElement>('.pl-foto-sekme'));
      expect(sekmeler.map(b => b.textContent?.replace(/\s+/g, ' ').trim())).toEqual(['Fotoğraflar1', 'Gerçekleşen Çeki1']);
      expect(c.fotografPenceresiBaglantilari().map(b => b.id)).toEqual([5]);

      sekmeler[1].click();
      fixture.detectChanges();
      expect(c.fotografPenceresiBaglantilari().map(b => b.id)).toEqual([9]);
      projeApi.fotografBaglantisiEkle.and.returnValue(of({ isSuccess: true, value: [] }));
      c.fotografTaslak.set('drive.ornek.com/ceki-2');
      c.fotografBaglantisiKaydet();
      expect(projeApi.fotografBaglantisiEkle).toHaveBeenCalledOnceWith(saha.id,
        { adres: 'https://drive.ornek.com/ceki-2', aciklama: null, tur: ProjeBaglantiTuru.GerceklesenCeki });
      expect(toast.success).toHaveBeenCalledWith('Gerçekleşen çeki bağlantısı eklendi.');
    });

    const sahaYonetimi = { menuKod: YETKI.SAHA.YONETIMI, projeTipi: ProjeTipi.Saha };
    const foto = (id: number, adres: string, aciklama: string | null = null) => ({ id, adres, aciklama });
    const iki = [foto(5, 'https://foto.ornek.com/p-2'), foto(8, 'https://drive.ornek.com/sevk', 'Sevk günü')];

    it('adres kuralı sunucuyla aynıdır: şemasız adrese https eklenir; boş, http/https dışı ve boşluklu adres reddedilir', () => {
      expect(fotografBaglantisiNormalize('  foto.ornek.com/pa727 ')).toBe('https://foto.ornek.com/pa727');
      expect(fotografBaglantisiNormalize('   ')).toBeNull();
      expect(fotografBaglantisiGecerli('http://192.168.1.20/galeri')).toBeTrue();
      for (const kotu of ['', '   ', 'javascript:alert(1)', 'JAVASCRIPT://alert(1)', 'ftp://foto.ornek.com/a', 'https://foto ornek.com', 'https://']) {
        expect(fotografBaglantisiGecerli(kotu)).withContext(kotu).toBeFalse();
      }
      expect(fotografBaglantisiGecerli('https://ornek.com/' + 'a'.repeat(1000))).toBeFalse();
      expect(fotografAciklamasiGecerli(' ' + 'a'.repeat(100) + ' ')).toBeTrue();
      expect(fotografAciklamasiGecerli('a'.repeat(101))).toBeFalse();
      expect(fotografSitesi('https://www.foto.ornek.com/pa727?x=1')).toBe('foto.ornek.com');
      expect(fotografBaglantisiEtiketi(foto(1, 'https://www.foto.ornek.com/a'))).toBe('foto.ornek.com');
      expect(fotografBaglantisiEtiketi(foto(1, 'https://foto.ornek.com/a', ' Paketleme '))).toBe('Paketleme');
    });

    it('okuma izniyle tek bağlantı çipten yeni sekmede açılır, çok bağlantı çipin açtığı listeden; izin yoksa çip yoktur', () => {
      listeOgeleri = [{ ...saha, fotografBaglantilari: [iki[1]] }, { ...yedek, fotografBaglantilari: iki }];
      okuma.add(YETKI.PROJE.FOTOGRAF_BAGLANTISI);
      const { fixture, c } = setup(sahaYonetimi);
      const el = fixture.nativeElement as HTMLElement;
      const tek = el.querySelector('a.pl-foto') as HTMLAnchorElement;
      expect(el.querySelectorAll('a.pl-foto').length).toBe(1);
      expect(tek.getAttribute('href')).toBe('https://drive.ornek.com/sevk');
      expect(tek.target).toBe('_blank');
      expect(tek.rel).toBe('noopener noreferrer');
      expect(tek.title).toContain('Sevk günü');
      expect(el.querySelector('.pl-foto--ekle')).toBeNull();
      expect(el.querySelector('.pl-foto-duzenle')).toBeNull();

      const coklu = el.querySelector('button.pl-foto--coklu') as HTMLButtonElement;
      expect(coklu.querySelector('.pl-foto__sayi')?.textContent?.trim()).toBe('2');
      coklu.click();
      fixture.detectChanges();
      expect(c.fotografMenu()?.proje.id).toBe(yedek.id);
      const ogeler = Array.from(el.querySelectorAll<HTMLAnchorElement>('.pl-foto-menu a.pl-foto-menu__oge'));
      expect(ogeler.map(a => a.getAttribute('href'))).toEqual(['https://foto.ornek.com/p-2', 'https://drive.ornek.com/sevk']);
      expect(ogeler.map(a => a.querySelector('.pl-foto-menu__metin > span')?.textContent?.trim())).toEqual(['foto.ornek.com', 'Sevk günü']);
      expect(ogeler.every(a => a.target === '_blank' && a.rel === 'noopener noreferrer')).toBeTrue();
      // Okuma izni düzenleme girişi göstermez; belgeye tıklamak listeyi kapatır.
      expect(el.querySelector('.pl-foto-menu__yonet')).toBeNull();
      document.body.click();
      fixture.detectChanges();
      expect(el.querySelector('.pl-foto-menu')).toBeNull();

      TestBed.resetTestingModule();
      okuma.clear();
      const yetkisiz = setup(sahaYonetimi).fixture.nativeElement as HTMLElement;
      expect(yetkisiz.querySelector('.pl-foto')).toBeNull();
    });

    it('yazma izniyle bağlantısız projeye açıklamalı bağlantı eklenir: şemasız adres https ile gönderilir, satır ve pencere yerinde güncellenir', () => {
      yazma.add(YETKI.PROJE.FOTOGRAF_BAGLANTISI);
      const { fixture, c } = setup(sahaYonetimi);
      projeApi.fotografBaglantisiEkle.and.returnValue(of({ isSuccess: true, value: [foto(5, 'https://foto.ornek.com/p-2', 'Paketleme')] }));
      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelectorAll('.pl-foto--ekle').length).toBe(2);

      (el.querySelector('.pl-foto--ekle') as HTMLButtonElement).click();
      fixture.detectChanges();
      const girdi = el.querySelector('.pl-foto-adres') as HTMLInputElement;
      const aciklama = el.querySelector('.pl-foto-aciklama') as HTMLInputElement;
      const kaydet = el.querySelector('.pl-foto-kaydet') as HTMLButtonElement;
      expect(el.querySelector('.pl-foto-bos')).not.toBeNull();
      expect(kaydet.disabled).toBeTrue();
      expect(el.querySelector('.pl-foto-hata')).toBeNull();

      girdi.value = 'javascript:alert(1)';
      girdi.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      expect(el.querySelector('.pl-foto-hata')).not.toBeNull();
      expect(kaydet.disabled).toBeTrue();

      girdi.value = ' foto.ornek.com/p-2 ';
      girdi.dispatchEvent(new Event('input'));
      aciklama.value = ' Paketleme ';
      aciklama.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      expect(el.querySelector('.pl-foto-onizleme')?.textContent).toContain('foto.ornek.com');
      kaydet.click();
      fixture.detectChanges();

      expect(projeApi.fotografBaglantisiEkle).toHaveBeenCalledOnceWith(saha.id, { adres: 'https://foto.ornek.com/p-2', aciklama: 'Paketleme', tur: ProjeBaglantiTuru.Fotograf });
      expect(c.projeler().find(p => p.id === saha.id)?.fotografBaglantilari).toEqual([foto(5, 'https://foto.ornek.com/p-2', 'Paketleme')]);
      expect(projeApi.getProjeListesi).toHaveBeenCalledTimes(1);
      expect(toast.success).toHaveBeenCalledWith('Fotoğraf bağlantısı eklendi.');
      // Pencere açık kalır, form boşalır; yeni bağlantı listede ve satırda görünür.
      expect(c.fotografProje()?.id).toBe(saha.id);
      expect((el.querySelector('.pl-foto-adres') as HTMLInputElement).value).toBe('');
      expect(el.querySelector('.pl-foto-liste__baglanti')?.getAttribute('href')).toBe('https://foto.ornek.com/p-2');
      expect(el.querySelector('.pl-foto-liste__baglanti')?.getAttribute('rel')).toBe('noopener noreferrer');
      expect((el.querySelector('a.pl-foto') as HTMLAnchorElement).getAttribute('href')).toBe('https://foto.ornek.com/p-2');
    });

    it('kayıtlı bağlantı düzenlenir ve onayla silinir; onay verilmezse istek gitmez', async () => {
      listeOgeleri = [{ ...saha, fotografBaglantilari: iki }];
      yazma.add(YETKI.PROJE.FOTOGRAF_BAGLANTISI);
      const { fixture, c } = setup(sahaYonetimi);
      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('.pl-foto-duzenle')).not.toBeNull();
      c.fotografPenceresiniAc(c.projeler()[0]);
      fixture.detectChanges();
      expect(el.querySelectorAll('.pl-foto-liste__oge').length).toBe(2);

      (el.querySelectorAll('.pl-foto-liste__duzenle')[1] as HTMLButtonElement).click();
      fixture.detectChanges();
      const girdi = el.querySelector('.pl-foto-adres') as HTMLInputElement;
      expect(girdi.value).toBe('https://drive.ornek.com/sevk');
      expect((el.querySelector('.pl-foto-aciklama') as HTMLInputElement).value).toBe('Sevk günü');
      girdi.value = 'drive.ornek.com/sevk-2';
      girdi.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      const guncel = [iki[0], foto(8, 'https://drive.ornek.com/sevk-2', 'Sevk günü')];
      projeApi.fotografBaglantisiGuncelle.and.returnValue(of({ isSuccess: true, value: guncel }));
      (el.querySelector('.pl-foto-kaydet') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(projeApi.fotografBaglantisiGuncelle).toHaveBeenCalledOnceWith(saha.id, 8, { adres: 'https://drive.ornek.com/sevk-2', aciklama: 'Sevk günü' });
      expect(c.projeler()[0].fotografBaglantilari).toEqual(guncel);
      expect(c.fotografDuzenlenen()).toBeNull();

      projeApi.fotografBaglantisiSil.and.returnValue(of({ isSuccess: true, value: [guncel[1]] }));
      confirm.ask.and.resolveTo(false);
      await c.fotografBaglantisiSil(guncel[0]);
      expect(projeApi.fotografBaglantisiSil).not.toHaveBeenCalled();

      confirm.ask.and.resolveTo(true);
      await c.fotografBaglantisiSil(guncel[0]);
      expect(projeApi.fotografBaglantisiSil).toHaveBeenCalledOnceWith(saha.id, 5);
      expect(c.projeler()[0].fotografBaglantilari).toEqual([guncel[1]]);
      expect(toast.success).toHaveBeenCalledWith('Fotoğraf bağlantısı silindi.');
    });

    it('sınırda (20 bağlantı) yeni bağlantı eklenemez, var olan düzenlenebilir; sunucu reddi bildirilir', () => {
      const yirmi = Array.from({ length: 20 }, (_, i) => foto(i + 1, 'https://foto.ornek.com/' + i));
      listeOgeleri = [{ ...saha, fotografBaglantilari: yirmi }];
      yazma.add(YETKI.PROJE.FOTOGRAF_BAGLANTISI);
      const { fixture, c } = setup(sahaYonetimi);
      c.fotografPenceresiniAc(c.projeler()[0]);
      c.fotografTaslak.set('https://foto.ornek.com/fazla');
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('.pl-foto-hata')?.textContent).toContain('en fazla 20');
      expect((el.querySelector('.pl-foto-kaydet') as HTMLButtonElement).disabled).toBeTrue();
      c.fotografBaglantisiKaydet();
      expect(projeApi.fotografBaglantisiEkle).not.toHaveBeenCalled();

      c.fotografBaglantisiniDuzenle(yirmi[0]);
      c.fotografTaslak.set('https://foto.ornek.com/0-yeni');
      fixture.detectChanges();
      expect((el.querySelector('.pl-foto-kaydet') as HTMLButtonElement).disabled).toBeFalse();
      projeApi.fotografBaglantisiGuncelle.and.returnValue(of({ isSuccess: false, error: 'Bu adres projede zaten kayıtlı.' }));
      c.fotografBaglantisiKaydet();
      expect(toast.error).toHaveBeenCalledWith('Bu adres projede zaten kayıtlı.');
      expect(c.projeler()[0].fotografBaglantilari).toEqual(yirmi);
      expect(c.fotografDuzenlenen()).toEqual(yirmi[0]);
    });

    it('okuma izni bağlantıları düzenlemeyi açmaz', () => {
      okuma.add(YETKI.PROJE.FOTOGRAF_BAGLANTISI);
      const { c } = setup(sahaYonetimi);
      c.fotografPenceresiniAc(saha);
      expect(c.fotografProje()).toBeNull();
    });
  });

  describe('proje müdürü (sütun, sunucu süzgeci, ata/kaldır, geçmiş doldurma, çeki bildirimleri)', () => {
    const aktifProjeler = { menuKod: YETKI.PROJE.AKTIF_PROJELER };
    // Sentetik adlar.
    const mudurlu = () => proje(1, ProjeTipi.Normal, {
      projeMuduruKullaniciId: 5, projeMuduru: 'Deniz Örnek', cekidekiProjeMuduru: 'D. ORNEK',
    });
    const mudursuz = () => proje(4, ProjeTipi.Normal, {
      projeMuduruKullaniciId: null, projeMuduru: null, cekidekiProjeMuduru: null,
    });
    const listeArgumanlari = () => projeApi.getProjeListesi.calls.mostRecent().args;
    const atayabilir = () => {
      okuma.add(YETKI.PROJE.AKTIF_PROJELER);
      okuma.add(YETKI.PROJE.TUM_PROJELER);
      yazma.add(YETKI.PROJE_MUDURLERI);
    };

    it('sütun atanmış kullanıcıyı, farklıysa çekideki adı ikincil metin olarak, müdür yoksa "—" gösterir', () => {
      listeOgeleri = [mudurlu(), mudursuz()];
      const { fixture } = setup(aktifProjeler);
      const el = fixture.nativeElement as HTMLElement;
      expect(Array.from(el.querySelectorAll('[data-proje-muduru]')).map(e => e.textContent?.trim()))
        .toEqual(['Deniz Örnek']);
      expect(el.querySelector('[data-cekideki-mudur]')?.textContent?.trim()).toBe('Çekide: D. ORNEK');
      expect(el.querySelectorAll('[data-proje-muduru-yok]').length).toBe(1);
      expect(Array.from(el.querySelectorAll('thead th')).map(th => th.textContent?.trim())).toContain('Proje Müdürü');
    });

    it('süzgeç sunucuya projeMuduruKullaniciId gönderir ve ilk sayfaya döner; seçenek yoksa süzgeç çizilmez', () => {
      const bos = setup(aktifProjeler);
      expect((bos.fixture.nativeElement as HTMLElement).querySelector('[data-mudur-suzgeci]')).toBeNull();
      TestBed.resetTestingModule();

      secenekListesi = [{ id: 5, adSoyad: 'Deniz Örnek' }, { id: 7, adSoyad: 'Ece Deneme' }];
      const { fixture, c } = setup(aktifProjeler);
      const secim = (fixture.nativeElement as HTMLElement).querySelector<HTMLSelectElement>('[data-mudur-suzgeci]')!;
      expect(Array.from(secim.options).map(o => o.textContent?.trim()))
        .toEqual(['Tüm proje müdürleri', 'Deniz Örnek', 'Ece Deneme']);
      expect(listeArgumanlari()[5]).toBeUndefined();

      c.currentPage.set(2);
      secim.value = '7';
      secim.dispatchEvent(new Event('change'));
      expect(c.projeMuduruFiltresi()).toBe(7);
      expect(listeArgumanlari()[0]).toBe(1);
      expect(listeArgumanlari()[5]).toBe(7);

      const cagri = projeApi.getProjeListesi.calls.count();
      c.setProjeMuduruFiltresi('7');
      expect(projeApi.getProjeListesi.calls.count()).toBe(cagri);
      c.setProjeMuduruFiltresi('');
      expect(listeArgumanlari()[5]).toBeUndefined();
    });

    it('seçenekler yenilenince seçili müdür listede yoksa süzgeç bırakılır ve liste süzgeçsiz ilk sayfadan yenilenir', () => {
      listeOgeleri = [proje(1, ProjeTipi.Normal, { projeMuduruKullaniciId: 7, projeMuduru: 'Ece Deneme' })];
      secenekListesi = [{ id: 5, adSoyad: 'Deniz Örnek' }, { id: 7, adSoyad: 'Ece Deneme' }];
      atayabilir();
      const { fixture, c } = setup(aktifProjeler);
      c.setProjeMuduruFiltresi('7');
      c.currentPage.set(3);

      // Seçili müdür hâlâ seçeneklerde: süzgeç ve sayfa korunur, ek liste isteği yok.
      let cagri = projeApi.getProjeListesi.calls.count();
      c.projeMuduruAtandi();
      expect(c.projeMuduruFiltresi()).toBe(7);
      expect(projeApi.getProjeListesi.calls.count()).toBe(cagri + 1);
      expect(listeArgumanlari()[5]).toBe(7);

      // Son projesinden kaldırıldı: seçeneklerden düştü.
      secenekListesi = [{ id: 5, adSoyad: 'Deniz Örnek' }];
      cagri = projeApi.getProjeListesi.calls.count();
      c.projeMuduruAtandi();
      expect(c.projeMuduruFiltresi()).toBeNull();
      expect(c.currentPage()).toBe(1);
      expect(projeApi.getProjeListesi.calls.count()).toBe(cagri + 2);
      expect(listeArgumanlari()[0]).toBe(1);
      expect(listeArgumanlari()[5]).toBeUndefined();
      fixture.detectChanges();
      const secim = (fixture.nativeElement as HTMLElement).querySelector<HTMLSelectElement>('[data-mudur-suzgeci]')!;
      expect(secim.value).toBe('');

      // Seçenekler tümüyle boşalırsa (kutu çizilmez) süzgeç yine bırakılır.
      c.setProjeMuduruFiltresi('5');
      secenekListesi = [];
      c.gecmisDoldurmaUygulandi();
      expect(c.projeMuduruFiltresi()).toBeNull();
      expect(listeArgumanlari()[5]).toBeUndefined();
      fixture.detectChanges();
      expect((fixture.nativeElement as HTMLElement).querySelector('[data-mudur-suzgeci]')).toBeNull();
    });

    it('tip süzgeci değişince seçenekler yeni kapsamla yeniden istenir; seçili müdür düşerse süzgeç bırakılır', () => {
      secenekListesi = [{ id: 5, adSoyad: 'Deniz Örnek' }, { id: 7, adSoyad: 'Ece Deneme' }];
      const { c } = setup(aktifProjeler);
      expect(muduruApi.secenekler.calls.mostRecent().args[0]).toEqual({ projeTipiId: undefined, isSevkEdilen: false });
      c.setProjeMuduruFiltresi('7');

      // Saha projelerinde yalnız 5 numaralı kullanıcı müdür.
      secenekListesi = [{ id: 5, adSoyad: 'Deniz Örnek' }];
      c.setProjeTipiFilter(ProjeTipi.Saha);
      expect(muduruApi.secenekler.calls.mostRecent().args[0]).toEqual({ projeTipiId: ProjeTipi.Saha, isSevkEdilen: false });
      expect(c.projeMuduruSecenekleri()).toEqual([{ id: 5, adSoyad: 'Deniz Örnek' }]);
      expect(c.projeMuduruFiltresi()).toBeNull();
      expect(listeArgumanlari()[2]).toBe(ProjeTipi.Saha);
      expect(listeArgumanlari()[5]).toBeUndefined();

      // Aynı tip yeniden seçilirse istek gitmez.
      const cagri = muduruApi.secenekler.calls.count();
      c.setProjeTipiFilter(ProjeTipi.Saha);
      expect(muduruApi.secenekler.calls.count()).toBe(cagri);
    });

    it('sırasız gelen seçenek yanıtlarında yalnız son istek işlenir (eski yanıt yenisini ezmez)', () => {
      secenekListesi = [{ id: 5, adSoyad: 'Deniz Örnek' }, { id: 7, adSoyad: 'Ece Deneme' }];
      const { c } = setup(aktifProjeler);
      c.setProjeMuduruFiltresi('7');
      const eski = new Subject<ApiResult<ProjeMuduruSecenegi[]>>();
      const yeni = new Subject<ApiResult<ProjeMuduruSecenegi[]>>();
      muduruApi.secenekler.and.returnValues(eski, yeni);

      c.setProjeTipiFilter(ProjeTipi.Saha);
      c.setProjeTipiFilter(ProjeTipi.Normal);
      expect(eski.observed).withContext('eski istek iptal edildi').toBeFalse();
      yeni.next({ isSuccess: true, value: [{ id: 7, adSoyad: 'Ece Deneme' }] });
      // Eski yanıt geç gelir: 7 numaralı müdürü içermese de süzgeç bırakılmaz.
      eski.next({ isSuccess: true, value: [{ id: 5, adSoyad: 'Deniz Örnek' }] });
      expect(c.projeMuduruSecenekleri()).toEqual([{ id: 7, adSoyad: 'Ece Deneme' }]);
      expect(c.projeMuduruFiltresi()).toBe(7);
      expect(listeArgumanlari()[5]).toBe(7);
    });

    for (const [ad, data, kapsam] of [
      ['Aktif Projeler', { menuKod: YETKI.PROJE.AKTIF_PROJELER }, { projeTipiId: undefined, isSevkEdilen: false }],
      ['Sevk Edilen', { menuKod: YETKI.PROJE.SEVK_EDILEN }, { projeTipiId: undefined, isSevkEdilen: true }],
      ['Sandık Yönetimi', { menuKod: YETKI.SANDIK.YONETIMI, projeTipi: ProjeTipi.Normal },
        { projeTipiId: ProjeTipi.Normal, isSevkEdilen: false }],
      ['saha', { menuKod: YETKI.SAHA.YONETIMI, projeTipi: ProjeTipi.Saha },
        { projeTipiId: ProjeTipi.Saha, isSevkEdilen: false }],
      ['yedek', { menuKod: YETKI.YEDEK.YONETIMI, projeTipi: ProjeTipi.Yedek },
        { projeTipiId: ProjeTipi.Yedek, isSevkEdilen: false }],
    ] as const) {
      it(`${ad} bağlamında müdür seçenekleri listenin kapsamıyla istenir`, () => {
        setup(data);
        expect(muduruApi.secenekler).toHaveBeenCalledOnceWith({ ...kapsam });
        const [, , projeTipiId, , isSevkEdilen] = listeArgumanlari();
        expect({ projeTipiId, isSevkEdilen }).toEqual({ ...kapsam });
      });
    }

    it('ata/kaldır işlemi proje-mudurleri W, proje-tum-projeler R ve projenin okuma iznini birlikte ister', () => {
      const sahaMudurlu = proje(2, ProjeTipi.Saha, { projeMuduruKullaniciId: 5, projeMuduru: 'Deniz Örnek' });
      listeOgeleri = [mudurlu(), mudursuz(), sahaMudurlu];
      okuma.add(YETKI.PROJE.AKTIF_PROJELER);
      const izinsiz = setup(aktifProjeler);
      expect(izinsiz.c.projeMuduruAtanabilirIds().size).toBe(0);
      expect((izinsiz.fixture.nativeElement as HTMLElement).querySelector('[data-proje-muduru-degistir]')).toBeNull();
      TestBed.resetTestingModule();

      yazma.add(YETKI.PROJE_MUDURLERI);
      const tumProjelerYok = setup(aktifProjeler);
      // proje-tum-projeler R eksik: sunucu atamayı reddeder, işlem çıkmaz.
      expect(tumProjelerYok.c.projeMuduruAtanabilirIds().size).toBe(0);
      TestBed.resetTestingModule();

      okuma.add(YETKI.PROJE.TUM_PROJELER);
      const { fixture, c } = setup(aktifProjeler);
      // Saha projesi için saha tipinin okuma izni yok: sunucu da reddeder.
      expect([...c.projeMuduruAtanabilirIds()]).toEqual([1, 4]);
      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelectorAll('[data-proje-muduru-degistir]').length).toBe(2);
      expect(el.querySelector('[data-proje-muduru-degistir]')?.textContent?.trim()).toBe('Proje müdürünü ata / değiştir');
      // Kaldır yalnız müdürü olan satırda.
      expect(el.querySelectorAll('[data-proje-muduru-kaldir]').length).toBe(1);

      c.projeMuduruDegistir(sahaMudurlu);
      expect(c.projeMuduruProje()).toBeNull();
      c.projeMuduruDegistir(c.projeler()[0]);
      fixture.detectChanges();
      expect(el.querySelector('app-proje-muduru-degistir')).not.toBeNull();
      // Pencere kullanıcı adaylarını kendisi arar.
      expect(muduruApi.adaylar).toHaveBeenCalledOnceWith('');

      const listeCagrisi = projeApi.getProjeListesi.calls.count();
      const secenekCagrisi = muduruApi.secenekler.calls.count();
      c.projeMuduruAtandi();
      fixture.detectChanges();
      expect(c.projeMuduruProje()).toBeNull();
      expect(el.querySelector('app-proje-muduru-degistir')).toBeNull();
      expect(projeApi.getProjeListesi.calls.count()).toBe(listeCagrisi + 1);
      // Atama süzgeçteki kullanıcı kümesini değiştirebilir: seçenekler her atamada yenilenir.
      expect(muduruApi.secenekler.calls.count()).toBe(secenekCagrisi + 1);
    });

    it('müdürü kaldırma açık onay ister (ad düz metin), kullaniciId: null gönderir; 202 ve hata listeyi yenilemez', async () => {
      listeOgeleri = [proje(1, ProjeTipi.Normal, { projeMuduruKullaniciId: 5, projeMuduru: '<b>Deniz</b>' })];
      atayabilir();
      const { c } = setup(aktifProjeler);
      const p = c.projeler()[0];

      confirm.ask.and.resolveTo(false);
      await c.projeMuduruKaldir(p);
      expect(projeApi.projeMuduruAta).not.toHaveBeenCalled();
      const onay = confirm.ask.calls.mostRecent().args[0];
      expect(onay.message).toContain('&lt;b&gt;Deniz&lt;/b&gt;');
      expect(onay.message).not.toContain('<b>Deniz');
      expect(onay.type).toBe('warning');
      // Çekide ad yok: yazılış cümlesi olmayan metin.
      expect(onay.message).toBe(
        '<strong>P-1</strong> projesinin proje müdürü (<strong>&lt;b&gt;Deniz&lt;/b&gt;</strong>) kaldırılsın mı?');

      // Çekide ad varsa metin yazılışın artık otomatik atanmayacağını da söyler.
      await c.projeMuduruKaldir({ ...p, cekidekiProjeMuduru: 'D. ORNEK' });
      expect(confirm.ask.calls.mostRecent().args[0].message)
        .toContain('bu yazılış artık bu kullanıcıya otomatik atanmaz');

      confirm.ask.and.resolveTo(true);
      projeApi.projeMuduruAta.and.returnValue(of({ isSuccess: true, statusCode: 202 }));
      let listeCagrisi = projeApi.getProjeListesi.calls.count();
      await c.projeMuduruKaldir(p);
      expect(projeApi.projeMuduruAta).toHaveBeenCalledWith(1, { kullaniciId: null });
      expect(toast.info).toHaveBeenCalledWith('İstek onaya gönderildi; onaylanınca uygulanır.');
      expect(toast.success).not.toHaveBeenCalled();
      expect(projeApi.getProjeListesi.calls.count()).toBe(listeCagrisi);

      projeApi.projeMuduruAta.and.returnValue(of({ isSuccess: false, error: 'Projeyi görme izniniz yok.' }));
      await c.projeMuduruKaldir(p);
      expect(toast.error).toHaveBeenCalledWith('Projeyi görme izniniz yok.');
      expect(projeApi.getProjeListesi.calls.count()).toBe(listeCagrisi);

      projeApi.projeMuduruAta.and.returnValue(of({ isSuccess: true, value: {
        projeId: 1, kullaniciId: null, kullaniciAdSoyad: null, yazilisHatirlandi: false } }));
      listeCagrisi = projeApi.getProjeListesi.calls.count();
      const secenekCagrisi = muduruApi.secenekler.calls.count();
      await c.projeMuduruKaldir(p);
      expect(toast.success).toHaveBeenCalledWith('Proje müdürü kaldırıldı.');
      expect(projeApi.getProjeListesi.calls.count()).toBe(listeCagrisi + 1);
      expect(muduruApi.secenekler.calls.count()).toBe(secenekCagrisi + 1);
    });

    it('müdürü olmayan projede kaldırma isteği gitmez (çekide adı olsa bile)', async () => {
      listeOgeleri = [proje(1, ProjeTipi.Normal, {
        projeMuduruKullaniciId: null, projeMuduru: null, cekidekiProjeMuduru: 'D. ORNEK' })];
      atayabilir();
      const { c, fixture } = setup(aktifProjeler);
      expect((fixture.nativeElement as HTMLElement).querySelector('[data-proje-muduru-kaldir]')).toBeNull();
      await c.projeMuduruKaldir(c.projeler()[0]);
      expect(confirm.ask).not.toHaveBeenCalled();
      expect(projeApi.projeMuduruAta).not.toHaveBeenCalled();
    });

    it('ad ve proje no içindeki $ kalıpları değiştirme kalıbı olarak işlenmez (onay, çekide, bildirim)', async () => {
      const ad = 'A $` B $& C $1';
      listeOgeleri = [proje(1, ProjeTipi.Normal, {
        projeNo: "P-$'", projeMuduruKullaniciId: 5, projeMuduru: ad, cekidekiProjeMuduru: ad + ' (çeki)',
      })];
      atayabilir();
      const { c } = setup(aktifProjeler);
      confirm.ask.and.resolveTo(false);
      await c.projeMuduruKaldir(c.projeler()[0]);
      const mesaj = confirm.ask.calls.mostRecent().args[0].message;
      // Ad düz metne çevrilir (& → &amp;); $ kalıpları olduğu gibi kalır.
      expect(mesaj).toContain('<strong>A $` B $&amp; C $1</strong>');
      expect(mesaj).toContain('<strong>P-$&#39;</strong>');
      expect(c.projeMuduruHucreleri().get(1)?.cekideMetni).toBe('Çekide: ' + ad + ' (çeki)');

      projeApi.cekiYukle.and.returnValue(of({ isSuccess: true, value: {
        cekiId: 1, projeId: 1, projeNo: 'P-1', satirSayisi: 1, sandikSayisi: 1, projeMuduruAdi: ad,
        projeMuduruKullaniciAdSoyad: null, projeMuduruDurumu: ProjeMuduruDurumu.KullaniciBulunamadi,
        mesaj: 'Çeki yüklendi.',
      } }));
      c.uploadMode.set('normal');
      c.selectedFile.set(new File(['x'], 'ceki.xlsx'));
      c.uploadCeki();
      expect(toast.warning).toHaveBeenCalledWith(
        'Çekideki proje müdürü (' + ad + ') sistemde kullanıcı olarak bulunamadı; projeyi listeden elle atayabilirsiniz.',
        8000);
    });

    describe('geçmiş projelere doldurma ("Diğer" menüsü)', () => {
      const sevkEdilen = { menuKod: YETKI.PROJE.SEVK_EDILEN };
      const menudeVar = (el: HTMLElement) => el.querySelector('.pl-diger [data-gecmis-doldurma]') !== null;

      it('Aktif Projeler ve Sevk Edilen listelerinde iki izinle görünür', () => {
        okuma.add(YETKI.PROJE.TUM_PROJELER);
        yazma.add(YETKI.PROJE_MUDURLERI);
        for (const data of [aktifProjeler, sevkEdilen]) {
          const { c } = setup(data);
          expect(c.gecmisDoldurmaGorunur()).withContext(data.menuKod).toBeTrue();
          TestBed.resetTestingModule();
        }
      });

      it('modül listelerinde (sandık, saha, yedek yönetimi) ve izin eksikken görünmez', () => {
        okuma.add(YETKI.PROJE.TUM_PROJELER);
        yazma.add(YETKI.PROJE_MUDURLERI);
        for (const data of [
          { menuKod: YETKI.SANDIK.YONETIMI, projeTipi: ProjeTipi.Normal },
          { menuKod: YETKI.SAHA.YONETIMI, projeTipi: ProjeTipi.Saha },
          { menuKod: YETKI.YEDEK.YONETIMI, projeTipi: ProjeTipi.Yedek },
        ]) {
          const { c } = setup(data);
          expect(c.gecmisDoldurmaGorunur()).withContext(data.menuKod).toBeFalse();
          TestBed.resetTestingModule();
        }
        okuma.delete(YETKI.PROJE.TUM_PROJELER);
        expect(setup(aktifProjeler).c.gecmisDoldurmaGorunur()).withContext('proje-tum-projeler R eksik').toBeFalse();
        TestBed.resetTestingModule();
        okuma.add(YETKI.PROJE.TUM_PROJELER);
        yazma.delete(YETKI.PROJE_MUDURLERI);
        okuma.add(YETKI.PROJE_MUDURLERI);
        expect(setup(aktifProjeler).c.gecmisDoldurmaGorunur()).withContext('proje-mudurleri R yetmez').toBeFalse();
      });

      it('menü öğesi pencereyi açar; uygulama liste ve süzgeci yeniler, kapatma pencereyi kaldırır', () => {
        okuma.add(YETKI.PROJE.TUM_PROJELER);
        yazma.add(YETKI.PROJE_MUDURLERI);
        const { c, fixture } = setup(aktifProjeler);
        const el = fixture.nativeElement as HTMLElement;
        expect(menudeVar(el)).toBeTrue();
        (el.querySelector('[data-gecmis-doldurma]') as HTMLButtonElement).click();
        fixture.detectChanges();
        expect(el.querySelector('app-gecmis-doldurma')).not.toBeNull();

        const listeCagrisi = projeApi.getProjeListesi.calls.count();
        const secenekCagrisi = muduruApi.secenekler.calls.count();
        c.gecmisDoldurmaUygulandi();
        expect(projeApi.getProjeListesi.calls.count()).toBe(listeCagrisi + 1);
        expect(muduruApi.secenekler.calls.count()).toBe(secenekCagrisi + 1);
        // Pencere sonucu ve kalanı göstermek için açık kalır.
        expect(c.gecmisDoldurmaAcik()).toBeTrue();

        c.gecmisDoldurmaAcik.set(false);
        fixture.detectChanges();
        expect(el.querySelector('app-gecmis-doldurma')).toBeNull();
      });

      it('izin yoksa menüde yoktur ve açma çağrısı pencereyi açmaz', () => {
        const { c, fixture } = setup(aktifProjeler);
        expect(menudeVar(fixture.nativeElement as HTMLElement)).toBeFalse();
        c.gecmisDoldurmaAc();
        expect(c.gecmisDoldurmaAcik()).toBeFalse();
      });
    });

    describe('ana çeki yükleme bildirimi', () => {
      const sonuc = (
        durum: ProjeMuduruDurumu | 0, cekideki: string | null, kullanici: string | null = null, mesaj = 'Çeki yüklendi.',
      ): CekiYuklemeResultDto => ({
        cekiId: 1, projeId: 1, projeNo: 'P-1', satirSayisi: 3, sandikSayisi: 1,
        projeMuduruAdi: cekideki, projeMuduruKullaniciAdSoyad: kullanici, projeMuduruDurumu: durum, mesaj,
      });
      const yukle = (c: ProjeListesiComponent, deger: CekiYuklemeResultDto) => {
        projeApi.cekiYukle.and.returnValue(of({ isSuccess: true, value: deger }));
        c.uploadMode.set('normal');
        c.selectedFile.set(new File(['x'], 'ceki.xlsx'));
        c.uploadCeki();
      };

      it('çekide müdür yoksa (3) yalnız sunucu mesajı uyarı olarak gösterilir', () => {
        const { c } = setup(aktifProjeler);
        const mesaj = 'Çeki yüklendi; çekide proje müdürü bulunamadı, proje müdürsüz kaydedildi.';
        yukle(c, sonuc(ProjeMuduruDurumu.CekideYok, null, null, mesaj));
        expect(toast.warning).toHaveBeenCalledOnceWith(mesaj, 8000);
        expect(toast.success).not.toHaveBeenCalled();
        expect(toast.info).not.toHaveBeenCalled();
      });

      for (const [durum, beklenen] of [
        [ProjeMuduruDurumu.Atandi, 'Proje müdürü atandı: Deniz Örnek'],
        [ProjeMuduruDurumu.MevcutKorundu, 'Projenin mevcut müdürü korundu: Deniz Örnek'],
      ] as const) {
        it(`durum ${durum}: sunucunun başarı mesajının ardından atanmış kullanıcıyla bilgi`, () => {
          const { c } = setup(aktifProjeler);
          yukle(c, sonuc(durum, 'D. ORNEK', 'Deniz Örnek'));
          expect(toast.success).toHaveBeenCalledOnceWith('Çeki yüklendi.');
          expect(toast.info).toHaveBeenCalledOnceWith(beklenen, 6000);
          expect(toast.warning).not.toHaveBeenCalled();
        });
      }

      for (const [durum, beklenen] of [
        [ProjeMuduruDurumu.KullaniciBulunamadi,
          'Çekideki proje müdürü (D. ORNEK) sistemde kullanıcı olarak bulunamadı; projeyi listeden elle atayabilirsiniz.'],
        [ProjeMuduruDurumu.BirdenCokKullanici,
          'Çekideki ad (D. ORNEK) birden çok kullanıcıyla eşleşiyor; projeyi elle atayın.'],
      ] as const) {
        it(`durum ${durum}: sayılarla başarı ve çekideki adla elle atama uyarısı`, () => {
          const { c } = setup(aktifProjeler);
          yukle(c, sonuc(durum, 'D. ORNEK', null, 'Çeki yüklendi; sunucu açıklaması.'));
          expect(toast.success).toHaveBeenCalledOnceWith('Çeki başarıyla yüklendi! 3 satır, 1 sandık oluşturuldu.');
          expect(toast.warning).toHaveBeenCalledOnceWith(beklenen, 8000);
          expect(toast.info).not.toHaveBeenCalled();
        });
      }

      it('yedek yüklemesi (0) müdür bildirimi üretmez', () => {
        const { c } = setup(aktifProjeler);
        yukle(c, sonuc(0, null));
        expect(toast.success).toHaveBeenCalledOnceWith('Çeki yüklendi.');
        expect(toast.info).not.toHaveBeenCalled();
        expect(toast.warning).not.toHaveBeenCalled();
      });

      it('yalnız çekideki ad bir kullanıcıya atandıysa (1) müdür süzgeci seçenekleri yenilenir', () => {
        const { c } = setup(aktifProjeler);
        const ilk = muduruApi.secenekler.calls.count();
        for (const durum of [ProjeMuduruDurumu.KullaniciBulunamadi, ProjeMuduruDurumu.CekideYok,
          ProjeMuduruDurumu.MevcutKorundu, ProjeMuduruDurumu.BirdenCokKullanici]) {
          yukle(c, sonuc(durum, 'D. ORNEK', 'Deniz Örnek'));
        }
        expect(muduruApi.secenekler.calls.count()).toBe(ilk);
        yukle(c, sonuc(ProjeMuduruDurumu.Atandi, 'D. ORNEK', 'Deniz Örnek'));
        expect(muduruApi.secenekler.calls.count()).toBe(ilk + 1);
      });
    });

    it('revizyon ön izlemesinde müdür farkı adlarla (atanmamışsa "Atanmamış") ve elle atama yoluyla gösterilir', () => {
      const { c } = setup(aktifProjeler);
      const onizleme = (ek: Partial<CekiRevizyonOnizlemeSonuc>) => ({ ...ek }) as CekiRevizyonOnizlemeSonuc;
      const yol = 'Proje müdürü değişmez; gerekirse proje listesinden elle atayın.';
      c.revisionPreview.set(onizleme({
        projeMuduruFarkli: true, cekidekiProjeMuduru: 'D. ORNEK', kayitliProjeMuduru: 'Ece Deneme',
      }));
      expect(c.revizyonMuduruBilgisi()).toBe('Çekideki proje müdürü: D. ORNEK · Kayıtlı: Ece Deneme. ' + yol);
      c.revisionPreview.set(onizleme({ projeMuduruFarkli: true, cekidekiProjeMuduru: 'D. ORNEK', kayitliProjeMuduru: null }));
      expect(c.revizyonMuduruBilgisi()).toBe('Çekideki proje müdürü: D. ORNEK · Kayıtlı: Atanmamış. ' + yol);
      // Çekide ad yoksa yalnız elle atama yolu.
      c.revisionPreview.set(onizleme({ projeMuduruFarkli: true, cekidekiProjeMuduru: ' ', kayitliProjeMuduru: 'Ece' }));
      expect(c.revizyonMuduruBilgisi()).toBe(yol);
      // $ kalıpları değiştirme kalıbı olarak işlenmez.
      c.revisionPreview.set(onizleme({ projeMuduruFarkli: true, cekidekiProjeMuduru: 'A $` $&', kayitliProjeMuduru: "B $'" }));
      expect(c.revizyonMuduruBilgisi()).toBe("Çekideki proje müdürü: A $` $& · Kayıtlı: B $'. " + yol);
    });

    it('revizyon ön izlemesinde fark ya da alan yoksa (eski görüntü) kutu çıkmaz', () => {
      const { c } = setup(aktifProjeler);
      const onizleme = (ek: Partial<CekiRevizyonOnizlemeSonuc>) => ({ ...ek }) as CekiRevizyonOnizlemeSonuc;
      c.revisionPreview.set(onizleme({ projeMuduruFarkli: false, cekidekiProjeMuduru: 'A', kayitliProjeMuduru: 'B' }));
      expect(c.revizyonMuduruBilgisi()).toBeNull();
      c.revisionPreview.set(onizleme({}));
      expect(c.revizyonMuduruBilgisi()).toBeNull();
    });
  });
});
