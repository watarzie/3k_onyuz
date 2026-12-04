import { Birim } from '../../core/constants/enums';

// ===== Sandık malzeme kullanımı (C-19) =====
// Sunucu: SandikController `{sandikId}/malzemeler`, `malzeme-adlari`; DTO'lar `SandikMalzemeDtolari.cs`; kurallar
// `SandikMalzemeKurali` (3K.Core/Models). Buradaki sınırlar ve denetimler o kuralın aynasıdır; karar sunucudadır.

/** Sandığın malzeme listesi: satırlar, düzenlenebilirlik ve nedeni, kaydetmede geri gönderilecek sürüm. */
export interface SandikMalzemeListesiDto {
  sandikId: number;
  projeId: number;
  sandikNo: string;
  /** Sandığın ve projesinin durumunu söyler (sevk, proje kilidi, sahaya aktarım kaynağı, kalite onayı); yazma izni ayrıca sandik-malzeme-kullanimi W'dir. */
  duzenlenebilir: boolean;
  /** Düzenlenemiyorsa sunucunun Türkçe nedeni (sevk, proje kilidi, sahaya aktarım kaynağı ya da kalite onayı); düzenlenebilirse null. */
  duzenlenemezNedeni: string | null;
  /** Sandığın geçerli kalite onayı var mı (C-17). */
  kaliteOnayli: boolean;
  /** Kaydetme isteği aynen geri gönderir; güncel değilse sunucu 409 döner. */
  surum: string;
  satirlar: SandikMalzemeSatiriDto[];
}

export interface SandikMalzemeSatiriDto {
  id: number;
  malzemeAdi: string;
  birimId: number;
  birimAdi: string;
  miktar: number;
  aciklama: string | null;
  sira: number;
}

/** Kaydedilecek satır; `id` boşsa yeni satır, doluysa sandığın var olan satırıdır. */
export interface SandikMalzemeKaydetSatiriDto {
  id: number | null;
  malzemeAdi: string;
  birimId: number;
  miktar: number;
  aciklama: string | null;
}

/** PUT gövdesi: bütün liste yeni hâldir (gönderilmeyen satır silinir). */
export interface SandikMalzemeleriKaydetDto {
  surum: string;
  satirlar: SandikMalzemeKaydetSatiriDto[];
}

/** `SandikMalzemeKurali.AdEnFazlaUzunluk`. */
export const SANDIK_MALZEME_AD_EN_FAZLA = 200;
/** `SandikMalzemeKurali.AciklamaEnFazlaUzunluk`. */
export const SANDIK_MALZEME_ACIKLAMA_EN_FAZLA = 500;
/** `SandikMalzemeKurali.EnFazlaSatir`. */
export const SANDIK_MALZEME_EN_FAZLA_SATIR = 100;
/** `SandikMalzemeKurali.MiktarOndalikBasamak` (kolon numeric(18,4)). */
export const SANDIK_MALZEME_MIKTAR_ONDALIK = 4;
/** `SandikMalzemeKurali.AramaEnFazlaUzunluk`: daha uzun arama metni sunucuya gönderilmez. */
export const SANDIK_MALZEME_ARAMA_EN_FAZLA = 100;
/**
 * `SandikMalzemeKurali.MiktarUstSiniri` = 10^10 (dahil değil): tam kısım en fazla 10 hane. 10 tam + 4 ondalık hane JSON'da
 * `number` (double) olarak kayıpsız taşınır; daha büyük değer yuvarlanarak gönderilirdi.
 */
const MIKTAR_TAM_KISIM_EN_FAZLA_HANE = 10;
/** `SandikMalzemeKurali.KontrolKarakteriVar` (.NET `char.IsControl` = Unicode Cc): satır sonu, sekme, NUL… */
const KONTROL_KARAKTERI = /\p{Cc}/u;

/** Birim seçenekleri: sunucudaki `Birim` enum'u ve `LookupBirimler` (1–10); etiket çeviri anahtarıdır. */
export const SANDIK_MALZEME_BIRIMLERI: readonly { readonly id: Birim; readonly anahtar: string }[] = [
  { id: Birim.Adet, anahtar: 'SANDIK_MALZEME.BIRIM.ADET' },
  { id: Birim.Set, anahtar: 'SANDIK_MALZEME.BIRIM.SET' },
  { id: Birim.Metre, anahtar: 'SANDIK_MALZEME.BIRIM.METRE' },
  { id: Birim.Kg, anahtar: 'SANDIK_MALZEME.BIRIM.KG' },
  { id: Birim.Litre, anahtar: 'SANDIK_MALZEME.BIRIM.LITRE' },
  { id: Birim.Takim, anahtar: 'SANDIK_MALZEME.BIRIM.TAKIM' },
  { id: Birim.Paket, anahtar: 'SANDIK_MALZEME.BIRIM.PAKET' },
  { id: Birim.Ton, anahtar: 'SANDIK_MALZEME.BIRIM.TON' },
  { id: Birim.Metrekare, anahtar: 'SANDIK_MALZEME.BIRIM.METREKARE' },
  { id: Birim.Metrekup, anahtar: 'SANDIK_MALZEME.BIRIM.METREKUP' },
];

