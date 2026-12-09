import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { NEVER, Observable, Subject, of } from 'rxjs';
import { GridDurum, GridSevkDurum, ProjeTipi, SandikDurum, UcKDurum } from '../../../core/constants/enums';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { ConfirmService } from '../../../core/services/confirm.service';
import { GridService } from '../../../core/services/grid.service';
import { PdfService } from '../../../core/services/pdf.service';
import { PermissionService } from '../../../core/services/permission.service';
import { ProjeService } from '../../../core/services/proje.service';
import { SandikService } from '../../../core/services/sandik.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { ApiResult, GridSandikKapanisDurumuDto, GridUrunDto, SandikDto } from '../../../shared/models/index';
import { GridUrunlerComponent } from './grid-urunler.component';

function urun(degerler: Partial<GridUrunDto> = {}): GridUrunDto {
  return {
    cekiSatiriId: 501, sandikIcerikId: 9001, sandikId: 30, siraNo: 1, barkodNo: 'BRK-501', olcuResmiPozNo: 'P1',
    aciklama: 'Radyatör', istenenAdet: 3, anaIstenenAdet: 3, sandikMiktari: 3, birimId: 1, birim: 'Adet', sandikNo: '4',
    sandikSevkEdildiMi: false, gridDurumuId: GridDurum.GridKapandi, gridDurumuMetni: 'Grid Kapandı', gridGelenAdet: 0,
    trafoSevkAdet: 0, gridSevkDurumuId: GridSevkDurum.Bekliyor, gridSevkDurumuMetni: 'Bekliyor', yenidenSevkGerekliAdet: 0,
    gridEksikMiktar: 3, stokKarsilanan: 0, projeKarsilanan: 0, projeGonderilen: 0, netKullanilabilir: 0,
    tedarikciKarsilanan: 0, eksikMiktar: 3, kalanMiktar: 3, ucKDurumuId: UcKDurum.Bekliyor, ucKDurumuMetni: 'Bekliyor',
    gelenMiktar: 0, geriGonderilenMiktar: 0, genelDurumId: 1, genelDurumMetni: 'Bekliyor', sahaTamamlamalari: [],
    aktifSevkSeferleri: [],
    ...degerler,
  } as GridUrunDto;
}

/** Sandık 4: iki satır (biri bölünmüş ürünün parçası); sandık 5: bölünmüş ürünün diğer parçası. */
const URUNLER = [
  urun(),
  urun({ cekiSatiriId: 502, sandikIcerikId: 9002, barkodNo: 'BRK-502' }),
  urun({ cekiSatiriId: 502, sandikIcerikId: 9003, sandikId: 31, sandikNo: '5', barkodNo: 'BRK-502', gridDurumuId: GridDurum.Gelmedi, gridDurumuMetni: 'Gelmedi' }),
];

const SANDIKLAR = [
  { id: 30, sandikNo: '4', durumId: SandikDurum.Hazirlaniyor, durumMetni: 'Hazırlanıyor', kaliteOnayliMi: false },
  { id: 31, sandikNo: '5', durumId: SandikDurum.Hazirlaniyor, durumMetni: 'Hazırlanıyor', kaliteOnayliMi: false },
] as SandikDto[];

const KARARLAR: GridSandikKapanisDurumuDto[] = [
  { sandikId: 30, sandikNo: '4', durumId: SandikDurum.Hazirlaniyor, kapatilabilir: true, neden: null },
  { sandikId: 31, sandikNo: '5', durumId: SandikDurum.Hazirlaniyor, kapatilabilir: false, neden: '1 ürün Grid Kapandı değil.' },
];

const METINLER: Record<string, string> = {
  'GRID_SANDIK_KAPANIS.SANDIK': 'Sandık {no}',
  'GRID_SANDIK_KAPANIS.ONAY_MESAJ': '{no} kapatılacak.',
  'GRID_SANDIK_KAPANIS.BASARILI': '{no} kapatıldı.',
  'GRID_GORUNUM.KAPATILAMAZ': 'Sandık {no} kapatılamaz',
};

