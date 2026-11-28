// ===== Grid Nakliye: Grid seferleri (sunucu: api/grid-seferleri) =====
// Bir Grid seferi, bir aracın Grid → 3K taşımasıdır (araç + şoför + durum). Proje sevkiyatlarıyla (3K → müşteri,
// Sevkiyatlar sayfası) ilgisi yoktur. Sevk kayıtları Grid/3K sayaçlarının girdisi değildir; yalnız iz ve gösterimdir.

/** Sefer durumu; sayılar sunucu sözleşmesidir, etiketler çeviriden gelir (GRID_SEFER.DURUM_*). */
export enum GridSeferDurum {
  Yukleniyor = 1,
  Yolda = 2,
  Iptal = 3,
}

/** Sevk kaydının durumu; sayılar sunucu sözleşmesidir (GRID_SEFER.KAYIT_DURUM_*). */
export enum GridSevkKaydiDurum {
  Yolda = 1,
  TeslimAlindi = 2,
  EksikTeslim = 3,
  TeslimAlinmadi = 4,
  GeriAlindi = 5,
}

/** Sevk partisinin türü; sayılar sunucu sözleşmesidir (GRID_SEFER.PARTI_*). */
export enum GridSevkPartiTuru {
  IlkSevk = 1,
  ParcaliDevam = 2,
  EksikTamamlama = 3,
  YenidenSevk = 4,
  TransferTelafi = 5,
  Bilinmiyor = 6,
}

/** Liste satırı. Sayılar etkin (GeriAlindi olmayan) kayıtlardan hesaplanır. */
export interface GridSeferOzeti {
  id: number;
  /** `GS-{yıl}-{sıra:D6}`, ör. GS-2026-000045. */
  seferNo: string;
  durum: GridSeferDurum;
  aracId: number;
  /** Plakanın gösterim biçimi (sefer açılırken kopyalanır; Yolda'dan sonra değişmez). */
  aracPlaka: string;
  soforId: number;
  soforAdSoyad: string;
  aciklama: string | null;
  olusturmaTarihi: string;
  cikisTarihi: string | null;
  projeSayisi: number;
  kalemSayisi: number;
  toplamMiktar: number;
  teslimAlinanMiktar: number;
  yoldaKalemSayisi: number;
  /** Eşzamanlılık sürümü; sefer komutlarında geri gönderilir, kayıt arada değiştiyse sunucu 409 döner. */
  version: number;
}

/** Sevk penceresindeki seçim listesinin öğesi (yalnız Yukleniyor seferler). */
export interface GridSeferSecenegi {
  id: number;
  seferNo: string;
  aracPlaka: string;
  soforAdSoyad: string;
  kalemSayisi: number;
}

/** Seferdeki tek sevk kaydı: bir çeki satırının bir Grid sevk partisinin (tamamı ya da parçası). */
export interface GridSevkKaydi {
  id: number;
  /** Proje silindiyse null; `projeNo` kopyası kalır. */
  projeId: number | null;
  projeNo: string;
  projeTipiId: number;
  /** Çeki satırı silindiyse null; barkod ve ürün kopyaları kalır. */
  cekiSatiriId: number | null;
  barkodNo: string;
  urunAciklama: string;
  /** Boş olabilir (ekranda "—"). */
  sandikNo: string;
  birim: string;
  partiNo: number;
  partiTuru: GridSevkPartiTuru;
  miktar: number;
  teslimAlinanMiktar: number;
  durum: GridSevkKaydiDurum;
  sevkTarihi: string;
  sevkEden: string | null;
}

/**
 * Sefer detayı: özet alanları + iptal gerekçesi, kişiler ve kayıtlar (GeriAlindi dahil, sayfasız). Kayıtlar yalnız
 * kullanıcının Grid R izni olan proje tiplerinden döner; görünmeyen etkin kayıt sayısı `gizliKalemSayisi`dir. Özet
 * sayılar (kalem, miktar, proje) bütün kayıtlardandır (araç yükünün tamamı).
 */
export interface GridSeferDetayi extends GridSeferOzeti {
  iptalGerekcesi: string | null;
  olusturan: string | null;
  cikaran: string | null;
  gizliKalemSayisi: number;
  kayitlar: GridSevkKaydi[];
}

/** GET api/grid-seferleri/secenekler: sefer penceresinin araç ve şoför seçenekleri (yalnız aktifler; sıralı). */
export interface GridSeferSecenekleri {
  araclar: { id: number; plakaGosterim: string }[];
  /** Yalnız aktif ve kimliği kayıtlı şoförler (süzme sunucudadır). */
  soforler: { id: number; adSoyad: string }[];
}

/** POST api/grid-seferleri/{id}/yola-cikti gövdesi: ekranda görülen özet; sunucudakiyle uyuşmazsa 409. */
export interface GridSeferYolaCiktiIstegi {
  version: number;
  kalemSayisi: number;
  toplamMiktar: number;
}

/**
 * Grid ve 3K ürün satırının aktif Grid sevk partisindeki etkin kayıtlarından biri. Sefersiz sevkte `seferId`,
 * `seferNo` ve `aracPlaka` null'dır. Parti satır düzeyindedir: çok sandıklı satırda her sandık satırı aynı listeyi taşır.
 */
export interface GridSatirSeferi {
  seferId: number | null;
  seferNo: string | null;
  aracPlaka: string | null;
  miktar: number;
  teslimAlinanMiktar: number;
  durum: GridSevkKaydiDurum;
}

/** GET api/grid-seferleri sorgusu; boş alanlar gönderilmez. */
export interface GridSeferListeSuzgeci {
  durum?: GridSeferDurum | null;
  /** Oluşturma günü, `yyyy-MM-dd`. */
  baslangic?: string | null;
  bitis?: string | null;
  arama?: string;
  sayfa?: number;
  boyut?: number;
}

