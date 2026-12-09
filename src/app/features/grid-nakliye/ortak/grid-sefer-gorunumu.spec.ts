import { ProjeTipi } from '../../../core/constants/enums';
import { YETKI } from '../../../core/constants/yetki-kodlari';
import {
  GridSatirSeferi,
  GridSeferDetayi,
  GridSeferDurum,
  GridSevkKaydi,
  GridSevkKaydiDurum,
  GridSevkPartiTuru,
  gridSatirSeferiMetni,
  gridSeferDurumEtiketi,
  gridSevkKaydiDurumEtiketi,
  gridSevkPartiTuruAnahtari,
} from '../../../shared/models/index';
import {
  SEFER_DURUM_SUZGECLERI,
  geriAlinanSayisi,
  iptalGerekcesiGecerli,
  irsaliyeEkRevizyonlari,
  irsaliyeRevizyonu,
  seferDuzenlemesiRevizyonArtirir,
  seferDuzenlenebilir,
  seferGorunenDurumu,
  seferIlerlemesi,
  seferIptalEdilebilir,
  seferIrsaliyesiVar,
  seferProjeGruplari,
  tarihAraligiGecersiz,
} from './grid-sefer-gorunumu';

/** Sentetik kayıt; alan adları sunucu sözleşmesidir. */
function sevkKaydi(degerler: Partial<GridSevkKaydi> = {}): GridSevkKaydi {
  return {
    id: 1, projeId: 10, projeNo: 'P-100', projeTipiId: ProjeTipi.Normal, cekiSatiriId: 500, barkodNo: 'BRK-1',
    urunAciklama: 'Radyatör', sandikNo: '4', birim: 'Adet', partiNo: 1, partiTuru: GridSevkPartiTuru.IlkSevk, miktar: 6,
    teslimAlinanMiktar: 0, durum: GridSevkKaydiDurum.Yolda, sevkTarihi: '2026-11-27T10:00:00', sevkEden: 'Grid Personeli',
    irsaliyeSonrasiEklendi: false, sefereEklenmeTarihi: null, sefereEkleyen: null, eklendigiRevizyonNo: 0,
    ...degerler,
  };
}

function seferDetayi(degerler: Partial<GridSeferDetayi> = {}): GridSeferDetayi {
  return {
    id: 45, seferNo: 'GS-2026-000045', durum: GridSeferDurum.Yolda, aracId: 3, aracPlaka: '34 ABC 123', soforId: 7,
    soforAdSoyad: 'Ayşe Örnek', aciklama: null, olusturmaTarihi: '2026-11-27T08:00:00', cikisTarihi: '2026-11-27T08:00:00', projeSayisi: 1,
    kalemSayisi: 1, toplamMiktar: 6, teslimAlinanMiktar: 0, yoldaKalemSayisi: 1, version: 11, iptalGerekcesi: null,
    olusturan: 'Yönetici', cikaran: 'Yönetici', gizliKalemSayisi: 0, kayitlar: [sevkKaydi()],
    irsaliyeNo: 'IRS-2026-000045', irsaliyeTarihi: '2026-11-27T08:00:00', irsaliyeRevizyonNo: 0, ekRevizyonlari: [],
    ...degerler,
  };
}

