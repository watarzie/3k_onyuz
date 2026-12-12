import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { DashboardComponent } from './dashboard.component';
import { DashboardService } from '../../core/services/dashboard.service';
import { PermissionService } from '../../core/services/permission.service';
import { AuthService } from '../../core/auth/auth.service';
import { YETKI } from '../../core/constants/yetki-kodlari';
import { ApiResult } from '../../shared/models/common.model';
import {
  DashboardGenelBakisDto,
  DashboardOzetDto,
} from '../../shared/models/dashboard.model';

function basari<T>(value: T): ApiResult<T> {
  return { isSuccess: true, value } as ApiResult<T>;
}

function genelBakis(degisiklik: Partial<DashboardGenelBakisDto> = {}): DashboardGenelBakisDto {
  return {
    olusturmaZamani: '2026-12-12T09:30:00',
    gorunenProjeTipleri: [1],
    operasyon: {
      aktifProje: 12,
      yaklasanSevk: 4,
      bugunKapananSandik: 3,
      buHaftaKapananSandik: 18,
      gecenHaftaKapananSandik: 12,
      bugunSevkEdilenSandik: 1,
      son30GunSevkEdilenSandik: 40,
      onceki30GunSevkEdilenSandik: 50,
      haftalikEgilim: Array.from({ length: 12 }, (_, i) => ({
        haftaBaslangici: `2026-09-${String(i + 1).padStart(2, '0')}T00:00:00`,
        kapananSandik: i,
        sevkEdilenSandik: i,
      })),
      sandikDurumlari: [
        { durumId: 1, durumMetni: 'Boş', sandikSayisi: 2 },
        { durumId: 3, durumMetni: 'Kapandı', sandikSayisi: 6 },
      ],
    },
    sevkTakvimi: {
      toplamKayit: 1,
      kayitlar: [
        {
          projeId: 7,
          projeNo: 'PA-700',
          musteri: 'Müşteri A',
          projeTipiId: 1,
          durumId: 2,
          durumMetni: 'Devam',
          planlananSevkTarihi: '2026-12-10T00:00:00',
          kalanGun: -2,
          toplamSandik: 10,
          hazirSandik: 4,
        },
      ],
    },
    onaylar: null,
    sonHareketler: null,
    ...degisiklik,
  };
}

function ozet(): DashboardOzetDto {
  const tip = (projeTipiId: number, h: number, t: number, s: number, e: number) => ({
    projeTipiId, projeTipiMetni: '', toplamProje: h + t + s + e, hazirlananProje: h, tamamlananProje: t,
    sevkEdilenProje: s, eksikSevkEdilenProje: e, toplamSandik: 0, eksikUrunSayisi: 0, toplamDepoSandik: 0,
    tamamlanmaYuzdesi: 0, depoDagilimlari: [], sandikDurumOzetleri: [],
  });
  return {
    eksikUrunSayisi: 5,
    toplamDepoSandik: 0,
    depoDagilimlari: [
      { depoLokasyonId: 1, depoLokasyonMetni: 'Belirsiz', sandikSayisi: 50 },
      { depoLokasyonId: 2, depoLokasyonMetni: '3K', sandikSayisi: 10 },
      { depoLokasyonId: 4, depoLokasyonMetni: 'Seymen', sandikSayisi: 30 },
    ],
    projeTipiOzetleri: [tip(2, 2, 0, 0, 0), tip(1, 4, 2, 3, 1)],
    sandikDurumOzetleri: [],
  } as unknown as DashboardOzetDto;
}

