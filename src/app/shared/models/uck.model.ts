// ===== 3K (UcK) =====
import { SahaTamamlamaIzDto } from './saha-iz.model';
import { GridSatirSeferi } from './grid-sefer.model';
import { PaginatedList } from './common.model';

// ===== 3K Sahası (GET api/uck/saha/urunler, GET api/uck/saha/karsilama; uck-saha-gorunumu R, salt okunur) =====

/**
 * Ürün listesi kapsamı. Liste artık yalnız sandık dışı miktarı olan satırlardır; 'sandik-disi' sunucuda 'tumu' ile
 * aynı sonucu verir (uyumluluk için kabul edilir). 3K Sahası ekranı kapsam göndermez.
 */
export type UcKSahaKapsam = 'tumu' | 'sandik-disi';
/** Ürün listesinin sıralama alanı; 'son-karsilama' tarihi olmayan satırlar iki yönde de sondadır. */
export type UcKSahaSiralama = 'proje' | 'sandik' | 'miktar' | 'son-karsilama';
/** Karşılama kayıtlarının türü: karşılama hareketleri (varsayılan), eski toplu kayıtlar ya da ikisi. */
export type UcKKarsilamaTuru = 'karsilama' | 'toplu' | 'hepsi';

export interface UcKSahaUrunleriParams {
  pageNumber?: number;
  pageSize?: number;
  kapsam?: UcKSahaKapsam;
  arama?: string;
  projeTipiId?: number | null;
  projeId?: number | null;
  /** Yalnız sunucunun izin verdiği küme: 2, 3, 8, 9, 10, 14, 12. */
  ucKDurumuId?: number | null;
  siralama?: UcKSahaSiralama;
  azalan?: boolean;
  /** Son karşılama tarihi süzgeci (yyyy-MM-dd); verilince karşılama kaydı olmayan satır düşer. */
  karsilamaBaslangic?: string;
  karsilamaBitis?: string;
}

/** Süzgeç ve aramadan bağımsız özet. */
export interface UcKSahaOzetDto {
  /**
   * 3K Sahası'nda sandığa konmamış (açık ve Kapandı sandıklar düşüldükten sonra) miktarı pozitif, sevk edilmemiş
   * satır sayısı.
   */
  satirSayisi: number;
  /** Bu satırların sandık dışı miktar toplamı (ucKMevcutMiktar toplamı). */
  toplamMiktar: number;
  projeSayisi: number;
  /** Uyumluluk için kalır; artık satirSayisi ile aynıdır. */
  sandikDisiSatir: number;
  bugunKarsilama: number;
}

export interface UcKSahaUrunDto {
  cekiSatiriId: number;
  projeId: number;
  projeNo: string;
  projeTipiId: number;
  musteri: string;
  sandikNo: string;
  siraNo: number;
  barkodNo: string;
  olcuResmiPozNo?: string | null;
  aciklama: string;
  birim: string;
  istenenAdet: number;
  gelenMiktar: number;
  stokKarsilanan: number;
  projeKarsilanan: number;
  tedarikciKarsilanan: number;
  projeGonderilen: number;
  /**
   * 3K Sahası'ndaki sandık dışı miktar (adı korunur, ham 3K'daki miktar değildir): 3K'daki kümülatif miktar (gelen +
   * stok + proje + tedarikçi karşılanan − projeye gönderilen) − Kapandı sandıklardaki − açık sandıklara konan, en az 0.
   * Sunucu hesaplar.
   */
  ucKMevcutMiktar: number;
  /** Açık (Boş, Hazırlanıyor) ya da sevkiyat düzeltmesi açık sandıklara konan adet toplamı; Kapandı sandık girmez. */
  sandigaKonanMiktar: number;
  /** Uyumluluk için kalır; artık ucKMevcutMiktar ile aynıdır (yeni kodda ucKMevcutMiktar kullanılır). */
  sandikDisiMiktar: number;
  /**
   * Satırın Kapandı sandıklara konan miktarı (KonulanAdet toplamı; bölünmüş satırda yalnız Kapandı sandıktaki kısım).
   * Kaynak dökümü (gelen + stok + proje + tedarikçi − gönderilen) bununla ve sandigaKonanMiktar ile ucKMevcutMiktar'a
   * bağlanır.
   */
  kapaliSandiktakiMiktar: number;
  kalanMiktar: number;
  gridDurumuId: number;
  gridDurumuMetni: string;
  ucKDurumuId: number;
  ucKDurumuMetni: string;
  ucKKarsilamaTipiId?: number | null;
  ucKKarsilamaTipiMetni?: string | null;
  sonKarsilamaTarihi?: string | null;
  sonKarsilamaPersoneli?: string | null;
  sahayaAktarildiMi: boolean;
  ucKAciklama?: string | null;
}

export interface UcKSahaUrunleriDto {
  ozet: UcKSahaOzetDto;
  liste: PaginatedList<UcKSahaUrunDto>;
}

