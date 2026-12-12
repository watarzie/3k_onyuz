import { environment } from '@env/environment';

const BASE = environment.apiBaseUrl;

/**
 * API Endpoint sabitleri.
 *
 * Network Tab Best Practice:
 * URL'in son segmenti her zaman açıklayıcı bir isim olmalı (ID değil).
 * Böylece Chrome DevTools Network tab'da "1", "2" yerine
 * "satirlar", "urunler", "detay" gibi anlamlı isimler görünür.
 *
 * Pattern: /api/{controller}/{id}/{action}
 * Ör: /api/sandik/5/icerik → Network'te "icerik" görünür.
 */
export const API = {
  AUTH: {
    LOGIN: `${BASE}/auth/login`,
    REFRESH_TOKEN: `${BASE}/auth/refresh-token`,
    TWO_FACTOR_SETUP_START: `${BASE}/auth/2fa/setup/start`,
    TWO_FACTOR_SETUP_CONFIRM: `${BASE}/auth/2fa/setup/confirm`,
    TWO_FACTOR_VERIFY: `${BASE}/auth/2fa/verify`,
    TWO_FACTOR_RECOVERY_VERIFY: `${BASE}/auth/2fa/recovery/verify`,
  },
  PROJE: {
    LIST: `${BASE}/proje`,
    DROPDOWN: `${BASE}/proje/dropdown`,
    CREATE: `${BASE}/proje`,
    EKSIKLERDEN_SAHA_OLUSTUR: `${BASE}/proje/eksiklerden-saha-olustur`,
    SANDIKLARDAN_SAHA_OLUSTUR: `${BASE}/proje/sandiklardan-saha-olustur`,
    SAHA_AKTARIM_GERI_AL: `${BASE}/proje/saha-aktarim-geri-al`,
    SAHA_SANDIK_AKTARIMLARI_GERI_AL: `${BASE}/proje/saha-sandik-aktarimlari-geri-al`,
    SAHA_AKTARIMLARI: (id: number) => `${BASE}/proje/${id}/saha-aktarimlari`,
    SAHA_AKTARIMI_GERI_AL: `${BASE}/proje/saha-aktarimi-geri-al`,
    OTOMATIK_SAHA_AKTARIM_ONIZLE: (id: number) => `${BASE}/proje/${id}/otomatik-saha-aktarim/onizle`,
    OTOMATIK_SAHA_AKTARIM: (id: number) => `${BASE}/proje/${id}/otomatik-saha-aktarim`,
    SAHADAN_SAHAYA_TASIMA_ONIZLE: `${BASE}/proje/sahadan-sahaya-tasima/onizle`,
    SAHADAN_SAHAYA_TASIMA: `${BASE}/proje/sahadan-sahaya-tasima`,
    SANDIK_KAPAT: `${BASE}/proje/sandik-kapat`,
    SEVK_ET: (id: number) => `${BASE}/proje/${id}/sevk-et`,
    SEVKIYATLAR: (id: number) => `${BASE}/proje/${id}/sevkiyatlar`,
    KILIDI_AC: (id: number) => `${BASE}/proje/${id}/kilidi-ac`,
    SEVK_TARIHI_GUNCELLE: `${BASE}/proje/sevk-tarihi-guncelle`,
    FOTOGRAF_BAGLANTILARI: (id: number) => `${BASE}/proje/${id}/fotograf-baglantilari`,
    FOTOGRAF_BAGLANTISI: (id: number, baglantiId: number) => `${BASE}/proje/${id}/fotograf-baglantilari/${baglantiId}`,
    /**
     * PUT: projeye müdür (sistem kullanıcısı) atar ({ kullaniciId }); null müdürü kaldırır. Projenin tipinin okuma
     * izni, proje-mudurleri W ve proje-tum-projeler R.
     */
    PROJE_MUDURU: (id: number) => `${BASE}/proje/${id}/proje-muduru`,
    /**
     * GET: proje listesi süzgecinin seçenekleri ([{ id, adSoyad }]: kapsamdaki projelerde müdür olan kullanıcılar);
     * projeTipiId ve isSevkEdilen listenin isteğiyle aynı gönderilir (proje listesi izniyle aynı politika).
     */
    PROJE_MUDURU_SECENEKLERI: `${BASE}/proje/proje-muduru-secenekleri`,
    /** GET: atama penceresinin kullanıcı adayları (arama; [{ id, adSoyad, rolAdi }], en fazla 50). İzin atamayla aynı. */
    PROJE_MUDURU_ADAYLARI: `${BASE}/proje/proje-muduru-adaylari`,
    /**
     * GET: geçmiş projelere müdür doldurma önizlemesi (sayfa, boyut, durum, yenile); veri değiştirmez. yenile=true
     * kayıtlı çeki dosyalarını yeniden tarar (ağır, hız sınırlı 429). proje-mudurleri W ve proje-tum-projeler R.
     */
    PROJE_MUDURU_DOLDURMA_ONIZLE: `${BASE}/proje/proje-muduru-gecmis-doldurma/onizle`,
    /** POST: önizlenen planı uygular ({ planOzeti, enFazlaProje? }); plan güncel değilse 409. İzin önizlemeyle aynı. */
    PROJE_MUDURU_DOLDURMA: `${BASE}/proje/proje-muduru-gecmis-doldurma`,
    DELETE: (id: number) => `${BASE}/proje/${id}`,
  },
  /** Tır seferi (çok projeli toplu sevk), sefer listesi ve sevkiyat istatistikleri. */
  SEVKIYAT: {
    TOPLU_SEVK: `${BASE}/sevkiyat/toplu-sevk`,
    SEFERLER: `${BASE}/sevkiyat/seferler`,
    SEFER_DETAY: (seferId: number) => `${BASE}/sevkiyat/seferler/${seferId}/detay`,
    ESKI_SEFER_DETAY: `${BASE}/sevkiyat/seferler/eski-detay`,
    ISTATISTIK: `${BASE}/sevkiyat/istatistik`,
    /** Dönem raporu: format "pdf" (özet) veya "excel" (bütün döküm). */
    RAPOR: (format: 'pdf' | 'excel') => `${BASE}/sevkiyat/rapor/${format}`,
    SEFER_RAPOR: (seferId: number) => `${BASE}/sevkiyat/seferler/${seferId}/rapor`,
    ESKI_SEFER_RAPOR: `${BASE}/sevkiyat/seferler/eski-rapor`,
  },
  AMBALAJ: {
    FORM_SURUMLERI: `${BASE}/ambalaj/uretim-formlari`,
    FORM_SURUM_DOSYA: (id: number, format: string) => `${BASE}/ambalaj/uretim-formlari/${id}/dosya?format=${format}`,
    GERCEKLESEN_RAPOR: `${BASE}/ambalaj/gerceklesen-uretim-raporu`,
    GERCEKLESEN_RAPOR_DOSYA: `${BASE}/ambalaj/gerceklesen-uretim-raporu/dosya`,
    GERCEKLESME: (id: number) => `${BASE}/ambalaj/gerceklesmeler/${id}`,
    PROJELER: `${BASE}/ambalaj/projeler`,
    PLAN: (projeId: number, kaynakProjeTipiId?: number, grup?: number) => {
      const params = new URLSearchParams();
      if (kaynakProjeTipiId) params.set('kaynakProjeTipiId', kaynakProjeTipiId.toString());
      if (grup) params.set('grup', grup.toString());
      const query = params.toString();
      return `${BASE}/ambalaj/projeler/${projeId}/plan${query ? `?${query}` : ''}`;
    },
    KALEMLER: (projeId: number) => `${BASE}/ambalaj/projeler/${projeId}/kalemler`,
    KALEM: (kalemId: number) => `${BASE}/ambalaj/kalemler/${kalemId}`,
    AMBALAJ_KARARI: (sandikId: number) => `${BASE}/ambalaj/sandiklar/${sandikId}/ambalaj-karari`,
    BAGIMSIZ_SANDIKLAR: (tur?: number) => `${BASE}/ambalaj/bagimsiz-sandiklar${tur ? `?tur=${tur}` : ''}`,
    BAGIMSIZ_SANDIK: (sandikId: number) => `${BASE}/ambalaj/bagimsiz-sandiklar/${sandikId}`,
    OZEL_SANDIK_FINANSA_AKTAR: (sandikId: number) => `${BASE}/ambalaj/bagimsiz-sandiklar/${sandikId}/finansa-aktar`,
    OZEL_SANDIK_FINANSTAN_GERI_AL: (sandikId: number) => `${BASE}/ambalaj/bagimsiz-sandiklar/${sandikId}/finanstan-geri-al`,
    ILAVE_SANDIK_ADAYLARI: (projeId: number, mevcutKayitId?: number | null) =>
      `${BASE}/ambalaj/projeler/${projeId}/ilave-sandik-adaylari${mevcutKayitId ? `?mevcutKayitId=${mevcutKayitId}` : ''}`,
    SANDIK_SECENEKLERI: (projeId: number) => `${BASE}/ambalaj/projeler/${projeId}/sandik-secenekleri`,
    IC_SANDIK_SABLONLARI: `${BASE}/ambalaj/ic-sandik-sablonlari`,
    IC_SANDIK_SABLONU: (sablonId: number) => `${BASE}/ambalaj/ic-sandik-sablonlari/${sablonId}`,
    IC_SANDIK_SABLONU_DURUM: (sablonId: number) =>
      `${BASE}/ambalaj/ic-sandik-sablonlari/${sablonId}/durum`,
    TALEP_EDEN_KULLANICILAR: `${BASE}/ambalaj/talep-eden-kullanicilar`,
    KAYIT_DURUM: (kayitId: number) => `${BASE}/ambalaj/kayitlar/${kayitId}/durum`,
    KAYIT_GECMIS: (kayitId: number) => `${BASE}/ambalaj/kayitlar/${kayitId}/gecmis`,
    PROJE_URETIM_DURUMU: (projeId: number) => `${BASE}/ambalaj/projeler/${projeId}/uretim-durumu`,
    /** A7: projenin üretimdeki plan sandıklarını Planlandı'ya geri alır (POST, gerekçe zorunlu). */
    PROJE_URETIMI_GERI_AL: (projeId: number) => `${BASE}/ambalaj/projeler/${projeId}/uretimi-geri-al`,
    /** A8: tamamlanan kayıtların ölçülerini güncel sandıktan alır (PUT, gerekçe zorunlu). */
    PROJE_TAMAMLANAN_OLCULER: (projeId: number) =>
      `${BASE}/ambalaj/projeler/${projeId}/tamamlanan-olculer`,
  },
  FINANS: {
    PANEL: `${BASE}/finans/panel`,
    HAREKETLER: `${BASE}/finans/hareketler`,
    GENEL_ARAMA: `${BASE}/finans/genel-arama`,
    YASLANDIRMA: `${BASE}/finans/yaslandirma`,
    FINANS_TARIHI: (id: number) => `${BASE}/finans/is-kayitlari/${id}/finans-tarihi`,
    FIYATLANDIRMA: (id: number) => `${BASE}/finans/is-kayitlari/${id}/fiyatlandirma`,
    HACIM: (id: number) => `${BASE}/finans/is-kayitlari/${id}/hacim`,
    PARA_BIRIMLERI: `${BASE}/finans/para-birimleri`,
    PARA_BIRIMI: (id: number) => `${BASE}/finans/para-birimleri/${id}`,
    PARAMETRELER: `${BASE}/finans/parametreler`,
    KALICI_SIL_ONIZLEME: `${BASE}/finans/kalici-silme/onizleme`,
    KALICI_SIL: `${BASE}/finans/kalici-silme`,
    BELGELER: `${BASE}/finans/belgeler`,
    BELGE_INDIR: (id: number) => `${BASE}/finans/belgeler/${id}/indir`,
    DENETIM: `${BASE}/finans/denetim`,
    PROJE_SECENEKLERI: `${BASE}/finans/proje-secenekleri`,
    IS_KAYITLARI_SECIM: `${BASE}/finans/is-kayitlari/secim`,
    IS_KAYDI: (isKaydiId: number) => `${BASE}/finans/is-kayitlari/${isKaydiId}`,
    IS_KAYDI_IPTAL: (isKaydiId: number) => `${BASE}/finans/is-kayitlari/${isKaydiId}/iptal`,
    SIPARISLER: `${BASE}/finans/siparisler`,
    SIPARIS: (siparisId: number) => `${BASE}/finans/siparisler/${siparisId}`,
    SIPARIS_IPTAL: (siparisId: number) => `${BASE}/finans/siparisler/${siparisId}/iptal`,
    SIPARIS_KALEMLER: (siparisId: number) => `${BASE}/finans/siparisler/${siparisId}/kalemler`,
    SIPARIS_GRUPLARI: `${BASE}/finans/siparis-gruplari`,
    PO_ONAY_TALEPLERI: `${BASE}/finans/po-onay-talepleri`,
    FATURALAR: `${BASE}/finans/faturalar`,
    FATURA: (faturaId: number) => `${BASE}/finans/faturalar/${faturaId}`,
    FATURA_IPTAL: (faturaId: number) => `${BASE}/finans/faturalar/${faturaId}/iptal`,
    FATURA_ODEME: (faturaId: number) => `${BASE}/finans/faturalar/${faturaId}/odeme`,
    VADE_UYARILARI: `${BASE}/finans/vade-uyarilari`,
    AYLIK_ISLER: `${BASE}/finans/aylik-isler`,
    PROJE_SANDIK_KIRILIMI: `${BASE}/finans/proje-sandik-kirilimi`,
    MUNFERIT_ISLER: `${BASE}/finans/munferit-isler`,
    URUN_SECENEKLERI: `${BASE}/finans/urun-secenekleri`,
    OZEL_ISLER: `${BASE}/finans/ozel-isler`,
    OZEL_IS_AYLIK_DEGER: (ozelIsId: number) => `${BASE}/finans/ozel-isler/${ozelIsId}/aylik-deger`,
    OZEL_IS_IPTAL: (ozelIsId: number) => `${BASE}/finans/ozel-isler/${ozelIsId}/iptal`,
    OZEL_IS_GERI_AL: (ozelIsId: number) => `${BASE}/finans/ozel-isler/${ozelIsId}/geri-al`,
    OZEL_IS_SANDIK_BILGISI: (ozelIsId: number) => `${BASE}/finans/ozel-isler/${ozelIsId}/sandik-bilgisi`,
    DUZENLI_ISLER: `${BASE}/finans/duzenli-isler`,
    DUZENLI_IS: (duzenliIsId: number) => `${BASE}/finans/duzenli-isler/${duzenliIsId}`,
    DUZENLI_IS_DONEMLER: (duzenliIsId: number) => `${BASE}/finans/duzenli-isler/${duzenliIsId}/donemler`,
    GIDERLER: `${BASE}/finans/giderler`,
    GIDER: (giderId: number) => `${BASE}/finans/giderler/${giderId}`,
    GIDER_IPTAL: (giderId: number) => `${BASE}/finans/giderler/${giderId}/iptal`,
    GIDER_KATEGORILERI: `${BASE}/finans/gider-kategorileri`,
    OZET_RAPOR: (tur: string, format: string) => `${BASE}/finans/raporlar/ozet/${tur}/${format}`,
    RAPOR_ONIZLEME: (tur: string) => `${BASE}/finans/raporlar/onizleme/${tur}`,
    GIDER_KUTUPHANE_KATEGORILERI: `${BASE}/finans/gider-kutuphanesi/kategoriler`,
    GIDER_KATEGORISI: (kategoriId: number) => `${BASE}/finans/gider-kategorileri/${kategoriId}`,
    GIDER_KALEMLERI: `${BASE}/finans/gider-kalemleri`,
    GIDER_KUTUPHANE_KALEMLERI: `${BASE}/finans/gider-kutuphanesi/kalemler`,
    GIDER_KALEMI: (kalemId: number) => `${BASE}/finans/gider-kalemleri/${kalemId}`,
    URUNLER: `${BASE}/finans/urunler`,
    URUN: (urunId: number) => `${BASE}/finans/urunler/${urunId}`,
    URUN_YENIDEN_FIYATLA: (urunId: number) => `${BASE}/finans/urunler/${urunId}/yeniden-fiyatla`,
    TARIFE_DUZELTME_ONIZLEME: (urunId: number, tarifeId: number) =>
      `${BASE}/finans/urunler/${urunId}/tarifeler/${tarifeId}/duzeltme-onizleme`,
    TARIFE_DUZELT: (urunId: number, tarifeId: number) => `${BASE}/finans/urunler/${urunId}/tarifeler/${tarifeId}/duzelt`,
    IS_RAPORU_PDF: `${BASE}/finans/raporlar/isler/pdf`,
    IS_RAPORU_EXCEL: `${BASE}/finans/raporlar/isler/excel`,
    AYLIK_RAPOR_PDF: `${BASE}/finans/raporlar/aylik/pdf`,
    AYLIK_RAPOR_EXCEL: `${BASE}/finans/raporlar/aylik/excel`,
    AYLIK_RAPOR_AYRI: `${BASE}/finans/raporlar/aylik/ayri`,
    GIDER_RAPOR_PDF: `${BASE}/finans/raporlar/giderler/pdf`,
    GIDER_RAPOR_EXCEL: `${BASE}/finans/raporlar/giderler/excel`,
    SIPARIS_DURUM_RAPOR_PDF: `${BASE}/finans/raporlar/siparis-durumu/pdf`,
    SIPARIS_DURUM_RAPOR_EXCEL: `${BASE}/finans/raporlar/siparis-durumu/excel`,
    ALACAK_RAPOR_PDF: `${BASE}/finans/raporlar/alacaklar/pdf`,
    ALACAK_RAPOR_EXCEL: `${BASE}/finans/raporlar/alacaklar/excel`,
    FINANSAL_DURUM_RAPOR_PDF: `${BASE}/finans/raporlar/finansal-durum/pdf`,
    FINANSAL_DURUM_RAPOR_EXCEL: `${BASE}/finans/raporlar/finansal-durum/excel`,
  },
  DASHBOARD: {
    OZET: `${BASE}/dashboard/ozet`,
    GENEL_BAKIS: `${BASE}/dashboard/genel-bakis`,
    PROJELER: (page: number, pageSize: number, projeTipiId?: number | null) =>
      `${BASE}/dashboard/projeler?page=${page}&pageSize=${pageSize}${projeTipiId != null ? `&projeTipiId=${projeTipiId}` : ''}`,
    KRITIK_EKSIKLER: (page: number, pageSize: number) => `${BASE}/dashboard/kritik-eksikler?page=${page}&pageSize=${pageSize}`,
    EKSIK_SIRALAMA: (page: number, pageSize: number) => `${BASE}/dashboard/eksik-siralama?page=${page}&pageSize=${pageSize}`,
    SAHAYA_AKTARILAN_SANDIKLAR: (page: number, pageSize: number, projeId?: number | null) =>
      `${BASE}/dashboard/sahaya-aktarilan-sandiklar?page=${page}&pageSize=${pageSize}${projeId ? `&projeId=${projeId}` : ''}`,
    PROJE_SECENEKLERI: (searchTerm = '', projeTipiId?: number | null, sadeceSandikAktarimli = false, take = 30) =>
      `${BASE}/dashboard/proje-secenekleri?take=${take}&sadeceSandikAktarimli=${sadeceSandikAktarimli}${projeTipiId ? `&projeTipiId=${projeTipiId}` : ''}${searchTerm.trim() ? `&searchTerm=${encodeURIComponent(searchTerm.trim())}` : ''}`,
    PROJE_SANDIK_DURUMLARI: (projeId: number) => `${BASE}/dashboard/projeler/${projeId}/sandik-durumlari`,
    PROJE_DURUM_SANDIKLARI: (projeId: number, durumId: number, page: number, pageSize: number, searchTerm = '') =>
      `${BASE}/dashboard/projeler/${projeId}/sandiklar?durumId=${durumId}&page=${page}&pageSize=${pageSize}${searchTerm.trim() ? `&searchTerm=${encodeURIComponent(searchTerm.trim())}` : ''}`,
  },
  CEKI: {
    REVIZYON_GECMISI: (projeId: number) => `${BASE}/ceki/revizyon-gecmisi/${projeId}`,
    REVIZYON_DETAY: (projeId: number, kaynak: 'talep' | 'ceki', kayitId: number) => `${BASE}/ceki/revizyon-gecmisi/${projeId}/${kaynak}/${kayitId}`,
    REVIZYON_DOSYA: (projeId: number, kaynak: 'talep' | 'ceki', kayitId: number) => `${BASE}/ceki/revizyon-gecmisi/${projeId}/${kaynak}/${kayitId}/dosya`,
    YUKLE: `${BASE}/ceki/yukle`,
    YEDEK_YUKLE: `${BASE}/ceki/yedek-yukle`,
    REVIZYON_ONIZLE: `${BASE}/ceki/revizyon-onizle`,
    REVIZYON_YUKLE: `${BASE}/ceki/revizyon-yukle`,
  },
  SANDIK: {
    BY_PROJE: (projeId: number) => `${BASE}/sandik/${projeId}/sandiklar`,
    ICERIK: (sandikId: number) => `${BASE}/sandik/${sandikId}/icerik`,
    EKLE: `${BASE}/sandik/ekle`,
    MANUEL_EKLE: `${BASE}/sandik/manuel-ekle`,
    URUN_GUNCELLE: `${BASE}/sandik/urun-guncelle`,
    CEKI_SATIRI_GUNCELLE: `${BASE}/sandik/ceki-satiri-guncelle`,
    CEKI_SATIRLARI_SIL: `${BASE}/sandik/ceki-satirlari-sil`,
    OZELLIK_GUNCELLE: `${BASE}/sandik/ozellik-guncelle`,
    ICERIK_BILGISI_GUNCELLE: `${BASE}/sandik/icerik-bilgisi-guncelle`,
    KAPAT: `${BASE}/sandik/kapat`,
    TOPLU_KAPAT: `${BASE}/sandik/toplu-kapat`,
    LOKASYON_GUNCELLE: `${BASE}/sandik/lokasyon-guncelle`,
    URUN_TASI: `${BASE}/sandik/urun-tasi`,
    URUNLERI_TOPLU_TASI: `${BASE}/sandik/urunleri-toplu-tasi`,
    SAHA_YEDEK_MALZEME_EKLE: `${BASE}/sandik/saha-yedek-malzeme-ekle`,
    KILIDI_AC: `${BASE}/sandik/kilidi-ac`,
    SEVKIYAT_DUZELTME_TAMAMLA: `${BASE}/sandik/sevkiyat-duzeltme-tamamla`,
    SEVKIYAT_DUZELTME_TOPLU_TAMAMLA: `${BASE}/sandik/sevkiyat-duzeltme-toplu-tamamla`,
    SEVK_SONRASI_DUZELTME: (sandikId: number) => `${BASE}/sandik/${sandikId}/sevk-sonrasi-duzeltme`,
    /**
     * Kalite onayı (sandik-kalite-onayi W): yalnız kapalı sandık; eksik aktif kontrol maddelerini de işaretler. Toplu
     * uç ya hep ya hiç.
     */
    KALITE_ONAYLA: `${BASE}/sandik/kalite-onayla`,
    TOPLU_KALITE_ONAYLA: `${BASE}/sandik/toplu-kalite-onayla`,
    /** Sandığın kalite onay geçmişi (salt okunur): sandığın proje tipinin 3K/sandık görme izni yeter. */
    KALITE_ONAY_GECMISI: (sandikId: number) => `${BASE}/sandik/${sandikId}/kalite-onay-gecmisi`,
    /**
     * Kalite kontrol maddeleri (C-20/C-21): GET sandığın aktif maddeleri ve sonuçları (3K/sandık görme izni); POST tek
     * maddeye sonuç verir (Uygun / Uygun değil + açıklama) ya da sonucu kaldırır (sandik-kalite-onayi W), yanıt güncel
     * hâldir. Bütün aktif maddeler Uygun olunca sandık onaylı olur.
     */
    KALITE_KONTROL: (sandikId: number) => `${BASE}/sandik/${sandikId}/kalite-kontrol`,
    KALITE_MADDESI: `${BASE}/sandik/kalite-maddesi`,
    /**
     * Kalite kontrol maddesi tanımları (ortak liste): GET aktifler sırayla (sandik-kalite-maddeleri R ya da kalite onayı
     * R); POST ekler, PUT {id} düzenler, DELETE {id} pasifleştirir, PUT sira yeni sıra (hepsi sandik-kalite-maddeleri W).
     * Her komutun yanıtı güncel aktif listedir.
     */
    KALITE_MADDE_TANIMLARI: `${BASE}/sandik/kalite-madde-tanimlari`,
    KALITE_MADDE_TANIMI: (id: number) => `${BASE}/sandik/kalite-madde-tanimlari/${id}`,
    KALITE_MADDE_TANIMLARI_SIRA: `${BASE}/sandik/kalite-madde-tanimlari/sira`,
    /**
     * Sandık malzeme kullanımı (sandik-malzeme-kullanimi R görme, W kaydetme): GET liste, PUT bütün listeyi kaydeder
     * (eski sürümde 409). Ad önerisi en fazla 20 ad döner ve W ister.
     */
    MALZEMELER: (sandikId: number) => `${BASE}/sandik/${sandikId}/malzemeler`,
    MALZEME_ADLARI: `${BASE}/sandik/malzeme-adlari`,
    DURUM_GECMISI: (sandikId: number) => `${BASE}/sandik/${sandikId}/durum-gecmisi`,
    MANUEL_URUN_SIL: `${BASE}/sandik/manuel-urun-sil`,
    SIL: `${BASE}/sandik/sil`,
    EKSIK_URUNLER_BY_PROJE: (projeId: number) => `${BASE}/sandik/eksik-urunler-by-proje/${projeId}`,
  },
  /** Üst çubuktaki genel arama: projeler, ürünler (barkod), sandıklar; her grup izne göre. */
  ARAMA: `${BASE}/arama`,
  /** Sandık açılış/kapanış istatistiği (sandik-acilis-istatistigi R) ve Excel çıktısı. */
  SANDIK_ISTATISTIK: {
    GETIR: `${BASE}/sandik-istatistik`,
    /** Sayfalı tablolar (sayfa, boyut ve özetle aynı süzgeç). */
    PROJELER: `${BASE}/sandik-istatistik/projeler`,
    MUSTERILER: `${BASE}/sandik-istatistik/musteriler`,
    KISILER: `${BASE}/sandik-istatistik/kisiler`,
    OLAYLAR: `${BASE}/sandik-istatistik/olaylar`,
    EXCEL: `${BASE}/sandik-istatistik/excel`,
  },
  /**
   * Günlük Sandık Takibi (gunluk-sandik-takibi R; proje tipinden bağımsız, isteğe bağlı proje süzgeci): GET özet
   * (tarih, projeId), sayfalı liste (liste=1 Kapanan | 2 Onay Alan | 3 Bekleyen, sayfa, boyut), rapor (format=pdf|excel)
   * ve sandığın madde sonuçları (salt okunur).
   */
  GUNLUK_SANDIK_TAKIBI: {
    OZET: `${BASE}/gunluk-sandik-takibi`,
    SANDIKLAR: `${BASE}/gunluk-sandik-takibi/sandiklar`,
    RAPOR: `${BASE}/gunluk-sandik-takibi/rapor`,
    SANDIK_KALITE: (sandikId: number) => `${BASE}/gunluk-sandik-takibi/sandik/${sandikId}/kalite`,
  },
  BARKOD_ARAMA: {
    ARA: `${BASE}/barkod-arama`,
    RAPOR: (format: 'pdf' | 'excel') => `${BASE}/barkod-arama/rapor/${format}`,
  },
  /** Barkod etiketi (barkod-etiket R): proje seçimi, sayfalı sandık/ürün listeleri ve etiket dosyası (PDF / EZPL). */
  BARKOD_ETIKET: {
    PROJELER: `${BASE}/barkod-etiket/projeler`,
    PROJE: (projeId: number) => `${BASE}/barkod-etiket/projeler/${projeId}`,
    SANDIKLAR: (projeId: number) => `${BASE}/barkod-etiket/projeler/${projeId}/sandiklar`,
    URUNLER: (projeId: number) => `${BASE}/barkod-etiket/projeler/${projeId}/urunler`,
    SANDIK_ETIKETLERI: (projeId: number) => `${BASE}/barkod-etiket/projeler/${projeId}/sandik-etiketleri`,
    URUN_ETIKETLERI: (projeId: number) => `${BASE}/barkod-etiket/projeler/${projeId}/urun-etiketleri`,
  },
  GRID: {
    URUNLER: (projeId: number) => `${BASE}/grid/${projeId}/urunler`,
    IS_LISTESI: `${BASE}/grid/is-listesi`,
    SAHA_URUNLER: `${BASE}/grid/saha/urunler`,
    SAHA_MAL_KABUL: `${BASE}/grid/saha/mal-kabul`,
    /** GET: irsaliyesiz (sefersiz, etkin) sevk kayıtları (arama, sayfa, boyut; grid-saha-gorunumu R; en yeni önce). */
    SAHA_IRSALIYESIZ_SEVKLER: `${BASE}/grid/saha/irsaliyesiz-sevkler`,
    DURUM_GUNCELLE: `${BASE}/grid/durum-guncelle`,
    DURUM_SIFIRLA: `${BASE}/grid/durum-sifirla`,
    TOPLU_SEVK: `${BASE}/grid/toplu-sevk`,
    TOPLU_DURUM_GUNCELLE: `${BASE}/grid/toplu-durum-guncelle`,
    TOPLU_SIFIRLA: `${BASE}/grid/toplu-sifirla`,
    MANUEL_EKLE: `${BASE}/grid/manuel-urun-ekle`,
    KALITE_DURUM: `${BASE}/grid/kalite-durum`,
    SUREC_DURUM: `${BASE}/grid/surec-durum`,
    /** GET: sandığın Grid'den kapatılabilirliği ve nedeni (projenin tipinin Grid R). */
    SANDIK_KAPANIS_DURUMU: (projeId: number, sandikId: number) =>
      `${BASE}/grid/${projeId}/sandiklar/${sandikId}/kapanis-durumu`,
    /** GET: projenin bütün sandıklarının Grid'den kapatılabilirliği ve nedeni; sayfasız (projenin tipinin Grid R). */
    SANDIK_KAPANIS_DURUMLARI: (projeId: number) => `${BASE}/grid/${projeId}/sandiklar/kapanis-durumlari`,
    /** POST (gövdesiz): bütün ürünleri Grid Kapandı olan sandığı kapatır (tipin Grid R + grid-sandik-kapat W). */
    SANDIK_KAPAT: (projeId: number, sandikId: number) => `${BASE}/grid/${projeId}/sandiklar/${sandikId}/kapat`,
    /**
     * Grid'den sandık kalite kontrolü (C-23). GET kalite-kontrol ve kalite-onay-gecmisi: 3K
     * uçlarıyla aynı yanıt (projenin her sandığında; tipin Grid R). POST kalite-maddesi
     * ({ maddeTanimId, sonuc?, uygunsuzlukAciklamasi?, gerekce? }) ve kalite-onayla (gövdesiz):
     * tipin Grid R + grid-sandik-kalite-onayi W ve yalnız Grid'in kapattığı sandıkta (değilse 409).
     * Sunucudaki kalite-onayi-kaldir ucu ön yüzde kullanılmaz.
     */
    SANDIK_KALITE_KONTROL: (projeId: number, sandikId: number) =>
      `${BASE}/grid/${projeId}/sandiklar/${sandikId}/kalite-kontrol`,
    SANDIK_KALITE_ONAY_GECMISI: (projeId: number, sandikId: number) =>
      `${BASE}/grid/${projeId}/sandiklar/${sandikId}/kalite-onay-gecmisi`,
    SANDIK_KALITE_MADDESI: (projeId: number, sandikId: number) =>
      `${BASE}/grid/${projeId}/sandiklar/${sandikId}/kalite-maddesi`,
    SANDIK_KALITE_ONAYLA: (projeId: number, sandikId: number) =>
      `${BASE}/grid/${projeId}/sandiklar/${sandikId}/kalite-onayla`,
  },
  UCK: {
    URUNLER: (projeId: number) => `${BASE}/uck/${projeId}/urunler`,
    PROJEDEN_KARSILAMA_KAYNAKLARI: (projeId: number) => `${BASE}/uck/${projeId}/projeden-karsilama-kaynaklari`,
    IS_LISTESI: `${BASE}/uck/is-listesi`,
    DURUM_GUNCELLE: `${BASE}/uck/durum-guncelle`,
    DURUM_SIFIRLA: `${BASE}/uck/durum-sifirla`,
    TOPLU_TAM_GELDI: `${BASE}/uck/toplu-tam-geldi`,
    TOPLU_TEDARIKCI: `${BASE}/uck/toplu-tedarikci`,
    TOPLU_SIFIRLA: `${BASE}/uck/toplu-sifirla`,
    /** GET: 3K'daki ürünler + süzgeçten bağımsız özet (uck-saha-gorunumu R; proje tipinden bağımsız, sunucu sayfalı). */
    SAHA_URUNLER: `${BASE}/uck/saha/urunler`,
    /** GET: 3K karşılama hareketleri (canlı + arşiv) ve personel özeti (uck-saha-gorunumu R; sunucu sayfalı). */
    SAHA_KARSILAMA: `${BASE}/uck/saha/karsilama`,
  },
  STOK: {
    LIST: `${BASE}/stok`,
    SAYILAR: `${BASE}/stok/sayilar`,
    CREATE: `${BASE}/stok`,
    DELETE: (id: number) => `${BASE}/stok/${id}`,
  },
  ONAY: {
    BEKLEYENLER: `${BASE}/onay`,
    BEKLEYEN_SAYISI: `${BASE}/onay/bekleyen-sayisi`,
    GECMIS: `${BASE}/onay/gecmis`,
    GECMIS_DETAY: (id: number) => `${BASE}/onay/gecmis/${id}`,
    ONAYLA: `${BASE}/onay/onayla`,
    REDDET: `${BASE}/onay/reddet`,
    SSE_STREAM: `${BASE}/onay/sse-stream`,
  },
  BILDIRIM: {
    LIST: `${BASE}/bildirimler`,
    DETAY: (bildirimId: number) => `${BASE}/bildirimler/${bildirimId}`,
    OKUNMAMIS: `${BASE}/bildirimler/okunmamis`,
    OKUNDU: (bildirimId: number) => `${BASE}/bildirimler/${bildirimId}/okundu`,
    TUMUNU_OKUNDU: `${BASE}/bildirimler/tumunu-okundu`,
    ABONELIK_AYARLARI: `${BASE}/bildirimler/abonelik-ayarlari`,
  },
  HAREKET: {
    BY_PROJE: (projeId: number) => `${BASE}/hareketgecmisi/${projeId}/gecmis`,
  },
  KULLANICI: {
    LIST: `${BASE}/kullanici/liste`,
    CREATE: `${BASE}/kullanici/olustur`,
    UPDATE: `${BASE}/kullanici/guncelle`,
    DELETE: (id: number) => `${BASE}/kullanici/${id}/sil`,
    SIFRE_DEGISTIR: `${BASE}/kullanici/sifre-degistir`,
    TWO_FACTOR_REQUIREMENT: (id: number) => `${BASE}/kullanici/${id}/iki-faktor-zorunlulugu`,
    TWO_FACTOR_RESET: (id: number) => `${BASE}/kullanici/${id}/2fa`,
  },
  PDF: {
    SAHA_PROJE: (projeId: number) => `${BASE}/pdf/saha-proje/${projeId}`,
    /** Saha/Yedek sevke hazır sandık raporu (yalnız kapalı, ölçü/ağırlığı girilmiş sandıklar); izin saha/yedek raporuyla aynı. */
    SAHA_PROJE_SEVKE_HAZIR: (projeId: number, format: 'pdf' | 'excel') => `${BASE}/pdf/saha-proje/${projeId}/sevke-hazir/${format}`,
    EKSIK_URUNLER: (projeId: number) => `${BASE}/pdf/eksik-urunler/${projeId}`,
    EKSIK_URUNLER_EXCEL: (projeId: number) => `${BASE}/pdf/eksik-urunler/${projeId}/excel`,
    TOPLU_EKSIK_URUNLER: `${BASE}/pdf/eksik-urunler/toplu/pdf`,
    TOPLU_EKSIK_URUNLER_EXCEL: `${BASE}/pdf/eksik-urunler/toplu/excel`,
    TOPLU_TALEP_FORMU_EXCEL: `${BASE}/pdf/talep-formu/toplu/excel`,
    GERCEKLESEN_CEKI_LISTESI: (projeId: number) => `${BASE}/pdf/gerceklesen-ceki-listesi/${projeId}`,
    GERCEKLESEN_CEKI_LISTESI_EXCEL: (projeId: number) => `${BASE}/pdf/gerceklesen-ceki-listesi/${projeId}/excel`,
    /** Müşteri gerçekleşen çeki listesi (TR/EN, yalnız sevk edilen sandık ve ürünler); izin gerçekleşen çeki raporuyla aynı. */
    MUSTERI_CEKI_LISTESI: (projeId: number, format: 'pdf' | 'excel') => `${BASE}/pdf/gerceklesen-ceki-listesi/${projeId}/musteri/${format}`,
    SAHA_GERCEKLESEN_CEKI_LISTESI: (projeId: number) => `${BASE}/pdf/saha-gerceklesen-ceki-listesi/${projeId}`,
    SAHA_GERCEKLESEN_CEKI_LISTESI_EXCEL: (projeId: number) => `${BASE}/pdf/saha-gerceklesen-ceki-listesi/${projeId}/excel`,
    UCK_SANDIK_DURUM: (projeId: number) => `${BASE}/pdf/uck-sandik-durum/${projeId}`,
    /** Proje sandık malzeme raporu (R-09): sandık sandık liste + proje toplamı; izin sandik-malzeme-kullanimi R. */
    SANDIK_MALZEME: (projeId: number, format: 'pdf' | 'excel') => `${BASE}/pdf/sandik-malzeme/${projeId}/${format}`,
    STOK: (durumId?: number | null) => `${BASE}/pdf/stok${durumId ? `?durumId=${durumId}` : ''}`,
    DEPO_SANDIK: (projeTipiId?: number | null) =>
      projeTipiId ? `${BASE}/pdf/depo-sandik?projeTipiId=${projeTipiId}` : `${BASE}/pdf/depo-sandik`,
    DEPO_SANDIK_PROJE: (projeId: number) => `${BASE}/pdf/depo-sandik/proje/${projeId}`,
    AMBALAJ_URETIM: (projeId: number, tur?: number | null) =>
      `${BASE}/pdf/ambalaj-uretim/${projeId}${tur ? `?tur=${tur}` : ''}`,
    OZEL_SANDIK: (tur: number) => `${BASE}/pdf/ozel-sandik/${tur}`,
    OZEL_SANDIK_URETIM_FORMU: (tur: number, projeId: number) => `${BASE}/pdf/ozel-sandik/${tur}/proje/${projeId}`,
  },
  LOOKUP: {
    GET: `${BASE}/lookup`,
    DEPO_LOKASYON: `${BASE}/lookup/depo-lokasyon`,
    DEPO_LOKASYON_DELETE: (id: number) => `${BASE}/lookup/depo-lokasyon/${id}`,
  },
  ROL: {
    LIST: `${BASE}/rol/liste`,
    DETAY: (id: number) => `${BASE}/rol/${id}/detay`,
    CREATE: `${BASE}/rol/olustur`,
    UPDATE: `${BASE}/rol/guncelle`,
    DELETE: (id: number) => `${BASE}/rol/${id}/sil`,
  },
  MENU: {
    KULLANICI_MENU: `${BASE}/menu/kullanici-menu`,
  },
  /** Yükleme simülasyonu (yukleme-planlari R/W). */
  YUKLEME_PLANLARI: {
    TANIMLAR: `${BASE}/yukleme-planlari/tanimlar`,
    PROJE_ADAYLARI: `${BASE}/yukleme-planlari/proje-adaylari`,
    /** Seçilen projelerin yük listesi (hesaptan önce, kayıt açmaz). */
    YUK_ONIZLEME: `${BASE}/yukleme-planlari/yuk-onizleme`,
    /** Excel ile toplu yük girişinin boş şablonu (R). */
    YUK_SABLONU: `${BASE}/yukleme-planlari/yuk-sablonu`,
    /** Excel yük dosyasının önizlemesi (W; multipart `dosya`, kaydetmez). */
    YUK_EXCEL_ONIZLE: `${BASE}/yukleme-planlari/yuk-excel/onizle`,
    PLAN: (id: number) => `${BASE}/yukleme-planlari/${id}`,
    /** Tek adımlı hesap (kayıt yoksa açılır). */
    YERLESIM_HESAPLA: `${BASE}/yukleme-planlari/yerlesim-hesapla`,
    YERLESIM: (id: number) => `${BASE}/yukleme-planlari/${id}/yerlesim`,
    YERLESIM_DENETLE: (id: number) => `${BASE}/yukleme-planlari/${id}/yerlesim/denetle`,
    YERLESIM_TAMAMLA: (id: number) => `${BASE}/yukleme-planlari/${id}/yerlesim/tamamla`,
    YERLESIM_EKIPMANLAR: (id: number) => `${BASE}/yukleme-planlari/${id}/yerlesim/ekipmanlar`,
    RAPOR_ARAC_TALEBI: (id: number) => `${BASE}/yukleme-planlari/${id}/rapor/arac-talebi`,
    RAPOR_YUKLEME_PLANI: (id: number) => `${BASE}/yukleme-planlari/${id}/rapor/yukleme-plani`,
  },
  /** Araç yükleme, saha (arac-yukleme: R izleme, W oturum ve işaretleme). */
  ARAC_YUKLEME: {
    PLANLAR: `${BASE}/arac-yukleme/planlar`,
    PLAN: (planId: number) => `${BASE}/arac-yukleme/planlar/${planId}`,
    OTURUM_BASLAT: (planId: number) => `${BASE}/arac-yukleme/planlar/${planId}/oturum`,
    ARAC: (oturumId: number, aracNo: number) => `${BASE}/arac-yukleme/oturumlar/${oturumId}/araclar/${aracNo}`,
    COZUMLE: (oturumId: number) => `${BASE}/arac-yukleme/oturumlar/${oturumId}/cozumle`,
    YUKLEMELER: (oturumId: number) => `${BASE}/arac-yukleme/oturumlar/${oturumId}/yuklemeler`,
    GERI_AL: (oturumId: number, isaretId: number) => `${BASE}/arac-yukleme/oturumlar/${oturumId}/yuklemeler/${isaretId}/geri-al`,
    TAMAMLA: (oturumId: number) => `${BASE}/arac-yukleme/oturumlar/${oturumId}/tamamla`,
    IPTAL: (oturumId: number) => `${BASE}/arac-yukleme/oturumlar/${oturumId}/iptal`,
  },
  /** Ekipman kitaplığı (ekipman-kitapligi R/W; doğrulama ekipman-dogrulama W). */
  EKIPMAN_KITAPLIGI: {
    AILELER: `${BASE}/ekipman-kitapligi/aileler`,
    KONFIGURASYONLAR: `${BASE}/ekipman-kitapligi/konfigurasyonlar`,
    KONFIGURASYON: (id: number) => `${BASE}/ekipman-kitapligi/konfigurasyonlar/${id}`,
    /** POST: ekrandan yeni konfigürasyon (ekipman-kitapligi W). */
    KONFIGURASYON_EKLE: `${BASE}/ekipman-kitapligi/konfigurasyonlar`,
    /** PUT: konfigürasyonu ekrandan günceller (ekipman-kitapligi W). */
    KONFIGURASYON_GUNCELLE: (id: number) => `${BASE}/ekipman-kitapligi/konfigurasyonlar/${id}`,
    DOGRULA: (id: number) => `${BASE}/ekipman-kitapligi/konfigurasyonlar/${id}/dogrula`,
    SABLON: `${BASE}/ekipman-kitapligi/sablon`,
    DISA_AKTAR: `${BASE}/ekipman-kitapligi/disa-aktar`,
    ICE_AKTAR_ONIZLE: `${BASE}/ekipman-kitapligi/ice-aktar/onizle`,
    ICE_AKTAR: `${BASE}/ekipman-kitapligi/ice-aktar`,
  },
  /** Araç tanımları (arac-sofor-tanimlari: R liste, W ekleme ve güncelleme). */
  ARAC: {
    /** GET: sayfalı liste (arama, pasifleriGoster, sayfa, boyut). */
    LISTE: `${BASE}/araclar`,
    /** POST: yeni araç; aynı plaka varsa 409. */
    EKLE: `${BASE}/araclar`,
    /** PUT: güncelleme (aktif ve version ile); kayıt arada değiştiyse 409. */
    GUNCELLE: (id: number) => `${BASE}/araclar/${id}`,
  },
  /** Şoför tanımları (arac-sofor-tanimlari: R liste, W ekleme, güncelleme ve kimlik silme). */
  SOFOR: {
    /** GET: sayfalı liste (arama yalnız ad soyadda). */
    LISTE: `${BASE}/soforler`,
    /** POST: yeni şoför; aynı TC kimlik no varsa 409. */
    EKLE: `${BASE}/soforler`,
    /** PUT: güncelleme; gövdede tcKimlikNo yoksa kayıtlı kimlik değişmez. */
    GUNCELLE: (id: number) => `${BASE}/soforler/${id}`,
    /** POST: pasif şoförün TC kimlik numarasını kalıcı siler; aktif şoförde 409. */
    KIMLIK_SIL: (id: number) => `${BASE}/soforler/${id}/kimlik-sil`,
  },
  /**
   * Grid seferleri (grid-seferleri: R liste, detay ve raporlar; W irsaliye oluşturma/ek, düzenleme, iptal). Sefer yalnız
   * Grid Sahası'nda irsaliye oluşturulunca açılır (sefer = irsaliye).
   */
  GRID_SEFER: {
    /** GET: sayfalı liste (durum, baslangic, bitis, arama, sayfa, boyut); en yeni önce. */
    LISTE: `${BASE}/grid-seferleri`,
    /** GET: irsaliye ve sefer düzenleme pencerelerinin araç ve şoför seçenekleri (grid-seferleri W). */
    SECENEKLER: `${BASE}/grid-seferleri/secenekler`,
    /**
     * POST: Grid Sahası'nda irsaliye oluşturur (= sefer; doğrudan Yolda). Gövde { islemAnahtari, aracId, soforId,
     * aciklama?, kalemler, kayitIdler, kayitlar? }; grid-seferleri W ve her satırın proje tipinin Grid W'si. Engelde 400/409
     * + issues. `kayitlar` irsaliyesiz kaydın bir kısmıdır (GN-43); aynı kayıt iki listede olamaz.
     */
    IRSALIYE_OLUSTUR: `${BASE}/grid-seferleri/irsaliye`,
    /** GET: çıkışı son 30 gün içindeki Yolda seferler (en yeni çıkış önce, en çok 100; grid-seferleri W). */
    EKLENEBILIR: `${BASE}/grid-seferleri/eklenebilir`,
    /** GET: detay ve bütün kayıtlar. */
    DETAY: (id: number) => `${BASE}/grid-seferleri/${id}`,
    /** PUT: araç, şoför, açıklama ({ ..., version }); Yolda seferde araç ya da şoför değişirse revizyon +1 (açıklama artırmaz); sürüm uymazsa 409. */
    GUNCELLE: (id: number) => `${BASE}/grid-seferleri/${id}`,
    /** POST: iptal (gerekçe 5–500); etkin kaydı varsa 409. */
    IPTAL: (id: number) => `${BASE}/grid-seferleri/${id}/iptal`,
    /**
     * POST: mevcut irsaliyeye ek ({ islemAnahtari, kalemler, kayitIdler, kayitlar?, version }); yalnız Yolda ve çıkışı 30
     * gün içinde.
     * Revizyon bir artar; izin ve engel kuralları irsaliye oluşturmayla aynı.
     */
    IRSALIYEYE_EKLE: (id: number) => `${BASE}/grid-seferleri/${id}/irsaliyeye-ekle`,
    /**
     * GET: irsaliye kalemleri Excel'i (grid-seferleri R; TC yok). `revizyon` boş → tüm etkin kalemler, dolu (≥ 1) → yalnız
     * o revizyonda eklenenler. Yalnız Yolda seferde; hız sınırlı (429).
     */
    IRSALIYE_EXCEL: (id: number) => `${BASE}/grid-seferleri/${id}/irsaliye-excel`,
    /** GET: irsaliye PDF'i (tam TC içerir; grid-sefer-irsaliye R). Yalnız Yolda seferde, değilse 409; hız sınırlı (429). */
    IRSALIYE: (id: number) => `${BASE}/grid-seferleri/${id}/irsaliye`,
    /** GET: tek sefer raporu PDF'i (TC'siz; grid-seferleri R; her durumda). */
    RAPOR: (id: number) => `${BASE}/grid-seferleri/${id}/rapor`,
    /** GET: dönem raporu (durum, baslangic, bitis, arama; grid-seferleri R; en çok 1000 sefer, aşarsa 400). */
    DONEM_RAPORU: (bicim: 'pdf' | 'excel') => `${BASE}/grid-seferleri/rapor/${bicim}`,
  },
} as const;
