/**
 * Backend 3K.Core/Constants/YetkiKodlari.cs ile bire bir menü/işlem/alan kodları.
 * Bütün kodlar aynı N/R/W modeliyle değerlendirilir: R görüntüleme, W işlem.
 * Üst düğüm alt düğümün tavanıdır; üst W alt izni kendiliğinden vermez.
 */
export const YETKI = {
  DASHBOARD: 'dashboard',
  DEPO_DURUMU: 'depo-durumu',
  HAREKET_GECMISI: 'hareket-gecmisi',
  KULLANICILAR: 'kullanicilar',
  ROL_YONETIMI: 'rol-yonetimi',
  PROJE: {
    KOK: 'projeler',
    AKTIF_PROJELER: 'aktif-projeler',
    SEVK_EDILEN: 'sevk-edilen',
    /** Sevkiyatlar sayfası: tır seferleri ve sevkiyat istatistikleri (R). */
    SEVKIYATLAR: 'sevkiyatlar',
    SEVK_ET: 'proje-sevk-et',
    SIL: 'proje-sil',
    CEKI_YUKLE: 'ceki-yukle',
    PLANLANAN_SEVK_TARIHI: 'planlanan-sevk-tarihi',
    /** Proje fotoğraf bağlantısı; bütün proje listelerinde aynı kod: R görür ve açar, W ekler/düzenler/kaldırır. */
    FOTOGRAF_BAGLANTISI: 'proje-fotograf-baglantisi',
    /**
     * Bütün projeleri görme (R): izni olan kullanıcı proje müdüründen bağımsız bütün projeleri görür, olmayan yalnız
     * kendisine proje müdürü olarak atanmış projeleri. Kenar menüde görünmeyen, rotasız kök düğümdür.
     */
    TUM_PROJELER: 'proje-tum-projeler',
  },
  /**
   * Proje müdürü atama (rotasız izin; ekranı yoktur): W proje listesinden projeye müdür (sistem kullanıcısı) atar ya da
   * kaldırır ve geçmiş projeleri doldurur. Sunucu bu işlemlerde ayrıca proje-tum-projeler R ister.
   */
  PROJE_MUDURLERI: 'proje-mudurleri',
  SANDIK: {
    YONETIMI: 'sandik-yonetimi',
    GRID_MODULU: 'grid-modulu',
    UCK_MODULU: '3k-modulu',
    KALITE_MODULU: 'kalite-modulu',
    SUREC_MODULU: 'surec-modulu',
    EKSIK_RAPORU: 'eksik-raporu',
    GERCEKLESEN_CEKI_RAPORU: 'gerceklesen-ceki-raporu',
    CEKI_VERISI_DUZENLE: 'ceki-verisi-duzenle',
    CEKI_VERISI_SIL: 'ceki-verisi-sil',
    UCK_IS_LISTESI: '3k-is-listesi',
    GRID_IS_LISTESI: 'grid-is-listesi',
    /** Grid Sahası: Grid'e gelmiş ürünler ve mal kabul kayıtları; proje tipinden bağımsız salt görüntüleme (R). */
    GRID_SAHA_GORUNUMU: 'grid-saha-gorunumu',
    /** 3K Sahası: 3K'daki ürünler ve karşılama kayıtları; proje tipinden bağımsız salt görüntüleme (R). */
    UCK_SAHA_GORUNUMU: 'uck-saha-gorunumu',
    /** Barkodla ürün arama: bir barkodun bütün projelerdeki satırları ve raporu; proje tipinden bağımsız salt görüntüleme (R). */
    BARKOD_URUN_ARAMA: 'barkod-urun-arama',
    CEKI_REVIZYON_YUKLE: 'ceki-revizyon-yukle',
    UCK_SANDIK_DURUM_RAPORU: '3k-sandik-durum-raporu',
    LOKASYON_ATAMA: 'sandik-lokasyon-atama',
    /**
     * Sevk sonrası düzeltme (W): sevkli sandığı sevkiyat kaydı korunarak düzeltmeye açma. Proje tipinin sandık/proje
     * izniyle birlikte istenir; düzeltmedeki işlemler mevcut izinlerle yapılır.
     */
    SEVK_SONRASI_DUZELTME: 'sevk-sonrasi-duzeltme',
    /** Sandık açılış/kapanış istatistiği: kaç kez kapanıp geri açıldığı, sebep/kişi/proje kırılımları ve Excel (R). */
    SANDIK_ACILIS_ISTATISTIGI: 'sandik-acilis-istatistigi',
    /** Barkod etiketi: seçilen sandık ve ürünlerin Grid etiketleri (PDF veya Godex EZPL); veri değiştirmez (R). */
    BARKOD_ETIKET: 'barkod-etiket',
    /**
     * Sandık kalite onayı (W): kapalı sandığı kalite onaylı işaretler ve gerekçeyle kaldırır. Kök düzey işlem izni
     * (rotasız); onay bilgi amaçlıdır, sevki engellemez.
     */
    KALITE_ONAYI: 'sandik-kalite-onayi',
    /**
     * Kalite kontrol maddeleri listesi (C-20, sunucuda `YetkiKodlari.Sandik.KaliteMaddeleri`): W madde ekler,
     * düzenler, sıralar ve kaldırır; R tanımları okur. Bütün proje tipleri için ortak liste; rotasız kök düğüm.
     */
    KALITE_MADDELERI: 'sandik-kalite-maddeleri',
    /**
     * Grid'den sandık kapatma (W): içindeki bütün ürünler Grid Kapandı olan sandığı Grid modülünden 3K'nın normal
     * Kapandı durumuna alır. Sunucu sandığın proje tipinin Grid R iznini de ister; rotasız kök düğüm.
     */
    GRID_SANDIK_KAPAT: 'grid-sandik-kapat',
    /**
     * Grid'den sandık kalite onayı (W; C-23): Grid'in kapattığı sandığın kontrol maddelerine
     * sonuç verir, onaylar ve onayı gerekçeyle kaldırır. Sunucu sandığın proje tipinin Grid R
     * iznini de ister; 3K kalite uçlarını açmaz. Rotasız kök düğüm (MenuTanimlari 5286).
     */
    GRID_SANDIK_KALITE_ONAYI: 'grid-sandik-kalite-onayi',
    /**
     * Sandık malzeme kullanımı (C-19): R sandığa girilen malzemeleri ve proje malzeme raporunu görür, W girer ve
     * düzenler (ad önerisi de W). Sunucu sandığın proje tipinin 3K/sandık okuma iznini de ister; rotasız kök düğüm.
     */
    MALZEME_KULLANIMI: 'sandik-malzeme-kullanimi',
    /**
     * Günlük Sandık Takibi (C-22, R): seçilen günün kapanan ve kalite onayı alan sandıkları, şu an onay bekleyenler,
     * madde sonuçları penceresi ve PDF/Excel raporu; proje tipinden bağımsız. Kenar menüde Sandık Yönetimi altındadır.
     */
    GUNLUK_SANDIK_TAKIBI: 'gunluk-sandik-takibi',
  },
  STOK: { KOK: 'stok', SIL: 'stok-sil' },
  SAHA: {
    YONETIMI: 'saha-yonetimi',
    GRID_MODULU: 'saha-grid-modulu',
    UCK_MODULU: 'saha-3k-modulu',
    RAPORU: 'saha-raporu',
    SANDIKLAR: 'saha-sandiklar',
    SEVK_ET: 'saha-sevk-et',
    PROJE_SIL: 'saha-proje-sil',
    SEVK_SONRASI_EKSIK_RAPORU: 'saha-sevk-sonrasi-eksik-raporu',
    UCK_SANDIK_DURUM_RAPORU: 'saha-3k-sandik-durum-raporu',
    GERCEKLESEN_CEKI_RAPORU: 'saha-gerceklesen-ceki-raporu',
    SAHAYA_AKTAR: 'sahaya-aktar',
    AKTARIM_GERI_AL: 'saha-aktarim-geri-al',
  },
  YEDEK: {
    YONETIMI: 'yedek-yonetimi',
    CEKI_YUKLE: 'yedek-ceki-yukle',
    GRID_MODULU: 'yedek-grid-modulu',
    UCK_MODULU: 'yedek-3k-modulu',
    SANDIKLAR: 'yedek-sandiklar',
    RAPORU: 'yedek-raporu',
    EKSIK_RAPORU: 'yedek-eksik-raporu',
    GERCEKLESEN_CEKI_RAPORU: 'yedek-gerceklesen-ceki-raporu',
    UCK_SANDIK_DURUM_RAPORU: 'yedek-3k-sandik-durum-raporu',
    SEVK_ET: 'yedek-sevk-et',
    PROJE_SIL: 'yedek-proje-sil',
    PLANLANAN_SEVK_TARIHI: 'yedek-planlanan-sevk-tarihi',
  },
  ONAY: {
    MERKEZI: 'islem-onay-merkezi',
    KURALLARI_YONET: 'onay-kurallari-yonet',
    /**
     * Bütün onay geçmişini görme (R): İşlem Onayları'nda başkasının talebi ve kararı da listelenir. Süzgeç sunucudadır;
     * ön yüzde koşul yoktur. Kök düzeyde rotasız düğüm (kenar menüde görünmez), etiket Roller ekranı içindir.
     */
    GECMISI_TUMU: 'onay-gecmisi-tumu',
  },
  /** Yükleme planlama (sunucu: YetkiKodlari.YuklemePlanlama). Doğrulama, kitaplığın altındaki ayrı işlem iznidir. */
  YUKLEME_PLANLAMA: {
    MODUL: 'yukleme-planlama',
    PLANLAR: 'yukleme-planlari',
    EKIPMAN_KITAPLIGI: 'ekipman-kitapligi',
    EKIPMAN_DOGRULAMA: 'ekipman-dogrulama',
    /** Araç yükleme (saha): R oturumu ve ilerlemeyi görür; W oturum başlatır/kapatır, yükü işaretler, işareti geri alır. */
    ARAC_YUKLEME: 'arac-yukleme',
  },
  /** Grid nakliye (sunucudaki Grid Nakliye kodları). Modül kenar menüde rotasız grup düğümüdür. */
  GRID_NAKLIYE: {
    MODUL: 'grid-nakliye',
    /** Araç ve şoför tanımları: R ekranı ve listeleri görür; W ekler, düzenler, pasife alır/aktif eder, şoför kimliğini siler. */
    ARAC_SOFOR_TANIMLARI: 'arac-sofor-tanimlari',
    /**
     * Grid seferleri: R liste ve detayı, sefer raporunu, dönem raporunu ve irsaliye Excel'ini görür; W Grid Sahası'nda
     * irsaliye oluşturur (= sefer) ve mevcut irsaliyeye ekler (her satırın proje tipinin Grid W'siyle birlikte),
     * seferi düzenler ve iptal eder.
     */
    GRID_SEFERLERI: 'grid-seferleri',
    /** Sefer irsaliyesi (grid-seferleri altında, rotasız): R irsaliye PDF'ini indirir. PDF şoförün tam TC'sini içerir. */
    GRID_SEFER_IRSALIYE: 'grid-sefer-irsaliye',
  },
} as const;