export interface UcKKarsilamaParams {
  pageNumber?: number;
  pageSize?: number;
  /** yyyy-MM-dd; verilmezse sunucu son 30 günü kullanır (en çok 366 gün). */
  baslangic?: string;
  bitis?: string;
  tur?: UcKKarsilamaTuru;
  kullaniciId?: number | null;
  projeId?: number | null;
  arama?: string;
}

export interface UcKKarsilamaHareketDto {
  /** "C-{id}" canlı, "A-{id}" arşiv hareketi. */
  anahtar: string;
  tarih: string;
  kullaniciId: number;
  kullaniciAdi: string;
  projeId: number;
  projeNo: string;
  projeTipiId?: number | null;
  islemMetni: string;
  ucKDurumuId?: number | null;
  topluMu: boolean;
  cekiSatiriId?: number | null;
  urunMetni: string;
  sandikNo?: string | null;
  oncekiDurumMetni?: string | null;
  /** Açıklamanın sonundaki "Karşılanan: N" eki; eki olmayan eski kayıtta null. */
  karsilananAdet?: number | null;
  topluUrunSayisi?: number | null;
  aciklama?: string | null;
}

/** Personel süzgecinden bağımsız özet. */
export interface UcKKarsilamaPersonelDto {
  kullaniciId: number;
  kullaniciAdi: string;
  kayitSayisi: number;
  karsilananAdet?: number | null;
}

export interface UcKKarsilamaGecmisiDto {
  baslangic: string;
  bitis: string;
  liste: PaginatedList<UcKKarsilamaHareketDto>;
  personelOzeti: UcKKarsilamaPersonelDto[];
}

export interface UcKUrunDto {
  cekiSatiriId: number;
  sandikIcerikId?: number;
  /** Satırın sandığı; ürün bilgisi bu sandık ve içerik üzerinden kaydedilir. */
  sandikId?: number | null;
  /** Çeki satırındaki ana talep; sandık dağılımından bağımsız toplamdır. */
  anaIstenenAdet?: number;
  /** İlk miktar düzenlemesinden önceki çeki miktarı; null ise kayıtlı miktar düzenlemesi yoktur. */
  orijinalIstenenAdet?: number | null;
  /** Bu sandık içeriğine tahsis edilmiş güncel miktardır. */
  sandikMiktari?: number;
  sandikBazliDagitim?: boolean;
  toplamGridGelenAdet?: number;
  toplamUcKGelenMiktar?: number;
  toplamKalanMiktar?: number;
  sandikAktarilanGiris?: number;
  sandikAktarilanCikis?: number;
  sandikTransferOzeti?: string;
  isSahaManuelSandikIcerigi?: boolean;
  kaynakCekiSatiriId?: number;
  kaynakProjeNo?: string;
  kaynakSandikNo?: string;
  /** Seçili sandık satırının kalıcı ürün bilgisi (seri no, SKT, lot); Grid ve 3K ekranlarında aynı alandır. */
  urunBilgisi?: string | null;
  kaynakSiraNo?: number;
  sahaTamamlamalari: SahaTamamlamaIzDto[];
  siraNo: number;
  barkodNo: string;
  olcuResmiPozNo?: string;
  aciklama: string;
  sandikNo: string;
  sandikDurumId?: number;
  sandikDurumMetni?: string;
  sandikSevkEdildiMi: boolean;
  istenenAdet: number;
  birimId: number;
  birim: string;
  gridDurumuId: number;
  gridDurumuMetni: string;
  /**
   * Grid gelen, Trafo, aktif Grid sevki, hatalı, geri gönderilen ve başka projeye verilen
   * satır bazlıdır: çok sandıklı üründe sandığa bölünmez. Sandık bazlı teslim sınırı
   * aktifGridSevkPartisi* ve gridGeriGonderilebilirMiktar alanlarından gelir.
   */
  gridGelenAdet: number;
  trafoSevkAdet: number;
  gridSevkDurumuId: number;
  gridSevkDurumuMetni: string;
  gridSevkMiktari?: number;
  /** Backend'in aktif Grid sevk partisi için verdiği teslim uygunluğu kararı. */
  aktifGridSevkPartisiTeslimeAcikMi?: boolean;
  /** Aktif Grid sevk partisinde 3K tarafından henüz teslim alınmamış miktar. */
  aktifGridSevkPartisiKalanMiktari?: number;
  /** Aktif sevke bağlı fazla teslimin stoka alınabilmesi için backend kararı. */
  aktifGridSevkPartisiFazlaTeslimeAcikMi?: boolean;
  /** Seçili sandıktan güvenle Grid'e geri gönderilebilecek fiziksel miktar. */
  gridGeriGonderilebilirMiktar?: number;
  /** Geri gönderimin aktif sevk yaşam döngüsünü bozmadan yapılabileceğine dair backend kararı. */
  gridGeriGonderimeAcikMi?: boolean;
  ucKKarsilamaTipiId: number;
  ucKKarsilamaTipiMetni: string;
  gelenMiktar: number;
  karsilananMiktar: number;
  hataliMiktar: number;
  kaynakHedefProjeNo?: string;
  geriGonderilmeSebebiId?: number;
  geriGonderilmeSebebiMetni?: string;
  geriGonderilenMiktar: number;
  ucKAciklama?: string;
  // Çapraz açıklama: Grid tarafının açıklaması (3K tarafı görür)
  gridAciklama?: string;
  // Parçalı karşılama (Madde 2)
  stokKarsilanan: number;
  projeKarsilanan: number;
  projeGonderilen: number;
  netKullanilabilir: number;
  transferZinciriVar: boolean;
  transferZinciri: ProjeTransferZincirDto[];
  tedarikciKarsilanan: number;
  eksikMiktar: number;
  kalan: number;
  kontrolUyari: string;
  genelDurumId: number;
  genelDurumMetni: string;
  // Kalite & Süreç (read-only)
  kaliteDurumId?: number;
  kaliteDurumMetni?: string;
  surecDurumId?: number;
  surecDurumMetni?: string;
  isManuelEklenen: boolean;
  /**
   * Satırın aktif Grid sevk partisindeki etkin sevk kayıtları (hangi sefere/araçla gittiği; sefersiz kayıt da). Sunucu
   * her zaman dizi gönderir (kayıt yoksa boş); alanı henüz göndermeyen eski sunucuya karşı isteğe bağlı tutulur.
   */
  aktifSevkSeferleri?: GridSatirSeferi[];
}

