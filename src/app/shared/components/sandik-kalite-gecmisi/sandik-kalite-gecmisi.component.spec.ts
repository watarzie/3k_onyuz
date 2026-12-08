import { TestBed } from '@angular/core/testing';
import { Observable, Subject, of } from 'rxjs';
import {
  SandikKaliteOnayKaldirmaTuru, SandikKaliteOnayGecmisDurumu,
} from '../../../core/constants/enums';
import { SandikService } from '../../../core/services/sandik.service';
import { TranslationService } from '../../../core/services/translation.service';
import { ApiResult } from '../../models/common.model';
import {
  SandikKaliteOnayGecmisiDto, SandikKaliteOnayKaydiDto, sandikKaliteDurumu, sandikKaliteGecmisiSatirlari,
  sandikKaliteKaldirmaTuruAnahtari,
} from '../../models/sandik-kalite-gecmisi.model';
import { SandikKaliteGecmisiComponent } from './sandik-kalite-gecmisi.component';
import { GridService } from '../../../core/services/grid.service';

const kayit = (id: number, ek: Partial<SandikKaliteOnayKaydiDto> = {}): SandikKaliteOnayKaydiDto => ({
  id, onaylayanAdi: 'Ayşe Kalite', onayTarihi: '2026-11-10T09:15:00', kapanmaTarihi: '2026-11-10T08:40:00',
  durumId: SandikKaliteOnayGecmisDurumu.Gecerli, kaldiranAdi: null, kaldirmaTarihi: null, kaldirmaTuruId: null,
  kaldirmaGerekcesi: null, ...ek,
});

const gecmis = (kayitlar: SandikKaliteOnayKaydiDto[], gecerliOnayVar = false): SandikKaliteOnayGecmisiDto => ({
  sandikId: 30, sandikNo: '7', gecerliOnayVar, kayitlar,
});

describe('Sandık kalite onay geçmişi: görünüm yardımcıları', () => {
  it('durum ve kaldırma türü sayıları çeviri anahtarına çevrilir; bilinmeyen sayı ad olarak gösterilmez', () => {
    expect(sandikKaliteDurumu(SandikKaliteOnayGecmisDurumu.Gecerli).ton).toBe('gecerli');
    expect(sandikKaliteDurumu(SandikKaliteOnayGecmisDurumu.Kaldirildi).ton).toBe('kaldirildi');
    expect(sandikKaliteDurumu(SandikKaliteOnayGecmisDurumu.Dustu).ton).toBe('dustu');
    expect(sandikKaliteDurumu(99)).toEqual({ ton: 'bilinmiyor', anahtar: 'SANDIK_KALITE_GECMISI.DURUM.BILINMIYOR' });

    expect(sandikKaliteKaldirmaTuruAnahtari(null)).toBeNull();
    expect(sandikKaliteKaldirmaTuruAnahtari(SandikKaliteOnayKaldirmaTuru.ElleKaldirildi))
      .toBe('SANDIK_KALITE_GECMISI.TUR.ELLE_KALDIRILDI');
    expect(sandikKaliteKaldirmaTuruAnahtari(SandikKaliteOnayKaldirmaTuru.DuzeltmeyeAcildi))
      .toBe('SANDIK_KALITE_GECMISI.TUR.DUZELTMEYE_ACILDI');
    expect(sandikKaliteKaldirmaTuruAnahtari(42)).toBe('SANDIK_KALITE_GECMISI.TUR.BILINMIYOR');
  });

  it('en yeni onay önde; aynı anda verilenlerde büyük id önde; boş alanlar null kalır', () => {
    const satirlar = sandikKaliteGecmisiSatirlari([
      kayit(1, { onayTarihi: '2026-11-01T10:00:00' }),
      kayit(3, { onayTarihi: '2026-11-05T10:00:00', kapanmaTarihi: null }),
      kayit(2, { onayTarihi: '2026-11-05T10:00:00', onaylayanAdi: '  ' }),
    ]);
    expect(satirlar.map(s => s.id)).toEqual([3, 2, 1]);
    expect(satirlar[0].kapanmaTarihi).toBeNull();
    expect(satirlar[1].onaylayan).toBe('—');
    expect(satirlar[2].onayTarihi).toBe('01.11.2026 10:00');
    expect(satirlar[2].kaldirmaVar).toBeFalse();
  });
});