/** Sistem yöneticisi rolü kimliğiyle tanınır (backend SistemRolleri.AdminId). */
export const ADMIN_ROL_ID = 1;

/**
 * Ambalaj yetkisi Finans gibi sekme düzeyindedir (sunucudaki YetkiKodlari.Ambalaj): sekmenin R izni sekmedeki bütün
 * verileri (ölçü, m³, sarf, kaynak ve bütün üretim durumları), W izni sekmedeki bütün işlemleri açar; alan maskesi ve
 * durum görünürlüğü izni yoktur. Listele (kök) sekmelerin tavanıdır. Kayda bağlı kritik işlemler (iptal/silme, durumu
 * geri alma, tamamlanmayı geri alma/yeniden açma, form sonrası seçim/karar değişikliği, tamamlanan projeye ekleme)
 * sekme W'sine ek olarak KritikIslem W ister. Birden çok sekmede açılan istekler için AMBALAJ_SEKME_KUMELERI'ne bakın.
 */
export const AMBALAJ_YETKI = {
  Listele: 'ambalaj-uretim-listesi',
  SekmeUretim: 'ambalaj-sekme-uretim',
  SekmeOzelSandik: 'ambalaj-sekme-ozel-sandik',
  SekmeIcSandik: 'ambalaj-sekme-ic-sandik',
  SekmeRaporlar: 'ambalaj-sekme-raporlar',
  KritikIslem: 'ambalaj-kritik-islem',
} as const;

