import type { ApiResult } from './common.model';

/** Tamamlama için gerekli sandık adedinin grup kırılımı (Normal, İlave, İç, özel sandık). */
export interface AmbalajGrupSandikAdediDto {
  grup: string;
  adet: number;
  tamamlananAdet: number;
}

export interface AmbalajProjeOzetDto {
  genelUretimDurumu?: UretimDurumId;
  gerekliSandikAdedi?: number;
  tamamlananSandikAdedi?: number;
  gerekliSandikKirilimi?: AmbalajGrupSandikAdediDto[] | null;
  projeId: number;
  projeNo: string;
  fbNo?: string;
  musteri: string;
  projeTipiId: number;
  projeTipiMetni: string;
  toplamSandikAdedi: number;
  olculuSandikSayisi: number;
  eksikOlculuSandikSayisi: number;
  eksikOlculuSandiklar: string[];
  toplamHacimM3: number | null;
  firinPartiNo?: string;
  uretimeAlinanSandikAdedi: number;
  ilaveSandikSayisi: number;
  icSandikSayisi: number;
  uretimHacimM3: number | null;
  projeSandiklariDurumId: UretimDurumId;
  ilaveSandiklarDurumId: UretimDurumId;
  icSandiklarDurumId: UretimDurumId;
  ilaveFirinPartiNo?: string;
  icSandikFirinPartiNo?: string;
  projeSandikSayisi: number;
  projeSandiklariHacimM3: number | null;
  ilaveSandiklarHacimM3: number | null;
  icSandiklarHacimM3: number | null;
}

export interface AmbalajPlanlamaProjeFiltreOzetiDto {
  projeSayisi: number;
  toplamSandikAdedi: number;
  toplamHacimM3: number | null;
  eksikOlculuProjeSayisi: number;
}

export interface AmbalajPlanlamaProjeleriSayfasiDto {
  items: AmbalajProjeOzetDto[];
  pageNumber: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  hasPreviousPage?: boolean;
  hasNextPage?: boolean;
  filteredSummary?: AmbalajPlanlamaProjeFiltreOzetiDto | null;
}

export interface AmbalajProjeListelemeRequest {
  arama?: string;
  projeTipiId?: number;
  grup: AmbalajGrup;
  pageNumber: number;
  pageSize: number;
  includeSummary?: boolean;
  /** true: yalnız üretimi tamamlanan projeler; false: tamamlananlar hariç (net kalan ihtiyaç); boş: hepsi. */
  tamamlanan?: boolean;
  /** Proje geneli üretim durumu: 1 üretim bekliyor, 2 üretimde; boş: hepsi. */
  uretimDurumu?: 1 | 2;
}

/** Proje bazlı toplu tamamlama veya geri alma sonucu. */
export interface AmbalajProjeUretimDurumuSonucDto {
  projeId: number;
  degisenKayit: number;
  projeDurumu: number;
}

/**
 * Proje tamamlamayı ya da üretimi geri almayı engelleyen sandık; satır kayıt kimliğiyle, kaydı yoksa kaynak sandıkla
 * eşlenir.
 */
export interface AmbalajTamamlamaEngeli {
  kayitId: number;
  kaynakSandikId?: number | null;
  sandikNo: string;
  grupMetni: string;
  /** Özel Sandıklar listesindeki bağımsız kayıt; plan çekmecesinde satırı yoktur. */
  ozelSandik: boolean;
  /**
   * Tamamlamada FormYok, UretimeAlinmadi, OlcuEksik, FinansaAktarilmadi (özel sandıkta form yoktur; tamamlamayı
   * yalnız finansa aktarılmamış olması engeller); üretimi geri almada (A7) Tamamlandi veya PoGecmisi.
   */
  neden: 'FormYok' | 'UretimeAlinmadi' | 'OlcuEksik' | 'FinansaAktarilmadi' | 'Tamamlandi' | 'PoGecmisi';
  mesaj: string;
}

/** Proje tamamlama / üretimi geri alma yanıtı; 409 reddinde engelleyen sandıklar issues listesinde gelir. */
export interface AmbalajProjeUretimDurumuApiResult extends ApiResult<AmbalajProjeUretimDurumuSonucDto> {
  issues?: AmbalajTamamlamaEngeli[];
}

/** A7 "Üretimi geri al" isteği; gerekçe kritik işlem için zorunludur. */
export interface AmbalajProjeUretimiGeriAlRequest {
  aciklama: string;
}

/**
 * A8 "Tamamlanan ölçüleri sandıktan güncelle" isteği. kayitIdleri boşsa projedeki bütün tamamlanmış kaynaklı kayıtlar
 * incelenir (sunucuda varsayılan boş liste; null gönderilmez).
 */
