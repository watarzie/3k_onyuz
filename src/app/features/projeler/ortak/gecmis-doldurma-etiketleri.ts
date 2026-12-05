import {
  ProjeMuduruDoldurmaDurumu,
  ProjeMuduruDoldurmaKaynagi,
  ProjeMuduruDoldurmaOzeti,
  ProjeMuduruDoldurmaSatiri,
  ProjeMuduruEslesmeTuru,
} from '../../../shared/models/index';

/** Önizleme tablosunun sayfa boyutları (sunucu en fazla 100). */
export const DOLDURMA_SAYFA_BOYUTLARI: readonly number[] = [25, 50, 100];

/** Durum rozetinin rengi (token tabanlı; SCSS `data-ton` ile eşlenir). */
export type DoldurmaTonu = 'primary' | 'muted' | 'warning' | 'danger' | 'info';

/** Özet hapları ve süzgeç sırası; sayılar sunucu enum'udur, ekranda yalnız çevrilmiş ad görünür. */
export const DOLDURMA_DURUMLARI: readonly ProjeMuduruDoldurmaDurumu[] = [
  ProjeMuduruDoldurmaDurumu.Atanacak,
  ProjeMuduruDoldurmaDurumu.ZatenAtanmis,
  ProjeMuduruDoldurmaDurumu.KullaniciBulunamadi,
  ProjeMuduruDoldurmaDurumu.BirdenCokKullanici,
  ProjeMuduruDoldurmaDurumu.DosyaYok,
  ProjeMuduruDoldurmaDurumu.SatirYok,
  ProjeMuduruDoldurmaDurumu.Okunamadi,
  ProjeMuduruDoldurmaDurumu.SahaKaynagiYok,
];

const TONLAR: Record<ProjeMuduruDoldurmaDurumu, DoldurmaTonu> = {
  [ProjeMuduruDoldurmaDurumu.Atanacak]: 'primary',
  [ProjeMuduruDoldurmaDurumu.ZatenAtanmis]: 'muted',
  [ProjeMuduruDoldurmaDurumu.DosyaYok]: 'warning',
  [ProjeMuduruDoldurmaDurumu.SatirYok]: 'warning',
  [ProjeMuduruDoldurmaDurumu.Okunamadi]: 'danger',
  [ProjeMuduruDoldurmaDurumu.SahaKaynagiYok]: 'info',
  [ProjeMuduruDoldurmaDurumu.KullaniciBulunamadi]: 'warning',
  [ProjeMuduruDoldurmaDurumu.BirdenCokKullanici]: 'danger',
};

/** Durumun çeviri anahtarı; bilinmeyen sayı için genel anahtar (enum adı ekrana çıkmaz). */
export function doldurmaDurumAnahtari(durum: number): string {
  return durum >= 1 && durum <= 8
    ? `PROJE_MUDURU.DOLDUR.DURUM_${durum}`
    : 'PROJE_MUDURU.DOLDUR.DURUM_BILINMIYOR';
}

/** Kaynağın çeviri anahtarı; kaynak yoksa null (ekranda "—"). */
export function doldurmaKaynakAnahtari(kaynak: ProjeMuduruDoldurmaKaynagi | null): string | null {
  return kaynak !== null && kaynak >= 1 && kaynak <= 4 ? `PROJE_MUDURU.DOLDUR.KAYNAK_${kaynak}` : null;
}

/** Eşleşme türünün çeviri anahtarı (Ad Soyad, Hatırlanan yazılış, Kaynak proje); yoksa ya da bilinmiyorsa null. */
export function doldurmaEslesmeAnahtari(eslesme: ProjeMuduruEslesmeTuru | null): string | null {
  return eslesme !== null && eslesme >= 1 && eslesme <= 3 ? `PROJE_MUDURU.DOLDUR.ESLESME_${eslesme}` : null;
}

/** Proje tipinin çeviri anahtarı (1 Normal, 2 Saha, 3 Yedek). */
export function doldurmaTipAnahtari(projeTipiId: number): string {
  return projeTipiId >= 1 && projeTipiId <= 3
    ? `PROJE_MUDURU.DOLDUR.TIP_${projeTipiId}`
    : 'PROJE_MUDURU.DOLDUR.TIP_BILINMIYOR';
}

export function doldurmaTonu(durum: number): DoldurmaTonu {
  return TONLAR[durum as ProjeMuduruDoldurmaDurumu] ?? 'muted';
}

/** Özetteki bir durumun sayısı (sayfadan ve süzgeçten bağımsız). */
export function ozettekiSayi(ozet: ProjeMuduruDoldurmaOzeti, durum: ProjeMuduruDoldurmaDurumu): number {
  switch (durum) {
    case ProjeMuduruDoldurmaDurumu.Atanacak: return ozet.atanacak;
    case ProjeMuduruDoldurmaDurumu.ZatenAtanmis: return ozet.zatenAtanmis;
    case ProjeMuduruDoldurmaDurumu.DosyaYok: return ozet.dosyaYok;
    case ProjeMuduruDoldurmaDurumu.SatirYok: return ozet.satirYok;
    case ProjeMuduruDoldurmaDurumu.Okunamadi: return ozet.okunamadi;
    case ProjeMuduruDoldurmaDurumu.SahaKaynagiYok: return ozet.sahaKaynagiYok;
    case ProjeMuduruDoldurmaDurumu.KullaniciBulunamadi: return ozet.kullaniciBulunamadi;
    case ProjeMuduruDoldurmaDurumu.BirdenCokKullanici: return ozet.birdenCokKullanici;
    default: return 0;
  }
}

/** Tablo satırının hazır görünümü (şablonda metot çağrısı olmasın). */
export interface DoldurmaSatirGorunumu {
  readonly satir: ProjeMuduruDoldurmaSatiri;
  readonly durumAnahtari: string;
  readonly ton: DoldurmaTonu;
  readonly kaynakAnahtari: string | null;
  readonly eslesmeAnahtari: string | null;
  readonly tipAnahtari: string;
}

export function doldurmaSatirGorunumu(satir: ProjeMuduruDoldurmaSatiri): DoldurmaSatirGorunumu {
  return {
    satir,
    durumAnahtari: doldurmaDurumAnahtari(satir.durum),
    ton: doldurmaTonu(satir.durum),
    kaynakAnahtari: doldurmaKaynakAnahtari(satir.kaynak),
    eslesmeAnahtari: doldurmaEslesmeAnahtari(satir.eslesme),
    tipAnahtari: doldurmaTipAnahtari(satir.projeTipiId),
  };
}
