import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse, HttpHeaders, HttpResponse } from '@angular/common/http';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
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

describe('3K sandık listesi: sandık malzemeleri ve malzeme raporu', () => {
  let sandikApi: jasmine.SpyObj<SandikService>;
  let pdf: jasmine.SpyObj<PdfService>;
  let toast: jasmine.SpyObj<ToastService>;
  let izinler: Record<string, 'R' | 'W'>;

  const sandik = (id: number, durumId: number, ek: Partial<SandikDto> = {}): SandikDto => ({
    id, sandikNo: String(id), durumId, durumMetni: durumId === SandikDurum.Sevkedildi ? 'Sevkedildi' : 'Kapandı',
    depoLokasyonId: 1, depoLokasyonMetni: '3K', urunSayisi: 1, isManuelSandik: false, silinebilirMi: false,
    depodaSayilacakMi: true, kaliteOnayliMi: false, ...ek,
  });

  function kur(projeTipi = ProjeTipi.Normal, menuKod: string = YETKI.SANDIK.UCK_MODULU) {
    sandikApi = jasmine.createSpyObj<SandikService>('SandikService', ['getSandiklar', 'getMalzemeler', 'malzemeAdlari']);
    sandikApi.getSandiklar.and.returnValue(of({
      isSuccess: true,
      value: [sandik(2, SandikDurum.Hazir), sandik(4, SandikDurum.Sevkedildi, { kaliteOnayliMi: true })],
    }));
    sandikApi.getMalzemeler.and.callFake((id: number) => of({
      isSuccess: true,
      value: {
        sandikId: id, projeId: 10, sandikNo: String(id), duzenlenebilir: true, duzenlenemezNedeni: null,
        kaliteOnayli: false, surum: 'S1', satirlar: [],
      },
    }));
    sandikApi.malzemeAdlari.and.returnValue(of({ isSuccess: true, value: [] }));
    pdf = jasmine.createSpyObj<PdfService>('PdfService', ['sandikMalzemeRaporu', 'downloadErrorMessage', 'uckSandikDurumPdf']);
    pdf.downloadErrorMessage.and.callFake((_hata: unknown, varsayilan: string) => Promise.resolve(varsayilan));
    toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'info', 'warning']);

    TestBed.configureTestingModule({
      imports: [UcKSandiklarComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ projeId: '10' }), data: { menuKod, projeTipi } } },
        },
        { provide: SandikService, useValue: sandikApi },
        {
          provide: ProjeService,
          useValue: {
            getProjeDropdownListesi: () => of({ isSuccess: true, value: [{ id: 10, projeNo: 'PA600-18', musteri: 'X' }] }),
          },
        },
        { provide: LookupService, useValue: { getLookups: () => of({}) } },
        { provide: PdfService, useValue: pdf },
        {
          provide: PermissionService,
          useValue: {
            loaded: () => true,
            hasAccess: (kod: string) => !!izinler[kod],
            canWrite: (kod: string) => izinler[kod] === 'W',
          },
        },
        { provide: ConfirmService, useValue: jasmine.createSpyObj('ConfirmService', ['ask', 'askWithReason']) },
        { provide: ToastService, useValue: toast },
      ],
    });
    TestBed.inject(TranslationService).switchLanguage('tr');
  }

  function render() {
    const fixture = TestBed.createComponent(UcKSandiklarComponent);
    fixture.detectChanges();
    return { fixture, c: fixture.componentInstance, el: fixture.nativeElement as HTMLElement };
  }

  function kart(el: HTMLElement, sandikNo: string): HTMLElement {
    const bulunan = Array.from(el.querySelectorAll<HTMLElement>('.sandik-card'))
      .find(k => k.querySelector('.sandik-no')?.textContent?.trim() === sandikNo);
    if (!bulunan) throw new Error(`Kart bulunamadı: ${sandikNo}`);
    return bulunan;
  }

  const bekle = () => new Promise<void>(r => setTimeout(r));

  beforeEach(() => {
    izinler = { [YETKI.SANDIK.UCK_MODULU]: 'R', [YETKI.SANDIK.MALZEME_KULLANIMI]: 'R' };
  });

  it('malzeme R izniyle her kartta (sevkli/kilitli dahil) "Malzeme" düğmesi ve rapor düğmeleri', () => {
    kur();
    const { el } = render();
    expect(kart(el, '2').querySelector('.card-malzeme-btn')).not.toBeNull();
    expect(kart(el, '4').querySelector('.card-malzeme-btn')).not.toBeNull();
    // Kalite rozeti kartın köşesinde; malzeme düğmesi Kalite Kontrol girişiyle aynı satırda.
    expect(kart(el, '4').querySelector('.card-kalite-rozeti app-kalite-rozeti')).not.toBeNull();
    expect(kart(el, '4').querySelector('.card-kalite-satir .card-kalite-kontrol + .card-malzeme-btn')).not.toBeNull();
    expect(el.querySelector('.us-diger-malzeme-pdf')).not.toBeNull();
    expect(el.querySelector('.us-diger-malzeme-excel')).not.toBeNull();
  });

  it('malzeme izni yoksa (sandık W olsa da) düğme ve rapor yok', () => {
    izinler = { [YETKI.SANDIK.UCK_MODULU]: 'W' };
    kur();
    const { el } = render();
    expect(el.querySelector('.card-malzeme-btn')).toBeNull();
    expect(el.querySelector('.us-diger-malzeme-pdf')).toBeNull();
    expect(el.querySelector('.us-diger-malzeme-excel')).toBeNull();
  });

  it('malzeme izni olup ekranın tip izni olmayan durumda düğme yok (sunucu ikisini birlikte ister)', () => {
    izinler = { [YETKI.SANDIK.MALZEME_KULLANIMI]: 'W' };
    kur();
    const { el } = render();
    expect(el.querySelector('.card-malzeme-btn')).toBeNull();
  });

  it('düğme sandık detayına gitmeden malzeme penceresini açar; kapatınca kapanır', () => {
    kur();
    const { fixture, el } = render();
    const tikla = new MouseEvent('click', { cancelable: true, bubbles: true });
    kart(el, '4').querySelector<HTMLButtonElement>('.card-malzeme-btn')!.dispatchEvent(tikla);
    fixture.detectChanges();

    expect(tikla.defaultPrevented).toBeTrue();
    expect(toast.info).not.toHaveBeenCalled();
    expect(sandikApi.getMalzemeler).toHaveBeenCalledOnceWith(4);
    expect(el.querySelector('app-sandik-malzemeleri-penceresi #sandik-malzemeleri-aciklama')!.textContent).toContain('Sandık 4');

    el.querySelector<HTMLButtonElement>('.smp-kapat')!.click();
    return bekle().then(() => {
      fixture.detectChanges();
      expect(el.querySelector('app-sandik-malzemeleri-penceresi')).toBeNull();
    });
  });

  it('saha bağlamında da tipin 3K modülü + malzeme izniyle görünür', () => {
    izinler = { [YETKI.SAHA.UCK_MODULU]: 'R', [YETKI.SANDIK.MALZEME_KULLANIMI]: 'R' };
    kur(ProjeTipi.Saha, YETKI.SAHA.UCK_MODULU);
    const { el } = render();
    expect(kart(el, '2').querySelector('.card-malzeme-btn')).not.toBeNull();
    expect(el.querySelector('.us-diger-malzeme-excel')).not.toBeNull();
  });

  it('malzeme raporu PDF/Excel: dosya adı Content-Disposition başlığından', async () => {
    kur();
    const { fixture, el } = render();
    const indirilen: string[] = [];
    spyOn(URL, 'createObjectURL').and.returnValue('blob:rapor');
    spyOn(URL, 'revokeObjectURL');
    spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function (this: HTMLAnchorElement) {
      indirilen.push(this.download);
    });
    pdf.sandikMalzemeRaporu.and.returnValue(of(new HttpResponse({
      body: new Blob(['x']),
      headers: new HttpHeaders({ 'Content-Disposition': 'attachment; filename="PA600-18_SandikMalzemeRaporu.xlsx"' }),
    })));

    el.querySelector<HTMLButtonElement>('.us-diger-malzeme-excel')!.click();
    fixture.detectChanges();

    expect(pdf.sandikMalzemeRaporu).toHaveBeenCalledOnceWith(10, 'excel');
    expect(indirilen).toEqual(['PA600-18_SandikMalzemeRaporu.xlsx']);
    expect(fixture.componentInstance.malzemeRaporuIndiriliyor()).toBeNull();
  });

  it('malzeme raporu gövdesiz ya da boş gelirse dosya kaydedilmez, hata bildirilir', () => {
    kur();
    const { fixture, el } = render();
    spyOn(URL, 'createObjectURL').and.returnValue('blob:rapor');
    const tikla = spyOn(HTMLAnchorElement.prototype, 'click');
    pdf.sandikMalzemeRaporu.and.returnValues(
      of(new HttpResponse<Blob>({ body: null })),
      of(new HttpResponse({ body: new Blob([]) })),
    );

    el.querySelector<HTMLButtonElement>('.us-diger-malzeme-pdf')!.click();
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('.us-diger-malzeme-excel')!.click();
    fixture.detectChanges();

    expect(pdf.sandikMalzemeRaporu).toHaveBeenCalledTimes(2);
    expect(URL.createObjectURL).not.toHaveBeenCalled();
    expect(tikla).not.toHaveBeenCalled();
    expect(toast.error.calls.allArgs()).toEqual([
      ['Sandık malzeme raporu indirilemedi.'], ['Sandık malzeme raporu indirilemedi.'],
    ]);
    expect(fixture.componentInstance.malzemeRaporuIndiriliyor()).toBeNull();
  });

  it('malzeme raporu 429: sunucu mesajı yoksa bekleme mesajı gösterilir', async () => {
    kur();
    const { el } = render();
    pdf.sandikMalzemeRaporu.and.returnValue(throwError(() => new HttpErrorResponse({ status: 429 })));

    el.querySelector<HTMLButtonElement>('.us-diger-malzeme-pdf')!.click();
    await bekle();

    expect(pdf.sandikMalzemeRaporu).toHaveBeenCalledOnceWith(10, 'pdf');
    expect(toast.error).toHaveBeenCalledWith(
      'Kısa sürede çok fazla indirme isteği yapıldı; biraz sonra yeniden deneyin.'
    );
  });
});
