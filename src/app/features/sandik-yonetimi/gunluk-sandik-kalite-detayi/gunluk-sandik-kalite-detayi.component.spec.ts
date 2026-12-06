import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import {
  SandikDurum, SandikKaliteDurumu, SandikKaliteMaddeSonucu, SandikKaliteOnayGecmisDurumu,
} from '../../../core/constants/enums';
import { GunlukSandikTakibiService } from '../../../core/services/gunluk-sandik-takibi.service';
import { TranslationService } from '../../../core/services/translation.service';
import { ApiResult, GunlukSandikSatiriDto, SandikKaliteKontrolDto } from '../../../shared/models';
import { GunlukSandikKaliteDetayiComponent } from './gunluk-sandik-kalite-detayi.component';

const satir = (ek: Partial<GunlukSandikSatiriDto> = {}): GunlukSandikSatiriDto => ({
  sandikId: 7, sandikNo: '12', sandikAdi: null, projeId: 3, projeNo: 'PA600', musteri: 'Deneme Müşteri',
  projeTipiId: 1, sandikDurumId: SandikDurum.Hazir, kapanmaTarihi: '2026-12-06T09:10:00', kapatanAdi: 'Ali Usta',
  kapanisTarihi: '2026-12-06T09:10:00', kapanisKaynagi: 1, gunIcindeKapanmaSayisi: 1, sonradanAcildi: false,
  kaliteDurumu: SandikKaliteDurumu.DuzeltmeBekliyor, uygunSayisi: 4, uygunsuzSayisi: 1, toplamMadde: 5,
  onaylayanAdi: null, onayTarihi: null, onayKaydiDurumu: null, beklemeDakikasi: 90, ...ek,
});

const kontrol = (ek: Partial<SandikKaliteKontrolDto> = {}): SandikKaliteKontrolDto => ({
  sandikId: 7, sandikNo: '12', gecerliOnayVar: false, kaliteDurumu: SandikKaliteDurumu.DuzeltmeBekliyor,
  uygunSayisi: 1, uygunsuzSayisi: 1, toplamMadde: 2,
  maddeler: [
    {
      tanimId: 1, sira: 1, baslik: 'Proje doğrulama', aciklama: null, sonuc: SandikKaliteMaddeSonucu.Uygun,
      uygunsuzlukAciklamasi: null, isaretleyenAdi: 'Ayşe Kalite', isaretTarihi: '2026-12-06T10:00:00',
    },
    {
      tanimId: 2, sira: 2, baslik: 'Mühür', aciklama: null, sonuc: SandikKaliteMaddeSonucu.UygunDegil,
      uygunsuzlukAciklamasi: 'Mühür eksik', isaretleyenAdi: 'Ayşe Kalite', isaretTarihi: '2026-12-06T10:05:00',
    },
  ],
  ...ek,
});