describe('DashboardComponent', () => {
  let servis: jasmine.SpyObj<DashboardService>;
  let izinler: Set<string>;

  interface KurAyari {
    genelYanit?: ApiResult<DashboardGenelBakisDto>;
    ozetYanit?: ApiResult<DashboardOzetDto>;
  }

  function kur(genel: DashboardGenelBakisDto, ayar: KurAyari = {}) {
    servis = jasmine.createSpyObj<DashboardService>('DashboardService', [
      'genelBakis',
      'ozet',
      'projeler',
      'sahayaAktarilanSandiklar',
      'projeSecenekleri',
      'projeSandikDurumlari',
      'projeDurumSandiklari',
    ]);
    servis.genelBakis.and.returnValue(of(ayar.genelYanit ?? basari(genel)));
    servis.ozet.and.returnValue(of(ayar.ozetYanit ?? basari(ozet())));
    servis.projeler.and.returnValue(of(basari({ items: [], totalCount: 0, page: 1, pageSize: 20, hasMore: false })));

    TestBed.configureTestingModule({
      imports: [DashboardComponent],
      providers: [
        provideRouter([]),
        { provide: DashboardService, useValue: servis },
        {
          provide: PermissionService,
          useValue: { hasAccess: (kod: string) => izinler.has(kod), canWrite: () => false },
        },
        { provide: AuthService, useValue: { currentUser: signal({ adSoyad: 'Ayşe Yılmaz' }) } },
      ],
    });
    const fixture = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    izinler = new Set<string>([YETKI.DASHBOARD]);
  });

  it('izinli bölümleri çizer, null bölümleri (onay, hareket) hiç çizmez', () => {
    const el: HTMLElement = kur(genelBakis()).nativeElement;
    expect(el.querySelectorAll('app-pano-kpi').length).toBe(4);
    expect(el.querySelector('app-operasyon-nabzi')).not.toBeNull();
    expect(el.querySelector('app-sevk-takvimi')).not.toBeNull();
    expect(el.querySelector('app-bekleyen-islerim')).toBeNull();
    expect(el.querySelector('app-son-hareketler')).toBeNull();
    expect(el.querySelector('app-operasyon-detaylari')).not.toBeNull();
  });

  it('kullanıcının ilk adıyla karşılar', () => {
    const el: HTMLElement = kur(genelBakis()).nativeElement;
    expect(el.querySelector('.hero__selam')?.textContent).toContain('Ayşe');
  });

  it('proje tipi görmeyen kullanıcıda proje bölümleri ve proje uçları çağrılmaz', () => {
    const el: HTMLElement = kur(
      genelBakis({
        gorunenProjeTipleri: [],
        operasyon: null,
        sevkTakvimi: null,
        onaylar: { bekleyenSayisi: 0, ilkKayitlar: [], taleplerimBekleyen: 0 },
      }),
    ).nativeElement;
    expect(el.querySelector('app-pano-kpi')).toBeNull();
    expect(el.querySelector('app-operasyon-detaylari')).toBeNull();
    expect(el.querySelector('app-bekleyen-islerim')).not.toBeNull();
    expect(servis.ozet).not.toHaveBeenCalled();
  });

  it('hiçbir bölüm yoksa boş durum gösterir', () => {
    const el: HTMLElement = kur(
      genelBakis({ gorunenProjeTipleri: [], operasyon: null, sevkTakvimi: null, onaylar: null, sonHareketler: null }),
    ).nativeElement;
    expect(el.querySelector('.pano-bos--genis')).not.toBeNull();
  });

  it('kısayollar yalnız izinli hedefler için görünür', () => {
    izinler.add(YETKI.DEPO_DURUMU);
    const el: HTMLElement = kur(genelBakis()).nativeElement;
    const kisayollar = Array.from(el.querySelectorAll('.kisayol')).map((a) => a.getAttribute('href'));
    expect(kisayollar).toEqual(['/depo-durumu']);
  });

  it('gecikme KPI ve çipi yerine sevke hazır sandık gösterilir', () => {
    const el: HTMLElement = kur(genelBakis()).nativeElement;
    const metin = (el.textContent ?? '').toLocaleLowerCase('tr-TR');
    expect(metin).not.toContain('gecik');
    expect(el.querySelector('.ri-alarm-warning-line')).toBeNull();
  });

  it('ekranda Ambalaj veya Finans metni yoktur', () => {
    const el: HTMLElement = kur(
      genelBakis({
        onaylar: { bekleyenSayisi: 1, ilkKayitlar: [{ id: 1, islemKodu: 'PROJE_KILIDI_AC', islemAciklamasi: 'Kilit aç', talepEdenKisi: 'Ali', olusturulmaTarihi: '2026-12-11T09:00:00' }], taleplerimBekleyen: 0 },
      }),
    ).nativeElement;
    const metin = (el.textContent ?? '').toLocaleLowerCase('tr-TR');
    expect(metin).not.toContain('finans');
    expect(metin).not.toContain('ambalaj');
  });
  it('403 yanıtında bağlantı hatası değil izin durumu gösterir', () => {
    const el: HTMLElement = kur(genelBakis(), {
      genelYanit: { isSuccess: false, statusCode: 403, error: 'Yetkiniz yok' } as ApiResult<DashboardGenelBakisDto>,
    }).nativeElement;
    expect(el.querySelector('.ri-lock-line')).not.toBeNull();
    expect(el.querySelector('.pano-bos__ikon--hata')).toBeNull();
    expect(servis.ozet).not.toHaveBeenCalled();
  });

  it('sunucu hatasında sunucunun mesajını (takip kodu dahil) gösterir', () => {
    const el: HTMLElement = kur(genelBakis(), {
      genelYanit: { isSuccess: false, statusCode: 500, error: 'Beklenmeyen hata. Takip: abc123' } as ApiResult<DashboardGenelBakisDto>,
    }).nativeElement;
    expect(el.textContent).toContain('Takip: abc123');
  });

  it('portföy her görünen tipi durum dilimleriyle çizer ve sevk oranını verir', () => {
    const el: HTMLElement = kur(genelBakis()).nativeElement;
    const satirlar = el.querySelectorAll('.portfoy');
    expect(satirlar.length).toBe(2);
    // Normal: 4 hazırlanıyor, 2 tamamlandı, 3 sevk + 1 eksik sevk (sevk dilimine katılır) → 3 dilim; Saha: 1 dilim.
    expect(satirlar[0].querySelectorAll('.portfoy__cubuk span').length).toBe(3);
    expect(satirlar[0].textContent).not.toContain('Eksik sevk');
    expect(satirlar[1].querySelectorAll('.portfoy__cubuk span').length).toBe(1);
    // (3 + 1) / 12 = %33
    expect(el.querySelector('[aria-labelledby="portfoyBaslik"] .pano-rozet')?.textContent).toContain('33');
  });

  it('özet isteği başarısızsa portföy "proje yok" yerine hata gösterir', () => {
    const el: HTMLElement = kur(genelBakis(), {
      ozetYanit: { isSuccess: false, statusCode: 500, error: 'Sunucu hatası' } as ApiResult<DashboardOzetDto>,
    }).nativeElement;
    expect(el.querySelector('.portfoy-liste')).toBeNull();
    expect(el.textContent).toContain('Sunucu hatası');
  });

  it('depo rengi depo kimliğine bağlıdır, sıralamaya değil', () => {
    const fixture = kur(genelBakis());
    const depolar = fixture.componentInstance.depolar();
    // Sıra sayıya göre (Seymen önde) ama renk kimlik sırasından: 3K (2) → 1, Seymen (4) → 2.
    expect(depolar.map((d) => [d.ad, d.renk])).toEqual([['Seymen', 2], ['3K', 1]]);
  });
});
