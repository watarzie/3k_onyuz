import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { NEVER, Observable, Subject, of } from 'rxjs';
import { GridDurum, GridSevkDurum, ProjeTipi, UcKDurum } from '../../../core/constants/enums';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { ConfirmService } from '../../../core/services/confirm.service';
import { GridService } from '../../../core/services/grid.service';
import { PdfService } from '../../../core/services/pdf.service';
import { PermissionService } from '../../../core/services/permission.service';
import { ProjeService } from '../../../core/services/proje.service';
import { SandikService } from '../../../core/services/sandik.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { GridDurumGuncelleDto, GridSevkKaydiDurum, GridTopluSevkDto, GridUrunDto } from '../../../shared/models/index';
import { GridUrunlerComponent } from './grid-urunler.component';

/** Rozet bağlantısının hedefi; gerçek sefer detayı yüklenmez. */
@Component({ standalone: true, template: '' })
class SahteSeferDetayi {}

/** Grid'de bekleyen, kilitsiz bir satır (sentetik). */
function urun(degerler: Partial<GridUrunDto> = {}): GridUrunDto {
  return {
    cekiSatiriId: 501, sandikIcerikId: 9001, sandikId: 30, siraNo: 1, barkodNo: 'BRK-501', olcuResmiPozNo: 'P1',
    aciklama: 'Radyatör', istenenAdet: 3, anaIstenenAdet: 3, sandikMiktari: 3, birimId: 1, birim: 'Adet', sandikNo: '4',
    sandikSevkEdildiMi: false, gridDurumuId: GridDurum.Bekliyor, gridDurumuMetni: 'Bekliyor', gridGelenAdet: 0,
    trafoSevkAdet: 0, gridSevkDurumuId: GridSevkDurum.Bekliyor, gridSevkDurumuMetni: 'Bekliyor', yenidenSevkGerekliAdet: 0,
    gridEksikMiktar: 3, stokKarsilanan: 0, projeKarsilanan: 0, projeGonderilen: 0, netKullanilabilir: 0,
    tedarikciKarsilanan: 0, eksikMiktar: 3, kalanMiktar: 3, ucKDurumuId: UcKDurum.Bekliyor, ucKDurumuMetni: 'Bekliyor',
    gelenMiktar: 0, geriGonderilenMiktar: 0, genelDurumId: 1, genelDurumMetni: 'Bekliyor', sahaTamamlamalari: [],
    aktifSevkSeferleri: [],
    ...degerler,
  } as GridUrunDto;
}

/** Normal, saha ve yedek Grid rotaları: ekran üçünde de aynı bileşendir. */
const BAGLAMLAR = [
  { ad: 'normal', yol: '/grid/699?gorunum=liste', path: 'grid/:projeId', menuKod: YETKI.SANDIK.GRID_MODULU, projeTipi: ProjeTipi.Normal },
  { ad: 'saha', yol: '/saha-yonetimi/grid/699?gorunum=liste', path: 'saha-yonetimi/grid/:projeId', menuKod: YETKI.SAHA.GRID_MODULU, projeTipi: ProjeTipi.Saha },
  { ad: 'yedek', yol: '/yedek-yonetimi/grid/699?gorunum=liste', path: 'yedek-yonetimi/grid/:projeId', menuKod: YETKI.YEDEK.GRID_MODULU, projeTipi: ProjeTipi.Yedek },
];

/** Faz 2 öncesi (sefer seçimi eklenmeden önceki) tekil sevk gövdesinin alanları. */
const TEKIL_SEVK_ALANLARI = [
  'aciklama', 'cekiSatiriId', 'gridGelenAdet', 'gridSevkDurumuId', 'projeId', 'sevkMiktari', 'trafoSevkAdet', 'yeniDurumId',
];

/**
 * Faz 5: irsaliye Grid Sahası'nda oluşturulur. Grid ürünler ekranındaki "Sevk Edildi" (tekil/toplu) bugünkü gibi kalır ve
 * irsaliyesiz sevk yazar; Faz 2/3'te eklenen sefer seçimi, Yolda onayı ve "seçim düştü" notu kaldırıldı. Satırdaki sefer
 * rozeti kalır.
 */
