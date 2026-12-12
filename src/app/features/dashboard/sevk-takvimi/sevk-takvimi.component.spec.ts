import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SevkTakvimiComponent } from './sevk-takvimi.component';
import { PermissionService } from '../../../core/services/permission.service';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { DashboardSevkTakvimiDto } from '../../../shared/models/dashboard.model';

const TAKVIM: DashboardSevkTakvimiDto = {
  toplamKayit: 9,
  kayitlar: [
    {
      projeId: 1, projeNo: 'PA-1', musteri: 'Müşteri', projeTipiId: 1, durumId: 1, durumMetni: 'Hazırlanıyor',
      planlananSevkTarihi: '2026-12-15T00:00:00', kalanGun: 2, toplamSandik: 4, hazirSandik: 1,
    },
    {
      projeId: 2, projeNo: 'PS-2', musteri: 'Müşteri', projeTipiId: 2, durumId: 1, durumMetni: 'Hazırlanıyor',
      planlananSevkTarihi: '2026-12-20T00:00:00', kalanGun: 8, toplamSandik: 0, hazirSandik: 0,
    },
  ],
};

describe('SevkTakvimiComponent', () => {
  function kur(izinler: string[]) {
    TestBed.configureTestingModule({
      imports: [SevkTakvimiComponent],
      providers: [
        provideRouter([]),
        { provide: PermissionService, useValue: { hasAccess: (k: string) => izinler.includes(k), canWrite: () => false } },
      ],
    });
    const fixture = TestBed.createComponent(SevkTakvimiComponent);
    fixture.componentRef.setInput('takvim', TAKVIM);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('proje bağlantısı yalnız o tipin sandık ekranı izni varsa verilir', () => {
    const el = kur([YETKI.SANDIK.YONETIMI]);
    const baglantilar = Array.from(el.querySelectorAll('a.sevk-proje__no')).map((a) => a.textContent?.trim());
    expect(baglantilar).toEqual(['PA-1']);
    expect(el.querySelectorAll('span.sevk-proje__no').length).toBe(1);
  });

  it('gecikme rozeti yoktur ve kalan kaydı sayar', () => {
    const el = kur([]);
    expect(el.textContent).toContain('PA-1');
    expect(el.querySelectorAll('a.sevk-proje__no').length).toBe(0);
    expect(el.textContent).toContain('7');
    expect(el.querySelector('.pano-rozet[data-ton="danger"]')).toBeNull();
  });
});
