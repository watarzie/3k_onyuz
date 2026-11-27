// ===== Grid Nakliye: araç ve şoför tanımları (sunucu: api/araclar, api/soforler) =====

/** Araç tipi; sayılar sunucu sözleşmesidir, etiketler çeviriden gelir (ARAC_SOFOR.TIP_*). */
export enum AracTipi {
  Kamyon = 1,
  Kamyonet = 2,
  Cekici = 3,
  Diger = 4,
}

export interface AracDto {
  id: number;
  /** Sunucunun karşılaştırdığı plaka; ekranda `plakaGosterim` gösterilir. */
  plaka: string;
  plakaGosterim: string;
  aracTipi: AracTipi;
  markaModel: string | null;
  azamiYukKg: number | null;
  aciklama: string | null;
  aktif: boolean;
  /** Eşzamanlılık sürümü; güncellemede geri gönderilir, kayıt arada değiştiyse sunucu 409 döner. */
  version: number;
}

/**
 * Şoför. Tam TC kimlik numarası sunucudan hiç gelmez: yalnız maskeli gösterim ve kimliğin kayıtlı olup olmadığı döner.
 */
export interface SoforDto {
  id: number;
  adSoyad: string;
  tcKimlikNoMaskeli: string | null;
  kimlikVar: boolean;
  aciklama: string | null;
  aktif: boolean;
  version: number;
}

/** POST api/araclar gövdesi. */
export interface AracEkleIstegi {
  plaka: string;
  aracTipi: AracTipi;
  markaModel?: string | null;
  azamiYukKg?: number | null;
  aciklama?: string | null;
}

/** PUT api/araclar/{id} gövdesi. */
export interface AracGuncelleIstegi extends AracEkleIstegi {
  aktif: boolean;
  version: number;
}

/** POST api/soforler gövdesi; yeni şoförde TC kimlik no zorunludur. */
export interface SoforEkleIstegi {
  adSoyad: string;
  tcKimlikNo: string;
  aciklama?: string | null;
}

/** PUT api/soforler/{id} gövdesi; `tcKimlikNo` gönderilmezse kayıtlı kimlik değişmez. */
export interface SoforGuncelleIstegi {
  adSoyad: string;
  tcKimlikNo?: string;
  aciklama?: string | null;
  aktif: boolean;
  version: number;
}

/** Araç ve şoför listelerinin ortak sorgu parametreleri (arama, pasifleriGoster, sayfa, boyut). */
export interface TanimListeSuzgeci {
  arama?: string;
  pasifleriGoster?: boolean;
  sayfa?: number;
  boyut?: number;
}
