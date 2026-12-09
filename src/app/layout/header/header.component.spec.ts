import { DatePipe, NgClass } from '@angular/common';
import { CUSTOM_ELEMENTS_SCHEMA, signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { provideRouter, RouterLink } from '@angular/router';
import { Observable, of, Subject } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { BildirimSesiService } from '../../core/services/bildirim-sesi.service';
import { BildirimService } from '../../core/services/bildirim.service';
import { OnayService } from '../../core/services/onay.service';
import { PermissionService } from '../../core/services/permission.service';
import { BildirimDto } from '../../shared/models';
import { ApiResult } from '../../shared/models/common.model';
import { TranslatePipe } from '../../shared/pipes/translate.pipe';
import { HeaderComponent } from './header.component';

describe('HeaderComponent bildirim sesi', () => {
  let fixture: ComponentFixture<HeaderComponent>;
  let ses: {
    etkin: WritableSignal<boolean>;
    cal: jasmine.Spy;
    degistir: jasmine.Spy;
    onizle: jasmine.Spy;
  };
  let bekleyenSayisi: number;
  let onayErisimi: WritableSignal<boolean>;
  let onayGuncellendi: Subject<void>;
  let yenidenBaglandi: Subject<void>;
  let yetkiGuncellendi: Subject<void>;
  /** Doluysa her istek sıradaki elle yanıtlanan akışı alır (sırasız yanıt denemesi için). */
  let elleYanitlar: Subject<ApiResult<number>>[];

  beforeEach(() => {
    bekleyenSayisi = 2;
    onayErisimi = signal(true);
    onayGuncellendi = new Subject<void>();
    yenidenBaglandi = new Subject<void>();
    yetkiGuncellendi = new Subject<void>();
    elleYanitlar = [];
    ses = {
      etkin: signal(true),
      cal: jasmine.createSpy('cal'),
      degistir: jasmine.createSpy('degistir'),
      onizle: jasmine.createSpy('onizle').and.resolveTo(true),
    };

    TestBed.configureTestingModule({
      imports: [HeaderComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { currentUser: signal(null), cikisYap: () => undefined } },
        {
          provide: PermissionService,
          useValue: {
            hasAccess: () => onayErisimi(),
            refreshPermissions: () => Promise.resolve(true),
          },
        },
        {
          provide: OnayService,
          useValue: {
            getBekleyenSayisi: (): Observable<ApiResult<number>> =>
              elleYanitlar.shift() ?? of({ isSuccess: true, value: bekleyenSayisi }),
          },
        },
        {
          provide: BildirimService,
          useValue: {
            bildirimler: signal<BildirimDto[]>([]),
            toplamOkunmamis: signal(0),
            loading: signal(false),
            onayGuncellendi$: onayGuncellendi,
            yetkiGuncellendi$: yetkiGuncellendi,
            yenidenBaglandi$: yenidenBaglandi,
            connectToStream: () => undefined,
            disconnectStream: () => undefined,
            loadUnread: () => undefined,
          },
        },
        { provide: BildirimSesiService, useValue: ses },
      ],
    });
    // Genel arama kendi servislerini ister; başlığın bildirim davranışı için gerekmez.
    TestBed.overrideComponent(HeaderComponent, {
      set: {
        imports: [TranslatePipe, RouterLink, NgClass, DatePipe],
        schemas: [CUSTOM_ELEMENTS_SCHEMA],
      },
    });
    fixture = TestBed.createComponent(HeaderComponent);
    fixture.detectChanges();
  });

  function onayOlayi(sayi: number): void {
    bekleyenSayisi = sayi;
    onayGuncellendi.next();
  }

  it('ilk bekleyen onay sayısında çalmaz', () => {
    expect(fixture.componentInstance.bekleyenIslemSayisi()).toBe(2);
    expect(ses.cal).not.toHaveBeenCalled();
  });

  it('bekleyen onay sayısı artınca bir kez çalar, azalınca ve aynı kalınca çalmaz', () => {
    onayOlayi(3);
    expect(ses.cal).toHaveBeenCalledTimes(1);

    onayOlayi(3);
    onayOlayi(1);
    expect(ses.cal).toHaveBeenCalledTimes(1);

    onayOlayi(2);
    expect(ses.cal).toHaveBeenCalledTimes(2);
  });

  it('yeniden bağlanma sonrası ilk sayı sessiz tabandır', () => {
    yenidenBaglandi.next();
    onayOlayi(5);
    expect(ses.cal).not.toHaveBeenCalled();

    onayOlayi(6);
    expect(ses.cal).toHaveBeenCalledTimes(1);
  });

  it('sırasız gelen bayat yanıt sayıyı ezmez ve çan çaldırmaz', () => {
    const eski = new Subject<ApiResult<number>>();
    const yeni = new Subject<ApiResult<number>>();
    elleYanitlar = [eski, yeni];
    onayGuncellendi.next();
    onayGuncellendi.next();

    yeni.next({ isSuccess: true, value: 3 });
    eski.next({ isSuccess: true, value: 9 });
    expect(fixture.componentInstance.bekleyenIslemSayisi()).toBe(3);
    expect(ses.cal).toHaveBeenCalledTimes(1);
    expect(eski.observed).toBeFalse();
  });

  it('başarısız yanıt sayıyı ve tabanı değiştirmez', () => {
    const hatali = new Subject<ApiResult<number>>();
    elleYanitlar = [hatali];
    onayGuncellendi.next();
    hatali.next({ isSuccess: false, error: 'hata' });
    expect(fixture.componentInstance.bekleyenIslemSayisi()).toBe(2);

    onayOlayi(3);
    expect(ses.cal).toHaveBeenCalledTimes(1);
  });

  it('yetki olayından sonraki ilk sayı sessiz tabandır', () => {
    yetkiGuncellendi.next();
    onayOlayi(8);
    expect(ses.cal).not.toHaveBeenCalled();

    onayOlayi(9);
    expect(ses.cal).toHaveBeenCalledTimes(1);
  });

  it('onay merkezi erişimi yoksa sayı ve ses yoktur; erişim gelince ilk sayı sessizdir', () => {
    onayErisimi.set(false);
    fixture.detectChanges();
    onayOlayi(4);
    expect(fixture.componentInstance.bekleyenIslemSayisi()).toBe(0);

    bekleyenSayisi = 7;
    onayErisimi.set(true);
    fixture.detectChanges();
    expect(fixture.componentInstance.bekleyenIslemSayisi()).toBe(7);
    expect(ses.cal).not.toHaveBeenCalled();
  });

  it('bildirim menüsünde ses anahtarı ve dinle düğmesi servisi çağırır', () => {
    fixture.componentInstance.toggleNotification();
    fixture.detectChanges();
    const kok = fixture.nativeElement as HTMLElement;
    const anahtar = kok.querySelector<HTMLInputElement>('[data-bildirim-sesi]');
    expect(anahtar?.checked).toBeTrue();
    // Erişilebilir ad görünür etiketten gelir; açıklama ayrıca bağlanır.
    expect(anahtar?.hasAttribute('aria-label')).toBeFalse();
    const aciklama = kok.querySelector(`#${anahtar?.getAttribute('aria-describedby')}`);
    expect(aciklama?.textContent?.trim().length).toBeGreaterThan(0);

    anahtar!.click();
    kok.querySelector<HTMLButtonElement>('[data-bildirim-sesi-dinle]')!.click();
    expect(ses.degistir).toHaveBeenCalledTimes(1);
    expect(ses.onizle).toHaveBeenCalledTimes(1);
  });

  it('dinle çalamazsa kısa uyarı gösterir; sonraki başarılı denemede uyarı kalkar', fakeAsync(() => {
    fixture.componentInstance.toggleNotification();
    fixture.detectChanges();
    const kok = fixture.nativeElement as HTMLElement;
    const dinle = kok.querySelector<HTMLButtonElement>('[data-bildirim-sesi-dinle]')!;

    ses.onizle.and.resolveTo(false);
    dinle.click();
    flushMicrotasks();
    fixture.detectChanges();
    const uyari = kok.querySelector('[data-bildirim-sesi-uyari]');
    expect(uyari).not.toBeNull();
    expect(uyari!.getAttribute('role')).toBe('status');

    ses.onizle.and.resolveTo(true);
    dinle.click();
    flushMicrotasks();
    fixture.detectChanges();
    expect(kok.querySelector('[data-bildirim-sesi-uyari]')).toBeNull();
  }));
});
