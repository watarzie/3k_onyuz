import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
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

/**
 * Kart düğmeleri izne göre gizlenmez: yalnız R kullanıcıda yerinde, soluk, `aria-disabled` ve odaklanabilir; nedeni
 * görünmez metinle (`aria-describedby`) okunur, tıklama işlem yapmaz (kart W kullanıcıdakiyle aynı görünür). Durumun
 * gerektirmediği düğme hiç çizilmez; seçim kutusu izinsiz gizli kalır. Sahte veri, HTTP yok.
 */
describe('3K sandık kartı: izne göre işlem düğmeleri', () => {
  let sandikApi: jasmine.SpyObj<SandikService>;
  let confirm: jasmine.SpyObj<ConfirmService>;
  let izinler: Record<string, 'R' | 'W'>;
  const YETKI_YOK = 'Bu işlem için yetkiniz yok';

  const sandik = (id: number, durumId: number, ek: Partial<SandikDto> = {}): SandikDto => ({
    id, sandikNo: String(id), durumId,
    durumMetni: durumId === SandikDurum.Sevkedildi ? 'Sevkedildi'
      : durumId === SandikDurum.Hazir ? 'Kapandı' : 'Hazirlaniyor',
    depoLokasyonId: 1, depoLokasyonMetni: '3K', urunSayisi: 1, isManuelSandik: false, silinebilirMi: true,
    depodaSayilacakMi: true, kaliteOnayliMi: false, ...ek,
  });

  function kur() {
    sandikApi = jasmine.createSpyObj<SandikService>('SandikService', [
      'getSandiklar', 'kapat', 'sandikSil', 'sandikKilidiAc', 'sandikSevkiyatDuzeltmeTamamla',
    ]);
    sandikApi.getSandiklar.and.returnValue(of({
      isSuccess: true,
      value: [
        sandik(2, SandikDurum.Hazirlaniyor),
        sandik(3, SandikDurum.Hazir),
        sandik(4, SandikDurum.Sevkedildi, { silinebilirMi: false }),
        sandik(5, SandikDurum.Sevkedildi, { silinebilirMi: false, sevkiyatDuzeltmeAcikMi: true }),
      ],
    }));
    confirm = jasmine.createSpyObj<ConfirmService>('ConfirmService', ['ask', 'askWithReason']);

    TestBed.configureTestingModule({
      imports: [UcKSandiklarComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ projeId: '10' }),
              data: { menuKod: YETKI.SANDIK.UCK_MODULU, projeTipi: ProjeTipi.Normal },
            },
          },
        },
        { provide: SandikService, useValue: sandikApi },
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
        { provide: ConfirmService, useValue: confirm },
        { provide: ToastService, useValue: jasmine.createSpyObj('ToastService', ['success', 'error', 'info', 'warning']) },
      ],
    });
    TestBed.inject(TranslationService).switchLanguage('tr');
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

  const dugme = (k: HTMLElement, secici: string) => k.querySelector<HTMLButtonElement>(secici);

  it('yalnız R: Kapat / Geri Al, Sil, Kilit aç, Düzeltmeyi tamamla, Lokasyon ve İçerik aria-disabled ve ipuçlu', () => {
    izinler = { [YETKI.SANDIK.UCK_MODULU]: 'R' };
    const { el } = kur();

    const pasifler: [string, string][] = [
      ['2', '.card-state-btn'],
      ['3', '.card-state-btn.is-undo'],
      ['2', '.card-delete-btn'],
      ['3', '.card-delete-btn'],
      ['4', '.card-unlock-btn'],
      ['5', '.card-complete-correction-btn'],
      ['2', '.card-mini-btn[aria-label="Lokasyon Ekle/Değiştir"]'],
      ['2', '.card-mini-btn[aria-label="Sandık İçerik Yönetimi"]'],
    ];
    for (const [no, secici] of pasifler) {
      const d = dugme(kart(el, no), secici);
      expect(d).withContext(`${no} ${secici}`).not.toBeNull();
      expect(d!.tagName).withContext(`${no} ${secici}`).toBe('BUTTON');
      // Odaklanabilir kalsın diye `disabled` değil `aria-disabled`; neden görünmez metinle okunur.
      expect(d!.disabled).withContext(`${no} ${secici}`).toBeFalse();
      expect(d!.getAttribute('aria-disabled')).withContext(`${no} ${secici}`).toBe('true');
      expect(d!.classList).withContext(`${no} ${secici}`).toContain('is-yetkisiz');
      expect(d!.title).withContext(`${no} ${secici}`).toBe(YETKI_YOK);
      const neden = d!.getAttribute('aria-describedby');
      expect(neden).withContext(`${no} ${secici}`).toBe(`uck-yetkisiz-${no}`);
      const nedenOgesi = el.querySelectorAll(`[id="${neden}"]`);
      expect(nedenOgesi.length).withContext(`${no} ${secici}: id sandık başına tek`).toBe(1);
      expect(nedenOgesi[0].classList).toContain('visually-hidden');
      expect(nedenOgesi[0].textContent?.trim()).toBe(YETKI_YOK);
      expect(nedenOgesi[0].closest('.sandik-card')).withContext('neden kartın adına karışmaz').toBeNull();
    }
    expect(kart(el, '2').querySelector('a.card-mini-btn')).withContext('içerik bağlantısı yok').toBeNull();
    expect(el.querySelector('.sandik-grid input[type="checkbox"]')).withContext('seçim kutusu izinsiz gizli').toBeNull();
  });

  it('yalnız R: durumun gerektirmediği düğme bugünkü gibi hiç çizilmez', () => {
    izinler = { [YETKI.SANDIK.UCK_MODULU]: 'R' };
    const { el } = kur();
    expect(dugme(kart(el, '2'), '.card-state-btn.is-undo')).withContext('açık sandıkta Geri Al yok').toBeNull();
    expect(dugme(kart(el, '2'), '.card-unlock-btn')).withContext('kilitsiz sandıkta Kilit aç yok').toBeNull();
    expect(dugme(kart(el, '4'), '.card-state-btn')).withContext('sevkli sandıkta Kapat yok').toBeNull();
    expect(dugme(kart(el, '4'), '.card-delete-btn')).withContext('silinemez sandıkta Sil yok').toBeNull();
    expect(kart(el, '4').querySelector('.card-mini-btn')).withContext('kilitli kartta mini düğme yok').toBeNull();
    expect(dugme(kart(el, '5'), '.card-mini-btn[aria-label="Lokasyon Ekle/Değiştir"]'))
      .withContext('sevkli (düzeltmeye açık) sandıkta Lokasyon yok').toBeNull();
  });

  it('yalnız R: pasif düğmeye tıklama istek atmaz, pencere açmaz, kartı açmaz', async () => {
    izinler = { [YETKI.SANDIK.UCK_MODULU]: 'R' };
    const { fixture, el } = kur();
    const navigasyon = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    for (const secici of ['.card-state-btn', '.card-delete-btn', '.card-mini-btn[aria-label="Lokasyon Ekle/Değiştir"]',
      '.card-mini-btn[aria-label="Sandık İçerik Yönetimi"]']) {
      dugme(kart(el, '2'), secici)!.click();
    }
    dugme(kart(el, '3'), '.card-state-btn.is-undo')!.click();
    dugme(kart(el, '4'), '.card-unlock-btn')!.click();
    dugme(kart(el, '5'), '.card-complete-correction-btn')!.click();
    // Düğme pasif olmasa da işleyici izni denetler.
    const c = fixture.componentInstance;
    const s2 = c.sandiklar().find(s => s.id === 2)!;
    const s4 = c.sandiklar().find(s => s.id === 4)!;
    const s5 = c.sandiklar().find(s => s.id === 5)!;
    await c.toggleSandikDurum(new Event('click'), s2);
    await c.sandikSil(new Event('click'), s2);
    await c.sandikKilidiAc(new Event('click'), s4);
    await c.sandikDuzeltmeyiTamamla(new Event('click'), s5);
    c.openLokasyonModal(new Event('click'), s2);
    expect(sandikApi.kapat).not.toHaveBeenCalled();
    expect(sandikApi.sandikSil).not.toHaveBeenCalled();
    expect(sandikApi.sandikKilidiAc).not.toHaveBeenCalled();
    expect(sandikApi.sandikSevkiyatDuzeltmeTamamla).not.toHaveBeenCalled();
    expect(confirm.ask).not.toHaveBeenCalled();
    expect(c.showLokasyonModal()).toBeFalse();
    expect(c.showKilitAcModal()).toBeFalse();
    expect(navigasyon).withContext('tıklama karta düşüp sandık detayını açmaz').not.toHaveBeenCalled();
  });

  it('W: düğmeler etkin, yetkisiz sınıfı yok; İçerik bağlantıdır', () => {
    izinler = { [YETKI.SANDIK.UCK_MODULU]: 'W', [YETKI.SANDIK.LOKASYON_ATAMA]: 'W' };
    const { el } = kur();
    for (const [no, secici] of [['2', '.card-state-btn'], ['3', '.card-delete-btn'], ['4', '.card-unlock-btn'],
      ['5', '.card-complete-correction-btn'], ['2', '.card-mini-btn[aria-label="Lokasyon Ekle/Değiştir"]']]) {
      const d = dugme(kart(el, no), secici)!;
      expect(d.disabled).withContext(`${no} ${secici}`).toBeFalse();
      expect(d.getAttribute('aria-disabled')).withContext(`${no} ${secici}`).toBeNull();
      expect(d.getAttribute('aria-describedby')).withContext(`${no} ${secici}`).toBeNull();
      expect(d.classList).withContext(`${no} ${secici}`).not.toContain('is-yetkisiz');
    }
    expect(kart(el, '2').querySelector('a.card-mini-btn[aria-label="Sandık İçerik Yönetimi"]')).not.toBeNull();
    expect(el.querySelector('.sandik-grid input[type="checkbox"]')).withContext('seçim kutusu W ile görünür').not.toBeNull();
  });

  it('Hazırlanıyor kartı turuncu durum sınıfını taşır (renk ortak kart stilinde, Grid kartıyla aynı)', () => {
    izinler = { [YETKI.SANDIK.UCK_MODULU]: 'R' };
    const { el } = kur();
    expect(kart(el, '2').classList).toContain('is-preparing');
    expect(kart(el, '3').classList).not.toContain('is-preparing');
    expect(kart(el, '2').querySelector<HTMLElement>('.status-dot')!.getAttribute('style')).toBeNull();
  });
});