export interface AmbalajTamamlananOlcuGuncelleRequest {
  kayitIdleri?: number[];
  gerekce: string;
}

/**
 * A8 sonucu; hiçbir kayıt değişmediyse guncellenenKayit 0'dır ve hiçbir şey yazılmaz.
 * finanstaElleMiktarliSandikNolari: güncellenen sandıklardan finans kalemi Finans'ta elle miktarlı ya da elle hacimli
 * olduğu için m³'ü Finans'ta güncellenmeyenler (ölçüleri Ambalaj'da yine güncellenir).
 */
export interface AmbalajTamamlananOlcuGuncellemeSonucDto {
  projeId: number;
  incelenenKayit: number;
  guncellenenKayit: number;
  guncellenenSandikNolari: string[];
  finanstaElleMiktarliSandikNolari: string[];
  mesaj: string;
}

export interface AmbalajUretimPlanDto {
  genelUretimDurumu?: UretimDurumId;
  gerekliSandikAdedi?: number;
  tamamlananSandikAdedi?: number;
  gerekliSandikKirilimi?: AmbalajGrupSandikAdediDto[] | null;
  projeId: number;
  projeNo: string;
  fbNo?: string;
  musteri: string;
  projeTipiId: number;
  projeTipiMetni: string;
  firinPartiNo?: string;
  ilaveFirinPartiNo?: string;
  icSandikFirinPartiNo?: string;
  projeSandiklariDurumId: UretimDurumId;
  ilaveSandiklarDurumId: UretimDurumId;
  icSandiklarDurumId: UretimDurumId;
  kalemler: AmbalajUretimKalemDto[];
  seciliSandikAdedi: number;
  seciliHacimM3: number | null;
  /**
   * Özel Sandıklar'daki iptal edilmemiş iç sandıklar; plan kalemi ve form seçimi değildir. Üst sandık eşleşmesi:
   * `ustKaynakSandikId` ↔ plan kalemindeki `kaynakSandikId`. Ölçü ve m³ maskesizdir.
   */
  icSandiklar?: AmbalajBagimsizSandikDto[] | null;
}

export interface AmbalajUretimKalemDto {
  m3HesaplanabilirMi?: boolean;
  uretimDurumu?: UretimDurumId;
  id: number;
  kaynakSandikId?: number;
  ustKalemId?: number;
  icSandikSablonId?: number;
  tur: 1 | 2 | 3;
  turMetni: string;
  uretimeAlindi: boolean;
  sandikNo: string;
  ad?: string;
  sandikTipi: SandikTipi;
  adet: number;
  boy: number | null;
  en: number | null;
  yukseklik: number | null;
  kullanimAmaci?: string;
  talimatVeren?: string;
  aciklama?: string;
  hacimM3: number | null;
  ambalajaDahilMi: boolean | null;
  ambalajKarariOneriliyor: boolean;
  /** Sunucuda form ve tamamlamanın ölçü kuralıyla hesaplanır (ahşap/kafes kaynak sandıkta dış ölçü 92/92/255 mm üstü). */
  olcuHazir?: boolean;
}

export interface AmbalajKalemKaydetRequest {
  gerekce?: string;
  tur: 1 | 2 | 3;
  ustKalemId?: number;
  ustKaynakSandikId?: number;
  icSandikSablonId?: number;
  uretimeAlindi: boolean;
  sandikNo: string;
  ad?: string;
  sandikTipi: SandikTipi;
  adet: number;
  boy: number | null;
  en: number | null;
  yukseklik: number | null;
  kullanimAmaci: string;
  talimatVeren: string;
  aciklama?: string;
}

export interface AmbalajIcSandikSablonDto {
  id: number;
  ad: string;
  sandikTipi: SandikTipi;
  boy: number | null;
  en: number | null;
  yukseklik: number | null;
  /** Pasif tip yeni kayda/seçime atanamaz; liste pasifleri de döndürür. */
  aktif: boolean;
  /** Tipe bağlı kayıt sayısı; yalnız 0 iken silinebilir. */
  kullanimSayisi: number;
}

export interface AmbalajIcSandikSablonKaydetRequest {
  ad: string;
  sandikTipi: SandikTipi;
  boy: number | null;
  en: number | null;
  yukseklik: number | null;
}

export interface AmbalajKullaniciSecenegiDto {
  id: number;
  adSoyad: string;
}

export interface AmbalajIlaveSandikAdayDto {
  id: number;
  sandikNo: string;
  ad?: string;
  boy?: number;
  en?: number;
  yukseklik?: number;
  /** Kaynak sandığın tipi (Ahşap Kapalı, Katlanır Sandık, Kontrplak Sandık veya Diğer). */
  sandikTipi?: string | null;
}