/** Birimin çeviri anahtarı; tanımsız birimde null (ekran sunucunun `birimAdi` değerini gösterir). */
export function sandikMalzemeBirimAnahtari(birimId: number | null | undefined): string | null {
  return SANDIK_MALZEME_BIRIMLERI.find(b => b.id === birimId)?.anahtar ?? null;
}

/**
 * Düzenleme tablosundaki satır. Miktar kullanıcının yazdığı metindir (virgül ya da nokta); `anahtar` `@for` için
 * kararlı kimliktir: kayıtlı satırda sunucu kimliği, yeni satırda negatif yerel sayı.
 */
export interface SandikMalzemeTaslakSatiri {
  anahtar: number;
  id: number | null;
  malzemeAdi: string;
  birimId: number | null;
  miktar: string;
  aciklama: string;
}

/** Kayıtlı miktarın düzenleme kutusundaki yazımı: ondalık ayırıcı virgül, binlik ayırıcı yok. */
export function sandikMalzemeMiktarYazimi(miktar: number): string {
  return String(miktar).replace('.', ',');
}

/** Miktarın gösterimi (en fazla 4 ondalık, Türkçe biçim). */
export function sandikMalzemeMiktarGosterimi(miktar: number): string {
  return miktar.toLocaleString('tr-TR', { maximumFractionDigits: SANDIK_MALZEME_MIKTAR_ONDALIK });
}

export function sandikMalzemeTaslagi(satirlar: readonly SandikMalzemeSatiriDto[]): SandikMalzemeTaslakSatiri[] {
  return [...satirlar]
    .sort((a, b) => a.sira - b.sira || a.id - b.id)
    .map(s => ({
      anahtar: s.id,
      id: s.id,
      malzemeAdi: s.malzemeAdi,
      birimId: s.birimId,
      miktar: sandikMalzemeMiktarYazimi(s.miktar),
      aciklama: s.aciklama ?? '',
    }));
}

const MIKTAR_BICIMI = /^(\d+)(?:[.,](\d+))?$/;

/** Yazılan miktarın sayısı; biçim geçersizse (harf, binlik ayırıcı, eksi) null. */
export function sandikMalzemeMiktarCoz(metin: string | null | undefined): number | null {
  const temiz = (metin ?? '').trim();
  if (!MIKTAR_BICIMI.test(temiz)) return null;
  return Number(temiz.replace(',', '.'));
}

/** Metinde kontrol karakteri (satır sonu, sekme, NUL…) var mı; ad, açıklama ve arama tek satırlık metindir. */
export function sandikMalzemeKontrolKarakteriVar(metin: string | null | undefined): boolean {
  return KONTROL_KARAKTERI.test(metin ?? '');
}

/** Sunucudaki `AdAnahtari`: kırpılmış ad, Türkçe büyük harf (çivi = ÇİVİ). */
export function sandikMalzemeAdAnahtari(ad: string | null | undefined): string {
  return (ad ?? '').trim().toLocaleUpperCase('tr-TR');
}

export type SandikMalzemeHataKodu =
  | 'AD_BOS'
  | 'AD_UZUN'
  | 'KONTROL_KARAKTERI'
  | 'BIRIM'
  | 'MIKTAR_GECERSIZ'
  | 'MIKTAR_POZITIF'
  | 'MIKTAR_ONDALIK'
  | 'MIKTAR_BUYUK'
  | 'ACIKLAMA_UZUN'
  | 'SATIR_SINIRI'
  | 'TEKRAR';

/** İstemci denetiminin bulgusu; `satirNo` 1'den başlar, liste geneli bulguda null. */
export interface SandikMalzemeHatasi {
  satirNo: number | null;
  kod: SandikMalzemeHataKodu;
  /** Tekrar bulgusunda tekrarlanan malzemenin adı. */
  ad?: string;
}

