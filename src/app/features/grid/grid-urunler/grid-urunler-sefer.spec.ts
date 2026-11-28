import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { NEVER, Observable, Subject, of } from 'rxjs';
import { GridDurum, GridSevkDurum, ProjeTipi, UcKDurum } from '../../../core/constants/enums';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { ConfirmService } from '../../../core/services/confirm.service';
import { GridSeferService } from '../../../core/services/grid-sefer.service';
import { GridService } from '../../../core/services/grid.service';
import { PdfService } from '../../../core/services/pdf.service';
import { PermissionService } from '../../../core/services/permission.service';
import { ProjeService } from '../../../core/services/proje.service';
import { SandikService } from '../../../core/services/sandik.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import {
  ApiResult,
  GridDurumGuncelleDto,
  GridSeferSecenegi,
  GridSevkKaydiDurum,
  GridTopluSevkDto,
  GridUrunDto,
} from '../../../shared/models/index';
import { GridUrunlerComponent } from './grid-urunler.component';

/** Rozet bağlantısının hedefi; gerçek sefer detayı yüklenmez. */
@Component({ standalone: true, template: '' })
class SahteSeferDetayi {}

const SEFER: GridSeferSecenegi = { id: 45, seferNo: 'GS-2026-000045', aracPlaka: '34 ABC 123', soforAdSoyad: 'Ayşe Örnek', kalemSayisi: 1 };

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
  { ad: 'normal', yol: '/grid/699', path: 'grid/:projeId', menuKod: YETKI.SANDIK.GRID_MODULU, projeTipi: ProjeTipi.Normal },
  { ad: 'saha', yol: '/saha-yonetimi/grid/699', path: 'saha-yonetimi/grid/:projeId', menuKod: YETKI.SAHA.GRID_MODULU, projeTipi: ProjeTipi.Saha },
  { ad: 'yedek', yol: '/yedek-yonetimi/grid/699', path: 'yedek-yonetimi/grid/:projeId', menuKod: YETKI.YEDEK.GRID_MODULU, projeTipi: ProjeTipi.Yedek },
];

