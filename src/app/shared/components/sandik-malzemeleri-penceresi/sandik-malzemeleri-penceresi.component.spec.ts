import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Observable, Subject, of } from 'rxjs';
import { Birim } from '../../../core/constants/enums';
import { ConfirmService } from '../../../core/services/confirm.service';
import { PermissionService } from '../../../core/services/permission.service';
import { SandikService } from '../../../core/services/sandik.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { ApiResult } from '../../models/common.model';
import { SandikMalzemeListesiDto } from '../../models/sandik-malzeme.model';
import { SandikMalzemeleriComponent } from '../sandik-malzemeleri/sandik-malzemeleri.component';
import { SandikMalzemeleriPenceresiComponent } from './sandik-malzemeleri-penceresi.component';

describe('Sandık malzemeleri penceresi', () => {
  let confirm: jasmine.SpyObj<ConfirmService>;
  let sandikApi: jasmine.SpyObj<SandikService>;
  const liste: SandikMalzemeListesiDto = {
    sandikId: 30, projeId: 10, sandikNo: '7', duzenlenebilir: true, duzenlenemezNedeni: null, kaliteOnayli: false,
    surum: 'S1',
    satirlar: [{ id: 11, malzemeAdi: 'Çivi', birimId: Birim.Kg, birimAdi: 'Kg', miktar: 1, aciklama: null, sira: 1 }],
  };

  beforeEach(() => {
    sandikApi = jasmine.createSpyObj<SandikService>('SandikService', ['getMalzemeler', 'malzemeleriKaydet', 'malzemeAdlari']);
    sandikApi.getMalzemeler.and.returnValue(of({ isSuccess: true, value: structuredClone(liste) }));
    sandikApi.malzemeAdlari.and.returnValue(of({ isSuccess: true, value: [] }));
    confirm = jasmine.createSpyObj<ConfirmService>('ConfirmService', ['ask']);
    TestBed.configureTestingModule({
      imports: [SandikMalzemeleriPenceresiComponent],
      providers: [
        { provide: SandikService, useValue: sandikApi },
        { provide: ConfirmService, useValue: confirm },
        { provide: ToastService, useValue: jasmine.createSpyObj('ToastService', ['success', 'error', 'info', 'warning']) },
        { provide: PermissionService, useValue: { hasAccess: () => true, canWrite: () => true } },
      ],
    });
    TestBed.inject(TranslationService).switchLanguage('tr');
  });

  function render() {
    const fixture = TestBed.createComponent(SandikMalzemeleriPenceresiComponent);
    fixture.componentRef.setInput('sandikId', 30);
    fixture.componentRef.setInput('sandikNo', '7');
    fixture.detectChanges();
    let kapandi = 0;
    fixture.componentInstance.kapat.subscribe(() => kapandi++);
    return { fixture, el: fixture.nativeElement as HTMLElement, kapandi: () => kapandi };
  }

  it('erişilebilir pencere: başlık, sandık numarası ve gömülü malzeme listesi', () => {
    const { el } = render();
    const pencere = el.querySelector('[role="dialog"]')!;
    expect(pencere.getAttribute('aria-modal')).toBe('true');
    expect(el.querySelector('#sandik-malzemeleri-baslik')!.textContent).toContain('Sandık Malzemeleri');
    expect(el.querySelector('#sandik-malzemeleri-aciklama')!.textContent).toContain('Sandık 7');
    expect(el.querySelector('app-sandik-malzemeleri tbody tr')).not.toBeNull();
  });

  it('değişiklik yoksa sormadan kapanır', async () => {
    const { el, kapandi } = render();
    el.querySelector<HTMLButtonElement>('.smp-kapat')!.click();
    await Promise.resolve();
    expect(confirm.ask).not.toHaveBeenCalled();
    expect(kapandi()).toBe(1);
  });

  it('kaydedilmemiş değişiklikte sorar; vazgeçilirse açık kalır, onaylanırsa kapanır', async () => {
    const { fixture, el, kapandi } = render();
    el.querySelector<HTMLButtonElement>('.smz-sil')!.click();
    fixture.detectChanges();

    confirm.ask.and.resolveTo(false);
    el.querySelector<HTMLButtonElement>('.tz-modal__close')!.click();
    await fixture.whenStable();
    expect(confirm.ask).toHaveBeenCalledTimes(1);
    expect(kapandi()).toBe(0);

    confirm.ask.and.resolveTo(true);
    el.querySelector<HTMLElement>('.tz-modal-backdrop')!.click();
    await fixture.whenStable();
    expect(kapandi()).toBe(1);
  });

  it('Esc kapatmayı ister; değişiklik yoksa kapanır', async () => {
    const { fixture, kapandi } = render();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    expect(kapandi()).toBe(1);
  });

  it('Esc kaydedilmemiş değişiklikte sorar; onay açıkken ikinci Esc ikinci soru açmaz', async () => {
    const { fixture, el, kapandi } = render();
    el.querySelector<HTMLButtonElement>('.smz-sil')!.click();
    fixture.detectChanges();
    let cevapla!: (onay: boolean) => void;
    confirm.ask.and.returnValue(new Promise<boolean>(r => (cevapla = r)));

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(confirm.ask).toHaveBeenCalledTimes(1);
    cevapla(false);
    await fixture.whenStable();
    expect(kapandi()).toBe(0);
  });

  it('açılışta odak pencerenin ilk alanına gelir; kapanınca açan düğmeye döner', async () => {
    const acan = document.createElement('button');
    acan.textContent = 'Malzeme';
    document.body.appendChild(acan);
    try {
      acan.focus();
      const { fixture, el } = render();
      await fixture.whenStable();
      expect(document.activeElement).toBe(el.querySelector('.smz-ad'));

      fixture.destroy();
      expect(document.activeElement).toBe(acan);
    } finally {
      acan.remove();
    }
  });

  it('liste henüz yüklenmemişse odak kapat düğmesine gelir', async () => {
    sandikApi.getMalzemeler.and.returnValue(new Subject<ApiResult<SandikMalzemeListesiDto>>() as
      Observable<ApiResult<SandikMalzemeListesiDto>>);
    const { fixture, el } = render();
    await fixture.whenStable();
    expect(document.activeElement).toBe(el.querySelector('.tz-modal__close'));
  });

  it('kayıt sürerken Kapat düğmeleri kapalıdır ve pencere kapanmaz', async () => {
    const cevap = new Subject<ApiResult<SandikMalzemeListesiDto>>();
    sandikApi.malzemeleriKaydet.and.returnValue(cevap as Observable<ApiResult<SandikMalzemeListesiDto>>);
    const { fixture, el, kapandi } = render();
    el.querySelector<HTMLButtonElement>('.smz-sil')!.click();
    fixture.detectChanges();
    fixture.debugElement.query(By.directive(SandikMalzemeleriComponent))
      .injector.get(SandikMalzemeleriComponent).kaydet();
    fixture.detectChanges();

    expect(el.querySelector<HTMLButtonElement>('.smp-kapat')!.disabled).toBeTrue();
    expect(el.querySelector<HTMLButtonElement>('.tz-modal__close')!.disabled).toBeTrue();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    expect(confirm.ask).not.toHaveBeenCalled();
    expect(kapandi()).toBe(0);

    cevap.next({ isSuccess: true, value: { ...structuredClone(liste), surum: 'S2', satirlar: [] } });
    fixture.detectChanges();
    expect(el.querySelector<HTMLButtonElement>('.smp-kapat')!.disabled).toBeFalse();
  });
});