/** Tek satırın ilk hatası (sunucudaki `SatirHatasi` sırasıyla); geçerliyse null. */
function satirHatasi(satir: SandikMalzemeTaslakSatiri): SandikMalzemeHataKodu | null {
  const ad = satir.malzemeAdi.trim();
  if (!ad) return 'AD_BOS';
  if (ad.length > SANDIK_MALZEME_AD_EN_FAZLA) return 'AD_UZUN';
  // Sunucuya kırpılmış ad ve açıklama gider; denetim de onlarda yapılır.
  if (sandikMalzemeKontrolKarakteriVar(ad) || sandikMalzemeKontrolKarakteriVar(satir.aciklama.trim())) {
    return 'KONTROL_KARAKTERI';
  }
  if (sandikMalzemeBirimAnahtari(satir.birimId) === null) return 'BIRIM';
  const eslesme = MIKTAR_BICIMI.exec(satir.miktar.trim());
  if (!eslesme) return 'MIKTAR_GECERSIZ';
  const tamKisim = eslesme[1].replace(/^0+/, '');
  const ondalik = (eslesme[2] ?? '').replace(/0+$/, '');
  if (!tamKisim && !ondalik) return 'MIKTAR_POZITIF';
  if (ondalik.length > SANDIK_MALZEME_MIKTAR_ONDALIK) return 'MIKTAR_ONDALIK';
  if (tamKisim.length > MIKTAR_TAM_KISIM_EN_FAZLA_HANE) return 'MIKTAR_BUYUK';
  return satir.aciklama.trim().length > SANDIK_MALZEME_ACIKLAMA_EN_FAZLA ? 'ACIKLAMA_UZUN' : null;
}

/**
 * Kaydetmeden önceki istemci denetimi (sunucudaki `ListeHatasi`): satır sınırı, her satırın ilk hatası ve aynı
 * malzeme + birim tekrarı. Sunucu ilk hatada durur; ekran düzeltilecek bütün satırları birlikte gösterir. Boş liste
 * geçerlidir (bütün malzemeler silinir).
 */
export function sandikMalzemeListesiHatalari(
  satirlar: readonly SandikMalzemeTaslakSatiri[],
): SandikMalzemeHatasi[] {
  const hatalar: SandikMalzemeHatasi[] = [];
  if (satirlar.length > SANDIK_MALZEME_EN_FAZLA_SATIR) hatalar.push({ satirNo: null, kod: 'SATIR_SINIRI' });
  const gorulen = new Set<string>();
  satirlar.forEach((satir, i) => {
    const kod = satirHatasi(satir);
    if (kod) {
      hatalar.push({ satirNo: i + 1, kod });
      return;
    }
    const anahtar = `${sandikMalzemeAdAnahtari(satir.malzemeAdi)}\u001f${satir.birimId}`;
    if (gorulen.has(anahtar)) hatalar.push({ satirNo: i + 1, kod: 'TEKRAR', ad: satir.malzemeAdi.trim() });
    gorulen.add(anahtar);
  });
  return hatalar;
}

/** PUT gövdesi: ad ve açıklama kırpılır, boş açıklama null; yalnız denetimden geçmiş taslakla çağrılır. */
export function sandikMalzemeKaydetIstegi(
  surum: string,
  satirlar: readonly SandikMalzemeTaslakSatiri[],
): SandikMalzemeleriKaydetDto {
  return {
    surum,
    satirlar: satirlar.map(s => ({
      id: s.id,
      malzemeAdi: s.malzemeAdi.trim(),
      birimId: s.birimId ?? 0,
      miktar: sandikMalzemeMiktarCoz(s.miktar) ?? 0,
      aciklama: s.aciklama.trim() || null,
    })),
  };
}

/** Taslak kayıtlı listeden farklı mı (sıra, ekleme/silme, kırpılmış ad/açıklama, birim, miktar değeri). */
export function sandikMalzemeTaslagiDegisti(
  taslak: readonly SandikMalzemeTaslakSatiri[],
  kayitli: readonly SandikMalzemeSatiriDto[],
): boolean {
  const kayitliTaslak = sandikMalzemeTaslagi(kayitli);
  if (taslak.length !== kayitliTaslak.length) return true;
  return taslak.some((s, i) => {
    const k = kayitliTaslak[i];
    return s.id !== k.id ||
      s.malzemeAdi.trim() !== k.malzemeAdi.trim() ||
      s.birimId !== k.birimId ||
      sandikMalzemeMiktarCoz(s.miktar) !== sandikMalzemeMiktarCoz(k.miktar) ||
      s.aciklama.trim() !== k.aciklama.trim();
  });
}