export interface ProjeTransferZincirDto {
  id: number;
  yon: string;
  kaynakProjeNo: string;
  hedefProjeNo: string;
  barkodNo: string;
  urunAdi: string;
  miktar: number;
  transferTipi: string;
  durum: string;
  parentTransferId?: number;
  rootTransferId?: number;
  zincirSeviyesi: number;
  aciklama?: string;
  tarih: string;
}

export interface UcKIsListesiDto {
  toplam: number;
  teslimBekleyen: number;
  trafoSevk: number;
  gridKapandi: number;
  bugunGridIslemi: number;
  liste: UcKPagedResultDto<UcKIsListesiItemDto>;
}

export interface UcKPagedResultDto<T> {
  items: T[];
  totalCount: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

export interface UcKIsListesiItemDto {
  cekiSatiriId: number;
  projeId: number;
  projeNo: string;
  musteri: string;
  sandikNo?: string;
  siraNo: number;
  barkodNo: string;
  olcuResmiPozNo?: string;
  aciklama: string;
  birim: string;
  istenenAdet: number;
  gridGelenAdet: number;
  gridSevkMiktari: number;
  trafoSevkAdet: number;
  yenidenSevkGerekliAdet: number;
  ucKGelenMiktar: number;
  kalanMiktar: number;
  gridDurumuId: number;
  gridDurumuMetni: string;
  gridSevkDurumuId: number;
  gridSevkDurumuMetni: string;
  ucKDurumuId: number;
  ucKDurumuMetni: string;
  gridAciklama?: string;
  gridSevkTarihi?: string;
  sonIslemTarihi?: string;
  isTipi: string;
  isTipiMetni: string;
  oncelik: number;
}

export interface UcKDurumGuncelleDto {
  cekiSatiriId: number;
  sandikIcerikId?: number;
  projeId: number;
  karsilamaTipiId: number;
  gelenAdet?: number;
  kaynakHedefProjeNo?: string;
  kaynakCekiSatiriId?: number;
  stokKaydiId?: number;
  aciklama?: string;
  geriGonderilmeSebebiId?: number;
  stogaAktar?: boolean;
  urunAdi?: string;
  mevcutProjeNo?: string;
  mevcutSandikNo?: string;
  kaynakUrunAdi?: string;
}

/**
 * "Projeden Karşılandı" panelinde kaynak projeden seçilebilecek ürün.
 * GET /api/uck/{hedefProjeId}/projeden-karsilama-kaynaklari?kaynakProjeId= — hedef projenin 3K W izniyle açılır;
 * değerler kaynak projenin Grid satırlarıyla aynıdır. Çok sandıklı satır her sandık için ayrı döner.
 */
export interface ProjedenKarsilamaKaynakDto {
  cekiSatiriId: number;
  siraNo: number;
  barkodNo: string;
  olcuResmiPozNo?: string | null;
  aciklama: string;
  /** Bu sandık satırına 3K'da gelen miktar. */
  gelenMiktar: number;
  /** Bu sandık satırında kullanılabilir net miktar. */
  netKullanilabilir: number;
}

export interface TopluTamGeldiDto {
  projeId: number;
  cekiSatiriIdler: number[];
  secimler?: UcKTopluSecimDto[];
  aciklama?: string;
}

export interface UcKTopluSecimDto {
  cekiSatiriId: number;
  sandikIcerikId?: number;
}

export interface UcKDurumSifirlaDto {
  cekiSatiriId: number;
  sandikIcerikId?: number;
  projeId: number;
  aciklama?: string;
}
