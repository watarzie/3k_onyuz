import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Subject, of } from 'rxjs';
import { GridDurum, GridSevkDurum, ProjeTipi, UcKDurum } from '../../../core/constants/enums';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { ConfirmService } from '../../../core/services/confirm.service';
import { GridService } from '../../../core/services/grid.service';
import { PdfService } from '../../../core/services/pdf.service';
import { PermissionService } from '../../../core/services/permission.service';
import { ProjeService } from '../../../core/services/proje.service';
import { SandikService } from '../../../core/services/sandik.service';
import { StokService } from '../../../core/services/stok.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { UcKService } from '../../../core/services/uck.service';
import { GridSatirSeferi, GridSevkKaydiDurum, UcKUrunDto } from '../../../shared/models/index';
import { UcKUrunlerComponent } from './uck-urunler.component';

@Component({ standalone: true, template: '' })
class SahteSeferDetayi {}

/** 3K'da bekleyen, Grid'den sevk edilmiş satır (sentetik). */
function urun(degerler: Partial<UcKUrunDto> = {}): UcKUrunDto {
  return {
    cekiSatiriId: 601, sandikIcerikId: 7001, sandikId: 40, sahaTamamlamalari: [], siraNo: 1, barkodNo: 'BRK-601',
    aciklama: 'Pano', sandikNo: '7', sandikSevkEdildiMi: false, istenenAdet: 6, birimId: 1, birim: 'Adet',
    gridDurumuId: GridDurum.TamGeldi, gridDurumuMetni: 'Tam Geldi', gridGelenAdet: 6, trafoSevkAdet: 0,
    gridSevkDurumuId: GridSevkDurum.SevkEdildi, gridSevkDurumuMetni: 'Sevk Edildi', gridSevkMiktari: 6,
    ucKKarsilamaTipiId: UcKDurum.Bekliyor, ucKKarsilamaTipiMetni: 'Bekliyor', gelenMiktar: 0, karsilananMiktar: 0,
    hataliMiktar: 0, geriGonderilenMiktar: 0, stokKarsilanan: 0, projeKarsilanan: 0, projeGonderilen: 0,
    netKullanilabilir: 0, transferZinciriVar: false, transferZinciri: [], tedarikciKarsilanan: 0, eksikMiktar: 6, kalan: 6,
    kontrolUyari: '', genelDurumId: 1, genelDurumMetni: 'Bekliyor', isManuelEklenen: false,
    ...degerler,
  } as UcKUrunDto;
}

const SEFERLER: GridSatirSeferi[] = [
  { seferId: 45, seferNo: 'GS-2026-000045', aracPlaka: '34 ABC 123', miktar: 4, teslimAlinanMiktar: 0, durum: GridSevkKaydiDurum.Yolda },
  { seferId: null, seferNo: null, aracPlaka: null, miktar: 2, teslimAlinanMiktar: 0, durum: GridSevkKaydiDurum.Yolda },
];

const BAGLAMLAR = [
  { ad: 'normal', yol: '/uck/699/7', path: 'uck/:projeId/:sandikNo', menuKod: YETKI.SANDIK.UCK_MODULU, projeTipi: ProjeTipi.Normal },
  { ad: 'saha', yol: '/saha-yonetimi/uck/699/7', path: 'saha-yonetimi/uck/:projeId/:sandikNo', menuKod: YETKI.SAHA.UCK_MODULU, projeTipi: ProjeTipi.Saha },
  { ad: 'yedek', yol: '/yedek-yonetimi/uck/699/7', path: 'yedek-yonetimi/uck/:projeId/:sandikNo', menuKod: YETKI.YEDEK.UCK_MODULU, projeTipi: ProjeTipi.Yedek },
];

describe('3K ürünler: satırda Grid sefer rozeti', () => {
  async function kur(baglam: (typeof BAGLAMLAR)[number], satirlar: UcKUrunDto[], seferOkuma = true) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: baglam.path, component: UcKUrunlerComponent, data: { menuKod: baglam.menuKod, projeTipi: baglam.projeTipi } },
          { path: 'grid-seferleri/:id', component: SahteSeferDetayi },
        ]),
        { provide: UcKService, useValue: { getUrunler: () => of({ isSuccess: true, value: satirlar }), uckGuncellendi$: new Subject<void>() } },
        { provide: GridService, useValue: { gridGuncellendi$: new Subject<void>() } },
        { provide: StokService, useValue: { stokListesiGuncellendi$: new Subject<void>() } },
        { provide: ProjeService, useValue: { getProjeDropdownListesi: () => of({ isSuccess: true, value: [] }) } },
        { provide: SandikService, useValue: {} },
        { provide: PdfService, useValue: {} },
        { provide: ConfirmService, useValue: jasmine.createSpyObj('ConfirmService', ['ask']) },
        { provide: ToastService, useValue: jasmine.createSpyObj('ToastService', ['success', 'error', 'info', 'warning']) },
        {
          provide: PermissionService,
          useValue: {
            loaded: () => true,
            isReadOnly: () => false,
            canWrite: (kod: string) => kod === baglam.menuKod,
            hasAccess: (kod: string) => kod === baglam.menuKod || (seferOkuma && kod === YETKI.GRID_NAKLIYE.GRID_SEFERLERI),
          },
        },
        { provide: TranslationService, useValue: { currentLang: signal('tr'), translate: (a: string) => a } },
      ],
    });
    const harness = await RouterTestingHarness.create();
    const c = await harness.navigateByUrl(baglam.yol, UcKUrunlerComponent);
    harness.detectChanges();
    return { harness, c, kok: harness.routeNativeElement as HTMLElement };
  }

  for (const baglam of BAGLAMLAR) {
    it(`${baglam.ad} rotasında Sevk Dur. hücresi aktif partinin seferlerini rozetle gösterir`, async () => {
      const { kok } = await kur(baglam, [urun({ aktifSevkSeferleri: SEFERLER })]);
      const rozetler = Array.from(kok.querySelectorAll('tbody tr .gsr__rozet')).map((r) => r.textContent?.trim());
      expect(rozetler).toEqual(['GS-2026-000045 · 34 ABC 123 · 4', 'GRID_SEFER.ARAC_SECILMEDI · 2']);
      expect(Array.from(kok.querySelectorAll<HTMLAnchorElement>('tbody a.gsr__rozet')).map((a) => a.getAttribute('href')))
        .toEqual(['/grid-seferleri/45']);
    });
  }

  it('grid-seferleri R yoksa rozet bağlantı değildir; kayıt yoksa rozet çizilmez', async () => {
    const { kok } = await kur(BAGLAMLAR[0], [
      urun({ aktifSevkSeferleri: SEFERLER }),
      urun({ cekiSatiriId: 602, sandikIcerikId: 7002, siraNo: 2, barkodNo: 'BRK-602', aktifSevkSeferleri: [] }),
    ], false);
    expect(kok.querySelector('tbody a.gsr__rozet')).toBeNull();
    const satirlar = Array.from(kok.querySelectorAll('tbody tr'));
    expect(satirlar.map((tr) => tr.querySelectorAll('.gsr__rozet').length)).toEqual([2, 0]);
  });

  it('rozete tıklamak 3K panelini açmaz', async () => {
    const { harness, c, kok } = await kur(BAGLAMLAR[0], [urun({ aktifSevkSeferleri: SEFERLER })]);
    kok.querySelector<HTMLAnchorElement>('tbody a.gsr__rozet')!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    harness.detectChanges();
    expect(c.showPanel()).toBeFalse();
  });
});
