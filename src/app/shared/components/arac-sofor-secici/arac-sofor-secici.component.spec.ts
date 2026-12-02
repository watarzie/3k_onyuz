import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslationService } from '../../../core/services/translation.service';
import { AracSoforSeciciComponent, secenekSuz } from './arac-sofor-secici.component';

describe('AracSoforSeciciComponent', () => {
  let fixture: ComponentFixture<AracSoforSeciciComponent>;
  const kok = () => fixture.nativeElement as HTMLElement;
  const metinler = (secici: string) => Array.from(kok().querySelectorAll(secici)).map((e) => e.textContent?.trim());

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AracSoforSeciciComponent],
      providers: [{ provide: TranslationService, useValue: { currentLang: signal('tr'), translate: (a: string) => a } }],
    });
    fixture = TestBed.createComponent(AracSoforSeciciComponent);
  });

  it('seçenekler gelmeden "yükleniyor", boş listede "yok" yazar', () => {
    fixture.detectChanges();
    expect(kok().querySelector('[data-alan="arac"] .ass-bos')?.textContent).toContain('GRID_SEFER.YUKLENIYOR');
    fixture.componentRef.setInput('secenekler', { araclar: [], soforler: [] });
    fixture.detectChanges();
    expect(kok().querySelector('[data-alan="sofor"] .ass-bos')?.textContent).toContain('GRID_SEFER.SOFOR_YOK');
  });

  it('seçim modele yazılır; "Değiştir" seçimi kaldırır; alan hatası gösterilir', () => {
    fixture.componentRef.setInput('secenekler', {
      araclar: [{ id: 3, plakaGosterim: '34 ABC 123' }], soforler: [{ id: 7, adSoyad: 'Ayşe Örnek' }],
    });
    fixture.componentRef.setInput('soforHatasi', 'GRID_SEFER.HATA_SOFOR_ZORUNLU');
    fixture.detectChanges();
    expect(metinler('[data-arac-secenek]')).toEqual(['34 ABC 123']);
    kok().querySelector<HTMLButtonElement>('[data-arac-secenek]')!.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.arac()).toEqual({ id: 3, metin: '34 ABC 123' });
    expect(kok().querySelector('[data-secili-arac]')?.textContent).toContain('34 ABC 123');
    expect(metinler('.tp-alan-hatasi')).toEqual(['GRID_SEFER.HATA_SOFOR_ZORUNLU']);
    kok().querySelector<HTMLButtonElement>('[data-arac-degistir]')!.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.arac()).toBeNull();
  });

  it('seçenek süzgeci büyük/küçük harf ve boşluk ayırt etmez; boş arama hepsini döndürür', () => {
    const liste = [{ metin: '34 ABC 123' }, { metin: '06 XYZ 987' }, { metin: 'İsmail Işık' }];
    const al = (arama: string) => secenekSuz(liste, arama, (o) => o.metin).map((o) => o.metin);
    expect(al('')).toEqual(['34 ABC 123', '06 XYZ 987', 'İsmail Işık']);
    expect(al('34abc')).toEqual(['34 ABC 123']);
    expect(al(' xyz 9')).toEqual(['06 XYZ 987']);
    expect(al('ışık')).toEqual(['İsmail Işık']);
  });
});
