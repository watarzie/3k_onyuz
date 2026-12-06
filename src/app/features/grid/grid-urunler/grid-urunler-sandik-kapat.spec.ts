import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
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

/** Bütün ürünleri Grid Kapandı olan sandık 4'teki satır (sentetik). */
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

const SANDIKLAR = [
  { id: 30, sandikNo: '4', durumId: SandikDurum.Hazirlaniyor, durumMetni: 'Hazırlanıyor' },
  { id: 31, sandikNo: '5', durumId: SandikDurum.Hazirlaniyor, durumMetni: 'Hazırlanıyor' },
] as SandikDto[];

const UYGUN: GridSandikKapanisDurumuDto = {
  sandikId: 30, sandikNo: '4', durumId: SandikDurum.Hazirlaniyor, kapatilabilir: true, neden: null,
};

/** Yer tutuculu metinler; diğer anahtarlar olduğu gibi döner. */
const METINLER: Record<string, string> = {
  'GRID_SANDIK_KAPANIS.SANDIK': 'Sandık {no}',
  'GRID_SANDIK_KAPANIS.ONAY_MESAJ': '{no} kapatılacak.',
  'GRID_SANDIK_KAPANIS.BASARILI': '{no} kapatıldı.',
};

/** Normal, saha ve yedek Grid rotaları: ekran üçünde de aynı bileşendir. */
const BAGLAMLAR = [
  { ad: 'normal', yol: '/grid/699?gorunum=liste', path: 'grid/:projeId', menuKod: YETKI.SANDIK.GRID_MODULU, projeTipi: ProjeTipi.Normal },
  { ad: 'saha', yol: '/saha-yonetimi/grid/699?gorunum=liste', path: 'saha-yonetimi/grid/:projeId', menuKod: YETKI.SAHA.GRID_MODULU, projeTipi: ProjeTipi.Saha },
  { ad: 'yedek', yol: '/yedek-yonetimi/grid/699?gorunum=liste', path: 'yedek-yonetimi/grid/:projeId', menuKod: YETKI.YEDEK.GRID_MODULU, projeTipi: ProjeTipi.Yedek },
];

/**
 * C-18: Grid ürünler ekranında süzgeçte seçilen sandık, içindeki bütün ürünler Grid Kapandı ise Grid'den kapatılır.
 * Karar sunucunun uygunluk sorgusudur; ekran yalnız gösterir. Servisler sahtedir, HTTP çağrılmaz.
 */
