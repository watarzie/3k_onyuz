import {
  AracDto,
  AracEkleIstegi,
  AracGuncelleIstegi,
  AracTipi,
  SoforDto,
  SoforEkleIstegi,
  SoforGuncelleIstegi,
} from '../../../shared/models/index';
import { tcKimlikNoGecerli } from '../../../shared/utils/tc-kimlik-no';

/** Alan sınırları (sunucudaki doğrulamanın aynası; girişlerde `maxlength` olarak da kullanılır). */
export const ARAC_SOFOR_SINIRI = {
  plaka: 30,
  markaModel: 100,
  aciklama: 500,
  adSoyadEnAz: 3,
  adSoyad: 150,
  /** Arama kutularının en uzun metni. */
  arama: 100,
  /** Azami yük en çok bu kadar kg olabilir. */
  azamiYukEnCok: 1_000_000,
  /** Azami yükte izin verilen en çok ondalık basamak. */
  azamiYukOndalik: 4,
} as const;

/** Araç tipi → çeviri anahtarı; enum adı ekranda gösterilmez. */
const ARAC_TIPI_ANAHTARLARI: Record<AracTipi, string> = {
  [AracTipi.Kamyon]: 'ARAC_SOFOR.TIP_KAMYON',
  [AracTipi.Kamyonet]: 'ARAC_SOFOR.TIP_KAMYONET',
  [AracTipi.Cekici]: 'ARAC_SOFOR.TIP_CEKICI',
  [AracTipi.Diger]: 'ARAC_SOFOR.TIP_DIGER',
};

/** Seçim listesinin sırası. */
export const ARAC_TIPLERI: readonly AracTipi[] = [AracTipi.Kamyon, AracTipi.Kamyonet, AracTipi.Cekici, AracTipi.Diger];

/** Araç tipinin çeviri anahtarı; istemcinin tanımadığı (yeni eklenmiş) değer "bilinmiyor" olarak gösterilir. */
export function aracTipiAnahtari(tip: AracTipi): string {
  return ARAC_TIPI_ANAHTARLARI[tip] ?? 'ARAC_SOFOR.TIP_BILINMIYOR';
}

// ----- Sayı biçimi (azami yük) -----

/** Ekran dilinin sayı ayırıcıları: Türkçede binlik nokta, ondalık virgül; İngilizcede tersi. */
function ayiricilar(dil: string): { binlik: string; ondalik: string; yerel: string } {
  return dil === 'en' ? { binlik: ',', ondalik: '.', yerel: 'en-US' } : { binlik: '.', ondalik: ',', yerel: 'tr-TR' };
}

/**
 * Azami yükün tablo metni: binlik ayırıcı ekranın diline göre (TR "27.000", EN "27,000"), en çok dört ondalık.
 * Değer yoksa `null` (ekran "—" gösterir; boş değer sıfır gibi yazılmaz).
 */
export function azamiYukMetni(deger: number | null, dil: string): string | null {
  return deger == null
    ? null
    : deger.toLocaleString(ayiricilar(dil).yerel, { maximumFractionDigits: ARAC_SOFOR_SINIRI.azamiYukOndalik });
}

/** Azami yükün form metni: binlik ayırıcısız, ondalık ayırıcı ekranın diline göre (TR "1250,5", EN "1250.5"). */
export function azamiYukGirdisi(deger: number | null, dil: string): string {
  return deger == null ? '' : String(deger).replace('.', ayiricilar(dil).ondalik);
}

/** Azami yük metninin çözümü: geçerliyse değer (boş alan `null`), değilse hatanın çeviri anahtarı. */
export type AzamiYukSonucu = { gecerli: true; deger: number | null } | { gecerli: false; hata: string };

/**
 * Azami yük metnini sayıya çevirir. Alan isteğe bağlıdır (boş → `null`). Ondalık ayırıcı virgül ya da nokta olabilir;
 * binlik ayırıcı kabul edilmez. Tablonun ekran dilinde binlik ayırıcıyla yazdığı kalıp (TR "27.000") belirsizdir:
 * 27 mi 27.000 mi olduğu bilinemez; sessizce yanlış değer kaydetmemek için reddedilir. Değer sıfırdan büyük, en çok
 * 1.000.000 olmalı ve en çok dört ondalık basamak içermelidir (sunucudaki kuralın aynası).
 */
