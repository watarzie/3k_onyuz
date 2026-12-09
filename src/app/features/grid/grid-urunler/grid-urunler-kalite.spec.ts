import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Subject, of } from 'rxjs';
import { GridDurum, GridSevkDurum, ProjeTipi, SandikDurum, SandikKaliteDurumu } from '../../../core/constants/enums';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { ConfirmService } from '../../../core/services/confirm.service';
import { GridService } from '../../../core/services/grid.service';
import { PdfService } from '../../../core/services/pdf.service';
import { PermissionService } from '../../../core/services/permission.service';
import { ProjeService } from '../../../core/services/proje.service';
import { SandikService } from '../../../core/services/sandik.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { GridUrunDto, SandikDto, SandikKaliteKontrolDto } from '../../../shared/models/index';
import { GridUrunlerComponent } from './grid-urunler.component';

const URUN = {
  cekiSatiriId: 501, sandikIcerikId: 9001, sandikId: 40, siraNo: 1, barkodNo: 'BRK-501', aciklama: 'Radyatör',
  istenenAdet: 3, sandikMiktari: 3, birim: 'Adet', sandikNo: '1', sandikSevkEdildiMi: false,
  gridDurumuId: GridDurum.GridKapandi, gridDurumuMetni: 'Grid Kapandı', gridSevkDurumuId: GridSevkDurum.Bekliyor,
  sahaTamamlamalari: [], aktifSevkSeferleri: [],
} as unknown as GridUrunDto;

/** Grid'in kapattığı, onay bekleyen kapalı sandık. */
const SANDIKLAR = [
  { id: 40, sandikNo: '1', durumId: SandikDurum.Hazir, durumMetni: 'Kapandı', kaliteOnayliMi: false,
    gridKapattiMi: true, kaliteDurumu: SandikKaliteDurumu.OnayBekliyor },
] as SandikDto[];

const KONTROL: SandikKaliteKontrolDto = {
  sandikId: 40, sandikNo: '1', gecerliOnayVar: false, kaliteDurumu: SandikKaliteDurumu.OnayBekliyor,
  uygunSayisi: 0, uygunsuzSayisi: 0, toplamMadde: 1,
  maddeler: [{
    tanimId: 1, sira: 1, baslik: 'Mühür', aciklama: null, sonuc: null, uygunsuzlukAciklamasi: null,
    isaretleyenAdi: null, isaretTarihi: null,
  }],
};

const BAGLAMLAR = [
  { ad: 'normal', yol: '/grid/699', path: 'grid/:projeId', menuKod: YETKI.SANDIK.GRID_MODULU, projeTipi: ProjeTipi.Normal },
  { ad: 'saha', yol: '/saha-yonetimi/grid/699', path: 'saha-yonetimi/grid/:projeId', menuKod: YETKI.SAHA.GRID_MODULU, projeTipi: ProjeTipi.Saha },
  { ad: 'yedek', yol: '/yedek-yonetimi/grid/699', path: 'yedek-yonetimi/grid/:projeId', menuKod: YETKI.YEDEK.GRID_MODULU, projeTipi: ProjeTipi.Yedek },
];

/**
 * Grid sandık kartından kalite kontrolü (C-23), üç rota bağlamında: pencere Grid uçlarını rotadaki proje ile çağırır,
 * yazma tipin Grid R'si (rota menü kodu) ve grid-sandik-kalite-onayi W ile açılır, başarıdan sonra sandık listesi
 * yenilenir. Servisler sahtedir, HTTP çağrılmaz.
 */
