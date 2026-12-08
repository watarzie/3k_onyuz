import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { UcKSandiklarComponent } from './uck-sandiklar.component';
import { SandikService } from '../../../core/services/sandik.service';
import { ProjeService } from '../../../core/services/proje.service';
import { LookupService } from '../../../core/services/lookup.service';
import { PdfService } from '../../../core/services/pdf.service';
import { PermissionService } from '../../../core/services/permission.service';
import { ConfirmService } from '../../../core/services/confirm.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { ProjeTipi, SandikDurum } from '../../../core/constants/enums';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { SandikDto } from '../../../shared/models';
import { GridService } from '../../../core/services/grid.service';

describe('3K sandık listesi: kalite onay geçmişi', () => {
  let sandikApi: jasmine.SpyObj<SandikService>;
  let izinler: Record<string, 'R' | 'W'>;

  const sandik = (id: number, durumId: number, ek: Partial<SandikDto> = {}): SandikDto => ({
    id, sandikNo: String(id), durumId,
    durumMetni: durumId === SandikDurum.Sevkedildi ? 'Sevkedildi' : durumId === SandikDurum.Hazir ? 'Kapandı' : 'Açık',
    depoLokasyonId: 1, depoLokasyonMetni: '3K', urunSayisi: 1, isManuelSandik: false, silinebilirMi: false,
    depodaSayilacakMi: true, kaliteOnayliMi: false, ...ek,
  });

  function kur(projeTipi = ProjeTipi.Normal, menuKod: string = YETKI.SANDIK.UCK_MODULU) {
    sandikApi = jasmine.createSpyObj<SandikService>('SandikService', [
      'getSandiklar', 'kaliteOnayGecmisi', 'kaliteKontrol',
    ]);
    sandikApi.getSandiklar.and.returnValue(of({
      isSuccess: true,
      value: [
        sandik(1, SandikDurum.Hazirlaniyor),
        sandik(2, SandikDurum.Hazir),
        sandik(4, SandikDurum.Sevkedildi, { kaliteOnayliMi: true, kaliteOnaylayanAdi: 'Ayşe' }),
      ],
    }));
    sandikApi.kaliteOnayGecmisi.and.callFake((id: number) => of({
      isSuccess: true,
      value: { sandikId: id, sandikNo: String(id), gecerliOnayVar: false, kayitlar: [] },
    }));
    sandikApi.kaliteKontrol.and.callFake((id: number) => of({
      isSuccess: true,
      value: {
        sandikId: id, sandikNo: String(id), gecerliOnayVar: false, kaliteDurumu: null,
        uygunSayisi: 0, uygunsuzSayisi: 0, toplamMadde: 5,
        maddeler: [1, 2, 3, 4, 5].map(no => ({
          tanimId: no, sira: no, baslik: `Madde ${no}`, aciklama: '', sonuc: null, uygunsuzlukAciklamasi: null,
          isaretleyenAdi: null, isaretTarihi: null,
        })),
      },
    }));

    TestBed.configureTestingModule({
      imports: [UcKSandiklarComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ projeId: '10' }), data: { menuKod, projeTipi } } },
        },
        { provide: SandikService, useValue: sandikApi },
        // 3K bağlamında Grid uçları çağrılmaz; bileşen GridService'i inject() ile alır.
        { provide: GridService, useValue: {} },
        {
          provide: ProjeService,
          useValue: {
            getProjeDropdownListesi: () => of({ isSuccess: true, value: [{ id: 10, projeNo: 'PA600-18', musteri: 'X' }] }),
          },
        },
        { provide: LookupService, useValue: { getLookups: () => of({}) } },
        { provide: PdfService, useValue: jasmine.createSpyObj('PdfService', ['uckSandikDurumPdf']) },
        {
          provide: PermissionService,
          useValue: {
            loaded: () => true,
            hasAccess: (kod: string) => !!izinler[kod],
            canWrite: (kod: string) => izinler[kod] === 'W',
          },
        },
        { provide: ConfirmService, useValue: jasmine.createSpyObj('ConfirmService', ['ask', 'askWithReason']) },
        { provide: ToastService, useValue: jasmine.createSpyObj('ToastService', ['success', 'error', 'info', 'warning']) },
      ],
    });
    TestBed.inject(TranslationService).switchLanguage('tr');
  }

  function render() {
    const fixture = TestBed.createComponent(UcKSandiklarComponent);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  function kart(el: HTMLElement, sandikNo: string): HTMLElement {
    const bulunan = Array.from(el.querySelectorAll<HTMLElement>('.sandik-card'))
      .find(k => k.querySelector('.sandik-no')?.textContent?.trim() === sandikNo);
    if (!bulunan) throw new Error(`Kart bulunamadı: ${sandikNo}`);
    return bulunan;
  }

  beforeEach(() => {
    izinler = { [YETKI.SANDIK.UCK_MODULU]: 'R' };
  });

  it('yalnız 3K görme izniyle her kartta (açık, onaysız kapalı, onaylı sevkli) kalite kutusu düğmedir; kalite W gerekmez',
    () => {
      kur();
      const { el } = render();
      for (const no of ['1', '2', '4']) {
        const dugme = kart(el, no).querySelector<HTMLButtonElement>('button[data-kalite-kontrol]');
        expect(dugme).withContext(`sandık ${no}`).not.toBeNull();
        expect(dugme!.getAttribute('aria-haspopup')).toBe('dialog');
        expect(dugme!.title).toContain('Kalite kontrolü: kontrol maddeleri ve onay geçmişi');
        // Kalite W yokken onay vurgusu yok.
        expect(dugme!.classList).not.toContain('is-vurgulu');
      }
      expect(kart(el, '2').querySelector('[data-kalite-kontrol]')!.textContent!.trim()).toBe('Kalite kontrol bekliyor');
      const onayli = kart(el, '4').querySelector<HTMLButtonElement>('[data-kalite-kontrol]')!;
      expect(onayli.textContent!.trim()).toBe('Kontrol edildi');
      expect(onayli.title).toBe('Kalite onayı: Ayşe · Kalite kontrolü: kontrol maddeleri ve onay geçmişi');
      expect(el.querySelector('.card-kalite-btn, .card-kalite-kaldir, .card-kalite-gecmis')).toBeNull();
      expect(el.querySelector('.card-kalite-rozeti, .sandik-card app-kalite-rozeti')).toBeNull();
    });

  it('kalite W ve malzeme izniyle satırda yalnız Kalite Kontrol düğmesi (malzeme Sandık Özellikleri penceresinden girilir)', () => {
    izinler = {
      [YETKI.SANDIK.UCK_MODULU]: 'R', [YETKI.SANDIK.KALITE_ONAYI]: 'W', [YETKI.SANDIK.MALZEME_KULLANIMI]: 'R',
    };
    kur();
    const { el } = render();
    expect(kart(el, '2').querySelector('[data-kalite-kontrol]')!.classList).toContain('is-vurgulu');
    expect(kart(el, '4').querySelectorAll('[data-kalite-kutu]').length).toBe(1);
    const sira = Array.from(kart(el, '4').querySelector('[data-kalite-kutu]')!.children).map(c => c.classList[0]);
    expect(sira).toEqual(['kk-metin', 'kk-ikon']);
  });

  it('ekranın tip izni yoksa geçmiş bölümü yok (sunucu 3K/Sandıklar R ister); onaycı yine girer', () => {
    izinler = { [YETKI.SANDIK.KALITE_ONAYI]: 'W' };
    kur();
    const { fixture, el } = render();
    kart(el, '2').querySelector<HTMLButtonElement>('[data-kalite-kontrol]')!.click();
    fixture.detectChanges();
    const secenekler = Array.from(
      el.querySelectorAll<HTMLButtonElement>('app-sandik-kalite-kontrol-penceresi .kk-madde .kk-sonuc__secenek'));
    expect(secenekler.length).toBe(10);
    expect(secenekler.some(k => k.disabled)).toBeFalse();
    expect(el.querySelector('app-sandik-kalite-kontrol-penceresi .kk-bolum--gecmis')).toBeNull();
    expect(sandikApi.kaliteOnayGecmisi).not.toHaveBeenCalled();
  });

  it('ne kalite W ne de tip izni varsa giriş yok; onaylı sandıkta "Kontrol edildi" düz bilgi olarak kalır', () => {
    izinler = {};
    kur();
    const { el } = render();
    expect(el.querySelector('[data-kalite-kontrol]')).toBeNull();
    expect(kart(el, '1').querySelector('[data-kalite-kutu]')).toBeNull();
    expect(kart(el, '2').querySelector('[data-kalite-kutu]')).toBeNull();
    const onayli = kart(el, '4').querySelector<HTMLElement>('[data-kalite-kutu]')!;
    expect(onayli.tagName).toBe('DIV');
    expect(onayli.textContent!.trim()).toBe('Kontrol edildi');
    expect(onayli.getAttribute('aria-haspopup')).toBeNull();
  });

  it('giriş sandık detayına gitmeden pencereyi açar, geçmişi (görüntüleyende açık) o sandık için yükler; Kapat kapatır',
    () => {
      kur();
      const { fixture, el } = render();
      const tikla = new MouseEvent('click', { cancelable: true, bubbles: true });
      kart(el, '2').querySelector<HTMLButtonElement>('[data-kalite-kontrol]')!.dispatchEvent(tikla);
      fixture.detectChanges();

      expect(tikla.defaultPrevented).toBeTrue();
      expect(sandikApi.kaliteOnayGecmisi).toHaveBeenCalledOnceWith(2);
      expect(el.querySelector('app-sandik-kalite-kontrol-penceresi #kalite-kontrol-aciklama')!.textContent)
        .toContain('Sandık 2');
      expect(el.querySelector('app-sandik-kalite-kontrol-penceresi .skg-bos')!.textContent)
        .toContain('Kalite onayı kaydı yok');

      el.querySelector<HTMLButtonElement>('.kk-kapat')!.click();
      return new Promise<void>(r => setTimeout(r)).then(() => {
        fixture.detectChanges();
        expect(el.querySelector('app-sandik-kalite-kontrol-penceresi')).toBeNull();
      });
    });

  it('saha ve yedek bağlamında tipin 3K modülü izniyle görünür', () => {
    izinler = { [YETKI.SAHA.UCK_MODULU]: 'R' };
    kur(ProjeTipi.Saha, YETKI.SAHA.UCK_MODULU);
    let { el } = render();
    expect(kart(el, '1').querySelector('[data-kalite-kontrol]')).not.toBeNull();

    TestBed.resetTestingModule();
    izinler = { [YETKI.YEDEK.UCK_MODULU]: 'R' };
    kur(ProjeTipi.Yedek, YETKI.YEDEK.UCK_MODULU);
    ({ el } = render());
    expect(kart(el, '1').querySelector('[data-kalite-kontrol]')).not.toBeNull();
  });
});
