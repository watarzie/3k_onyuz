import { TestBed } from '@angular/core/testing';
import { SandikKaliteDurumu, SandikKaliteMaddeSonucu } from '../../../core/constants/enums';
import { TranslationService } from '../../../core/services/translation.service';
import { SandikKaliteKontrolDto } from '../../models';
import { SandikKaliteMaddeSonuclariComponent } from './sandik-kalite-madde-sonuclari.component';

/** 4 maddesi Uygun, 1 maddesi Uygun değil olan sandık (sıra karışık gelir). */
function kontrol(ek: Partial<SandikKaliteKontrolDto> = {}): SandikKaliteKontrolDto {
  const madde = (no: number, sonuc: SandikKaliteMaddeSonucu | null, uygunsuzluk: string | null = null) => ({
    tanimId: no * 10, sira: no, baslik: `Madde ${no}`, aciklama: no === 1 ? 'Ürünler doğrulandı mı?' : null,
    sonuc, uygunsuzlukAciklamasi: uygunsuzluk,
    isaretleyenAdi: sonuc ? 'Ayşe Kalite' : null, isaretTarihi: sonuc ? '2026-12-06T10:30:00' : null,
  });
  return {
    sandikId: 5, sandikNo: '5', gecerliOnayVar: false, kaliteDurumu: SandikKaliteDurumu.DuzeltmeBekliyor,
    uygunSayisi: 4, uygunsuzSayisi: 1, toplamMadde: 5,
    maddeler: [
      madde(3, SandikKaliteMaddeSonucu.UygunDegil, '<b>Mühür</b> eksik'),
      madde(1, SandikKaliteMaddeSonucu.Uygun), madde(2, SandikKaliteMaddeSonucu.Uygun),
      madde(4, SandikKaliteMaddeSonucu.Uygun), madde(5, SandikKaliteMaddeSonucu.Uygun),
    ],
    ...ek,
  };
}

describe('SandikKaliteMaddeSonuclariComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [SandikKaliteMaddeSonuclariComponent] });
    TestBed.inject(TranslationService).switchLanguage('tr');
  });

  function render(k: SandikKaliteKontrolDto) {
    const fixture = TestBed.createComponent(SandikKaliteMaddeSonuclariComponent);
    fixture.componentRef.setInput('kontrol', k);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }
  const metin = (e: Element | null) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();

  it('4 Uygun + 1 Uygun değil: sıra sırasıyla sonuç, uygunsuzluk açıklaması ve işaretleyen · tarih', () => {
    const el = render(kontrol());
    const maddeler = Array.from(el.querySelectorAll('.kms-madde'));
    expect(maddeler.map(m => metin(m.querySelector('.kms-madde__baslik'))))
      .toEqual(['1. Madde 1', '2. Madde 2', '3. Madde 3', '4. Madde 4', '5. Madde 5']);
    expect(maddeler.map(m => metin(m.querySelector('.kms-hap'))))
      .toEqual(['Uygun', 'Uygun', 'Uygun değil', 'Uygun', 'Uygun']);
    expect(maddeler.map(m => m.getAttribute('data-ton')))
      .toEqual(['success', 'success', 'danger', 'success', 'success']);

    const uygunsuz = el.querySelector('.kms-madde[data-madde="30"]')!;
    // Kullanıcı metni düz metin olarak yazılır (HTML işlenmez).
    expect(metin(uygunsuz.querySelector('.kms-madde__uygunsuzluk')))
      .toBe('Uygunsuzluk açıklaması: <b>Mühür</b> eksik');
    expect(uygunsuz.querySelector('.kms-madde__uygunsuzluk b')).toBeNull();
    expect(metin(uygunsuz.querySelector('.kms-madde__isaret'))).toBe('Ayşe Kalite · 06.12.2026 10:30');
    expect(el.querySelectorAll('.kms-madde__uygunsuzluk').length).toBe(1);
    expect(metin(el.querySelector('.kms-madde[data-madde="10"] .kms-madde__aciklama'))).toBe('Ürünler doğrulandı mı?');
  });

  it('özet: Uygun x/N ve uygun olmayan madde sayısı; işlem düğmesi yok', () => {
    const el = render(kontrol());
    expect(metin(el.querySelector('.kms-sayac'))).toBe('Uygun 4/5');
    expect(el.querySelector('.kms-sayac')!.classList).not.toContain('is-tamam');
    expect(metin(el.querySelector('.kms-sayac--uygunsuz'))).toBe('1 madde uygun değil');
    expect(el.querySelector('button, input')).toBeNull();
  });

  it('sonuçsuz madde "Kontrol edilmedi"; işaretleyen yazılmaz; hepsi Uygun ise sayaç tamam', () => {
    const k = kontrol({ uygunSayisi: 5, uygunsuzSayisi: 0 });
    k.maddeler = k.maddeler.map(m => ({
      ...m, sonuc: SandikKaliteMaddeSonucu.Uygun, uygunsuzlukAciklamasi: null,
    }));
    let el = render(k);
    expect(el.querySelector('.kms-sayac')!.classList).toContain('is-tamam');
    expect(el.querySelector('.kms-sayac--uygunsuz')).toBeNull();

    k.maddeler[0] = { ...k.maddeler[0], sonuc: null, isaretleyenAdi: null, isaretTarihi: null };
    el = render({ ...k, uygunSayisi: 4 });
    const ilk = el.querySelector('.kms-madde[data-madde="30"]')!;
    expect(metin(ilk.querySelector('.kms-hap'))).toBe('Kontrol edilmedi');
    expect(ilk.querySelector('.kms-madde__isaret')).toBeNull();
  });

  it('aktif madde yoksa bilgi yazılır', () => {
    const el = render(kontrol({ maddeler: [], uygunSayisi: 0, uygunsuzSayisi: 0, toplamMadde: 0 }));
    expect(metin(el.querySelector('.kms-bos'))).toBe('Aktif kontrol maddesi yok.');
  });
});