export function azamiYukCoz(metin: string, dil = 'tr'): AzamiYukSonucu {
  const temiz = metin.trim();
  if (!temiz) return { gecerli: true, deger: null };
  const binlikKalibi = ayiricilar(dil).binlik === '.' ? /^\d{1,3}(\.\d{3})+$/ : /^\d{1,3}(,\d{3})+$/;
  if (binlikKalibi.test(temiz)) return { gecerli: false, hata: 'ARAC_SOFOR.HATA_AZAMI_YUK_BINLIK' };
  const gecersiz: AzamiYukSonucu = { gecerli: false, hata: 'ARAC_SOFOR.HATA_AZAMI_YUK' };
  const [, ondalik = ''] = temiz.split(/[.,]/);
  if (!/^\d+([.,]\d+)?$/.test(temiz) || ondalik.length > ARAC_SOFOR_SINIRI.azamiYukOndalik) return gecersiz;
  const deger = Number(temiz.replace(',', '.'));
  return Number.isFinite(deger) && deger > 0 && deger <= ARAC_SOFOR_SINIRI.azamiYukEnCok ? { gecerli: true, deger } : gecersiz;
}

// ----- Plaka -----

/**
 * Plakanın karşılaştırma biçimi (sunucudaki kuralın aynası): boşluk ve tire atılır, `ı/İ/i` → `I` eşlenir, harfler
 * büyütülür. Sonuç boş değilse ve yalnız ASCII A–Z ile 0–9 içeriyorsa plaka geçerlidir.
 */
export function plakaNormalize(metin: string): string {
  return metin.replace(/[ -]/g, '').replace(/[ıİi]/g, 'I').toUpperCase();
}

export function plakaGecerli(metin: string): boolean {
  return /^[A-Z0-9]+$/.test(plakaNormalize(metin));
}

// ----- Araç formu -----

export interface AracFormu {
  plaka: string;
  aracTipi: AracTipi | null;
  markaModel: string;
  /** Kullanıcının yazdığı metin; binlik ayırıcısız, ondalık ayırıcı virgül ya da nokta. */
  azamiYukKg: string;
  aciklama: string;
  aktif: boolean;
}

export type AracAlani = 'plaka' | 'aracTipi' | 'markaModel' | 'azamiYukKg' | 'aciklama';

/** Alan → hata çeviri anahtarı; hatasız alan yer almaz. */
export type AlanHatalari<T extends string> = Partial<Record<T, string>>;

export function bosAracFormu(): AracFormu {
  return { plaka: '', aracTipi: null, markaModel: '', azamiYukKg: '', aciklama: '', aktif: true };
}

/**
 * Düzenlemede plaka kullanıcının gördüğü biçimle (`plakaGosterim`), azami yük ekran dilinin ondalık ayırıcısıyla
 * (binlik ayırıcısız) açılır; açılan değer değiştirilmeden kaydedildiğinde aynı sayıya çözülür.
 */
export function aracFormuDoldur(arac: AracDto, dil = 'tr'): AracFormu {
  return {
    plaka: arac.plakaGosterim,
    aracTipi: arac.aracTipi,
    markaModel: arac.markaModel ?? '',
    azamiYukKg: azamiYukGirdisi(arac.azamiYukKg, dil),
    aciklama: arac.aciklama ?? '',
    aktif: arac.aktif,
  };
}

export function aracFormuDenetle(form: AracFormu, dil = 'tr'): AlanHatalari<AracAlani> {
  const hatalar: AlanHatalari<AracAlani> = {};
  const plaka = form.plaka.trim();
  if (!plaka) hatalar.plaka = 'ARAC_SOFOR.HATA_PLAKA_ZORUNLU';
  else if (plaka.length > ARAC_SOFOR_SINIRI.plaka) hatalar.plaka = 'ARAC_SOFOR.HATA_COK_UZUN';
  else if (!plakaGecerli(plaka)) hatalar.plaka = 'ARAC_SOFOR.HATA_PLAKA_GECERSIZ';
  if (form.aracTipi == null || !ARAC_TIPLERI.includes(form.aracTipi)) hatalar.aracTipi = 'ARAC_SOFOR.HATA_TIP_ZORUNLU';
  if (form.markaModel.trim().length > ARAC_SOFOR_SINIRI.markaModel) hatalar.markaModel = 'ARAC_SOFOR.HATA_COK_UZUN';
  const azamiYuk = azamiYukCoz(form.azamiYukKg, dil);
  if (!azamiYuk.gecerli) hatalar.azamiYukKg = azamiYuk.hata;
  if (form.aciklama.trim().length > ARAC_SOFOR_SINIRI.aciklama) hatalar.aciklama = 'ARAC_SOFOR.HATA_COK_UZUN';
  return hatalar;
}

/**
 * Denetimden geçmiş formun ekleme gövdesi; boş bırakılan isteğe bağlı alanlar `null` gider. Plaka kullanıcının
 * yazdığı hâliyle (kırpılmış) gönderilir; karşılaştırma biçimini ve gösterimi sunucu üretir.
 */
export function aracEkleIstegi(form: AracFormu, dil = 'tr'): AracEkleIstegi {
  const azamiYuk = azamiYukCoz(form.azamiYukKg, dil);
  return {
    plaka: form.plaka.trim(),
    aracTipi: form.aracTipi as AracTipi,
    markaModel: form.markaModel.trim() || null,
    azamiYukKg: azamiYuk.gecerli ? azamiYuk.deger : null,
    aciklama: form.aciklama.trim() || null,
  };
}

