// ===== Grid Nakliye: Grid seferleri (sunucu: api/grid-seferleri) =====
// Bir Grid seferi, bir aracın Grid → 3K taşımasıdır (araç + şoför + irsaliye). Sefer yalnız Grid Sahası'nda irsaliye
// oluşturulunca açılır ve doğrudan Yolda'dır (sefer = irsaliye). Proje sevkiyatlarıyla (3K → müşteri, Sevkiyatlar
// sayfası) ilgisi yoktur. Sevk kayıtları Grid/3K sayaçlarının girdisi değildir; yalnız iz ve gösterimdir.

/**
 * Sefer durumu; sayılar sunucu sözleşmesidir, etiketler çeviriden gelir (GRID_SEFER.DURUM_*). `Yukleniyor` yalnız eski
 * kayıtlar için sözleşmede kalır; yeni sefer bu durumda açılmaz.
 */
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
  /** Plakanın gösterim biçimi (sefer açılırken kopyalanır; düzenlemede araç değişirse yeniden kopyalanır). */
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
  /** `IRS-{yıl}-{sıra:D6}`; irsaliye oluşturulurken verilir (yalnız eski Yukleniyor ve İptal seferde null olabilir). */
  irsaliyeNo: string | null;
  /** İrsaliye tarihi = çıkış anı; irsaliye yoksa null. */
  irsaliyeTarihi: string | null;
  /** İlk kesim 0; mevcut irsaliyeye her ekte ve araç ya da şoför değişikliğinde bir artar (açıklama artırmaz). */
  irsaliyeRevizyonNo: number;
  /** Eşzamanlılık sürümü; sefer komutlarında geri gönderilir, kayıt arada değiştiyse sunucu 409 döner. */
  version: number;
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
  /** Kayıt sefere irsaliye kesildikten sonra eklendi: irsaliyede "Sonradan eklendi" yazılır. */
  irsaliyeSonrasiEklendi: boolean;
  /** Kaydın sefere eklendiği an (sonradan eklenen kayıtta dolu). */
  sefereEklenmeTarihi: string | null;
  /** Kaydı sefere ekleyen kullanıcının adı. */
  sefereEkleyen: string | null;
  /**
   * Kaydın irsaliyeye girdiği revizyon: irsaliye kesiminde girenler 0, sonradan eklenenler eklendikleri revizyon. Faz 5
   * betiğinden önce sonradan eklenmiş kayıtlarda null (tahmin yapılmaz). İrsaliyesiz kayıtta da null.
   */
  eklendigiRevizyonNo: number | null;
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
  /**
   * Ek kalemi olan irsaliye revizyonları (artan). "Rev. N ekleri" Excel'i yalnız bunlar için sunulur; ek kalemi olmayan
   * revizyon için sunucu 404 döner.
   */
  ekRevizyonlari: number[];
}

/**
 * GET api/grid-seferleri/secenekler (grid-seferleri W): irsaliye ve sefer düzenleme pencerelerinin araç ve şoför
 * seçenekleri (yalnız aktifler; sıralı).
 */
export interface GridSeferSecenekleri {
  araclar: { id: number; plakaGosterim: string }[];
  /** Yalnız aktif ve kimliği kayıtlı şoförler (süzme sunucudadır). */
  soforler: { id: number; adSoyad: string }[];
}

/**
 * Grid ve 3K ürün satırının aktif Grid sevk partisindeki etkin kayıtlarından biri. İrsaliyesiz (sefersiz) sevkte
 * `seferId`, `seferNo` ve `aracPlaka` null'dır. Parti satır düzeyindedir: çok sandıklı satırda her sandık satırı aynı
 * listeyi taşır.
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

/**
 * PUT api/grid-seferleri/{id} gövdesi: araç, şoför ve açıklama. Yola çıkmış (Yolda) seferde yalnız araç ya da şoför
 * değişirse irsaliye revizyonu bir artar; açıklama irsaliyede olmadığı için artırmaz. Değişiklik yoksa sürüm değişmez.
 */
export interface GridSeferGuncelleIstegi {
  aracId: number;
  soforId: number;
  aciklama?: string | null;
  version: number;
}

/** İrsaliyeye giren yeni Grid sevki: çeki satırı ve sevk miktarı (> 0, ≤ irsaliyeye girebilir, en çok 4 ondalık). */
export interface GridIrsaliyeKalemi {
  cekiSatiriId: number;
  miktar: number;
}