export interface AmbalajSandikSecenegiDto {
  id: number;
  sandikNo: string;
  ad?: string;
  boy?: number;
  en?: number;
  yukseklik?: number;
  sandikTipi?: string | null;
}

export interface AmbalajBagimsizSandikDto {
  uretimDurumu?: UretimDurumId;
  ambalajaDahilMi?: boolean;
  m3HesaplanabilirMi?: boolean;
  id: number;
  tur: OzelSandikTur;
  turMetni: string;
  projeId?: number;
  projeNo?: string;
  musteri?: string;
  kaynakSandikId?: number;
  kaynakSandikNo?: string;
  kaynakSandikAdi?: string;
  ustKaynakSandikId?: number;
  icSandikSablonId?: number;
  ustSandikNo?: string;
  ustSandikAdi?: string;
  uretimeAlindi: boolean;
  sandikNo: string;
  ad: string;
  sandikTipi: SandikTipi;
  adet: number;
  boy: number | null;
  en: number | null;
  yukseklik: number | null;
  kullanimAmaci?: string;
  talimatVeren?: string;
  aciklama?: string;
  hacimM3: number | null;
  /** Denetim: kaydı ekleyen ve tarih; finansa aktaran ve aktarım tarihi (eski kayıtta aktaran bilinmeyebilir). */
  olusturmaTarihi?: string | null;
  olusturanAdi?: string | null;
  finansaAktarimTarihi?: string | null;
  finansaAktaranAdi?: string | null;
}

/** Ambalaj kaydının bir değişiklik olayı (aynı işlemde değişen alanlar). */
export interface AmbalajKayitGecmisi {
  tarih: string;
  kullanici: string;
  islem: string;
  aciklama?: string | null;
  degisiklikler: { alan: string; eskiDeger?: string | null; yeniDeger?: string | null }[];
}

/** Özel Sandıklar finans durumu sekmesi: finansa aktarılmayı bekleyen, aktarılan ya da hepsi. */
export type OzelSandikFinansDurumu = 'bekleyen' | 'aktarilan' | '';

export interface AmbalajBagimsizSandikTurOzetiDto {
  tur: OzelSandikTur;
  kayitSayisi: number;
  toplamSandikAdedi: number;
  toplamHacimM3: number | null;
}

export interface AmbalajBagimsizSandikFiltreOzetiDto {
  kayitSayisi: number;
  toplamSandikAdedi: number;
  uretimeAlinanSandikAdedi: number;
  toplamHacimM3: number | null;
  turOzetleri: AmbalajBagimsizSandikTurOzetiDto[];
  finansaAktarilmayanKayitSayisi?: number;
  finansaAktarilanKayitSayisi?: number;
}

export interface AmbalajBagimsizSandiklarSayfasiDto {
  items: AmbalajBagimsizSandikDto[];
  pageNumber: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  hasPreviousPage?: boolean;
  hasNextPage?: boolean;
  filteredSummary?: AmbalajBagimsizSandikFiltreOzetiDto | null;
}

export interface AmbalajBagimsizSandikListelemeRequest {
  arama?: string;
  tur?: OzelSandikTur;
  finansDurumu?: OzelSandikFinansDurumu;
  pageNumber: number;
  pageSize: number;
  includeSummary?: boolean;
}

export interface AmbalajOzelSandikKaydetRequest {
  gerekce?: string;
  tur: OzelSandikTur;
  projeId: number;
  kaynakSandikId?: number;
  ustKaynakSandikId?: number;
  icSandikSablonId?: number;
  uretimeAlindi: boolean;
  sandikNo: string;
  ad?: string;
  sandikTipi: SandikTipi;
  adet: number;
  boy: number | null;
  en: number | null;
  yukseklik: number | null;
  talimatVeren: string;
  aciklama?: string;
}

export type AmbalajKuyruk = 'normal' | 'tamamlanan' | 'ozel' | 'saha' | 'yedek' | 'ilave' | 'ic';
export type OzelSandikTur = 2 | 3 | 4 | 5;
export type AmbalajGrup = 1 | 2 | 3;
export type UretimDurumId = 1 | 2 | 3;
/** 'İç Sandık Katlanır' yalnız iç sandıkta geçerlidir; sunucu diğer türlerde reddeder. */
export type SandikTipi =
  | 'Ahşap Kapalı'
  | 'Kafes Sandık'
  | 'Kontrplak Sandık'
  | 'Katlanır Sandık'
  | 'İç Sandık Katlanır';
