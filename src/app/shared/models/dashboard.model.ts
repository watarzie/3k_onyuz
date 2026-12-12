/**
 * DashboardController (`api/dashboard/*`) sözleşmesi; arka uçtaki `DashboardDtos` ile birebir.
 * Ambalaj ve Finans verisi bu sözleşmede yoktur ve olmamalıdır.
 */

export interface DashboardDepoDagilimDto {
  depoLokasyonId: number;
  depoLokasyonMetni: string;
  sandikSayisi: number;
}

export interface DashboardSandikDurumDto {
  durumId: number;
  durumMetni: string;
  sandikSayisi: number;
}

export interface DashboardProjeTipiOzetDto {
  projeTipiId: number;
  projeTipiMetni: string;
  toplamProje: number;
  hazirlananProje: number;
  sevkEdilenProje: number;
  eksikSevkEdilenProje: number;
  tamamlananProje: number;
  toplamSandik: number;
  eksikUrunSayisi: number;
  toplamDepoSandik: number;
  tamamlanmaYuzdesi: number;
  depoDagilimlari: DashboardDepoDagilimDto[];
  sandikDurumOzetleri: DashboardSandikDurumDto[];
}

/** `GET api/dashboard/ozet`; sayılar yalnız kullanıcının okuyabildiği proje tiplerinden ve görünen projelerden. */
export interface DashboardOzetDto {
  toplamProje: number;
  hazirlananProje: number;
  beklemedeProje: number;
  tamamlananProje: number;
  sevkEdilenProje: number;
  eksikSevkEdilenProje: number;
  toplamSandik: number;
  eksikUrunSayisi: number;
  toplamDepoSandik: number;
  depoUcKSandik: number;
  depoSeymenSandik: number;
  depoGridSandik: number;
  depoDigerSandik: number;
  depoDagilimlari: DashboardDepoDagilimDto[];
  normalDepoDagilimlari: DashboardDepoDagilimDto[];
  sahaDepoDagilimlari: DashboardDepoDagilimDto[];
  yedekDepoDagilimlari: DashboardDepoDagilimDto[];
  normalSandik: number;
  sahaSandik: number;
  yedekSandik: number;
  sandikDurumOzetleri: DashboardSandikDurumDto[];
  sahaYuzde: number;
  yedekYuzde: number;
  projeTipiOzetleri: DashboardProjeTipiOzetDto[];
}

/** Dashboard'un kendi sayfalı yanıtı (`DashboardPagedResultDto<T>`); `SayfaliSonuc` değildir. */
export interface DashboardPagedResultDto<T> {
  items: T[];
  totalCount: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

export interface DashboardProjeItemDto {
  id: number;
  projeNo: string;
  musteri: string;
  durumId: number;
  durumMetni: string;
  projeTipiId: number;
  projeTipiMetni: string;
  baslamaTarihi: string;
  calismaGunSayisi: number;
  gerceklesenSevkTarihi: string | null;
  lokasyon: string | null;
  sandikSayisi: number;
  sandikDurumOzetleri: DashboardSandikDurumDto[];
  toplamUrunSayisi: number;
  tamamlananUrunSayisi: number;
  tamamlanmaYuzdesi: number;
}

export interface DashboardKritikProjeDto {
  projeNo: string;
  eksik: number;
  toplam: number;
  sandik: number;
}

export interface DashboardSahaAktarimDurumDto {
  durumId: number;
  durumMetni: string;
  urunSayisi: number;
}

export interface DashboardSahayaAktarilanSandikDto {
  sahaAktarimId: number;
  kaynakProjeId: number;
  kaynakProjeNo: string;
  kaynakSandikId: number;
  kaynakSandikNo: string;
  sahaProjeId: number;
  sahaProjeNo: string;
  sahaSandikId: number;
  sahaSandikNo: string;
  sandikDurumId: number;
  sandikDurumMetni: string;
  toplamUrunSayisi: number;
  toplamMiktar: number;
  aktarimTarihi: string;
  sevkTarihi: string | null;
  aktarimDurumlari: DashboardSahaAktarimDurumDto[];
}

export interface DashboardProjeFilterOptionDto {
  id: number;
  projeNo: string;
  musteri: string;
  projeTipiId: number;
}

export interface DashboardProjeSandikDurumDto {
  projeId: number;
  projeNo: string;
  musteri: string;
  projeTipiId: number;
  toplamSandik: number;
  sandikDurumOzetleri: DashboardSandikDurumDto[];
}

export interface DashboardSandikDrillDownDto {
  sandikId: number;
  sandikNo: string;
  sandikAdi: string | null;
  durumId: number;
  durumMetni: string;
  depoLokasyonId: number;
  depoLokasyonMetni: string;
}

// ── GET api/dashboard/genel-bakis ──────────────────────────────────────────────────────────────

export interface DashboardHaftalikEgilimDto {
  /** Haftanın Pazartesi günü (Türkiye saati). */
  haftaBaslangici: string;
  kapananSandik: number;
  sevkEdilenSandik: number;
}

export interface DashboardOperasyonOzetiDto {
  aktifProje: number;
  yaklasanSevk: number;
  bugunKapananSandik: number;
  buHaftaKapananSandik: number;
  gecenHaftaKapananSandik: number;
  bugunSevkEdilenSandik: number;
  son30GunSevkEdilenSandik: number;
  onceki30GunSevkEdilenSandik: number;
  /** Tam 12 hafta, eskiden yeniye. */
  haftalikEgilim: DashboardHaftalikEgilimDto[];
  sandikDurumlari: DashboardSandikDurumDto[];
}

export interface DashboardYaklasanSevkDto {
  projeId: number;
  projeNo: string;
  musteri: string;
  projeTipiId: number;
  durumId: number;
  durumMetni: string;
  planlananSevkTarihi: string;
  /** Planlanan sevke kalan gün; negatif değer gecikmedir. */
  kalanGun: number;
  toplamSandik: number;
  hazirSandik: number;
}

export interface DashboardSevkTakvimiDto {
  toplamKayit: number;
  /** Sabit üst-8: geciken ve 14 gün içindeki sevkler, tarihe göre. */
  kayitlar: DashboardYaklasanSevkDto[];
}

export interface DashboardOnayOgesiDto {
  id: number;
  islemKodu: string;
  islemAciklamasi: string;
  talepEdenKisi: string;
  olusturulmaTarihi: string;
}

export interface DashboardOnayOzetiDto {
  bekleyenSayisi: number;
  /** En uzun bekleyen 5 kayıt. */
  ilkKayitlar: DashboardOnayOgesiDto[];
  taleplerimBekleyen: number;
}

export interface DashboardHareketDto {
  id: number;
  projeId: number;
  projeNo: string;
  projeTipiId: number;
  islem: string;
  referansMetni: string | null;
  aciklama: string | null;
  kullaniciAdi: string;
  tarih: string;
}

/**
 * Yönetim panosunun tek istekte gelen bölümleri. `null` bölüm = kullanıcının o bölüm için izni yok; ekran o bölümü
 * hiç çizmez (boş kart da göstermez).
 */
export interface DashboardGenelBakisDto {
  olusturmaZamani: string;
  gorunenProjeTipleri: number[];
  operasyon: DashboardOperasyonOzetiDto | null;
  sevkTakvimi: DashboardSevkTakvimiDto | null;
  onaylar: DashboardOnayOzetiDto | null;
  sonHareketler: DashboardHareketDto[] | null;
}
