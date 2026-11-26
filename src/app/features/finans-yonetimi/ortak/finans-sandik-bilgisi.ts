/**
 * Tek seferlik (özel) işin isteğe bağlı sandık bilgisi: dış ölçü (boy × en × yükseklik, mm) ile net
 * ve brüt ağırlık (kg; sandıktaki NetKg / GrossKg gibi). Bilgi amaçlıdır; tutar ve m³ hesabına
 * girmez. Kurallar sunucudaki FinansSandikBilgisiKurali'nin aynasıdır; istemci doğrulaması yalnız
 * kullanıcı deneyimidir, sunucu aynı kuralı yeniden uygular.
 */

/** Sunucudaki FinansSandikBilgisiKurali.EnFazlaOlcuMm ile aynı üst sınır (mm). */
export const FINANS_SANDIK_OLCU_EN_FAZLA = 100_000;
/** Net ve brüt kg'nin her biri için sunucudaki üst sınır (kg). */
export const FINANS_SANDIK_KG_EN_FAZLA = 1_000_000;
/** Sunucudaki OlcuOndalikBasamak: Boy/En/Yukseklik kolonu numeric(18,4). */
export const FINANS_SANDIK_OLCU_BASAMAK = 4;
/** Net ve brüt kg'nin en çok ondalık basamağı (numeric(18,3)). */
export const FINANS_SANDIK_KG_BASAMAK = 3;
/** Sunucudaki açıklama üst sınırı (karakter). */
export const FINANS_SANDIK_ACIKLAMA_EN_FAZLA = 2000;

type SandikGirisDegeri = number | string | null | undefined;

/** Ekrandaki sandık bilgisi alanları; sayı girişi boşken null (ya da metin) gelebilir. */
export interface FinansSandikBilgisiGirdisi {
  boy: SandikGirisDegeri;
  en: SandikGirisDegeri;
  yukseklik: SandikGirisDegeri;
  netKg: SandikGirisDegeri;
  grossKg: SandikGirisDegeri;
}

/** İsteğe giden biçim: boş alan 0 değil null'dur. */
export interface FinansSandikBilgisi {
  boy: number | null;
  en: number | null;
  yukseklik: number | null;
  netKg: number | null;
  grossKg: number | null;
}

/** Doğrulama hatası: çeviri anahtarı (FINANS_V2.*). */
export type FinansSandikBilgisiHatasi =
  | 'CRATE_INFO_DIMENSION_INVALID'
  | 'CRATE_INFO_WEIGHT_INVALID';

/** Liste metnindeki ağırlık etiketleri (çeviriden; varsayılan Türkçe). */
export interface FinansAgirlikEtiketleri {
  net: string;
  brut: string;
}

/**
 * Boş giriş null; sayıya çevrilemeyen giriş NaN kalır (doğrulamada hata verir, sessizce silinmez).
 */
export function finansSandikDegeri(deger: SandikGirisDegeri): number | null {
  if (deger === null || deger === undefined) return null;
  if (typeof deger === 'string' && !deger.trim()) return null;
  return Number(deger);
}

/**
 * Sayı kutusunun değeri: tarayıcı çözemediği yazımı ("1e", "-") modele boş (null) olarak verir;
 * kutu böyle bir yazım taşıyorsa (validity.badInput) değer NaN sayılır ki kayıtlı değer sessizce
 * silinmesin, doğrulama hata göstersin.
 */
export function finansSayiGirisi(
  deger: SandikGirisDegeri,
  giris: { validity: { badInput: boolean } } | null | undefined,
): SandikGirisDegeri {
  return giris?.validity.badInput ? Number.NaN : deger;
}

export function finansSandikBilgisiNormal(girdi: FinansSandikBilgisiGirdisi): FinansSandikBilgisi {
  return {
    boy: finansSandikDegeri(girdi.boy),
    en: finansSandikDegeri(girdi.en),
    yukseklik: finansSandikDegeri(girdi.yukseklik),
    netKg: finansSandikDegeri(girdi.netKg),
    grossKg: finansSandikDegeri(girdi.grossKg),
  };
}

/**
 * Sayının ondalık basamak sayısı. İstek gövdesi sayının en kısa JSON yazımıyla gider ve sunucu onu
 * decimal olarak okur; basamak da bu yazımdan sayılır ("1e-7" → 7).
 */
