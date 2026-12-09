import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import { PermissionService } from '../../../core/services/permission.service';
import { TranslationService } from '../../../core/services/translation.service';
import { GridSatirSeferi, GridSevkKaydiDurum } from '../../models/index';
import { GridSeferRozetiComponent } from './grid-sefer-rozeti.component';

const SEFERLI: GridSatirSeferi = {
  seferId: 45, seferNo: 'GS-2026-000045', aracPlaka: '34 ABC 123', miktar: 6, teslimAlinanMiktar: 2,
  durum: GridSevkKaydiDurum.Yolda,
};
const SEFERSIZ: GridSatirSeferi = {
  seferId: null, seferNo: null, aracPlaka: null, miktar: 4, teslimAlinanMiktar: 0, durum: GridSevkKaydiDurum.Yolda,
};

describe('GridSeferRozetiComponent', () => {
  let fixture: ComponentFixture<GridSeferRozetiComponent>;

  function kur(seferler: GridSatirSeferi[] | null | undefined, okuyabilir = true): HTMLElement {
    TestBed.configureTestingModule({
      imports: [GridSeferRozetiComponent],
      providers: [
        provideRouter([]),
        { provide: PermissionService, useValue: { hasAccess: (kod: string) => okuyabilir && kod === YETKI.GRID_NAKLIYE.GRID_SEFERLERI } },
        {
          provide: TranslationService,
          useValue: { currentLang: signal('tr'), translate: (a: string) => (a === 'GRID_SEFER.ARAC_SECILMEDI' ? 'Araç seçilmedi' : a) },
        },
      ],
    });
    fixture = TestBed.createComponent(GridSeferRozetiComponent);
    fixture.componentRef.setInput('seferler', seferler);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const metinler = (kok: HTMLElement) => Array.from(kok.querySelectorAll('.gsr__rozet')).map((r) => r.textContent?.trim());

  it('kayıt yoksa (boş dizi ya da alanı göndermeyen eski sunucu) hiçbir şey çizmez', () => {
    expect(kur([]).querySelector('[data-sefer-rozetleri]')).toBeNull();
    TestBed.resetTestingModule();
    expect(kur(undefined).querySelector('[data-sefer-rozetleri]')).toBeNull();
  });

  it('yalnız sefersiz kayıt varsa rozet çizilmez (sefer seçilmeden yapılan sevkte satır eskisi gibi kalır)', () => {
    expect(kur([SEFERSIZ, { ...SEFERSIZ, miktar: 2 }]).querySelector('[data-sefer-rozetleri]')).toBeNull();
  });

  it('seferli kayıt "sefer no · plaka · miktar", sefersiz kayıt "Araç seçilmedi · miktar" yazar', () => {
    const kok = kur([SEFERLI, SEFERSIZ]);
    expect(metinler(kok)).toEqual(['GS-2026-000045 · 34 ABC 123 · 6', 'Araç seçilmedi · 4']);
    expect(kok.querySelector('.gsr__rozet')?.getAttribute('title')).toContain('GRID_SEFER.KAYIT_YOLDA');
  });

  it('grid-seferleri R varsa seferli rozet sefer detayına bağlantıdır; sefersiz rozet bağlantı değildir', () => {
    const kok = kur([SEFERLI, SEFERSIZ]);
    const baglantilar = Array.from(kok.querySelectorAll<HTMLAnchorElement>('a.gsr__rozet'));
    expect(baglantilar.map((a) => a.getAttribute('href'))).toEqual(['/grid-seferleri/45']);
  });

  it('grid-seferleri R yoksa rozetler düz metindir', () => {
    const kok = kur([SEFERLI], false);
    expect(kok.querySelector('a')).toBeNull();
    expect(metinler(kok)).toEqual(['GS-2026-000045 · 34 ABC 123 · 6']);
  });

  it('en çok iki rozet gösterilir, kalanı "+n" olarak özetlenir', () => {
    const kok = kur([SEFERLI, SEFERSIZ, { ...SEFERLI, seferId: 46, seferNo: 'GS-2026-000046' }, { ...SEFERSIZ, miktar: 1 }]);
    expect(metinler(kok).length).toBe(2);
    const fazla = kok.querySelector('[data-sefer-fazla]')!;
    expect(fazla.textContent?.trim()).toBe('+2');
    expect(fazla.getAttribute('title')).toContain('GS-2026-000046');
    expect(fazla.getAttribute('tabindex')).withContext('klavyeyle odaklanır').toBe('0');
    expect(fazla.getAttribute('aria-label')).toContain('GRID_SEFER.DIGER_KAYITLAR');
    expect(fazla.getAttribute('aria-label')).toContain('GS-2026-000046');
  });
});