describe('GunlukSandikKaliteDetayiComponent', () => {
  let servis: jasmine.SpyObj<GunlukSandikTakibiService>;

  beforeEach(() => {
    servis = jasmine.createSpyObj<GunlukSandikTakibiService>('GunlukSandikTakibiService', ['kaliteDetayi']);
    servis.kaliteDetayi.and.returnValue(of({ isSuccess: true, value: kontrol() }));
    TestBed.configureTestingModule({
      imports: [GunlukSandikKaliteDetayiComponent],
      providers: [{ provide: GunlukSandikTakibiService, useValue: servis }],
    });
    TestBed.inject(TranslationService).switchLanguage('tr');
  });

  function render(s = satir()) {
    const fixture = TestBed.createComponent(GunlukSandikKaliteDetayiComponent);
    fixture.componentRef.setInput('satir', s);
    fixture.detectChanges();
    let kapandi = 0;
    fixture.componentInstance.kapat.subscribe(() => kapandi++);
    return { fixture, el: fixture.nativeElement as HTMLElement, kapandi: () => kapandi };
  }
  const metin = (e: Element | null) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();

  it('sandığın madde sonuçlarını ekranın ucundan yükler; başlıkta sandık, proje ve kalite durumu; işlem düğmesi yok',
    async () => {
      const { fixture, el } = render();
      await fixture.whenStable();
      expect(servis.kaliteDetayi).toHaveBeenCalledOnceWith(7);
      const pencere = el.querySelector('[role="dialog"]')!;
      expect(pencere.getAttribute('aria-modal')).toBe('true');
      expect(metin(el.querySelector('#gkd-baslik'))).toBe('Madde Sonuçları');
      expect(metin(el.querySelector('#gkd-aciklama'))).toBe('Sandık 12 · PA600 · Deneme Müşteri');
      expect(metin(el.querySelector('.gkd-hap'))).toBe('Düzeltme bekliyor');
      expect(el.querySelector('.gkd-hap')!.getAttribute('data-ton')).toBe('danger');
      expect(el.querySelector('.gkd-onay')).toBeNull();
      expect(metin(el.querySelector('.kms-sayac'))).toBe('Uygun 1/2');
      expect(metin(el.querySelector('.kms-madde[data-madde="2"] .kms-madde__uygunsuzluk')))
        .toBe('Uygunsuzluk açıklaması: Mühür eksik');
      expect(el.querySelector('.kms-madde input, .kms-madde button')).toBeNull();
      expect(document.activeElement).toBe(el.querySelector('.tz-modal__close'));
    });

  it('onaylı sandıkta onaylayan · tarih yazar', () => {
    servis.kaliteDetayi.and.returnValue(of({
      isSuccess: true, value: kontrol({ gecerliOnayVar: true, kaliteDurumu: SandikKaliteDurumu.Onaylandi }),
    }));
    const { el } = render(satir({ onaylayanAdi: 'Veli Kalite', onayTarihi: '2026-12-06T11:20:00' }));
    expect(metin(el.querySelector('.gkd-onay'))).toBe('Onaylayan: Veli Kalite · 06.12.2026 11:20');
    expect(el.querySelector('.gkd-onay')!.classList).toContain('is-onayli');
    expect(metin(el.querySelector('.gkd-hap'))).toBe('Onaylandı');
    expect(el.querySelector('.gkd-kayit')).toBeNull();
  });

  describe('Onay Alan satırı: onay kaydının bugünkü durumu', () => {
    const onayAlan = (durum: SandikKaliteOnayGecmisDurumu) => satir({
      onaylayanAdi: 'Veli Kalite', onayTarihi: '2026-12-06T11:20:00', onayKaydiDurumu: durum,
    });

    it('geçerli kayıt ve güncel onaylı: rozet "Geçerli", onaylayan yeşil', () => {
      servis.kaliteDetayi.and.returnValue(of({
        isSuccess: true, value: kontrol({ gecerliOnayVar: true, kaliteDurumu: SandikKaliteDurumu.Onaylandi }),
      }));
      const { el } = render(onayAlan(SandikKaliteOnayGecmisDurumu.Gecerli));
      expect(metin(el.querySelector('.gkd-kayit'))).toBe('Onay kaydı: Geçerli');
      expect(el.querySelector('.gkd-kayit')!.getAttribute('data-ton')).toBe('gecerli');
      expect(el.querySelector('.gkd-onay')!.classList).toContain('is-onayli');
    });

    it('kaldırılan kayıt: rozet "Kaldırıldı"; onayı veren nötr, "onaylı" görünümü yok', () => {
      const { el } = render(onayAlan(SandikKaliteOnayGecmisDurumu.Kaldirildi));
      expect(metin(el.querySelector('.gkd-kayit'))).toBe('Onay kaydı: Kaldırıldı');
      expect(el.querySelector('.gkd-kayit')!.getAttribute('data-ton')).toBe('kaldirildi');
      const onay = el.querySelector('.gkd-onay')!;
      expect(metin(onay)).toBe('Onayı veren: Veli Kalite · 06.12.2026 11:20');
      expect(onay.classList).not.toContain('is-onayli');
      expect(onay.querySelector('.ri-shield-check-line')).toBeNull();
      expect(metin(el.querySelector('.gkd-hap'))).toBe('Düzeltme bekliyor');
    });

    it('düşen kayıt: sandık sonradan yeniden onaylı olsa da günün onayı yeşil gösterilmez', () => {
      servis.kaliteDetayi.and.returnValue(of({
        isSuccess: true, value: kontrol({ gecerliOnayVar: true, kaliteDurumu: SandikKaliteDurumu.Onaylandi }),
      }));
      const { el } = render(onayAlan(SandikKaliteOnayGecmisDurumu.Dustu));
      expect(metin(el.querySelector('.gkd-kayit'))).toBe('Onay kaydı: Düştü');
      expect(el.querySelector('.gkd-onay')!.classList).not.toContain('is-onayli');
      expect(metin(el.querySelector('.gkd-onay'))).toContain('Onayı veren:');
    });
  });

  it('başka listede güncel durum Onaylandı değilse onay bilgisi gösterilmez', () => {
    const { el } = render(satir({ onaylayanAdi: 'Veli Kalite', onayTarihi: '2026-12-06T11:20:00' }));
    expect(el.querySelector('.gkd-onay')).toBeNull();
    expect(el.querySelector('.gkd-kayit')).toBeNull();
  });

  it('yüklenirken bekleme gösterilir (durum satırdan)', () => {
    servis.kaliteDetayi.and.returnValue(new Subject<ApiResult<SandikKaliteKontrolDto>>());
    const { el } = render();
    expect(metin(el.querySelector('.gkd-durum'))).toBe('Madde sonuçları yükleniyor…');
    expect(el.querySelector('app-sandik-kalite-madde-sonuclari')).toBeNull();
    expect(metin(el.querySelector('.gkd-hap'))).toBe('Düzeltme bekliyor');
  });

  it('hata: sunucu mesajı (takip kodlu) ve "Tekrar dene" yeniden yükler', () => {
    servis.kaliteDetayi.and.returnValue(of({
      isSuccess: false, statusCode: 403, error: 'Bu işlem için yetkiniz yok. · Takip: abc-1',
    }));
    const { fixture, el } = render();
    expect(metin(el.querySelector('.gkd-durum--hata'))).toContain('Bu işlem için yetkiniz yok. · Takip: abc-1');

    servis.kaliteDetayi.and.returnValue(of({ isSuccess: true, value: kontrol() }));
    el.querySelector<HTMLButtonElement>('.gkd-tekrar')!.click();
    fixture.detectChanges();
    expect(servis.kaliteDetayi).toHaveBeenCalledTimes(2);
    expect(el.querySelector('app-sandik-kalite-madde-sonuclari')).not.toBeNull();
  });

  it('ağ hatası genel mesaj yazar; akış bitmez', () => {
    servis.kaliteDetayi.and.returnValue(throwError(() => new Error('ağ')));
    const { fixture, el } = render();
    expect(metin(el.querySelector('.gkd-durum--hata'))).toContain('Madde sonuçları yüklenemedi.');
    servis.kaliteDetayi.and.returnValue(of({ isSuccess: true, value: kontrol() }));
    el.querySelector<HTMLButtonElement>('.gkd-tekrar')!.click();
    fixture.detectChanges();
    expect(el.querySelector('.gkd-durum--hata')).toBeNull();
  });

  it('Kapat, başlıktaki kapat, arka plan ve Esc kapatır', () => {
    const { el, kapandi } = render();
    el.querySelector<HTMLButtonElement>('.gkd-kapat')!.click();
    el.querySelector<HTMLButtonElement>('.tz-modal__close')!.click();
    el.querySelector<HTMLElement>('.tz-modal-backdrop')!.click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(kapandi()).toBe(4);
  });
});
