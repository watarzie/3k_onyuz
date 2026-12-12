import { DashboardHaftalikEgilimDto, DashboardSandikDurumDto } from '../../../shared/models/dashboard.model';

/** Yönetim panosunun saf görünüm hesapları; şablon bunları hazır değer olarak okur. */

export type DegisimYonu = 'artis' | 'azalis' | 'sabit';

export interface Degisim {
  yon: DegisimYonu;
  /** Önceki dönem 0 iken yüzde anlamsızdır: null. */
  yuzde: number | null;
  fark: number;
}

/** Bu dönemin önceki döneme göre değişimi. Yüzde tam sayıya yuvarlanır. */
export function degisimHesapla(simdi: number, onceki: number): Degisim {
  const fark = simdi - onceki;
  const yon: DegisimYonu = fark > 0 ? 'artis' : fark < 0 ? 'azalis' : 'sabit';
  const yuzde = onceki > 0 ? Math.round((Math.abs(fark) / onceki) * 100) : null;
  return { yon, yuzde, fark };
}

/** Saate göre karşılama anahtarı (`PANO.SELAM.*`). */
export function selamAnahtari(saat: number): string {
  if (saat >= 5 && saat < 12) return 'PANO.SELAM.SABAH';
  if (saat >= 12 && saat < 18) return 'PANO.SELAM.OGLE';
  if (saat >= 18 && saat < 23) return 'PANO.SELAM.AKSAM';
  return 'PANO.SELAM.GECE';
}

/** Adı soyadından yalnız ilk ad; karşılama satırı için. */
export function ilkAd(adSoyad: string | null | undefined): string {
  return (adSoyad ?? '').trim().split(/\s+/)[0] ?? '';
}

export type Ton = 'danger' | 'warning' | 'info' | 'success' | 'muted';

export interface SevkZamanlamasi {
  ton: Ton;
  /** `PANO.SEVK.*` anahtarı; `{n}` gün sayısıyla doldurulur. */
  anahtar: string;
  gun: number;
}

/**
 * Planlanan sevke kalan günün rozeti: 0–3 gün turuncu, sonrası mavi. Sunucu gecikmiş sevki göndermez (panoda gecikme
 * gösterilmez); beklenmedik negatif değer de "bugün" sayılır.
 */
export function sevkZamanlamasi(kalanGun: number): SevkZamanlamasi {
  if (kalanGun <= 0) return { ton: 'warning', anahtar: 'PANO.SEVK.BUGUN', gun: 0 };
  if (kalanGun === 1) return { ton: 'warning', anahtar: 'PANO.SEVK.YARIN', gun: 1 };
  if (kalanGun <= 3) return { ton: 'warning', anahtar: 'PANO.SEVK.KALDI', gun: kalanGun };
  return { ton: 'info', anahtar: 'PANO.SEVK.KALDI', gun: kalanGun };
}

/** Hazır (kapanmış veya sevk edilmiş) sandık oranı, 0–100 tam sayı. Sandıksız proje 0'dır. */
export function hazirlikYuzdesi(hazir: number, toplam: number): number {
  if (toplam <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((hazir / toplam) * 100)));
}

/** Hazırlık yüzdesine göre ilerleme tonu: tam hazır yeşil, yarıdan az turuncu, arası mavi. */
export function hazirlikTonu(yuzde: number): Ton {
  if (yuzde >= 100) return 'success';
  if (yuzde < 50) return 'warning';
  return 'info';
}

export interface GoreliZaman {
  /** `PANO.ZAMAN.*` anahtarı; `{n}` sayıyla doldurulur. */
  anahtar: string;
  sayi: number;
}