describe('Grid ürünler: sandık kartından kalite kontrolü', () => {
  let grid: Record<string, jasmine.Spy | Subject<void>>;
  let getSandiklar: jasmine.Spy;
  let kaliteW: boolean;

  beforeEach(() => (kaliteW = true));

  async function kur(baglam: typeof BAGLAMLAR[number]) {
    getSandiklar = jasmine.createSpy('getSandiklar').and.callFake(() => of({ isSuccess: true, value: SANDIKLAR }));
    grid = {
      getUrunler: jasmine.createSpy('getUrunler').and.callFake(() => of({ isSuccess: true, value: [URUN] })),
      sandikKapanisDurumlari: jasmine.createSpy('sandikKapanisDurumlari').and.callFake(() => of({ isSuccess: true, value: [] })),
      sandikKapanisDurumu: jasmine.createSpy('sandikKapanisDurumu').and.callFake(() => of({ isSuccess: false })),
      sandikKaliteKontrol: jasmine.createSpy('sandikKaliteKontrol').and.callFake(() => of({ isSuccess: true, value: KONTROL })),
      sandikKaliteMaddesiIsaretle: jasmine.createSpy('sandikKaliteMaddesiIsaretle').and.callFake(() => of({
        isSuccess: true,
        value: { ...KONTROL, gecerliOnayVar: true, kaliteDurumu: SandikKaliteDurumu.Onaylandi, uygunSayisi: 1 },
      })),
      sandikKaliteOnayGecmisi: jasmine.createSpy('sandikKaliteOnayGecmisi').and.callFake(() => of({
        isSuccess: true, value: { sandikId: 40, sandikNo: '1', gecerliOnayVar: false, kayitlar: [] },
      })),
      notifyGridUpdated: jasmine.createSpy('notifyGridUpdated'),
      gridGuncellendi$: new Subject<void>(),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: baglam.path, component: GridUrunlerComponent, data: { menuKod: baglam.menuKod, projeTipi: baglam.projeTipi } },
        ]),
        { provide: GridService, useValue: grid },
        { provide: SandikService, useValue: { getSandiklar } },
        { provide: ProjeService, useValue: { getProjeDropdownListesi: () => of({ isSuccess: true, value: [] }) } },
        { provide: PdfService, useValue: {} },
        { provide: ConfirmService, useValue: jasmine.createSpyObj('ConfirmService', ['ask', 'askWithReason']) },
        { provide: ToastService, useValue: jasmine.createSpyObj('ToastService', ['success', 'error', 'info', 'warning']) },
        {
          provide: PermissionService,
          useValue: {
            loaded: () => true,
            isReadOnly: () => false,
            canWrite: (kod: string) => kod === baglam.menuKod || (kaliteW && kod === YETKI.SANDIK.GRID_SANDIK_KALITE_ONAYI),
            hasAccess: (kod: string) => kod === baglam.menuKod,
          },
        },
        { provide: TranslationService, useValue: { currentLang: signal('tr'), translate: (a: string) => a } },
      ],
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(`${baglam.yol}?gorunum=sandik`, GridUrunlerComponent);
    await tamamla(harness);
    return { harness, kok: harness.routeNativeElement as HTMLElement };
  }

  async function tamamla(harness: RouterTestingHarness) {
    harness.detectChanges();
    await new Promise(r => setTimeout(r));
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  for (const baglam of BAGLAMLAR) {
    it(`${baglam.ad} rotasında pencere Grid ucunu açar; sonuçtan sonra sandık listesi yenilenir`, async () => {
      const { harness, kok } = await kur(baglam);
      const dugme = kok.querySelector<HTMLButtonElement>('[data-sandik-no="1"] [data-kalite-kontrol]')!;
      expect(dugme.classList).toContain('is-vurgulu');
      dugme.click();
      await tamamla(harness);
      expect(grid['sandikKaliteKontrol']).toHaveBeenCalledOnceWith(699, 40);

      const sandikCagrisi = getSandiklar.calls.count();
      kok.querySelector<HTMLButtonElement>('#kk-madde-1-uygun')!.click();
      await tamamla(harness);
      expect(grid['sandikKaliteMaddesiIsaretle']).toHaveBeenCalledOnceWith(699, 40, { maddeTanimId: 1, sonuc: 1 });
      expect(getSandiklar.calls.count()).toBe(sandikCagrisi + 1);
    });
  }

  it('grid-sandik-kalite-onayi W yoksa düğme vurgusuz açılır, seçenekler kapalı', async () => {
    kaliteW = false;
    const { harness, kok } = await kur(BAGLAMLAR[1]);
    const dugme = kok.querySelector<HTMLButtonElement>('[data-sandik-no="1"] [data-kalite-kontrol]')!;
    expect(dugme.classList).not.toContain('is-vurgulu');
    dugme.click();
    await tamamla(harness);
    expect(kok.querySelector<HTMLButtonElement>('#kk-madde-1-uygun')!.disabled).toBeTrue();
    expect(kok.querySelector('.kk-neden')!.textContent).toContain('KALITE_KONTROL.NEDEN_YETKI');
  });
});