describe('Grid seferi görünüm kuralları', () => {
  it('enum sayıları sözleşmedeki gibidir; ekranda enum adı değil çeviri anahtarı gösterilir', () => {
    expect([GridSeferDurum.Yukleniyor, GridSeferDurum.Yolda, GridSeferDurum.Iptal]).toEqual([1, 2, 3]);
    expect([GridSevkKaydiDurum.Yolda, GridSevkKaydiDurum.GeriAlindi]).toEqual([1, 5]);
    expect([GridSevkPartiTuru.IlkSevk, GridSevkPartiTuru.Bilinmiyor]).toEqual([1, 6]);
    expect(gridSeferDurumEtiketi(GridSeferDurum.Yolda)).toEqual({ anahtar: 'GRID_SEFER.DURUM_YOLDA', ton: 'info' });
    expect(gridSevkKaydiDurumEtiketi(GridSevkKaydiDurum.EksikTeslim).anahtar).toBe('GRID_SEFER.KAYIT_EKSIK_TESLIM');
    expect(gridSevkPartiTuruAnahtari(GridSevkPartiTuru.YenidenSevk)).toBe('GRID_SEFER.PARTI_YENIDEN_SEVK');
    expect(gridSeferDurumEtiketi(99 as GridSeferDurum).anahtar).withContext('tanınmayan değer').toBe('GRID_SEFER.BILINMIYOR');
    expect(gridSevkPartiTuruAnahtari(99 as GridSevkPartiTuru)).toBe('GRID_SEFER.PARTI_BILINMIYOR');
  });

  it('satır rozeti "sefer no · plaka · miktar", irsaliyesiz kayıtta "İrsaliyesiz · miktar" yazar', () => {
    const kayit: GridSatirSeferi = {
      seferId: 45, seferNo: 'GS-2026-000045', aracPlaka: '34 ABC 123', miktar: 6, teslimAlinanMiktar: 0,
      durum: GridSevkKaydiDurum.Yolda,
    };
    expect(gridSatirSeferiMetni(kayit, 'İrsaliyesiz', 'tr')).toBe('GS-2026-000045 · 34 ABC 123 · 6');
    expect(gridSatirSeferiMetni({ ...kayit, seferId: null, seferNo: null, aracPlaka: null, miktar: 2.5 }, 'İrsaliyesiz', 'tr'))
      .toBe('İrsaliyesiz · 2,5');
    expect(gridSatirSeferiMetni({ ...kayit, miktar: 1250.5 }, '-', 'en')).toBe('GS-2026-000045 · 34 ABC 123 · 1,250.5');
  });

  it('irsaliye yalnız Yolda seferde vardır; "Rev. N" yalnız N > 0 iken', () => {
    expect(seferIrsaliyesiVar(seferDetayi())).toBeTrue();
    expect(seferIrsaliyesiVar(seferDetayi({ durum: GridSeferDurum.Yukleniyor }))).withContext('eski kayıt').toBeFalse();
    expect(seferIrsaliyesiVar(seferDetayi({ durum: GridSeferDurum.Iptal }))).toBeFalse();
    expect(irsaliyeRevizyonu(seferDetayi({ irsaliyeRevizyonNo: 0 }))).toBeNull();
    expect(irsaliyeRevizyonu(seferDetayi({ irsaliyeRevizyonNo: 2 }))).toBe(2);
  });

  it('irsaliye Excel ek seçenekleri yalnız sunucunun bildirdiği ek kalemli revizyonlardır (1..N değil)', () => {
    expect(irsaliyeEkRevizyonlari(seferDetayi())).toEqual([]);
    expect(irsaliyeEkRevizyonlari(seferDetayi({ irsaliyeRevizyonNo: 3, ekRevizyonlari: [3, 1] }))).toEqual([1, 3]);
    expect(irsaliyeEkRevizyonlari(seferDetayi({ irsaliyeRevizyonNo: 3, ekRevizyonlari: [0, 2] }))).toEqual([2]);
  });

  it('durum süzgecinde Yükleniyor seçeneği yok', () => {
    expect(SEFER_DURUM_SUZGECLERI).toEqual([null, GridSeferDurum.Yolda, GridSeferDurum.Iptal]);
  });

  it('düzenleme iptal edilmemiş seferde; Yolda ve irsaliyeli seferde revizyon artırır', () => {
    expect(seferDuzenlenebilir(seferDetayi())).toBeTrue();
    expect(seferDuzenlenebilir(seferDetayi({ durum: GridSeferDurum.Yukleniyor }))).withContext('eski kayıt').toBeTrue();
    expect(seferDuzenlenebilir(seferDetayi({ durum: GridSeferDurum.Iptal }))).toBeFalse();
    expect(seferDuzenlemesiRevizyonArtirir(seferDetayi())).toBeTrue();
    expect(seferDuzenlemesiRevizyonArtirir(seferDetayi({ durum: GridSeferDurum.Yukleniyor, irsaliyeNo: null }))).toBeFalse();
  });

  it('iptal yalnız etkin kaydı (görünmeyen dahil) yokken; geri alınmış kayıt iptali engellemez; iptal edilmiş sefer olmaz', () => {
    expect(seferIptalEdilebilir(seferDetayi())).withContext('etkin kayıt var').toBeFalse();
    expect(seferIptalEdilebilir(seferDetayi({ kayitlar: [] }))).toBeTrue();
    expect(seferIptalEdilebilir(seferDetayi({ kayitlar: [sevkKaydi({ durum: GridSevkKaydiDurum.GeriAlindi })] }))).toBeTrue();
    expect(seferIptalEdilebilir(seferDetayi({ kayitlar: [], gizliKalemSayisi: 1 }))).withContext('görünmeyen etkin kalem').toBeFalse();
    expect(seferIptalEdilebilir(seferDetayi({ kayitlar: [], durum: GridSeferDurum.Iptal }))).toBeFalse();
  });

  it('iptal gerekçesi kırpılınca 5–500 karakterdir', () => {
    expect([iptalGerekcesiGecerli('   abcd '), iptalGerekcesiGecerli(' abcde '), iptalGerekcesiGecerli('a'.repeat(500)),
      iptalGerekcesiGecerli('a'.repeat(501))]).toEqual([false, true, true, false]);
  });

  it('tarih aralığı: bitiş başlangıçtan önceyse geçersiz; tek uç boşsa geçerli', () => {
    expect([tarihAraligiGecersiz('2026-11-10', '2026-11-09'), tarihAraligiGecersiz('2026-11-10', '2026-11-10'),
      tarihAraligiGecersiz('', '2026-11-01'), tarihAraligiGecersiz('2026-11-01', '')]).toEqual([true, false, false, false]);
  });

  it('görünen durum: yola çıkmış seferde yolda kalem kalmadıysa teslim sonucu, diğer hâllerde sunucu durumu', () => {
    const yolda = (degerler: Partial<GridSeferDetayi>) =>
      seferGorunenDurumu(seferDetayi({ durum: GridSeferDurum.Yolda, kalemSayisi: 3, toplamMiktar: 10, ...degerler }));

    expect(yolda({ yoldaKalemSayisi: 0, teslimAlinanMiktar: 10 })).toEqual({
      anahtar: 'GRID_SEFER.DURUM_TESLIM_TAMAMLANDI', ton: 'success', ipucuAnahtari: 'GRID_SEFER.DURUM_TESLIM_IPUCU',
    });
    expect(yolda({ yoldaKalemSayisi: 0, teslimAlinanMiktar: 7 })).toEqual({
      anahtar: 'GRID_SEFER.DURUM_TESLIM_EKSIK', ton: 'warning', ipucuAnahtari: 'GRID_SEFER.DURUM_TESLIM_IPUCU',
    });
    expect(yolda({ yoldaKalemSayisi: 1, teslimAlinanMiktar: 7 }).anahtar).withContext('yolda kalem var').toBe('GRID_SEFER.DURUM_YOLDA');
    expect(yolda({ kalemSayisi: 0, yoldaKalemSayisi: 0, toplamMiktar: 0, teslimAlinanMiktar: 0 }).anahtar)
      .withContext('kalemsiz').toBe('GRID_SEFER.DURUM_YOLDA');
    expect(seferGorunenDurumu(seferDetayi({ durum: GridSeferDurum.Yukleniyor, kalemSayisi: 2, yoldaKalemSayisi: 0 })))
      .toEqual({ anahtar: 'GRID_SEFER.DURUM_YUKLENIYOR', ton: 'warning', ipucuAnahtari: null });
    expect(seferGorunenDurumu(seferDetayi({ durum: GridSeferDurum.Iptal })).ipucuAnahtari).toBeNull();
  });

  it('teslim ilerlemesi teslim alınan / toplam; toplam 0 ise yüzde 0', () => {
    expect(seferIlerlemesi(seferDetayi({ toplamMiktar: 10, teslimAlinanMiktar: 4, yoldaKalemSayisi: 2 })))
      .toEqual({ teslimAlinan: 4, toplam: 10, yuzde: 40, yoldaKalem: 2 });
    expect(seferIlerlemesi(seferDetayi({ toplamMiktar: 0, teslimAlinanMiktar: 0 })).yuzde).toBe(0);
  });

  describe('proje proje gruplama', () => {
    const kayitlar = [
      sevkKaydi({ id: 1, projeId: 10, projeNo: 'P-100', projeTipiId: ProjeTipi.Normal }),
      sevkKaydi({ id: 2, projeId: 10, projeNo: 'P-100', durum: GridSevkKaydiDurum.GeriAlindi }),
      sevkKaydi({ id: 3, projeId: 20, projeNo: 'S-200', projeTipiId: ProjeTipi.Saha }),
      sevkKaydi({ id: 4, projeId: 30, projeNo: 'Y-300', projeTipiId: ProjeTipi.Yedek }),
      sevkKaydi({ id: 5, projeId: null, projeNo: 'SILINMIS-1', projeTipiId: ProjeTipi.Normal, cekiSatiriId: null }),
      sevkKaydi({ id: 6, projeId: 40, projeNo: 'P-400', durum: GridSevkKaydiDurum.GeriAlindi }),
    ];
    const hepsiErisir = () => true;

    it('sunucu sırasını korur; Grid bağlantısı proje tipinin rotasıdır', () => {
      const gruplar = seferProjeGruplari(kayitlar, true, hepsiErisir);
      expect(gruplar.map((g) => [g.projeNo, g.gridBag, g.kayitlar.map((k) => k.id), g.etkinKalem])).toEqual([
        ['P-100', ['/grid', 10], [1, 2], 1],
        ['S-200', ['/saha-yonetimi/grid', 20], [3], 1],
        ['Y-300', ['/yedek-yonetimi/grid', 30], [4], 1],
        ['SILINMIS-1', null, [5], 1],
        ['P-400', ['/grid', 40], [6], 0],
      ]);
    });

    it('geri alınanlar varsayılan gizlidir; bütün kaydı geri alınmış proje grubu da gizlenir', () => {
      const gruplar = seferProjeGruplari(kayitlar, false, hepsiErisir);
      expect(gruplar.map((g) => [g.projeNo, g.kayitlar.map((k) => k.id)]))
        .toEqual([['P-100', [1]], ['S-200', [3]], ['Y-300', [4]], ['SILINMIS-1', [5]]]);
      expect(geriAlinanSayisi(kayitlar)).toBe(2);
    });

    it('grup kalem sayısı özetle aynı biçimde ayrık cekiSatiriId ?? -id ile sayılır', () => {
      const ayni = [
        sevkKaydi({ id: 11, cekiSatiriId: 500 }),
        sevkKaydi({ id: 12, cekiSatiriId: 500, partiNo: 2 }),
        sevkKaydi({ id: 13, cekiSatiriId: 501 }),
        sevkKaydi({ id: 14, cekiSatiriId: null }),
        sevkKaydi({ id: 15, cekiSatiriId: null }),
        sevkKaydi({ id: 16, cekiSatiriId: 502, durum: GridSevkKaydiDurum.GeriAlindi }),
      ];
      expect(seferProjeGruplari(ayni, true, hepsiErisir)[0].etkinKalem).toBe(4);
    });

    it('bağlantı yalnız o tipin Grid R izni varsa verilir; yoksa proje no düz metindir', () => {
      const yalnizSaha = (kod: string) => kod === YETKI.SAHA.GRID_MODULU;
      const gruplar = seferProjeGruplari(kayitlar, false, yalnizSaha);
      expect(gruplar.map((g) => g.gridBag)).toEqual([null, ['/saha-yonetimi/grid', 20], null, null]);
    });
  });
});