/**
 * Birden çok Ambalaj sekmesinde açılan istekler (sunucudaki AmbalajSekmeleri ve istek Sekmeler listeleri): kümedeki
 * sekmelerden herhangi birinin izni yeter (sorgu R, işlem W).
 */
export const AMBALAJ_SEKME_KUMELERI = {
  /** Kayıt geçmişi, talep eden kullanıcılar, ilave adayları, sandık seçenekleri, özel sandığın üretim formu (R). */
  UretimVeOzelSandik: [AMBALAJ_YETKI.SekmeUretim, AMBALAJ_YETKI.SekmeOzelSandik],
  /** İç sandık tipi listesi (R): tip yönetimi, üretim planı ve özel sandık formundaki tip seçimi. */
  IcSandikTipleri: [AMBALAJ_YETKI.SekmeIcSandik, AMBALAJ_YETKI.SekmeUretim, AMBALAJ_YETKI.SekmeOzelSandik],
  /** İç sandık tipi ekleme/güncelleme/aktif-pasif/silme (W). */
  IcSandikTipiYazma: [AMBALAJ_YETKI.SekmeIcSandik, AMBALAJ_YETKI.SekmeUretim],
  /** Özel sandık PDF raporu (R). */
  OzelSandikRaporu: [AMBALAJ_YETKI.SekmeRaporlar, AMBALAJ_YETKI.SekmeOzelSandik],
  /** Gerçekleşen üretim ve m³ raporu ile dosyası (R). */
  GerceklesenRapor: [AMBALAJ_YETKI.SekmeRaporlar, AMBALAJ_YETKI.SekmeUretim, AMBALAJ_YETKI.SekmeOzelSandik],
} as const;
/**
 * Finans yetkisi yalnız sekme ve alt sekme düzeyindedir (sunucudaki YetkiKodlari.Finans): R görünen verilerin tamamını
 * (tutar, fiyat, gelir, gider, kârlılık, ölçü, m³) gösterir, W o sekmedeki bütün işlemleri yapar. İş Takibi, Tanımlar
 * ve PO/Fatura sekmelerinin alt sekmeleri vardır; sekme alt sekmenin tavanıdır. Alt işlem ve alan izni yoktur; birden
 * çok sekmede açılan ortak işlemler için ortak/finans-izinleri.ts'deki sekme kümelerine bakın.
 */