export function finansOndalikBasamak(deger: number): number {
  const [govde, us] = String(deger).toLowerCase().split('e');
  const kesir = govde.split('.')[1]?.length ?? 0;
  return Math.max(0, kesir - Number(us ?? 0));
}

function gecerli(deger: number | null, enFazla: number, basamak: number): boolean {
  return deger !== null && Number.isFinite(deger) && deger > 0 && deger <= enFazla
    && finansOndalikBasamak(deger) <= basamak;
}

function gecerliKg(deger: number | null): boolean {
  return deger === null || gecerli(deger, FINANS_SANDIK_KG_EN_FAZLA, FINANS_SANDIK_KG_BASAMAK);
}

/**
 * Ölçü ya üçü birlikte ya hiçbiri, her biri (0, 100.000] mm ve en çok 4 ondalık basamaklı. Net ve
 * brüt kg birbirinden bağımsızdır (brüt ≥ net denetimi yoktur): her biri boş ya da (0, 1.000.000]
 * kg ve en çok 3 ondalık basamaklı.
 */
export function finansSandikBilgisiHatasi(
  bilgi: FinansSandikBilgisi,
): FinansSandikBilgisiHatasi | null {
  const { boy, en, yukseklik, netKg, grossKg } = bilgi;
  const olcuBos = boy === null && en === null && yukseklik === null;
  const olcuGecerli = [boy, en, yukseklik].every((x) =>
    gecerli(x, FINANS_SANDIK_OLCU_EN_FAZLA, FINANS_SANDIK_OLCU_BASAMAK));
  if (!olcuBos && !olcuGecerli) return 'CRATE_INFO_DIMENSION_INVALID';
  if (!gecerliKg(netKg) || !gecerliKg(grossKg)) return 'CRATE_INFO_WEIGHT_INVALID';
  return null;
}

/**
 * Listede gösterilen metin (sandık raporundaki gibi): "1.200 × 800 × 900 mm · Net 85 / Brüt 95 kg";
 * yalnız biri varsa "Net 85 kg" ya da "Brüt 95 kg", yalnız ölçü varsa ölçü. Ölçü en çok 2, kg en
 * çok 3 ondalıkla (tr-TR) yazılır. Ölçünün üçü dolu değilse ölçü yazılmaz; ölçüden m³ hesaplanmaz.
 */
export function finansSandikOlcuAgirlikMetni(
  bilgi: {
    boy?: number | null;
    en?: number | null;
    yukseklik?: number | null;
    netKg?: number | null;
    grossKg?: number | null;
  },
  etiketler: FinansAgirlikEtiketleri = { net: 'Net', brut: 'Brüt' },
): string | null {
  const sayi = (deger: number, basamak: number) =>
    deger.toLocaleString('tr-TR', { maximumFractionDigits: basamak });
  const parcalar: string[] = [];
  const { boy, en, yukseklik, netKg, grossKg } = bilgi;
  if (boy && en && yukseklik) {
    parcalar.push(`${sayi(boy, 2)} × ${sayi(en, 2)} × ${sayi(yukseklik, 2)} mm`);
  }
  const agirlik = [
    netKg ? `${etiketler.net} ${sayi(netKg, FINANS_SANDIK_KG_BASAMAK)}` : null,
    grossKg ? `${etiketler.brut} ${sayi(grossKg, FINANS_SANDIK_KG_BASAMAK)}` : null,
  ].filter((x): x is string => x !== null);
  if (agirlik.length) parcalar.push(`${agirlik.join(' / ')} kg`);
  return parcalar.length ? parcalar.join(' · ') : null;
}

/**
 * Pencere alt başlığı: proje no ve müşteri; boş ve tekrar eden parçalar atılır (serbest projede
 * proje no ile müşteri aynı olabilir, "PA-3 · PA-3" yazılmaz).
 */
export function finansIsAltBasligi(...parcalar: (string | null | undefined)[]): string {
  const sonuc: string[] = [];
  for (const parca of parcalar) {
    const temiz = parca?.trim();
    const ayni = (x: string) => x.toLocaleLowerCase('tr-TR') === temiz?.toLocaleLowerCase('tr-TR');
    if (temiz && !sonuc.some(ayni)) {
      sonuc.push(temiz);
    }
  }
  return sonuc.join(' · ');
}
