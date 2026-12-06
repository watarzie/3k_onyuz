import {
  GunlukSandikListesi, ProjeTipi, SandikKaliteDurumu, SandikKaliteOnayGecmisDurumu,
} from '../../core/constants/enums';
import {
  GunlukSandikSatiriDto, beklemeSuresiMetni, gunGecerliMi, gunlukKisiGosterimi, gunlukOnayBasligi,
  gunlukProjeTipiAnahtari, gunlukSandikSatirGorunumu, gunlukZamanMetni, kapanisKaynagiAnahtari, turkiyeGunu,
} from './gunluk-sandik-takibi.model';
import { SandikDurumOlayKaynagi } from './sandik-durum.model';
import { sandikKaliteDurumGorunumu, sandikKaliteMaddeSonucGorunumu } from './sandik-kalite-kontrol.model';

describe('Günlük Sandık Takibi yardımcıları', () => {
  describe('turkiyeGunu', () => {
    it('günü Türkiye saatine göre üretir; tarayıcının saat dilimi sonucu değiştirmez', () => {
      // 5 Aralık 21:30 UTC = 6 Aralık 00:30 Türkiye (UTC+3).
      expect(turkiyeGunu(new Date(Date.UTC(2026, 11, 5, 21, 30)))).toBe('2026-12-06');
      // 5 Aralık 20:59 UTC = 5 Aralık 23:59 Türkiye.
      expect(turkiyeGunu(new Date(Date.UTC(2026, 11, 5, 20, 59)))).toBe('2026-12-05');
      expect(turkiyeGunu(new Date(Date.UTC(2026, 0, 1, 9, 0)))).toBe('2026-01-01');
    });

    it('varsayılan şimdiki an; biçim yyyy-MM-dd', () => {
      expect(turkiyeGunu()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });
  });

  it('gunGecerliMi: yalnız gerçek takvim günü', () => {
    expect(gunGecerliMi('2026-12-06')).toBeTrue();
    expect(gunGecerliMi('2026-02-30')).toBeFalse();
    expect(gunGecerliMi('06.12.2026')).toBeFalse();
    expect(gunGecerliMi('')).toBeFalse();
    expect(gunGecerliMi(null)).toBeFalse();
  });

  describe('beklemeSuresiMetni', () => {
    it('dakika, saat ve gün; sıfır alt birim yazılmaz', () => {
      expect(beklemeSuresiMetni(0, 'tr')).toBe('0 dk');
      expect(beklemeSuresiMetni(45, 'tr')).toBe('45 dk');
      expect(beklemeSuresiMetni(60, 'tr')).toBe('1 sa');
      expect(beklemeSuresiMetni(185, 'tr')).toBe('3 sa 5 dk');
      expect(beklemeSuresiMetni(1440, 'tr')).toBe('1 gün');
      expect(beklemeSuresiMetni(2 * 1440 + 4 * 60 + 59, 'tr')).toBe('2 gün 4 sa');
    });

    it('İngilizce birimler', () => {
      expect(beklemeSuresiMetni(45, 'en')).toBe('45 min');
      expect(beklemeSuresiMetni(185, 'en')).toBe('3 h 5 min');
      expect(beklemeSuresiMetni(1500, 'en')).toBe('1 d 1 h');
    });

    it('bilinmeyen süre (kapanma tarihi yok) "—"', () => {
      expect(beklemeSuresiMetni(null, 'tr')).toBe('—');
      expect(beklemeSuresiMetni(undefined, 'tr')).toBe('—');
      expect(beklemeSuresiMetni(-5, 'tr')).toBe('—');
      expect(beklemeSuresiMetni(Number.NaN, 'en')).toBe('—');
    });
  });

  it('gunlukZamanMetni: seçilen günde yalnız saat, başka günde tam tarih', () => {
    expect(gunlukZamanMetni('2026-12-06T14:32:10', '2026-12-06')).toBe('14:32');
    expect(gunlukZamanMetni('2026-12-04T08:05:00', '2026-12-06')).toBe('04.12.2026 08:05');
    expect(gunlukZamanMetni(null, '2026-12-06')).toBeNull();
  });

  it('gunlukKisiGosterimi: ad; olay var ama kişi yoksa "Sistem"; olay yoksa null ("—")', () => {
    expect(gunlukKisiGosterimi(' Ali Usta ', '2026-12-06T09:00:00')).toEqual({ ad: 'Ali Usta', anahtar: null });
    expect(gunlukKisiGosterimi(null, '2026-12-06T09:00:00')).toEqual({ ad: null, anahtar: 'GUNLUK_SANDIK.SISTEM' });
    expect(gunlukKisiGosterimi('  ', '2026-12-06T09:00:00')).toEqual({ ad: null, anahtar: 'GUNLUK_SANDIK.SISTEM' });
    expect(gunlukKisiGosterimi(null, null)).toBeNull();
    expect(gunlukKisiGosterimi(undefined, undefined)).toBeNull();
  });

  it('kaynak ve proje tipi çeviri anahtarı (enum adı gösterilmez)', () => {
    expect(kapanisKaynagiAnahtari(SandikDurumOlayKaynagi.Toplu)).toBe('GUNLUK_SANDIK.KAYNAK.TOPLU');
    expect(kapanisKaynagiAnahtari(SandikDurumOlayKaynagi.Grid)).toBe('GUNLUK_SANDIK.KAYNAK.GRID');
    expect(kapanisKaynagiAnahtari(99)).toBe('GUNLUK_SANDIK.KAYNAK.BILINMIYOR');
    expect(kapanisKaynagiAnahtari(null)).toBeNull();
    expect(gunlukProjeTipiAnahtari(ProjeTipi.Saha)).toBe('GUNLUK_SANDIK.TIP.SAHA');
    expect(gunlukProjeTipiAnahtari(ProjeTipi.Yedek)).toBe('GUNLUK_SANDIK.TIP.YEDEK');
    expect(gunlukProjeTipiAnahtari(undefined)).toBe('GUNLUK_SANDIK.TIP.NORMAL');
  });

  it('kalite durumu ve madde sonucu etiket/ton eşlemesi', () => {
    expect(sandikKaliteDurumGorunumu(null))
      .toEqual({ anahtar: 'KALITE_KONTROL.DURUM.SANDIK_ACIK', ton: 'secondary' });
    expect(sandikKaliteDurumGorunumu(SandikKaliteDurumu.OnayBekliyor).ton).toBe('warning');
    expect(sandikKaliteDurumGorunumu(SandikKaliteDurumu.DuzeltmeBekliyor))
      .toEqual({ anahtar: 'KALITE_KONTROL.DURUM.DUZELTME_BEKLIYOR', ton: 'danger' });
    expect(sandikKaliteDurumGorunumu(SandikKaliteDurumu.Onaylandi).ton).toBe('success');
    expect(sandikKaliteDurumGorunumu(SandikKaliteDurumu.OnaysizSevkEdildi).anahtar)
      .toBe('KALITE_KONTROL.DURUM.ONAYSIZ_SEVK');
    expect(sandikKaliteDurumGorunumu(9 as SandikKaliteDurumu).anahtar).toBe('KALITE_KONTROL.DURUM.BILINMIYOR');
    expect(sandikKaliteMaddeSonucGorunumu(1).anahtar).toBe('KALITE_KONTROL.UYGUN');
    expect(sandikKaliteMaddeSonucGorunumu(2).ton).toBe('danger');
    expect(sandikKaliteMaddeSonucGorunumu(null).anahtar).toBe('KALITE_KONTROL.KONTROL_EDILMEDI');
  });

  describe('gunlukSandikSatirGorunumu', () => {
    const satir = (ek: Partial<GunlukSandikSatiriDto> = {}): GunlukSandikSatiriDto => ({
      sandikId: 7, sandikNo: '12', sandikAdi: null, projeId: 3, projeNo: 'PA600', musteri: 'Deneme A.Ş.',
      projeTipiId: ProjeTipi.Normal, sandikDurumId: 3, kapanmaTarihi: '2026-12-06T10:00:00', kapatanAdi: 'Deniz',
      kapanisTarihi: '2026-12-06T11:15:00', kapanisKaynagi: SandikDurumOlayKaynagi.Elle, gunIcindeKapanmaSayisi: 1,
      sonradanAcildi: false, kaliteDurumu: SandikKaliteDurumu.OnayBekliyor, uygunSayisi: 2, uygunsuzSayisi: 0,
      toplamMadde: 5, onaylayanAdi: null, onayTarihi: null, onayKaydiDurumu: null, beklemeDakikasi: null,
      ...ek,
    });

    it('Kapanan: günün son kapanışı, kaynak; tek kapanışta sayı yok', () => {
      const g = gunlukSandikSatirGorunumu(satir(), GunlukSandikListesi.Kapanan, '2026-12-06', 'tr');
      expect(g.kapanisZamani).toBe('11:15');
      expect(g.kaynakAnahtari).toBe('GUNLUK_SANDIK.KAYNAK.ELLE');
      expect(g.kapanisSayisi).toBeNull();
      expect(g.onayKaydi).toBeNull();
      expect(g.bekleme).toBe('—');
    });

    it('aynı gün birden çok kapanış sayısı; kapanış olayı yoksa güncel kapanma', () => {
      expect(gunlukSandikSatirGorunumu(satir({ gunIcindeKapanmaSayisi: 3 }), GunlukSandikListesi.Kapanan,
        '2026-12-06', 'tr').kapanisSayisi).toBe(3);
      const bekleyen = gunlukSandikSatirGorunumu(satir({
        kapanisTarihi: null, kapanmaTarihi: '2026-12-01T09:00:00', beklemeDakikasi: 7300,
      }), GunlukSandikListesi.Bekleyen, '2026-12-06', 'tr');
      expect(bekleyen.kapanisZamani).toBe('01.12.2026 09:00');
      expect(bekleyen.bekleme).toBe('5 gün 1 sa');
    });

    it('Bekleyen zamanı bugünle karşılaştırılır: seçilen günde olsa da başka gündeyse tam tarih, bugünse saat', () => {
      const s = satir({ kapanisTarihi: '2026-12-01T09:00:00', kapanmaTarihi: '2026-12-01T09:00:00' });
      // Seçilen gün 1 Aralık, bugün 6 Aralık: Bekleyen şu anı gösterir, saat tek başına yanıltır.
      expect(gunlukSandikSatirGorunumu(s, GunlukSandikListesi.Bekleyen, '2026-12-01', 'tr', '2026-12-06')
        .kapanisZamani).toBe('01.12.2026 09:00');
      expect(gunlukSandikSatirGorunumu(s, GunlukSandikListesi.Kapanan, '2026-12-01', 'tr', '2026-12-06')
        .kapanisZamani).toBe('09:00');
      const bugunku = satir({ kapanisTarihi: '2026-12-06T08:30:00' });
      expect(gunlukSandikSatirGorunumu(bugunku, GunlukSandikListesi.Bekleyen, '2026-12-01', 'tr', '2026-12-06')
        .kapanisZamani).toBe('08:30');
      // Seçilen günden farklı günün zamanı Kapanan/Onay Alan'da da tam tarihle.
      expect(gunlukSandikSatirGorunumu(bugunku, GunlukSandikListesi.OnayAlan, '2026-12-01', 'tr', '2026-12-06')
        .kapanisZamani).toBe('06.12.2026 08:30');
    });

    it('kapatan ve onaylayan: kişisiz olayda "Sistem", olay yoksa null', () => {
      const sistem = gunlukSandikSatirGorunumu(satir({ kapatanAdi: null }), GunlukSandikListesi.Kapanan,
        '2026-12-06', 'tr');
      expect(sistem.kapatan).toEqual({ ad: null, anahtar: 'GUNLUK_SANDIK.SISTEM' });
      expect(sistem.onaylayan).toBeNull();
      const yok = gunlukSandikSatirGorunumu(satir({ kapatanAdi: null, kapanisTarihi: null }),
        GunlukSandikListesi.Bekleyen, '2026-12-06', 'tr');
      expect(yok.kapatan).toBeNull();
      const onayli = gunlukSandikSatirGorunumu(satir({ onaylayanAdi: null, onayTarihi: '2026-12-06T12:00:00' }),
        GunlukSandikListesi.OnayAlan, '2026-12-06', 'tr');
      expect(onayli.onaylayan).toEqual({ ad: null, anahtar: 'GUNLUK_SANDIK.SISTEM' });
    });

    it('Onay Alan: kayıt durumu yalnız bu listede', () => {
      const s = satir({
        onaylayanAdi: 'Ayşe', onayTarihi: '2026-12-06T15:00:00',
        onayKaydiDurumu: SandikKaliteOnayGecmisDurumu.Dustu, kaliteDurumu: null, sonradanAcildi: true,
      });
      const g = gunlukSandikSatirGorunumu(s, GunlukSandikListesi.OnayAlan, '2026-12-06', 'tr');
      expect(g.onayZamani).toBe('15:00');
      expect(g.onayKaydi).toEqual({ anahtar: 'SANDIK_KALITE_GECMISI.DURUM.DUSTU', ton: 'dustu' });
      expect(g.kaliteDurumu.anahtar).toBe('KALITE_KONTROL.DURUM.SANDIK_ACIK');
      expect(gunlukSandikSatirGorunumu(s, GunlukSandikListesi.Kapanan, '2026-12-06', 'tr').onayKaydi).toBeNull();
    });
  });

  describe('gunlukOnayBasligi (madde sonuçları penceresi)', () => {
    const onay = { onaylayanAdi: 'Veli Kalite', onayTarihi: '2026-12-06T11:20:00' };

    it('yeşil "Onaylayan" yalnız güncel durum Onaylandı iken (Kapanan satırı, kayıt durumu yok)', () => {
      expect(gunlukOnayBasligi({ ...onay, onayKaydiDurumu: null }, SandikKaliteDurumu.Onaylandi)).toEqual({
        onay: { metin: 'Veli Kalite · 06.12.2026 11:20', onayli: true, etiketAnahtari: 'GUNLUK_SANDIK.ONAYLAYAN' },
        kayit: null,
      });
      expect(gunlukOnayBasligi({ ...onay, onayKaydiDurumu: null }, SandikKaliteDurumu.OnayBekliyor).onay).toBeNull();
      expect(gunlukOnayBasligi({ onaylayanAdi: null, onayTarihi: null, onayKaydiDurumu: null },
        SandikKaliteDurumu.Onaylandi).onay).toBeNull();
    });

    it('Onay Alan: geçerli kayıt ve onaylı sandıkta yeşil; rozet "Geçerli"', () => {
      const b = gunlukOnayBasligi({ ...onay, onayKaydiDurumu: SandikKaliteOnayGecmisDurumu.Gecerli },
        SandikKaliteDurumu.Onaylandi);
      expect(b.onay?.onayli).toBeTrue();
      expect(b.kayit).toEqual({ anahtar: 'SANDIK_KALITE_GECMISI.DURUM.GECERLI', ton: 'gecerli' });
    });

    it('Onay Alan: kaldırılan ya da düşen kayıtta "Onayı veren" nötr; sandık sonradan yeniden onaylı olsa da', () => {
      const kaldirildi = gunlukOnayBasligi({ ...onay, onayKaydiDurumu: SandikKaliteOnayGecmisDurumu.Kaldirildi },
        SandikKaliteDurumu.DuzeltmeBekliyor);
      expect(kaldirildi.onay).toEqual({
        metin: 'Veli Kalite · 06.12.2026 11:20', onayli: false, etiketAnahtari: 'GUNLUK_SANDIK.ONAYI_VEREN',
      });
      expect(kaldirildi.kayit).toEqual({ anahtar: 'SANDIK_KALITE_GECMISI.DURUM.KALDIRILDI', ton: 'kaldirildi' });

      const dustu = gunlukOnayBasligi({ ...onay, onayKaydiDurumu: SandikKaliteOnayGecmisDurumu.Dustu },
        SandikKaliteDurumu.Onaylandi);
      expect(dustu.onay?.onayli).withContext('günün kaydı düştü; güncel onay başka kayıttır').toBeFalse();
      expect(dustu.kayit?.ton).toBe('dustu');
    });
  });
});