export function aracGuncelleIstegi(form: AracFormu, version: number, dil = 'tr'): AracGuncelleIstegi {
  return { ...aracEkleIstegi(form, dil), aktif: form.aktif, version };
}

// ----- Şoför formu -----

export interface SoforFormu {
  adSoyad: string;
  /** Yalnız pencere açıkken bellekte tutulur; düzenlemede boş açılır (tam numara sunucudan gelmez). */
  tcKimlikNo: string;
  aciklama: string;
  aktif: boolean;
}

export type SoforAlani = 'adSoyad' | 'tcKimlikNo' | 'aciklama';

export function bosSoforFormu(): SoforFormu {
  return { adSoyad: '', tcKimlikNo: '', aciklama: '', aktif: true };
}

export function soforFormuDoldur(sofor: SoforDto): SoforFormu {
  return { adSoyad: sofor.adSoyad, tcKimlikNo: '', aciklama: sofor.aciklama ?? '', aktif: sofor.aktif };
}

/**
 * Düzenlemede kimliği kayıtlı olmayan (silinmiş) şoför "Aktif" yapılıyorsa TC kimlik no zorunludur (sunucu da 400
 * verir): aktif şoför kimliksiz kalamaz.
 */
export function soforTcZorunlu(form: SoforFormu, yeni: boolean, kimlikVar: boolean): boolean {
  return yeni || (form.aktif && !kimlikVar);
}

/**
 * Yeni şoförde TC kimlik no zorunludur; düzenlemede boş bırakılabilir (kimlik değişmez), yazıldıysa geçerli olmalıdır.
 * Kimliği olmayan şoför aktif edilirken de zorunludur (`kimlikVar`: düzenlenen kaydın sunucudaki değeri).
 */
export function soforFormuDenetle(form: SoforFormu, yeni: boolean, kimlikVar = true): AlanHatalari<SoforAlani> {
  const hatalar: AlanHatalari<SoforAlani> = {};
  const adSoyad = form.adSoyad.trim();
  if (adSoyad.length < ARAC_SOFOR_SINIRI.adSoyadEnAz || adSoyad.length > ARAC_SOFOR_SINIRI.adSoyad)
    hatalar.adSoyad = 'ARAC_SOFOR.HATA_AD_SOYAD';
  if (!form.tcKimlikNo) {
    if (yeni) hatalar.tcKimlikNo = 'ARAC_SOFOR.HATA_TC_ZORUNLU';
    else if (soforTcZorunlu(form, yeni, kimlikVar)) hatalar.tcKimlikNo = 'ARAC_SOFOR.HATA_TC_AKTIF';
  } else if (!tcKimlikNoGecerli(form.tcKimlikNo)) {
    hatalar.tcKimlikNo = 'ARAC_SOFOR.HATA_TC_GECERSIZ';
  }
  if (form.aciklama.trim().length > ARAC_SOFOR_SINIRI.aciklama) hatalar.aciklama = 'ARAC_SOFOR.HATA_COK_UZUN';
  return hatalar;
}

export function soforEkleIstegi(form: SoforFormu): SoforEkleIstegi {
  return { adSoyad: form.adSoyad.trim(), tcKimlikNo: form.tcKimlikNo, aciklama: form.aciklama.trim() || null };
}

/** TC kimlik no yazılmadıysa gövdede `tcKimlikNo` alanı hiç yer almaz (kayıtlı kimlik değişmez). */
export function soforGuncelleIstegi(form: SoforFormu, version: number): SoforGuncelleIstegi {
  return {
    adSoyad: form.adSoyad.trim(),
    ...(form.tcKimlikNo ? { tcKimlikNo: form.tcKimlikNo } : {}),
    aciklama: form.aciklama.trim() || null,
    aktif: form.aktif,
    version,
  };
}

/** Kimlik silme yalnız pasif ve kimliği kayıtlı şoförde sunulur (sunucu aktif şoförde 409 döner). */
export function soforKimligiSilinebilir(sofor: SoforDto): boolean {
  return !sofor.aktif && sofor.kimlikVar;
}

// ----- Hata yanıtı -----

/**
 * Hata yanıtındaki `issues` madde metinleri: metin listesi ya da alan → mesajlar nesnesi olabilir; nesnenin
 * değerleri düzleştirilir. Yoksa boş.
 */
export function sorunMetinleri(yanit: unknown): string[] {
  const issues = (yanit as { issues?: unknown } | null)?.issues;
  const ogeler: unknown[] = Array.isArray(issues)
    ? issues
    : issues && typeof issues === 'object' ? Object.values(issues).flat() : [];
  return ogeler.filter((s): s is string => typeof s === 'string' && !!s.trim());
}