describe('Grid ürünler: sevkte sefer (araç) seçimi', () => {
  let grid: {
    getUrunler: jasmine.Spy; durumGuncelle: jasmine.Spy; topluSevk: jasmine.Spy; notifyGridUpdated: jasmine.Spy;
    gridGuncellendi$: Observable<void>;
  };
  let seferApi: jasmine.SpyObj<GridSeferService>;
  let toast: jasmine.SpyObj<ToastService>;
  let hatirlanan: number | null;
  let satirlar: GridUrunDto[];

  async function kur(baglam = BAGLAMLAR[0], seferler: GridSeferSecenegi[] = [SEFER], seferOkuma = true) {
    grid = {
      getUrunler: jasmine.createSpy('getUrunler').and.callFake(() => of({ isSuccess: true, value: satirlar })),
      durumGuncelle: jasmine.createSpy('durumGuncelle').and.returnValue(NEVER),
      topluSevk: jasmine.createSpy('topluSevk').and.returnValue(NEVER),
      notifyGridUpdated: jasmine.createSpy('notifyGridUpdated'),
      gridGuncellendi$: new Subject<void>(),
    };
    seferApi = jasmine.createSpyObj<GridSeferService>('GridSeferService', ['acikSeferler', 'sonSeciliSefer', 'sonSeciliSeferiKaydet']);
    seferApi.acikSeferler.and.returnValue(of({ isSuccess: true, value: seferler }));
    seferApi.sonSeciliSefer.and.callFake(() => hatirlanan);
    seferApi.sonSeciliSeferiKaydet.and.callFake((id) => (hatirlanan = id));
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'info', 'warning']);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: baglam.path, component: GridUrunlerComponent, data: { menuKod: baglam.menuKod, projeTipi: baglam.projeTipi } },
          { path: 'grid-seferleri/:id', component: SahteSeferDetayi },
        ]),
        { provide: GridService, useValue: grid },
        { provide: GridSeferService, useValue: seferApi },
        { provide: SandikService, useValue: { getSandiklar: () => of({ isSuccess: true, value: [] }) } },
        { provide: ProjeService, useValue: { getProjeDropdownListesi: () => of({ isSuccess: true, value: [] }) } },
        { provide: PdfService, useValue: {} },
        { provide: ConfirmService, useValue: jasmine.createSpyObj('ConfirmService', ['ask']) },
        { provide: ToastService, useValue: toast },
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
    const c = await harness.navigateByUrl(baglam.yol, GridUrunlerComponent);
    harness.detectChanges();
    return { harness, c, kok: harness.routeNativeElement as HTMLElement };
  }

  const seferSec = (kok: HTMLElement, deger: string) => {
    const kutu = kok.querySelector<HTMLSelectElement>('[data-sefer-sec]')!;
    kutu.value = deger;
    kutu.dispatchEvent(new Event('change'));
  };
  const sonGovde = <T>(spy: jasmine.Spy): T => spy.calls.mostRecent().args[0] as T;

  beforeEach(() => {
    hatirlanan = null;
    satirlar = [urun()];
  });

  /** Paneli açar, Tam Geldi + Sevk Edildi seçer (sevk miktarı otomatik dolar). */
  async function sevkPaneli(baglam = BAGLAMLAR[0]) {
    const ortam = await kur(baglam);
    ortam.c.openPanel(satirlar[0]);
    ortam.c.onDurumChange('Tam Geldi');
    ortam.c.onSevkDurumChange('Sevk Edildi');
    ortam.harness.detectChanges();
    return ortam;
  }

  for (const baglam of BAGLAMLAR) {
    it(`${baglam.ad} rotasında sefer seçilmezse tekil sevk gövdesinde gridSeferiId alanı hiç yoktur`, async () => {
      const { c, kok } = await sevkPaneli(baglam);
      expect(kok.querySelector('[data-sefer-secimi]')).withContext('Sevk Edildi seçiliyken seçim görünür').not.toBeNull();
      c.savePanel();
      const govde = sonGovde<GridDurumGuncelleDto>(grid.durumGuncelle);
      expect('gridSeferiId' in govde).toBeFalse();
      expect(govde).toEqual(jasmine.objectContaining({
        cekiSatiriId: 501, projeId: 699, yeniDurumId: GridDurum.TamGeldi, gridSevkDurumuId: GridSevkDurum.SevkEdildi, sevkMiktari: 3,
      }));
    });

    it(`${baglam.ad} rotasında seçilen sefer tekil sevk gövdesine gridSeferiId olarak eklenir; tekil seçim hatırlanmaz`, async () => {
      const { c, kok } = await sevkPaneli(baglam);
      seferSec(kok, '45');
      c.savePanel();
      expect(sonGovde<GridDurumGuncelleDto>(grid.durumGuncelle).gridSeferiId).toBe(45);
      expect(seferApi.sonSeciliSeferiKaydet).not.toHaveBeenCalled();
    });
  }

  it('tekil panelde hatırlanan sefer önerilmez: seçim "Seçilmedi" başlar', async () => {
    hatirlanan = 45;
    const { c, kok } = await sevkPaneli();
    expect(c.panelSeferiId()).toBeNull();
    expect(kok.querySelector<HTMLSelectElement>('[data-sefer-sec]')!.value).toBe('');
    expect(seferApi.sonSeciliSefer).not.toHaveBeenCalled();
  });

  it('panel her açılışta "Seçilmedi" başlar; zaten Sevk Edildi satırda yalnız açıklama değişikliği gridSeferiId taşımaz', async () => {
    satirlar = [urun({
      gridDurumuId: GridDurum.TamGeldi, gridDurumuMetni: 'Tam Geldi', gridGelenAdet: 3, gridSevkDurumuId: GridSevkDurum.SevkEdildi,
      gridSevkDurumuMetni: 'Sevk Edildi', gridSevkMiktari: 3,
    })];
    const { harness, c, kok } = await kur();
    c.openPanel(satirlar[0]);
    harness.detectChanges();
    seferSec(kok, '45');
    expect(c.panelSeferiId()).toBe(45);
    c.closePanel();
    harness.detectChanges();

    c.openPanel(satirlar[0]);
    harness.detectChanges();
    expect(c.panelSeferiId()).withContext('önceki açılıştaki seçim taşınmaz').toBeNull();
    expect(kok.querySelector('[data-sefer-secimi]')).withContext('satır Sevk Edildi: seçim görünür').not.toBeNull();
    c.panelAciklama.set('İrsaliye 123');
    c.savePanel();
    const govde = sonGovde<GridDurumGuncelleDto>(grid.durumGuncelle);
    expect('gridSeferiId' in govde).toBeFalse();
    expect(govde).toEqual(jasmine.objectContaining({ sevkMiktari: 3, aciklama: 'İrsaliye 123' }));
  });

  it('sefer seçimi yalnız "Sevk Edildi" seçiliyken görünür; başka sevk durumuna geçilince gönderilmez', async () => {
    const { harness, c, kok } = await sevkPaneli();
    seferSec(kok, '45');
    c.onSevkDurumChange('Bekliyor');
    c.panelSevkAdet.set(0);
    harness.detectChanges();
    expect(kok.querySelector('[data-sefer-secimi]')).toBeNull();
    c.savePanel();
    expect('gridSeferiId' in sonGovde<GridDurumGuncelleDto>(grid.durumGuncelle)).toBeFalse();
  });

  it('tekil paneldeki açıklama yer tutucusu nötrdür (araç ayrı seçilir)', async () => {
    const { kok } = await sevkPaneli();
    expect(kok.querySelector<HTMLTextAreaElement>('.detail-panel textarea')!.placeholder).toBe('Not (isteğe bağlı)');
  });

  it('panel Sevk Edildi olmadan (ör. yalnız Gelmedi) açılınca seçim hiç çizilmez', async () => {
    const { harness, c, kok } = await kur();
    c.openPanel(satirlar[0]);
    c.onDurumChange('Gelmedi');
    harness.detectChanges();
    expect(kok.querySelector('[data-sefer-secimi]')).toBeNull();
    expect(seferApi.acikSeferler).not.toHaveBeenCalled();
  });

  it('seferli tekil sevk 409 dönerse sunucu mesajı gösterilir ve açık sefer listesi yenilenir', async () => {
    const { harness, c, kok } = await sevkPaneli();
    seferSec(kok, '45');
    grid.durumGuncelle.and.returnValue(of<ApiResult<unknown>>({
      isSuccess: false, statusCode: 409, error: 'Sefer yola çıkmış ya da iptal edilmiş; sevk eklenemez.',
    }));
    seferApi.acikSeferler.and.returnValue(of({ isSuccess: true, value: [] }));
    const oncekiCagri = seferApi.acikSeferler.calls.count();
    c.savePanel();
    harness.detectChanges();
    expect(toast.error).toHaveBeenCalledWith('Sefer yola çıkmış ya da iptal edilmiş; sevk eklenemez.');
    expect(seferApi.acikSeferler.calls.count()).toBe(oncekiCagri + 1);
    expect(c.panelSeferiId()).withContext('artık açık olmayan sefer seçimden düşer').toBeNull();
    expect(c.showPanel()).withContext('panel açık kalır').toBeTrue();
  });

  it('sefersiz tekil sevk hatası açık sefer listesini yenilemez (bugünkü akış)', async () => {
    const { c } = await sevkPaneli();
    grid.durumGuncelle.and.returnValue(of<ApiResult<unknown>>({ isSuccess: false, statusCode: 409, error: 'Çakışma' }));
    const oncekiCagri = seferApi.acikSeferler.calls.count();
    c.savePanel();
    expect(seferApi.acikSeferler.calls.count()).toBe(oncekiCagri);
  });

  describe('toplu sevk penceresi', () => {
    async function topluPencere(baglam = BAGLAMLAR[0]) {
      satirlar = [urun({ gridDurumuId: GridDurum.TamGeldi, gridDurumuMetni: 'Tam Geldi', gridGelenAdet: 3 }),
        urun({ cekiSatiriId: 502, sandikIcerikId: 9002, siraNo: 2, barkodNo: 'BRK-502', gridDurumuId: GridDurum.TamGeldi,
          gridDurumuMetni: 'Tam Geldi', gridGelenAdet: 3 })];
      const ortam = await kur(baglam);
      ortam.c.selectedRowKeys.set(new Set(satirlar.map((u) => ortam.c.getRowKey(u))));
      ortam.c.openTopluSevk();
      ortam.harness.detectChanges();
      return ortam;
    }

    for (const baglam of BAGLAMLAR) {
      it(`${baglam.ad} rotasında sefer seçilmezse toplu sevk gövdesi bugünkü gibidir (gridSeferiId yok)`, async () => {
        const { c, kok } = await topluPencere(baglam);
        expect(kok.querySelector('.toplu-sevk-modal [data-sefer-secimi]')).not.toBeNull();
        c.confirmTopluSevk();
        const govde = sonGovde<GridTopluSevkDto>(grid.topluSevk);
        expect(govde).toEqual({ projeId: 699, cekiSatiriIdler: [501, 502], aciklama: undefined });
        expect('gridSeferiId' in govde).toBeFalse();
      });
    }

    it('seçilen sefer toplu sevk gövdesine eklenir ve hatırlanır', async () => {
      const { c, kok } = await topluPencere();
      seferSec(kok, '45');
      c.confirmTopluSevk();
      expect(sonGovde<GridTopluSevkDto>(grid.topluSevk).gridSeferiId).toBe(45);
      expect(hatirlanan).toBe(45);
    });

    it('toplu sevkte son seçilen (hâlâ açık) sefer önerilir', async () => {
      hatirlanan = 45;
      const { c, kok } = await topluPencere();
      expect(c.topluSevkSeferiId()).toBe(45);
      expect(kok.querySelector<HTMLSelectElement>('.toplu-sevk-modal [data-sefer-sec]')!.value).toBe('45');
    });

    it('açık sefer listesi 403 dönerse seçim hiç görünmez ve gövdede gridSeferiId olmaz', async () => {
      satirlar = [urun({ gridDurumuId: GridDurum.TamGeldi, gridDurumuMetni: 'Tam Geldi', gridGelenAdet: 3 })];
      const ortam = await kur(BAGLAMLAR[0], []);
      seferApi.acikSeferler.and.returnValue(of({ isSuccess: false, statusCode: 403, error: 'Yetkiniz yok.' }));
      hatirlanan = 45;
      ortam.c.selectedRowKeys.set(new Set([ortam.c.getRowKey(satirlar[0])]));
      ortam.c.openTopluSevk();
      ortam.harness.detectChanges();
      expect(ortam.kok.querySelector('[data-sefer-secimi]')).toBeNull();
      ortam.c.confirmTopluSevk();
      expect('gridSeferiId' in sonGovde<GridTopluSevkDto>(grid.topluSevk)).toBeFalse();
    });

    it('not kutusunun yer tutucusu nötrdür (araç ayrı seçilir)', async () => {
      const { kok } = await topluPencere();
      const not = kok.querySelector<HTMLTextAreaElement>('.toplu-sevk-modal textarea')!;
      expect(not.placeholder).toBe('Not (isteğe bağlı)');
    });

    it('seferli toplu sevk 404 dönerse mesaj gösterilir ve açık sefer listesi yenilenir', async () => {
      const { c, kok } = await topluPencere();
      seferSec(kok, '45');
      grid.topluSevk.and.returnValue(of<ApiResult<unknown>>({ isSuccess: false, statusCode: 404, error: 'Sefer bulunamadı.' }));
      const oncekiCagri = seferApi.acikSeferler.calls.count();
      c.confirmTopluSevk();
      expect(toast.error).toHaveBeenCalledWith('Sefer bulunamadı.');
      expect(seferApi.acikSeferler.calls.count()).toBe(oncekiCagri + 1);
    });
  });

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