/** POST api/grid-seferleri gövdesi. */
export interface GridSeferOlusturIstegi {
  aracId: number;
  soforId: number;
  aciklama?: string | null;
}

/** PUT api/grid-seferleri/{id} gövdesi (yalnız Yukleniyor seferde). */
export interface GridSeferGuncelleIstegi extends GridSeferOlusturIstegi {
  version: number;
}

// ----- Etiketler (enum adı ekranda gösterilmez; sayı → çeviri anahtarı) -----

/** Durum hapının tonu; global token'larla boyanır. */
export type GridSeferTonu = 'info' | 'success' | 'warning' | 'danger' | 'muted';

const SEFER_DURUM_ETIKETI: Record<GridSeferDurum, { anahtar: string; ton: GridSeferTonu }> = {
  [GridSeferDurum.Yukleniyor]: { anahtar: 'GRID_SEFER.DURUM_YUKLENIYOR', ton: 'warning' },
  [GridSeferDurum.Yolda]: { anahtar: 'GRID_SEFER.DURUM_YOLDA', ton: 'info' },
  [GridSeferDurum.Iptal]: { anahtar: 'GRID_SEFER.DURUM_IPTAL', ton: 'muted' },
};

const KAYIT_DURUM_ETIKETI: Record<GridSevkKaydiDurum, { anahtar: string; ton: GridSeferTonu }> = {
  [GridSevkKaydiDurum.Yolda]: { anahtar: 'GRID_SEFER.KAYIT_YOLDA', ton: 'info' },
  [GridSevkKaydiDurum.TeslimAlindi]: { anahtar: 'GRID_SEFER.KAYIT_TESLIM_ALINDI', ton: 'success' },
  [GridSevkKaydiDurum.EksikTeslim]: { anahtar: 'GRID_SEFER.KAYIT_EKSIK_TESLIM', ton: 'warning' },
  [GridSevkKaydiDurum.TeslimAlinmadi]: { anahtar: 'GRID_SEFER.KAYIT_TESLIM_ALINMADI', ton: 'danger' },
  [GridSevkKaydiDurum.GeriAlindi]: { anahtar: 'GRID_SEFER.KAYIT_GERI_ALINDI', ton: 'muted' },
};

const PARTI_TURU_ANAHTARI: Record<GridSevkPartiTuru, string> = {
  [GridSevkPartiTuru.IlkSevk]: 'GRID_SEFER.PARTI_ILK_SEVK',
  [GridSevkPartiTuru.ParcaliDevam]: 'GRID_SEFER.PARTI_PARCALI_DEVAM',
  [GridSevkPartiTuru.EksikTamamlama]: 'GRID_SEFER.PARTI_EKSIK_TAMAMLAMA',
  [GridSevkPartiTuru.YenidenSevk]: 'GRID_SEFER.PARTI_YENIDEN_SEVK',
  [GridSevkPartiTuru.TransferTelafi]: 'GRID_SEFER.PARTI_TRANSFER_TELAFI',
  [GridSevkPartiTuru.Bilinmiyor]: 'GRID_SEFER.PARTI_BILINMIYOR',
};

const BILINMIYOR = { anahtar: 'GRID_SEFER.BILINMIYOR', ton: 'muted' as GridSeferTonu };

/** Sefer durumunun etiketi ve tonu; istemcinin tanımadığı (yeni) değer "Bilinmiyor" gösterilir. */
export function gridSeferDurumEtiketi(durum: GridSeferDurum): { anahtar: string; ton: GridSeferTonu } {
  return SEFER_DURUM_ETIKETI[durum] ?? BILINMIYOR;
}

/** Sevk kaydı durumunun etiketi ve tonu. */
export function gridSevkKaydiDurumEtiketi(durum: GridSevkKaydiDurum): { anahtar: string; ton: GridSeferTonu } {
  return KAYIT_DURUM_ETIKETI[durum] ?? BILINMIYOR;
}

/** Parti türünün çeviri anahtarı. */
export function gridSevkPartiTuruAnahtari(tur: GridSevkPartiTuru): string {
  return PARTI_TURU_ANAHTARI[tur] ?? PARTI_TURU_ANAHTARI[GridSevkPartiTuru.Bilinmiyor];
}

/** Miktarın kısa metni: en çok dört ondalık, binlik ayırıcı ekran diline göre (TR "1.250,5", EN "1,250.5"). */
export function gridSeferMiktarMetni(miktar: number, dil: string): string {
  return miktar.toLocaleString(dil === 'en' ? 'en-US' : 'tr-TR', { maximumFractionDigits: 4 });
}

/**
 * Satırdaki sefer rozetinin metni: "GS-2026-000045 · 34 ABC 123 · 6". Sefersiz kayıtta sefer ve plaka yerine
 * `seferYokMetni` ("Araç seçilmedi") yazılır.
 */
export function gridSatirSeferiMetni(kayit: GridSatirSeferi, seferYokMetni: string, dil: string): string {
  const miktar = gridSeferMiktarMetni(kayit.miktar, dil);
  if (kayit.seferId == null) return `${seferYokMetni} · ${miktar}`;
  const parcalar = [kayit.seferNo, kayit.aracPlaka].filter((p): p is string => !!p?.trim());
  return [...parcalar, miktar].join(' · ');
}

/** Sevk penceresindeki seçeneğin metni: "GS-2026-000045 · 34 ABC 123 · Ad Soyad". */
export function gridSeferSecenegiMetni(secenek: GridSeferSecenegi): string {
  return [secenek.seferNo, secenek.aracPlaka, secenek.soforAdSoyad].filter((p) => !!p?.trim()).join(' · ');
}