describe('Sandık kalite onay geçmişi bileşeni', () => {
  let sandikApi: jasmine.SpyObj<SandikService>;

  beforeEach(() => {
    sandikApi = jasmine.createSpyObj<SandikService>('SandikService', ['kaliteOnayGecmisi']);
    TestBed.configureTestingModule({
      imports: [SandikKaliteGecmisiComponent],
      providers: [
        { provide: SandikService, useValue: sandikApi },
        // 3K bağlamında Grid uçları çağrılmaz; bileşen GridService'i inject() ile alır.
        { provide: GridService, useValue: {} },
      ],
    });
    TestBed.inject(TranslationService).switchLanguage('tr');
  });

  function render(sandikId = 30) {
    const fixture = TestBed.createComponent(SandikKaliteGecmisiComponent);
    fixture.componentRef.setInput('sandikId', sandikId);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('yüklenirken durum satırı gösterir', () => {
    sandikApi.kaliteOnayGecmisi.and.returnValue(
      new Subject<ApiResult<SandikKaliteOnayGecmisiDto>>() as Observable<ApiResult<SandikKaliteOnayGecmisiDto>>);
    const { el } = render();
    expect(el.querySelector('.skg-durum[role="status"]')!.textContent).toContain('yükleniyor');
    expect(el.querySelector('.skg')!.getAttribute('aria-busy')).toBe('true');
    expect(sandikApi.kaliteOnayGecmisi).toHaveBeenCalledOnceWith(30);
  });

  it('kayıt yoksa boş durum ve "geçerli onay yok" hapı', () => {
    sandikApi.kaliteOnayGecmisi.and.returnValue(of({ isSuccess: true, value: gecmis([]) }));
    const { el } = render();
    expect(el.querySelector('.skg-gecerli-yok')).not.toBeNull();
    expect(el.querySelector('.skg-kayit-sayisi')!.textContent).toContain('0 kayıt');
    expect(el.querySelector('.skg-bos')!.textContent).toContain('Kalite onayı kaydı yok');
    expect(el.querySelector('.skg-liste')).toBeNull();
  });

  it('hata: sunucu mesajı ve "Tekrar dene" yeniden yükler', () => {
    sandikApi.kaliteOnayGecmisi.and.returnValues(
      of({ isSuccess: false, error: 'Sandık bulunamadı. · Takip: abc', statusCode: 404 }),
      of({ isSuccess: true, value: gecmis([kayit(5)], true) }),
    );
    const { fixture, el } = render();
    const hata = el.querySelector('.skg-bos--hata[role="alert"]')!;
    expect(hata.textContent).toContain('Kalite onay geçmişi yüklenemedi.');
    expect(hata.querySelector('.skg-hata-mesaji')!.textContent).toContain('Sandık bulunamadı. · Takip: abc');

    el.querySelector<HTMLButtonElement>('.skg-tekrar')!.click();
    fixture.detectChanges();
    expect(sandikApi.kaliteOnayGecmisi).toHaveBeenCalledTimes(2);
    expect(el.querySelector('.skg-bos--hata')).toBeNull();
    expect(el.querySelectorAll('.skg-kayit').length).toBe(1);
    expect(el.querySelector('.skg-gecerli-var')).not.toBeNull();
  });

  it('kayıtlar: durum rozeti tonu, onay/kapanma, kaldırma bilgisi, tür etiketi ve düşen onay notu', () => {
    sandikApi.kaliteOnayGecmisi.and.returnValue(of({
      isSuccess: true,
      value: gecmis([
        kayit(1, {
          onayTarihi: '2026-11-01T10:00:00', durumId: SandikKaliteOnayGecmisDurumu.Kaldirildi,
          kaldiranAdi: 'Mehmet Şef', kaldirmaTarihi: '2026-11-02T11:30:00',
          kaldirmaTuruId: SandikKaliteOnayKaldirmaTuru.ElleKaldirildi, kaldirmaGerekcesi: 'Çivi eksik.',
        }),
        kayit(2, { onayTarihi: '2026-11-03T10:00:00', durumId: SandikKaliteOnayGecmisDurumu.Dustu }),
        kayit(3, { onayTarihi: '2026-11-04T10:00:00' }),
      ], true),
    }));
    const { el } = render();
    const kayitlar = Array.from(el.querySelectorAll<HTMLElement>('.skg-kayit'));

    expect(kayitlar.map(k => k.dataset['ton'])).toEqual(['gecerli', 'dustu', 'kaldirildi']);
    expect(kayitlar.map(k => k.querySelector('.skg-rozet')!.textContent!.trim()))
      .toEqual(['Geçerli', 'Düştü', 'Kaldırıldı']);
    expect(el.querySelector('.skg-kayit-sayisi')!.textContent).toContain('3 kayıt');

    const [gecerli, dustu, kaldirilan] = kayitlar;
    expect(gecerli.querySelector('.skg-onaylayan')!.textContent).toContain('Ayşe Kalite');
    expect(gecerli.textContent).toContain('04.11.2026 10:00');
    expect(gecerli.textContent).toContain('10.11.2026 08:40');
    expect(gecerli.querySelector('.skg-bilgi--kaldirma')).toBeNull();
    expect(gecerli.querySelector('.skg-not')).toBeNull();

    expect(dustu.querySelector('.skg-not')!.textContent).toContain('Sandık geri açıldığı için bu onay düştü.');
    expect(dustu.querySelector('.skg-bilgi--kaldirma')).toBeNull();

    expect(kaldirilan.querySelector('.skg-kaldiran')!.textContent).toContain('Mehmet Şef');
    expect(kaldirilan.textContent).toContain('02.11.2026 11:30');
    expect(kaldirilan.querySelector('.skg-tur')!.textContent).toContain('Elle kaldırıldı');
    expect(kaldirilan.querySelector('.skg-gerekce')!.textContent).toContain('Çivi eksik.');
  });

  it('kaldıranı boş (arka plan işi) kayıtta tire; bilinmeyen tür "Diğer"; gerekçe yoksa gerekçe satırı yok', () => {
    sandikApi.kaliteOnayGecmisi.and.returnValue(of({
      isSuccess: true,
      value: gecmis([kayit(4, {
        durumId: SandikKaliteOnayGecmisDurumu.Kaldirildi, kaldirmaTarihi: '2026-11-12T07:00:00', kaldirmaTuruId: 9,
      })]),
    }));
    const { el } = render();
    expect(el.querySelector('.skg-kaldiran')!.textContent!.trim()).toBe('—');
    expect(el.querySelector('.skg-tur')!.textContent).toContain('Diğer');
    expect(el.querySelector('.skg-gerekce')).toBeNull();
  });

  it('sunucu metinleri düz metin basılır (HTML işlenmez)', () => {
    sandikApi.kaliteOnayGecmisi.and.returnValue(of({
      isSuccess: true,
      value: gecmis([kayit(6, {
        onaylayanAdi: '<img src=x onerror=alert(1)>', durumId: SandikKaliteOnayGecmisDurumu.Kaldirildi,
        kaldiranAdi: 'X', kaldirmaTarihi: '2026-11-12T07:00:00',
        kaldirmaTuruId: SandikKaliteOnayKaldirmaTuru.ElleKaldirildi, kaldirmaGerekcesi: '<b>kalın</b>',
      })]),
    }));
    const { el } = render();
    expect(el.querySelector('.skg img, .skg b')).toBeNull();
    expect(el.querySelector('.skg-onaylayan')!.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(el.querySelector('.skg-gerekce')!.textContent).toContain('<b>kalın</b>');
  });

  it('sandık değişince eski yanıt yenisinin üstüne yazılmaz', () => {
    const ilk = new Subject<ApiResult<SandikKaliteOnayGecmisiDto>>();
    const ikinci = new Subject<ApiResult<SandikKaliteOnayGecmisiDto>>();
    sandikApi.kaliteOnayGecmisi.and.returnValues(ilk, ikinci);
    const { fixture, el } = render(30);
    fixture.componentRef.setInput('sandikId', 31);
    fixture.detectChanges();
    expect(sandikApi.kaliteOnayGecmisi.calls.allArgs()).toEqual([[30], [31]]);

    ilk.next({ isSuccess: true, value: gecmis([kayit(1), kayit(2)]) });
    ikinci.next({ isSuccess: true, value: { ...gecmis([kayit(9)]), sandikId: 31 } });
    fixture.detectChanges();
    expect(fixture.componentInstance.gecmis()!.sandikId).toBe(31);
    expect(el.querySelectorAll('.skg-kayit').length).toBe(1);
  });

  it('EN sözlükte de etiketler çevrilir', () => {
    TestBed.inject(TranslationService).switchLanguage('en');
    sandikApi.kaliteOnayGecmisi.and.returnValue(of({
      isSuccess: true, value: gecmis([kayit(1, { durumId: SandikKaliteOnayGecmisDurumu.Dustu })]),
    }));
    const { el } = render();
    expect(el.querySelector('.skg-rozet')!.textContent).toContain('Lapsed');
    expect(el.querySelector('.skg-kayit-sayisi')!.textContent).toContain('Records: 1');
    TestBed.inject(TranslationService).switchLanguage('tr');
  });
});