/** "az önce / 5 dk önce / 3 sa önce / 2 gün önce" biçimi. Gelecek tarih "az önce" sayılır. */
export function goreliZaman(tarih: string | Date, simdi: Date): GoreliZaman {
  const t = typeof tarih === 'string' ? new Date(tarih) : tarih;
  const dakika = Math.floor((simdi.getTime() - t.getTime()) / 60000);
  if (!Number.isFinite(dakika) || dakika < 1) return { anahtar: 'PANO.ZAMAN.AZ_ONCE', sayi: 0 };
  if (dakika < 60) return { anahtar: 'PANO.ZAMAN.DAKIKA', sayi: dakika };
  const saat = Math.floor(dakika / 60);
  if (saat < 24) return { anahtar: 'PANO.ZAMAN.SAAT', sayi: saat };
  return { anahtar: 'PANO.ZAMAN.GUN', sayi: Math.floor(saat / 24) };
}

/** Hafta başlangıcının kısa etiketi, ör. "12 Eki". */
export function haftaEtiketi(haftaBaslangici: string, dil: string): string {
  const d = new Date(haftaBaslangici);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat(dil === 'en' ? 'en-GB' : 'tr-TR', { day: 'numeric', month: 'short' }).format(d);
}

/**
 * Küçük eğilim çizgisi için SVG yolu (çizgi ve altındaki dolgu). Değerler kutuya ölçeklenir; hepsi eşitse çizgi
 * ortada düz kalır. İki değerden azsa boş döner (çizilecek eğilim yok).
 */
export function egilimYolu(
  degerler: readonly number[],
  genislik: number,
  yukseklik: number,
): { cizgi: string; alan: string } {
  if (degerler.length < 2) return { cizgi: '', alan: '' };
  const enKucuk = Math.min(...degerler);
  const enBuyuk = Math.max(...degerler);
  const aralik = enBuyuk - enKucuk;
  const pay = 2;
  const ic = yukseklik - pay * 2;
  const adim = genislik / (degerler.length - 1);
  const noktalar = degerler.map((v, i) => {
    const x = +(i * adim).toFixed(2);
    const y = +(aralik === 0 ? yukseklik / 2 : pay + ic - ((v - enKucuk) / aralik) * ic).toFixed(2);
    return `${x},${y}`;
  });
  const cizgi = `M${noktalar.join(' L')}`;
  const alan = `${cizgi} L${genislik},${yukseklik} L0,${yukseklik} Z`;
  return { cizgi, alan };
}

export interface AkisAdimi {
  durumId: number;
  durumMetni: string;
  sayi: number;
  /** Toplam içindeki pay, 0–100 (bir ondalık). */
  pay: number;
  /** Sıralı ölçekteki adım (1 açık → 4 koyu). */
  kademe: number;
}

/**
 * Sandık yaşam akışı: Boş → Hazırlanıyor → Kapandı → Sevk edildi (durum kimliği sırası). Kademe sıralı tek renk
 * ölçeğinin adımıdır; renk durumun sırasını izler, sayısını değil.
 */
export function sandikAkisi(durumlar: readonly DashboardSandikDurumDto[]): AkisAdimi[] {
  const sirali = durumlar.slice().sort((a, b) => a.durumId - b.durumId);
  const toplam = sirali.reduce((t, d) => t + d.sandikSayisi, 0);
  return sirali.map((d, i) => ({
    durumId: d.durumId,
    durumMetni: d.durumMetni,
    sayi: d.sandikSayisi,
    pay: toplam > 0 ? Math.round((d.sandikSayisi / toplam) * 1000) / 10 : 0,
    kademe: Math.min(4, i + 1),
  }));
}

/** Haftalık eğilimin son N haftası (KPI kartlarındaki küçük çizgi için). */
export function sonHaftalar(
  egilim: readonly DashboardHaftalikEgilimDto[],
  alan: 'kapananSandik' | 'sevkEdilenSandik',
  adet = 8,
): number[] {
  return egilim.slice(-adet).map((h) => h[alan]);
}

/** `{n}` yer tutucusunu doldurur. */
export function doldur(metin: string, n: number | string): string {
  return metin.replace('{n}', String(n));
}