/**
 * POST api/grid-seferleri/irsaliye gövdesi (Grid Sahası; grid-seferleri W ve her satırın proje tipinin Grid W'si). Sefer
 * bu istekle açılır ve doğrudan Yolda'dır. En az bir kalem ya da kayıt; en çok 200 kalem + 200 kayıt; aynı satır iki kez
 * yok. Hepsi ya da hiçbiri: bir satırda engel varsa 400/409 ile `issues` (bkz. GridIrsaliyeEngeli). Aynı `islemAnahtari`
 * ve aynı gövde aynı seferi döndürür (ikinci sefer açılmaz); farklı gövde 409.
 */
export interface GridIrsaliyeOlusturIstegi {
  islemAnahtari: string;
  aracId: number;
  soforId: number;
  aciklama?: string | null;
  kalemler: GridIrsaliyeKalemi[];
  /** Tamamı bağlanacak irsaliyesiz (sefersiz, etkin) sevk kayıtları; miktarları değişmez. */
  kayitIdler: number[];
  /**
   * Bir kısmı bağlanacak irsaliyesiz sevk kayıtları (GN-43): gönderilmeyen kısmın sevki geri alınır ve Grid'de bekler.
   * Aynı kayıt `kayitIdler` ile birlikte olamaz (400); boşsa gönderilmez (eski gövde aynen geçerlidir).
   */
  kayitlar?: GridIrsaliyeKayitSecimi[];
}

/**
 * İrsaliyeye bağlanacak irsaliyesiz sevk kaydı ve bu irsaliyede gidecek miktar (> 0, ≤ kaydın miktarı, en çok 4
 * ondalık). Kaydı aşan miktar ve 3K'nın işlem yaptığı satırda kısmi seçim kayıt bazında 409 engelidir.
 */
export interface GridIrsaliyeKayitSecimi {
  kayitId: number;
  miktar: number;
}

/**
 * POST api/grid-seferleri/{id}/irsaliyeye-ekle gövdesi: yalnız Yolda ve çıkışı son 30 gün içindeki sefere. Revizyon bu
 * işlemde bir kez artar ve eklenenler o revizyonla işaretlenir; kurallar irsaliye oluşturmayla aynıdır.
 */
export interface GridIrsaliyeyeEkleIstegi {
  islemAnahtari: string;
  kalemler: GridIrsaliyeKalemi[];
  kayitIdler: number[];
  /** Bir kısmı bağlanacak kayıtlar; kurallar irsaliye oluşturmayla aynıdır (bkz. GridIrsaliyeOlusturIstegi). */
  kayitlar?: GridIrsaliyeKayitSecimi[];
  version: number;
}

/** 400/409 yanıtındaki `issues` öğesi: engel ya bir çeki satırında ya bir sevk kaydındadır. */
export interface GridIrsaliyeEngeli {
  cekiSatiriId?: number | null;
  kayitId?: number | null;
  mesaj: string;
}

/**
 * GET api/grid-seferleri/eklenebilir (grid-seferleri W): çıkışı son 30 gün içindeki Yolda seferler (en yeni çıkış önce,
 * en çok 100); "Mevcut irsaliyeye ekle" seçimi.
 */
export interface GridEklenebilirSefer {
  id: number;
  seferNo: string;
  irsaliyeNo: string;
  irsaliyeRevizyonNo: number;
  aracPlaka: string;
  soforAdSoyad: string;
  cikisTarihi: string;
  version: number;
}

/** GET api/grid-seferleri/rapor/{format} süzgeci: listenin süzgeçleri, sayfasız (en çok 1000 sefer; aşarsa 400). */
export type GridSeferRaporSuzgeci = Omit<GridSeferListeSuzgeci, 'sayfa' | 'boyut'>;

/** Dönem raporunun biçimi (sunucu rota parçası). */
export type GridSeferRaporBicimi = 'pdf' | 'excel';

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
 * Satırdaki sefer rozetinin metni: "GS-2026-000045 · 34 ABC 123 · 6". İrsaliyesiz (sefersiz) kayıtta sefer ve plaka
 * yerine `seferYokMetni` ("İrsaliyesiz") yazılır.
 */
export function gridSatirSeferiMetni(kayit: GridSatirSeferi, seferYokMetni: string, dil: string): string {
  const miktar = gridSeferMiktarMetni(kayit.miktar, dil);
  if (kayit.seferId == null) return `${seferYokMetni} · ${miktar}`;
  const parcalar = [kayit.seferNo, kayit.aracPlaka].filter((p): p is string => !!p?.trim());
  return [...parcalar, miktar].join(' · ');
}