describe('Grid ürünler: sevk gövdeleri (sefer seçimi yok) ve sefer rozeti', () => {
  let grid: {
    getUrunler: jasmine.Spy; durumGuncelle: jasmine.Spy; topluSevk: jasmine.Spy; notifyGridUpdated: jasmine.Spy;
    gridGuncellendi$: Observable<void>;
  };
  let confirm: jasmine.SpyObj<ConfirmService>;
  let satirlar: GridUrunDto[];

  async function kur(baglam = BAGLAMLAR[0]) {
    grid = {
      getUrunler: jasmine.createSpy('getUrunler').and.callFake(() => of({ isSuccess: true, value: satirlar })),
      durumGuncelle: jasmine.createSpy('durumGuncelle').and.returnValue(NEVER),
      topluSevk: jasmine.createSpy('topluSevk').and.returnValue(NEVER),
      notifyGridUpdated: jasmine.createSpy('notifyGridUpdated'),
      gridGuncellendi$: new Subject<void>(),
    };
    confirm = jasmine.createSpyObj<ConfirmService>('ConfirmService', ['ask']);
    confirm.ask.and.resolveTo(true);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: baglam.path, component: GridUrunlerComponent, data: { menuKod: baglam.menuKod, projeTipi: baglam.projeTipi } },
          { path: 'grid-seferleri/:id', component: SahteSeferDetayi },
        ]),
        { provide: GridService, useValue: grid },
        { provide: SandikService, useValue: { getSandiklar: () => of({ isSuccess: true, value: [] }) } },
        { provide: ProjeService, useValue: { getProjeDropdownListesi: () => of({ isSuccess: true, value: [] }) } },
        { provide: PdfService, useValue: {} },
        { provide: ConfirmService, useValue: confirm },
        { provide: ToastService, useValue: jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'info', 'warning']) },
        {
          provide: PermissionService,
          useValue: {
            loaded: () => true,
            isReadOnly: () => false,
            canWrite: (kod: string) => kod === baglam.menuKod,
            hasAccess: (kod: string) => kod === baglam.menuKod || kod === YETKI.GRID_NAKLIYE.GRID_SEFERLERI,
          },
        },
        { provide: TranslationService, useValue: { currentLang: signal('tr'), translate: (a: string) => a } },
      ],
    });
    const harness = await RouterTestingHarness.create();
    const c = await harness.navigateByUrl(baglam.yol, GridUrunlerComponent);
    harness.detectChanges();
    return { harness, c, kok: harness.routeNativeElement as HTMLElement };
  }

  const sonGovde = <T>(spy: jasmine.Spy): T => spy.calls.mostRecent().args[0] as T;

  beforeEach(() => (satirlar = [urun()]));

  for (const baglam of BAGLAMLAR) {
    it(`${baglam.ad} rotasında tekil sevk gövdesi Faz 2 öncesiyle aynıdır; sefer seçimi ve Yolda onayı yoktur`, async () => {
      const { harness, c, kok } = await kur(baglam);
      c.openPanel(satirlar[0]);
      c.onDurumChange('Tam Geldi');
      c.onSevkDurumChange('Sevk Edildi');
      harness.detectChanges();
      expect(kok.querySelector('app-grid-sefer-secimi, [data-sefer-secimi], [data-sefer-sec]')).toBeNull();
      c.savePanel();
      const govde = sonGovde<GridDurumGuncelleDto>(grid.durumGuncelle);
      expect(Object.keys(govde).sort()).toEqual(TEKIL_SEVK_ALANLARI);
      expect(govde).toEqual(jasmine.objectContaining({
        cekiSatiriId: 501, projeId: 699, yeniDurumId: GridDurum.TamGeldi, gridSevkDurumuId: GridSevkDurum.SevkEdildi, sevkMiktari: 3,
      }));
      expect(confirm.ask).not.toHaveBeenCalled();
    });

    it(`${baglam.ad} rotasında toplu sevk gövdesi { projeId, cekiSatiriIdler, aciklama }; sefer seçimi yoktur`, async () => {
      satirlar = [urun({ gridDurumuId: GridDurum.TamGeldi, gridDurumuMetni: 'Tam Geldi', gridGelenAdet: 3 }),
        urun({ cekiSatiriId: 502, sandikIcerikId: 9002, siraNo: 2, barkodNo: 'BRK-502', gridDurumuId: GridDurum.TamGeldi,
          gridDurumuMetni: 'Tam Geldi', gridGelenAdet: 3 })];
      const { harness, c, kok } = await kur(baglam);
      c.selectedRowKeys.set(new Set(satirlar.map((u) => c.getRowKey(u))));
      c.openTopluSevk();
      harness.detectChanges();
      expect(kok.querySelector('.toplu-sevk-modal app-grid-sefer-secimi, .toplu-sevk-modal [data-sefer-secimi]')).toBeNull();
      c.confirmTopluSevk();
      expect(sonGovde<GridTopluSevkDto>(grid.topluSevk)).toEqual({ projeId: 699, cekiSatiriIdler: [501, 502], aciklama: undefined });
      expect(confirm.ask).not.toHaveBeenCalled();
    });
  }

  it('satırın Sevk Dur. hücresinde aktif sevk partisinin sefer rozeti görünür; rozete tıklamak paneli açmaz', async () => {
    satirlar = [urun({
      gridSevkDurumuId: GridSevkDurum.SevkEdildi, gridSevkDurumuMetni: 'Sevk Edildi', gridSevkMiktari: 6,
      aktifSevkSeferleri: [
        { seferId: 45, seferNo: 'GS-2026-000045', aracPlaka: '34 ABC 123', miktar: 4, teslimAlinanMiktar: 0, durum: GridSevkKaydiDurum.Yolda },
        { seferId: null, seferNo: null, aracPlaka: null, miktar: 2, teslimAlinanMiktar: 0, durum: GridSevkKaydiDurum.Yolda },
      ],
    })];
    const { harness, c, kok } = await kur();
    const rozetler = Array.from(kok.querySelectorAll('tbody tr .gsr__rozet')).map((r) => r.textContent?.trim());
    expect(rozetler).toEqual(['GS-2026-000045 · 34 ABC 123 · 4', 'GRID_SEFER.ARAC_SECILMEDI · 2']);
    kok.querySelector<HTMLAnchorElement>('tbody a.gsr__rozet')!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    harness.detectChanges();
    expect(c.showPanel()).toBeFalse();
  });
});
