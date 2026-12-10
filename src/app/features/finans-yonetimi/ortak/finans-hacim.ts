import { FinansSandikMalzemesi } from '../../../core/constants/enums';

/** Sunucudaki FinansHacimKurallari.EnFazlaM3 ile aynı üst sınır. */
export const FINANS_HACIM_EN_FAZLA = 999_999;

/**
 * Yeni kayıtlarda tutar çarpımına giren m³ basamağı (sunucudaki FinansTutarKurallari.YeniM3FiyatBasamagi); kaydın
 * m3FiyatBasamagi alanı gelmezse de bu kullanılır.
 */
export const FINANS_M3_FIYAT_BASAMAGI = 3;

/** Kaydın m³ fiyat basamağı: sunucudan gelen geçerli tam sayı (0–6), yoksa yeni kural (3). */
export function finansM3FiyatBasamagi(basamak: number | null | undefined): number {
  return typeof basamak === 'number' && Number.isInteger(basamak) && basamak >= 0 && basamak <= 6
    ? basamak
    : FINANS_M3_FIYAT_BASAMAGI;
}

/**
 * Sayıyı verilen ondalık basamağa yuvarlar; yarımlar sıfırdan uzağa gider (sunucudaki decimal.Round(...,
 * MidpointRounding.AwayFromZero)). Kaydırılmış değer 15 anlamlı basamağa indirilerek ikili kayan nokta hatası
 * (1,0005 × 1000 = 1000,4999…) temizlenir; böylece 1,0005 → 1,001 olur. Boş/geçersiz değer 0 sayılır.
 */
export function finansOndalikYuvarla(deger: number | null | undefined, basamak: number): number {
  const sayi = Number(deger) || 0;
  const carpan = 10 ** basamak;
  const yuvarlanmis = Math.round(Number((Math.abs(sayi) * carpan).toPrecision(15))) / carpan;
  return sayi < 0 ? -yuvarlanmis : yuvarlanmis;
}

/**
 * Tutar çarpımına giren m³ (sunucudaki FinansTutarKurallari.FiyatM3): saklanan m³ kaydın basamağına, yarımlar sıfırdan
 * uzağa yuvarlanır. Gösterilen ve saklanan m³'ü değiştirmez; yalnız çarpımda kullanılır.
 */
export function finansM3Yuvarla(m3: number | null | undefined, basamak: number): number {
  return finansOndalikYuvarla(m3, basamak);
}

/** Çarpıma giren m³'ün ekran biçimi (DecimalPipe): kaydın basamağı kadar ondalık, ör. 3 → '1.0-3'. */
export function finansM3Bicimi(basamak: number): string {
  return `1.0-${basamak}`;
}

/**
 * m³ ile fiyatlanan işin neti (sunucudaki FinansTutarKurallari.IsNet / MalzemeliNet). Malzemeli fiyatta (ahşap tarifesi
 * dolu) kontra ve ahşap m³ ayrı ayrı yuvarlanır: kontra m³ × birim (kontra) fiyatı + ahşap m³ × ahşap fiyatı; değilse
 * bileşik toplam (ahşap + kontra) yuvarlanıp birim fiyatla çarpılır. Net kuruşa, yarımlar sıfırdan uzağa yuvarlanır.
 */
export function finansM3Neti(
  birimFiyat: number,
  ahsapBirimFiyat: number | null,
  ahsapM3: number | null | undefined,
  kontraM3: number | null | undefined,
  basamak: number,
): number {
  const net = ahsapBirimFiyat !== null
    ? birimFiyat * finansM3Yuvarla(kontraM3, basamak) + ahsapBirimFiyat * finansM3Yuvarla(ahsapM3, basamak)
    : birimFiyat * finansM3Yuvarla(finansHacimBilesik(ahsapM3, kontraM3), basamak);
  return finansOndalikYuvarla(net, 2);
}

/**
 * Hacim gösterimi: ahşap kapalı sandıkta yalnız ahşap m³; kontrplak sandıkta ahşap ve kontra m³ ayrı ayrı
 * (ahşap sandığa ek kontra girildiyse o da görünür). Ahşap ve kontra ekranda toplanıp tek değer olarak gösterilmez.
 */
export function finansKontraGosterilir(malzeme: FinansSandikMalzemesi | 0 | null | undefined, kontraM3: number | null | undefined): boolean {
  return malzeme === FinansSandikMalzemesi.Kontra || (Number(kontraM3) || 0) > 0;
}

/** Fiyatlandırma miktarı = ahşap m³ + kontra m³ (altı ondalık); boş değer 0 sayılır. Yalnız hesapta kullanılır, gösterilmez. */
export function finansHacimBilesik(ahsap: number | null | undefined, kontra: number | null | undefined): number {
  return Math.round(((Number(ahsap) || 0) + (Number(kontra) || 0)) * 1_000_000) / 1_000_000;
}

/** Elle hacim girişi: değerler sıfır veya pozitif, en az biri sıfırdan büyük ve üst sınırın altında. */
export function finansHacimGecerli(ahsap: number | null | undefined, kontra: number | null | undefined): boolean {
  const a = Number(ahsap ?? 0);
  const k = Number(kontra ?? 0);
  return Number.isFinite(a) && Number.isFinite(k) && a >= 0 && k >= 0 && a + k > 0
    && a <= FINANS_HACIM_EN_FAZLA && k <= FINANS_HACIM_EN_FAZLA;
}

/**
 * Ahşap/kontra m³ elle girilebilir mi (sunucudaki FinansHacimKurallari.ElleGirilebilir ile aynı): Ambalaj'ın m³
 * hesaplamadığı kontrplak sandıkta; daha önce elle girilmiş hacim (ör. özel iş) düzeltilebilir kalır. Katlanır sandık
 * (elleFiyatlanir) m³ tutmaz; eski kayıtta elle hacim girilmiş olsa da girilmez.
 */
export function finansHacimElleGirilir(
  malzeme: FinansSandikMalzemesi | 0 | null | undefined,
  hacimManuel: boolean | null | undefined,
  elleFiyatlanir?: boolean | null,
): boolean {
  return elleFiyatlanir !== true && (hacimManuel === true || malzeme === FinansSandikMalzemesi.Kontra);
}

/**
 * Ahşap sandıkta ahşap m³ üretimden gelir ve ekranda salt okunur kalır; kontrplak ve malzemesi belirsiz
 * işlerde (ör. özel iş) iki değer de elle girilir.
 */
export function finansAhsapUretimden(malzeme: FinansSandikMalzemesi | 0 | null | undefined): boolean {
  return malzeme === FinansSandikMalzemesi.Ahsap;
}