const BAGLAMLAR = [
  { ad: 'normal', yol: '/grid/699', path: 'grid/:projeId', menuKod: YETKI.SANDIK.GRID_MODULU, projeTipi: ProjeTipi.Normal },
  { ad: 'saha', yol: '/saha-yonetimi/grid/699', path: 'saha-yonetimi/grid/:projeId', menuKod: YETKI.SAHA.GRID_MODULU, projeTipi: ProjeTipi.Saha },
  { ad: 'yedek', yol: '/yedek-yonetimi/grid/699', path: 'yedek-yonetimi/grid/:projeId', menuKod: YETKI.YEDEK.GRID_MODULU, projeTipi: ProjeTipi.Yedek },
];

/**
 * Grid modülünün Liste / Sandık görünümü: aynı rota, `gorunum` sorgu parametresi. Parametre yoksa sayfa içi seçim
 * paneli; sandık kartından kapatma listedeki şeritle aynı akıştır. Servisler sahtedir, HTTP çağrılmaz.
 */
describe('Grid ürünler: Liste / Sandık görünümü', () => {
  let grid: {
    getUrunler: jasmine.Spy; sandikKapanisDurumu: jasmine.Spy; sandikKapanisDurumlari: jasmine.Spy; sandikKapat: jasmine.Spy;
    notifyGridUpdated: jasmine.Spy; gridGuncellendi$: Observable<void>;
  };
  let confirm: jasmine.SpyObj<ConfirmService>;
  let toast: jasmine.SpyObj<ToastService>;
  let kapatabilir: boolean;

  beforeEach(() => (kapatabilir = true));

  async function kur(yol = '/grid/699', baglam = BAGLAMLAR[0]) {
    const guncellendi = new Subject<void>();
    grid = {
      getUrunler: jasmine.createSpy('getUrunler').and.callFake(() => of({ isSuccess: true, value: URUNLER })),
      sandikKapanisDurumu: jasmine.createSpy('sandikKapanisDurumu').and.callFake(() => of({ isSuccess: true, value: KARARLAR[0] })),
      sandikKapanisDurumlari: jasmine.createSpy('sandikKapanisDurumlari').and.callFake(() => of({ isSuccess: true, value: KARARLAR })),
      sandikKapat: jasmine.createSpy('sandikKapat').and.returnValue(NEVER),
      notifyGridUpdated: jasmine.createSpy('notifyGridUpdated').and.callFake(() => guncellendi.next()),
      gridGuncellendi$: guncellendi,
    };
    confirm = jasmine.createSpyObj<ConfirmService>('ConfirmService', ['ask']);
    confirm.ask.and.resolveTo(true);
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'info', 'warning']);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: baglam.path, component: GridUrunlerComponent, data: { menuKod: baglam.menuKod, projeTipi: baglam.projeTipi } },
        ]),
        { provide: GridService, useValue: grid },
        { provide: SandikService, useValue: { getSandiklar: () => of({ isSuccess: true, value: SANDIKLAR }) } },
        { provide: ProjeService, useValue: { getProjeDropdownListesi: () => of({ isSuccess: true, value: [] }) } },
        { provide: PdfService, useValue: {} },
        { provide: ConfirmService, useValue: confirm },
        { provide: ToastService, useValue: toast },
        {
          provide: PermissionService,
          useValue: {
            loaded: () => true,
            isReadOnly: () => false,
            canWrite: (kod: string) => kod === baglam.menuKod || (kapatabilir && kod === YETKI.SANDIK.GRID_SANDIK_KAPAT),
            hasAccess: (kod: string) => kod === baglam.menuKod,
          },
        },
        { provide: TranslationService, useValue: { currentLang: signal('tr'), translate: (a: string) => METINLER[a] ?? a } },
      ],
    });
    const harness = await RouterTestingHarness.create();
    const c = await harness.navigateByUrl(yol, GridUrunlerComponent);
    await tamamla(harness);
    return { harness, c, kok: harness.routeNativeElement as HTMLElement, router: TestBed.inject(Router) };
  }

  async function tamamla(harness: RouterTestingHarness) {
    harness.detectChanges();
    await new Promise(r => setTimeout(r));
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  async function tikla(harness: RouterTestingHarness, oge: HTMLElement | null) {
    expect(oge).withContext('tıklanacak öğe').not.toBeNull();
    oge!.click();
    await tamamla(harness);
  }

  it('parametresiz açılınca sayfa içi seçim paneli görünür; tablo ve kartlar yoktur', async () => {
    const { kok } = await kur();
    expect(kok.querySelector('[data-gorunum-secimi]')).not.toBeNull();
    expect(kok.querySelector('table')).toBeNull();
    expect(kok.querySelector('app-grid-sandiklar')).toBeNull();
    expect(kok.querySelector('[data-gorunum-gecisi]')).toBeNull();
    expect(grid.sandikKapanisDurumlari).not.toHaveBeenCalled();
  });

  it('Liste seçilince adres gorunum=liste olur, tablo açılır ve ürünler yeniden yüklenmez', async () => {
    const { harness, kok, router } = await kur();
    const urunCagrisi = grid.getUrunler.calls.count();
    await tikla(harness, kok.querySelector('[data-gorunum-sec="liste"]'));
    expect(router.url).toBe('/grid/699?gorunum=liste');
    expect(kok.querySelector('table')).not.toBeNull();
    expect(kok.querySelector('[data-gorunum-secimi]')).toBeNull();
    expect(grid.getUrunler.calls.count()).toBe(urunCagrisi);
  });

  it('odak satırıyla (iş listesi / Grid Sahası) gelince doğrudan Liste açılır', async () => {
    const { kok } = await kur('/grid/699?focusCekiSatiriId=501');
    expect(kok.querySelector('[data-gorunum-secimi]')).toBeNull();
    expect(kok.querySelector('table')).not.toBeNull();
    expect(kok.querySelector('[data-gorunum="liste"]')!.classList).toContain('active');
  });

  for (const baglam of BAGLAMLAR) {
    it(`${baglam.ad} rotasında Sandık seçilince kartlar açılır; kapanış kararları tek istekle sorulur`, async () => {
      const { harness, kok, router } = await kur(baglam.yol, baglam);
      await tikla(harness, kok.querySelector('[data-gorunum-sec="sandik"]'));
      expect(router.url).toBe(`${baglam.yol}?gorunum=sandik`);
      const kartlar = Array.from(kok.querySelectorAll<HTMLElement>('[data-sandik-karti]'));
      expect(kartlar.map(k => k.getAttribute('data-sandik-no'))).toEqual(['4', '5']);
      expect(grid.sandikKapanisDurumlari).toHaveBeenCalledOnceWith(699);
      expect(grid.sandikKapanisDurumu).not.toHaveBeenCalled();
      expect(kok.querySelectorAll('[data-kart-kapat]').length).withContext('Grid satırı olan iki açık sandık').toBe(2);
      expect(kok.querySelector('table')).toBeNull();
    });
  }

  it('grid-sandik-kapat W yoksa toplu kapanış sorgusu gitmez, kartlarda düğme pasif ve yetki ipuçludur', async () => {
    kapatabilir = false;
    const { harness, kok, router } = await kur('/grid/699?gorunum=sandik');
    expect(kok.querySelectorAll('[data-sandik-karti]').length).toBe(2);
    expect(grid.sandikKapanisDurumlari).not.toHaveBeenCalled();
    const dugmeler = Array.from(kok.querySelectorAll<HTMLButtonElement>('[data-kart-kapat]'));
    expect(dugmeler.length).withContext('kart izinli kullanıcıdakiyle aynı: düğme yerinde').toBe(2);
    expect(dugmeler.every(d => !d.disabled && d.getAttribute('aria-disabled') === 'true'
      && d.classList.contains('is-yetkisiz'))).withContext('odaklanabilir, aria-disabled').toBeTrue();
    const url = router.url;
    await tikla(harness, dugmeler[0]);
    expect(grid.sandikKapat).not.toHaveBeenCalled();
    expect(router.url).withContext('tıklama karta düşüp listeye geçmez').toBe(url);
  });

  it('karta tıklanınca Liste o sandığa süzülü açılır; şerit ve "Sandıklara dön" çalışır', async () => {
    const { harness, c, kok, router } = await kur('/grid/699?gorunum=sandik');
    await tikla(harness, kok.querySelector('[data-sandik-karti][data-sandik-no="4"]'));
    expect(router.url).toBe('/grid/699?gorunum=liste&sandik=4');
    expect(c.selectedSandikNo()).toBe('4');
    expect(c.filtered().length).toBe(2);
    expect(kok.querySelectorAll('tbody tr').length).toBe(2);
    expect(grid.sandikKapanisDurumu).toHaveBeenCalledWith(699, 30);
    expect(kok.querySelector('[data-sandik-kapat]')).not.toBeNull();

    await tikla(harness, kok.querySelector('[data-sandiklara-don]'));
    expect(router.url).toBe('/grid/699?gorunum=sandik');
    expect(c.selectedSandikNo()).toBe('');
    expect(kok.querySelectorAll('[data-sandik-karti]').length).toBe(2);
  });

  it('başlıktaki geçiş görünümü değiştirir; ürünler yeniden yüklenmez', async () => {
    const { harness, kok, router } = await kur('/grid/699?gorunum=liste');
    const urunCagrisi = grid.getUrunler.calls.count();
    await tikla(harness, kok.querySelector('[data-gorunum="sandik"]'));
    expect(router.url).toBe('/grid/699?gorunum=sandik');
    await tikla(harness, kok.querySelector('[data-gorunum="liste"]'));
    expect(router.url).toBe('/grid/699?gorunum=liste');
    expect(grid.getUrunler.calls.count()).toBe(urunCagrisi);
  });

  it('karttan kapatma: şeritle aynı onay, istek ve başarıda yenileme', async () => {
    const { harness, kok } = await kur('/grid/699?gorunum=sandik');
    grid.sandikKapat.and.returnValue(of({ isSuccess: true, value: { message: 'İşlem başarılı.' } }));
    const kapanisCagrisi = grid.sandikKapanisDurumlari.calls.count();
    const urunCagrisi = grid.getUrunler.calls.count();

    await tikla(harness, kok.querySelector('[data-sandik-no="4"] [data-kart-kapat]'));

    const secenek = confirm.ask.calls.mostRecent().args[0];
    expect(secenek.message).toContain('<strong>Sandık 4</strong> kapatılacak.');
    expect(grid.sandikKapat).toHaveBeenCalledOnceWith(699, 30);
    expect(toast.success).toHaveBeenCalledWith('Sandık 4 kapatıldı.');
    expect(grid.notifyGridUpdated).toHaveBeenCalled();
    expect(grid.getUrunler.calls.count()).toBeGreaterThan(urunCagrisi);
    expect(grid.sandikKapanisDurumlari.calls.count()).toBe(kapanisCagrisi + 1);
  });

  it('kapatılamaz sandığın Kapat düğmesi istek göndermez; sunucunun nedeni uyarı olarak gösterilir', async () => {
    const { harness, kok } = await kur('/grid/699?gorunum=sandik');
    expect(kok.textContent).withContext('neden kartta yazılmaz').not.toContain('1 ürün Grid Kapandı değil.');

    await tikla(harness, kok.querySelector('[data-sandik-no="5"] [data-kart-kapat]'));

    expect(toast.warning).toHaveBeenCalledOnceWith('Sandık 5 kapatılamaz: 1 ürün Grid Kapandı değil.', 6000);
    expect(confirm.ask).not.toHaveBeenCalled();
    expect(grid.sandikKapat).not.toHaveBeenCalled();
  });

  it('karttan kapatma 202 dönerse başarı bildirimi ve yenileme yoktur; eski karar düğmeyi göstermez', async () => {
    const { harness, kok } = await kur('/grid/699?gorunum=sandik');
    grid.sandikKapat.and.returnValue(of({ isSuccess: true, statusCode: 202, value: { statusCode: 202 } } as ApiResult<unknown>));
    const urunCagrisi = grid.getUrunler.calls.count();

    await tikla(harness, kok.querySelector('[data-sandik-no="4"] [data-kart-kapat]'));

    expect(toast.info).toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
    expect(grid.notifyGridUpdated).not.toHaveBeenCalled();
    expect(grid.getUrunler.calls.count()).toBe(urunCagrisi);
    expect(kok.querySelector<HTMLButtonElement>('[data-sandik-no="4"] [data-kart-kapat]')!.disabled)
      .withContext('eski "kapatılabilir" kararı düşürülür; yenilemeye kadar pasif').toBeTrue();
  });

  it('karttan kapatma reddedilirse sunucu mesajı gösterilir, liste ve kararlar yeniden sorulur', async () => {
    const { harness, kok } = await kur('/grid/699?gorunum=sandik');
    grid.sandikKapat.and.returnValue(of({ isSuccess: false, error: 'Çakışma. · Takip: abc', statusCode: 409 } as ApiResult<unknown>));
    const kapanisCagrisi = grid.sandikKapanisDurumlari.calls.count();

    await tikla(harness, kok.querySelector('[data-sandik-no="4"] [data-kart-kapat]'));

    expect(toast.error).toHaveBeenCalledWith('Çakışma. · Takip: abc');
    expect(toast.success).not.toHaveBeenCalled();
    expect(grid.sandikKapanisDurumlari.calls.count()).toBe(kapanisCagrisi + 1);
  });

  it('onay penceresinde vazgeçilirse kapatma isteği gitmez', async () => {
    const { harness, kok } = await kur('/grid/699?gorunum=sandik');
    confirm.ask.and.resolveTo(false);
    await tikla(harness, kok.querySelector('[data-sandik-no="4"] [data-kart-kapat]'));
    expect(grid.sandikKapat).not.toHaveBeenCalled();
  });

  it('toplu kapanış sorgusu hata verirse (403 dışı) kartlar görünür; Kapat istek göndermez, uyarı verir', async () => {
    const { harness, kok } = await kur();
    grid.sandikKapanisDurumlari.and.returnValue(of({ isSuccess: false, error: 'Sunucu hatası.', statusCode: 500 }));
    await tikla(harness, kok.querySelector('[data-gorunum-sec="sandik"]'));
    expect(kok.querySelectorAll('[data-sandik-karti]').length).toBe(2);
    expect(kok.querySelector('[data-kapanis-alinamadi]')).not.toBeNull();

    await tikla(harness, kok.querySelector('[data-sandik-no="4"] [data-kart-kapat]'));

    expect(toast.warning).toHaveBeenCalledOnceWith('Sandık 4: GRID_SANDIK_KAPANIS.DURUM_ALINAMADI');
    expect(confirm.ask).not.toHaveBeenCalled();
    expect(grid.sandikKapat).not.toHaveBeenCalled();
  });

  it('seçim panelinde sandık sayısı sandık görünümündeki kart sayısıdır; Manuel Ürün Ekle görünür', async () => {
    const { harness, c, kok } = await kur();
    expect(c.sandikKartSayisi()).toBe(2);
    expect(kok.querySelector('[data-gorunum-sec="sandik"]')!.textContent).toContain('GRID_GORUNUM.SANDIK_SAYISI');
    expect(kok.textContent).toContain('Manuel Ürün Ekle');
    await tikla(harness, kok.querySelector('[data-gorunum-sec="sandik"]'));
    expect(kok.querySelectorAll('[data-sandik-karti]').length).toBe(c.sandikKartSayisi());
  });

  it('Liste\'de arama → Sandık → Liste: kutu terimi gösterir ve süzme aynı kalır', async () => {
    const { harness, c, kok } = await kur('/grid/699?gorunum=liste');
    const kutu = kok.querySelector<HTMLInputElement>('[data-urun-arama]')!;
    kutu.value = 'brk-501';
    kutu.dispatchEvent(new Event('input'));
    await tamamla(harness);
    expect(c.filtered().length).toBe(1);

    await tikla(harness, kok.querySelector('[data-gorunum="sandik"]'));
    await tikla(harness, kok.querySelector('[data-gorunum="liste"]'));

    expect(kok.querySelector<HTMLInputElement>('[data-urun-arama]')!.value).toBe('brk-501');
    expect(c.filtered().length).toBe(1);
    expect(kok.querySelectorAll('tbody tr').length).toBe(1);
  });

  it('karttan sandık açınca ve "Sandıklara dön"de satır seçimi temizlenir', async () => {
    const { harness, c, kok } = await kur('/grid/699?gorunum=liste');
    c.toggleSelect(URUNLER[2]);
    expect(c.selectedRowKeys().size).toBe(1);

    await tikla(harness, kok.querySelector('[data-gorunum="sandik"]'));
    await tikla(harness, kok.querySelector('[data-sandik-karti][data-sandik-no="4"]'));
    expect(c.selectedRowKeys().size).withContext('karttan açınca').toBe(0);

    c.toggleSelect(URUNLER[0]);
    expect(c.selectedRowKeys().size).toBe(1);
    await tikla(harness, kok.querySelector('[data-sandiklara-don]'));
    expect(c.selectedRowKeys().size).withContext('Sandıklara dön').toBe(0);
  });

  it('listedeki sandık seçicisi satır seçimini temizlemez (mevcut davranış)', async () => {
    const { harness, c } = await kur('/grid/699?gorunum=liste');
    c.toggleSelect(URUNLER[0]);
    c.onSandikFilterChange('5');
    await tamamla(harness);
    expect(c.selectedRowKeys().size).toBe(1);
  });

  it('seçicide "Tüm sandıklar" seçilince Liste\'de kalınır (panele düşülmez)', async () => {
    const { harness, c, kok, router } = await kur('/grid/699?sandik=4');
    c.onSandikFilterChange('');
    await tamamla(harness);
    expect(router.url).toBe('/grid/699?gorunum=liste');
    expect(kok.querySelector('[data-gorunum-secimi]')).toBeNull();
    expect(kok.querySelector('table')).not.toBeNull();
  });

  it('kapatma başladıktan sonra gelen eski toplu kapanış yanıtı "kapatılabilir" kararını geri yazmaz', async () => {
    const { harness, c, kok } = await kur('/grid/699?gorunum=sandik');
    expect(kok.querySelector('[data-sandik-no="4"] [data-kart-kapat]')).not.toBeNull();

    // Başka sekmeden güncelleme: ürünler yeniden yüklenir, toplu sorgu gider ama yanıtı gecikir.
    const geciken = new Subject<ApiResult<GridSandikKapanisDurumuDto[]>>();
    grid.sandikKapanisDurumlari.and.returnValue(geciken);
    c.loadUrunler(false);
    await tamamla(harness);

    const kapatYaniti = new Subject<ApiResult<unknown>>();
    grid.sandikKapat.and.returnValue(kapatYaniti);
    await tikla(harness, kok.querySelector('[data-sandik-no="4"] [data-kart-kapat]'));
    expect(grid.sandikKapat).toHaveBeenCalledOnceWith(699, 30);
    kapatYaniti.next({ isSuccess: true, statusCode: 202, value: { statusCode: 202 } } as ApiResult<unknown>);
    await tamamla(harness);
    const dugme = () => kok.querySelector<HTMLButtonElement>('[data-sandik-no="4"] [data-kart-kapat]')!;
    expect(dugme().disabled).toBeTrue();

    geciken.next({ isSuccess: true, value: KARARLAR });
    await tamamla(harness);
    expect(dugme().disabled).withContext('eski yanıt yok sayılır').toBeTrue();
    dugme().click();
    await tamamla(harness);
    expect(grid.sandikKapat).toHaveBeenCalledTimes(1);
  });

  it('listedeki sandık seçicisi adresi günceller; görünüm geçişinde süzgeç taşınmaz', async () => {
    const { harness, c, router } = await kur('/grid/699?gorunum=liste');
    c.onSandikFilterChange('5');
    await tamamla(harness);
    expect(router.url).toBe('/grid/699?gorunum=liste&sandik=5');
    c.gorunumSec('sandik');
    await tamamla(harness);
    expect(router.url).toBe('/grid/699?gorunum=sandik');
    expect(c.selectedSandikNo()).toBe('');
  });
});