describe('Grid ürünler: Grid\'den sandık kapatma', () => {
  let grid: {
    getUrunler: jasmine.Spy; sandikKapanisDurumu: jasmine.Spy; sandikKapat: jasmine.Spy; notifyGridUpdated: jasmine.Spy;
    gridGuncellendi$: Observable<void>;
  };
  let sandikService: { getSandiklar: jasmine.Spy };
  let confirm: jasmine.SpyObj<ConfirmService>;
  let toast: jasmine.SpyObj<ToastService>;
  let kapatabilir: boolean;
  let kapanis: GridSandikKapanisDurumuDto;
  let sandiklar: SandikDto[];

  async function kur(baglam = BAGLAMLAR[0]) {
    // Gerçek servis gibi: notifyGridUpdated bu sekmede de gridGuncellendi$ yayar.
    const guncellendi = new Subject<void>();
    grid = {
      getUrunler: jasmine.createSpy('getUrunler').and.callFake(() => of({ isSuccess: true, value: [urun()] })),
      sandikKapanisDurumu: jasmine.createSpy('sandikKapanisDurumu').and.callFake(() => of({ isSuccess: true, value: kapanis })),
      sandikKapat: jasmine.createSpy('sandikKapat').and.returnValue(NEVER),
      notifyGridUpdated: jasmine.createSpy('notifyGridUpdated').and.callFake(() => guncellendi.next()),
      gridGuncellendi$: guncellendi,
    };
    sandikService = { getSandiklar: jasmine.createSpy('getSandiklar').and.callFake(() => of({ isSuccess: true, value: sandiklar })) };
    confirm = jasmine.createSpyObj<ConfirmService>('ConfirmService', ['ask']);
    confirm.ask.and.resolveTo(true);
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'info', 'warning']);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: baglam.path, component: GridUrunlerComponent, data: { menuKod: baglam.menuKod, projeTipi: baglam.projeTipi } },
        ]),
        { provide: GridService, useValue: grid },
        { provide: SandikService, useValue: sandikService },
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
    const c = await harness.navigateByUrl(baglam.yol, GridUrunlerComponent);
    harness.detectChanges();
    return { harness, c, kok: harness.routeNativeElement as HTMLElement };
  }

  async function sandikSec(harness: RouterTestingHarness, c: GridUrunlerComponent, sandikNo = '4') {
    c.onSandikFilterChange(sandikNo);
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  beforeEach(() => {
    kapatabilir = true;
    kapanis = { ...UYGUN };
    sandiklar = SANDIKLAR;
  });

  /** Bekleyen işleri ve değişiklik algılamayı tamamlar. */
  async function tamamla(harness: RouterTestingHarness) {
    await new Promise(r => setTimeout(r));
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  it('grid-sandik-kapat W yoksa uygunluk sorgusu gitmez ve şerit/düğme görünmez', async () => {
    kapatabilir = false;
    const { harness, c, kok } = await kur();
    await sandikSec(harness, c);
    expect(grid.sandikKapanisDurumu).not.toHaveBeenCalled();
    expect(kok.querySelector('[data-sandik-kapanis]')).toBeNull();
    expect(kok.querySelector('[data-sandik-kapat]')).toBeNull();
  });

  it('sandık seçilmeden sorgu gitmez', async () => {
    const { harness, kok } = await kur();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(grid.sandikKapanisDurumu).not.toHaveBeenCalled();
    expect(kok.querySelector('[data-sandik-kapanis]')).toBeNull();
  });

  for (const baglam of BAGLAMLAR) {
    it(`${baglam.ad} rotasında uygun sandıkta "Sandığı kapat" düğmesi çıkar; kimlik sandık listesinden bulunur`, async () => {
      const { harness, c, kok } = await kur(baglam);
      await sandikSec(harness, c);
      expect(grid.sandikKapanisDurumu).toHaveBeenCalledWith(699, 30);
      const dugme = kok.querySelector<HTMLButtonElement>('[data-sandik-kapat]');
      expect(dugme).not.toBeNull();
      expect(dugme!.textContent).toContain('GRID_SANDIK_KAPANIS.DUGME');
      expect(kok.querySelector('[data-sandik-kapanis]')!.getAttribute('data-ton')).toBe('uygun');
    });
  }

  it('uygun değilse düğme yerine sunucunun nedeni yazılır', async () => {
    kapanis = { ...UYGUN, kapatilabilir: false, neden: 'Sandıktaki bütün ürünler Grid Kapandı olmalıdır; 2 ürün Grid Kapandı değil.' };
    const { harness, c, kok } = await kur();
    await sandikSec(harness, c);
    expect(kok.querySelector('[data-sandik-kapat]')).toBeNull();
    expect(kok.querySelector('[data-sandik-kapanis-neden]')!.textContent).toContain('2 ürün Grid Kapandı değil');
    expect(kok.querySelector('[data-sandik-kapanis]')!.getAttribute('data-ton')).toBe('engel');
  });

  it('zaten kapalı sandıkta durum ve neden gösterilir, düğme yoktur', async () => {
    kapanis = { ...UYGUN, durumId: SandikDurum.Hazir, kapatilabilir: false, neden: 'Sandık zaten kapalı.' };
    const { harness, c, kok } = await kur();
    await sandikSec(harness, c);
    const serit = kok.querySelector('[data-sandik-kapanis]')!;
    expect(serit.getAttribute('data-ton')).toBe('kapali');
    expect(serit.textContent).toContain('GRID_SANDIK_KAPANIS.DURUM_KAPANDI');
    expect(serit.textContent).toContain('Sandık zaten kapalı.');
    expect(kok.querySelector('[data-sandik-kapat]')).toBeNull();
  });

  it('başka sandık seçilince eski sandığın kararı gösterilmez; yeni sandık sorgulanır', async () => {
    const { harness, c, kok } = await kur();
    await sandikSec(harness, c);
    grid.sandikKapanisDurumu.and.returnValue(NEVER);
    await sandikSec(harness, c, '5');
    expect(grid.sandikKapanisDurumu).toHaveBeenCalledWith(699, 31);
    expect(kok.querySelector('[data-sandik-kapanis]')).toBeNull();
  });

  it('kapat: onay sorulur, başarıda bildirim, ürünler, sandıklar ve uygunluk yenilenir', async () => {
    const { harness, c, kok } = await kur();
    grid.sandikKapat.and.returnValue(of({ isSuccess: true, value: { message: 'İşlem başarılı.' } }));
    await sandikSec(harness, c);
    const urunCagrisi = grid.getUrunler.calls.count();
    const sandikCagrisi = sandikService.getSandiklar.calls.count();
    const kapanisCagrisi = grid.sandikKapanisDurumu.calls.count();

    kok.querySelector<HTMLButtonElement>('[data-sandik-kapat]')!.click();
    await new Promise(r => setTimeout(r));
    harness.detectChanges();
    await harness.fixture.whenStable();

    const secenek = confirm.ask.calls.mostRecent().args[0];
    expect(secenek.message).toContain('GRID_SANDIK_KAPANIS.ONAY_UYARI');
    expect(secenek.message).toContain('<strong>Sandık 4</strong> kapatılacak.');
    expect(grid.sandikKapat).toHaveBeenCalledOnceWith(699, 30);
    expect(toast.success).toHaveBeenCalledWith('Sandık 4 kapatıldı.');
    expect(grid.notifyGridUpdated).toHaveBeenCalled();
    expect(grid.getUrunler.calls.count()).toBeGreaterThan(urunCagrisi);
    expect(sandikService.getSandiklar.calls.count()).toBeGreaterThan(sandikCagrisi);
    expect(grid.sandikKapanisDurumu.calls.count()).toBeGreaterThan(kapanisCagrisi);
  });

  it('onay penceresinde vazgeçilirse istek gitmez', async () => {
    const { harness, c } = await kur();
    await sandikSec(harness, c);
    confirm.ask.and.resolveTo(false);
    await c.sandigiKapat();
    expect(grid.sandikKapat).not.toHaveBeenCalled();
  });

  it('sunucu reddederse mesajı (Takip ekiyle) gösterilir, başarı bildirimi yoktur', async () => {
    const { harness, c } = await kur();
    grid.sandikKapat.and.returnValue(of({
      isSuccess: false, error: '2 ürün Grid Kapandı değil. · Takip: abc123', statusCode: 400,
    } as ApiResult<unknown>));
    await sandikSec(harness, c);
    await c.sandigiKapat();
    expect(toast.error).toHaveBeenCalledWith('2 ürün Grid Kapandı değil. · Takip: abc123');
    expect(toast.success).not.toHaveBeenCalled();
    expect(grid.notifyGridUpdated).not.toHaveBeenCalled();
  });

  it('202 dönerse başarı bildirimi ve yenileme yapılmaz', async () => {
    const { harness, c } = await kur();
    grid.sandikKapat.and.returnValue(of({ isSuccess: true, statusCode: 202, value: { statusCode: 202 } } as ApiResult<unknown>));
    await sandikSec(harness, c);
    const urunCagrisi = grid.getUrunler.calls.count();
    await c.sandigiKapat();
    expect(toast.info).toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
    expect(grid.notifyGridUpdated).not.toHaveBeenCalled();
    expect(grid.getUrunler.calls.count()).toBe(urunCagrisi);
  });

  it('Grid ürün durumu değişip liste yenilenince uygunluk yeniden sorulur', async () => {
    kapanis = { ...UYGUN, kapatilabilir: false, neden: '1 ürün Grid Kapandı değil.' };
    const { harness, c, kok } = await kur();
    await sandikSec(harness, c);
    expect(kok.querySelector('[data-sandik-kapat]')).toBeNull();
    const kapanisCagrisi = grid.sandikKapanisDurumu.calls.count();

    kapanis = { ...UYGUN };
    c.loadUrunler(false);
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(grid.sandikKapanisDurumu.calls.count()).toBe(kapanisCagrisi + 1);
    expect(kok.querySelector('[data-sandik-kapat]')).not.toBeNull();
  });

  it('kapatma başarılıysa uygunluk tek kez yeniden sorulur; eski "kapatılabilir" kararı düğmeyi göstermez', async () => {
    const { harness, c, kok } = await kur();
    grid.sandikKapat.and.returnValue(of({ isSuccess: true, value: { message: 'İşlem başarılı.' } }));
    await sandikSec(harness, c);
    const kapanisCagrisi = grid.sandikKapanisDurumu.calls.count();
    grid.sandikKapanisDurumu.and.returnValue(NEVER);

    await c.sandigiKapat();
    await tamamla(harness);

    expect(grid.sandikKapanisDurumu.calls.count()).toBe(kapanisCagrisi + 1);
    expect(kok.querySelector('[data-sandik-kapat]')).toBeNull();
    expect(kok.querySelector('[data-sandik-kapanis]')).toBeNull();
  });

  it('kapatma reddedilirse eski karar silinir; liste yenilenir ve uygunluk yeniden sorulur', async () => {
    const { harness, c, kok } = await kur();
    grid.sandikKapat.and.returnValue(of({ isSuccess: false, error: 'Çakışma.', statusCode: 409 } as ApiResult<unknown>));
    await sandikSec(harness, c);
    const kapanisCagrisi = grid.sandikKapanisDurumu.calls.count();
    grid.sandikKapanisDurumu.and.returnValue(NEVER);

    await c.sandigiKapat();
    await tamamla(harness);

    expect(grid.sandikKapanisDurumu.calls.count()).toBe(kapanisCagrisi + 1);
    expect(kok.querySelector('[data-sandik-kapat]')).toBeNull();
  });

  it('202 dönerse eski "kapatılabilir" kararı düğmeyi göstermez', async () => {
    const { harness, c, kok } = await kur();
    grid.sandikKapat.and.returnValue(of({ isSuccess: true, statusCode: 202, value: { statusCode: 202 } } as ApiResult<unknown>));
    await sandikSec(harness, c);
    await c.sandigiKapat();
    await tamamla(harness);
    expect(kok.querySelector('[data-sandik-kapat]')).toBeNull();
  });

  it('ürün satırı yerelde güncellenince uygunluk yeniden sorulmaz', async () => {
    const { harness, c } = await kur();
    await sandikSec(harness, c);
    const kapanisCagrisi = grid.sandikKapanisDurumu.calls.count();
    c.urunler.update(list => list.map(u => ({ ...u, urunBilgisi: 'SN: 1' })));
    await tamamla(harness);
    expect(grid.sandikKapanisDurumu.calls.count()).toBe(kapanisCagrisi);
  });

  it('sandık listesi yeniden yüklenince aynı sandık için uygunluk tekrar sorulmaz', async () => {
    const { harness, c } = await kur();
    await sandikSec(harness, c);
    const kapanisCagrisi = grid.sandikKapanisDurumu.calls.count();
    c.loadSandiklar();
    await tamamla(harness);
    expect(grid.sandikKapanisDurumu.calls.count()).toBe(kapanisCagrisi);
  });

  it('uygunluk sorgusu hata verirse (403 dışı) kısa bilgi gösterilir, düğme yoktur', async () => {
    const { harness, c, kok } = await kur();
    grid.sandikKapanisDurumu.and.returnValue(of({ isSuccess: false, error: 'Sunucu hatası.', statusCode: 500 }));
    await sandikSec(harness, c);
    const serit = kok.querySelector('[data-sandik-kapanis]')!;
    expect(serit.getAttribute('data-ton')).toBe('engel');
    expect(serit.textContent).toContain('GRID_SANDIK_KAPANIS.DURUM_ALINAMADI');
    expect(serit.textContent).toContain('Sandık 4');
    expect(kok.querySelector('[data-sandik-kapat]')).toBeNull();
  });

  it('uygunluk sorgusu 403 dönerse şerit gizli kalır', async () => {
    const { harness, c, kok } = await kur();
    grid.sandikKapanisDurumu.and.returnValue(of({ isSuccess: false, error: 'Yetkiniz yok.', statusCode: 403 }));
    await sandikSec(harness, c);
    expect(kok.querySelector('[data-sandik-kapanis]')).toBeNull();
    expect(kok.querySelector('[role="status"][aria-live="polite"]')).not.toBeNull();
  });

  it('geç gelen eski sandık yanıtı yeni sandığın kararını ezmez', async () => {
    const { harness, c, kok } = await kur();
    const yanitA = new Subject<ApiResult<GridSandikKapanisDurumuDto>>();
    const yanitB = new Subject<ApiResult<GridSandikKapanisDurumuDto>>();
    grid.sandikKapanisDurumu.and.callFake((_p: number, sandikId: number) => (sandikId === 30 ? yanitA : yanitB));
    await sandikSec(harness, c, '4');
    await sandikSec(harness, c, '5');

    yanitB.next({ isSuccess: true, value: { sandikId: 31, sandikNo: '5', durumId: SandikDurum.Hazirlaniyor, kapatilabilir: false, neden: 'B nedeni' } });
    yanitA.next({ isSuccess: true, value: { ...UYGUN } });
    await tamamla(harness);

    expect(c.kapanisDurumu()?.sandikId).toBe(31);
    expect(kok.querySelector('[data-sandik-kapanis-neden]')!.textContent).toContain('B nedeni');
    expect(kok.querySelector('[data-sandik-kapat]')).toBeNull();
  });

  it('sandık numarası onay penceresine kaçışlı (düz metin) girer', async () => {
    const kotu = '<script>alert(1)</script>';
    sandiklar = [{ ...SANDIKLAR[0], sandikNo: kotu }];
    kapanis = { ...UYGUN, sandikNo: kotu };
    const { harness, c } = await kur();
    await sandikSec(harness, c, kotu);
    await c.sandigiKapat();
    const mesaj = confirm.ask.calls.mostRecent().args[0].message;
    expect(mesaj).not.toContain('<script>');
    expect(mesaj).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });
});