export const FINANS_YETKI = {
  Modul: 'finans-yonetimi',
  SekmePanel: 'finans-sekme-panel',
  SekmeIsTakibi: 'finans-sekme-is-takibi',
  SekmePoFatura: 'finans-sekme-po-fatura',
  SekmeGiderler: 'finans-sekme-giderler',
  SekmeGiderKategorileri: 'finans-sekme-gider-kategorileri',
  SekmeTanimlar: 'finans-sekme-tanimlar',
  SekmeRaporlar: 'finans-sekme-raporlar',
  SekmeMunferitIsler: 'finans-sekme-munferit-isler',
  /** İş Takibi alt sekmeleri: Aylık görünüm, Tüm dönemlerde ara, Bekleyen işler. */
  SekmeIsTakibiAylik: 'finans-sekme-is-takibi-aylik',
  SekmeIsTakibiArama: 'finans-sekme-is-takibi-arama',
  SekmeIsTakibiBekleyen: 'finans-sekme-is-takibi-bekleyen',
  /** İş ve Tarife Tanımları alt sekmeleri: Düzenli İşler, Ürün ve Tarifeler, Para Birimi ve Vade. */
  SekmeTanimlarDuzenli: 'finans-sekme-tanimlar-duzenli',
  SekmeTanimlarTarifeler: 'finans-sekme-tanimlar-tarifeler',
  SekmeTanimlarParaBirimi: 'finans-sekme-tanimlar-para-birimi',
  /** PO ve Faturalar alt sekmeleri: PO'lar, Faturalar. */
  SekmePoFaturaPo: 'finans-sekme-po-fatura-po',
  SekmePoFaturaFatura: 'finans-sekme-po-fatura-fatura',
  /** İş Takibi'nin üstündeki vade uyarısı (vadesi geçen/yaklaşan faturalar); yalnız R. */
  VadeUyarisi: 'finans-vade-uyarisi',
} as const;
